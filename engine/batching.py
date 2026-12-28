"""Pack independent sequences for one model call, retaining only real KV rows."""

import torch
from torch.nn.utils.rnn import pad_sequence

from engine.cache import KVCache

DECODE_ROWS = 8
KEY_BLOCK = 64


def _validate(rows, caches, context):
    if not rows or len(rows) != len(caches) or len(set(caches)) != len(rows):
        raise ValueError("Provide a distinct cache per row")
    for row, cache in zip(rows, caches, strict=True):
        if row.ndim != 1 or not row.numel():
            raise ValueError("Each input must be a nonempty vector")
        if cache.length + row.numel() > context:
            raise ValueError("Context window exceeded")


class Batch:
    def __init__(self, rows, caches, device, context, *, key_width=None):
        _validate(rows, caches, context)
        self.caches = caches
        self.sizes = [row.numel() for row in rows]
        starts = [cache.length for cache in caches]
        self.width = key_width or max(
            a + b for a, b in zip(starts, self.sizes, strict=True)
        )
        self.key_width = key_width
        self.ids = pad_sequence(rows, batch_first=True).to(device)
        self.last = torch.tensor(self.sizes, device=device) - 1
        steps = torch.arange(self.ids.size(1), device=device)
        self.positions = torch.tensor(starts, device=device)[:, None] + steps
        keys = torch.arange(self.width, device=device)
        valid = steps <= self.last[:, None]
        self.mask = ((keys <= self.positions[:, :, None]) & valid[:, :, None])[:, None]

    def append(self, index, key, value):
        # A single CPU request already owns the whole row. No peer storage
        # to detach and no padding to reconstruct after appending the cache.
        if len(self.caches) == 1 and key.device.type == "cpu" and not self.key_width:
            return self.caches[0].append(index, key, value)
        packed = []
        for row, (cache, size) in enumerate(zip(self.caches, self.sizes, strict=True)):
            # Copy slices so one long-lived request cannot retain its peers' storage.
            packed.append(
                cache.append(
                    index,
                    key[row : row + 1, :, :size].clone(),
                    value[row : row + 1, :, :size].clone(),
                )
            )
        if self.key_width:
            # A discarded row sets the padded length without growing real caches.
            packed.append(
                tuple(
                    t.new_zeros(1, t.size(1), self.width, t.size(3)) for t in packed[0]
                )
            )
        return tuple(
            pad_sequence(
                [t.squeeze(0).transpose(0, 1) for t in tensors], batch_first=True
            ).transpose(1, 2)[: len(self.sizes)]
            for tensors in zip(*packed, strict=True)
        )


def _forward(model, rows, caches, key_width=None):
    batch = Batch(
        rows,
        caches,
        model.device,
        model.config.max_position_embeddings,
        key_width=key_width,
    )
    return model(batch.ids, use_cache=True, cache=batch).logits


def _stable_logits(model, rows, caches):
    """Keep each decode step's matrix dimensions independent of its peers."""
    _validate(rows, caches, model.config.max_position_embeddings)
    result = [None] * len(rows)
    groups = {}
    for i, (row, cache) in enumerate(zip(rows, caches, strict=True)):
        if row.numel() > 1:
            result[i] = _forward(model, [row], [cache])[0]
        else:
            width = (cache.length // KEY_BLOCK + 1) * KEY_BLOCK
            groups.setdefault(width, []).append(i)
    for width, indices in groups.items():
        for start in range(0, len(indices), DECODE_ROWS):
            group = indices[start : start + DECODE_ROWS]
            missing = DECODE_ROWS - len(group)
            inputs = [rows[i] for i in group] + [rows[group[0]]] * missing
            states = [caches[i] for i in group] + [KVCache() for _ in range(missing)]
            scores = _forward(model, inputs, states, width)
            for i, score in zip(group, scores[: len(group)], strict=True):
                result[i] = score
    return torch.stack(result)


@torch.inference_mode()
def next_logits(model, rows, caches):
    if model.device.type == "cuda":
        return _stable_logits(model, rows, caches)
    return _forward(model, rows, caches)
