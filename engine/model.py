"""Inference-only Qwen2 for the pinned full-attention checkpoint."""

from typing import NamedTuple

import torch
from torch import nn
from torch.nn import functional as F

from engine.batching import Batch


class Output(NamedTuple):
    logits: torch.Tensor
    hidden_states: tuple


class RMSNorm(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.weight = nn.Parameter(torch.ones(cfg.hidden_size))
        self.eps = cfg.rms_norm_eps

    def forward(self, x):
        values = x.float()
        scale = torch.rsqrt(values.square().mean(-1, keepdim=True) + self.eps)
        return self.weight * (values * scale).to(x.dtype)


def rotary_angles(positions, dim, theta, dtype):
    powers = torch.arange(0, dim, 2, device=positions.device).float() / dim
    angles = positions.float().unsqueeze(-1) * (1.0 / theta**powers)
    angles = torch.cat([angles, angles], dim=-1).unsqueeze(1)
    return angles.cos().to(dtype), angles.sin().to(dtype)


def rotate(x, angles):
    left, right = x.chunk(2, dim=-1)
    cos, sin = angles
    return x * cos + torch.cat([-right, left], dim=-1) * sin


class Attention(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        width = cfg.hidden_size
        self.dim = width // cfg.num_attention_heads
        self.groups = cfg.num_attention_heads // cfg.num_key_value_heads
        kv_width = self.dim * cfg.num_key_value_heads
        self.q_proj = nn.Linear(width, width)
        self.k_proj = nn.Linear(width, kv_width)
        self.v_proj = nn.Linear(width, kv_width)
        self.o_proj = nn.Linear(width, width, bias=False)

    def forward(self, x, angles, mask, cache, index):
        batch, length, width = x.shape

        def heads(proj):
            return proj(x).view(batch, length, -1, self.dim).transpose(1, 2)

        q = rotate(heads(self.q_proj), angles)
        k = rotate(heads(self.k_proj), angles)
        v = heads(self.v_proj)
        if cache is not None:
            k, v = cache.append(index, k, v)
        k = k.repeat_interleave(self.groups, dim=1)
        v = v.repeat_interleave(self.groups, dim=1)
        if x.device.type == "cpu" and x.dtype == torch.bfloat16:
            context = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
            return self.o_proj(context.transpose(1, 2).reshape(batch, length, width))
        scores = (q @ k.transpose(-2, -1)) * self.dim**-0.5
        scores.masked_fill_(~mask, torch.finfo(scores.dtype).min)
        probs = scores.softmax(dim=-1, dtype=torch.float32).to(x.dtype)
        context = (probs @ v).transpose(1, 2).reshape(batch, length, width)
        return self.o_proj(context)


class MLP(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        width, inner = cfg.hidden_size, cfg.intermediate_size
        self.gate_proj = nn.Linear(width, inner, bias=False)
        self.up_proj = nn.Linear(width, inner, bias=False)
        self.down_proj = nn.Linear(inner, width, bias=False)

    def forward(self, x):
        return self.down_proj(F.silu(self.gate_proj(x)) * self.up_proj(x))


class DecoderLayer(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.input_layernorm = RMSNorm(cfg)
        self.self_attn = Attention(cfg)
        self.post_attention_layernorm = RMSNorm(cfg)
        self.mlp = MLP(cfg)

    def forward(self, x, angles, mask, cache, index):
        x = x + self.self_attn(self.input_layernorm(x), angles, mask, cache, index)
        return x + self.mlp(self.post_attention_layernorm(x))


class Qwen2(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        if (
            cfg.model_type != "qwen2"
            or cfg.hidden_act != "silu"
            or cfg.use_sliding_window
            or cfg.rope_scaling
            or cfg.hidden_size % (2 * cfg.num_attention_heads)
            or cfg.num_attention_heads % cfg.num_key_value_heads
        ):
            raise ValueError("Unsupported Qwen2 configuration")
        self.config = cfg
        self.model = nn.Module()
        self.model.embed_tokens = nn.Embedding(cfg.vocab_size, cfg.hidden_size)
        self.model.layers = nn.ModuleList(
            DecoderLayer(cfg) for _ in range(cfg.num_hidden_layers)
        )
        self.model.norm = RMSNorm(cfg)
        self.lm_head = nn.Linear(cfg.hidden_size, cfg.vocab_size, bias=False)

    @classmethod
    def from_reference(cls, reference):
        # Assign parameter storage directly to avoid a second full checkpoint.
        with torch.device("meta"):
            model = cls(reference.config)
        model.load_state_dict(reference.state_dict(), strict=True, assign=True)
        if reference.config.tie_word_embeddings:
            model.lm_head.weight = model.model.embed_tokens.weight
        model.generation_config = reference.generation_config
        return model.eval().requires_grad_(False)

    @property
    def device(self):
        return self.lm_head.weight.device

    @torch.inference_mode()
    def forward(
        self, input_ids, *, use_cache=False, output_hidden_states=False, cache=None
    ):
        if use_cache != (cache is not None):
            raise ValueError("Pass both use_cache=True and a request cache")
        x = self.model.embed_tokens(input_ids)
        length = x.size(1)
        if isinstance(cache, Batch):
            positions, mask = cache.positions, cache.mask
        else:
            start = cache.length if use_cache else 0
            if start + length > self.config.max_position_embeddings:
                raise ValueError("Context window exceeded")
            keys = torch.arange(start + length, device=x.device)
            positions = keys[None, start:]
            mask = positions.T >= keys
        dim = self.config.hidden_size // self.config.num_attention_heads
        angles = rotary_angles(positions, dim, self.config.rope_theta, x.dtype)
        states = []
        for index, layer in enumerate(self.model.layers):
            if output_hidden_states:
                states.append(x)
            x = layer(x, angles, mask, cache, index)
        x = self.model.norm(x)
        if isinstance(cache, Batch):
            x = x[torch.arange(x.size(0), device=x.device), cache.last]
        if output_hidden_states:
            states.append(x)
        return Output(self.lm_head(x), tuple(states))
