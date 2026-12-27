"""Sampling state belongs to one request, including its RNG."""

import math
from dataclasses import dataclass

import torch


@dataclass(frozen=True)
class Sampling:
    temperature: float = 0.0
    top_p: float = 1.0
    seed: int | None = None

    def __post_init__(self):
        if not math.isfinite(self.temperature) or self.temperature < 0:
            raise ValueError("Temperature must be finite and nonnegative")
        if not 0 < self.top_p <= 1:
            raise ValueError("top_p must be in (0, 1]")
        if self.seed is not None and (
            type(self.seed) is not int or not 0 <= self.seed < 2**63
        ):
            raise ValueError("Seed must be a nonnegative 63-bit integer")


class Sampler:
    def __init__(self, config: Sampling, device):
        self.config = config
        self.generator = torch.Generator(device=device)
        if config.seed is None:
            self.generator.seed()
        else:
            self.generator.manual_seed(config.seed)

    def __call__(self, logits):
        if logits.ndim != 1 or not logits.numel() or not torch.isfinite(logits).all():
            raise ValueError("Expected a finite vector of logits")
        t = self.config.temperature
        if t == 0:
            return logits.argmax().item()
        scores = logits.float()
        probabilities = ((scores - scores.max()) / max(t, 1e-38)).softmax(-1)
        if self.config.top_p == 1:
            return torch.multinomial(probabilities, 1, generator=self.generator).item()
        weights, ids = probabilities.sort(descending=True)
        # Keep the token that first reaches the requested probability mass.
        weights[1:].masked_fill_(weights.cumsum(0)[:-1] >= self.config.top_p, 0)
        index = torch.multinomial(weights, 1, generator=self.generator)
        return ids[index].item()
