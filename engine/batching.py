"""Pack independent sequences for one model call, retaining only real KV rows."""

import torch
from torch.nn.utils.rnn import pad_sequence


class Batch:
    def __init__(self, rows, caches, device, context):
        if not rows or len(rows) != len(caches) or len(set(caches)) != len(rows):
            raise ValueError("Provide a distinct cache per row")
        if any(row.ndim != 1 or not row.numel() for row in rows):
            raise ValueError("Each input must be a nonempty vector")
        self.caches = caches
        self.sizes = [row.numel() for row in rows]
        starts = [cache.length for cache in caches]
        self.width = max(a + b for a, b in zip(starts, self.sizes, strict=True))
        if self.width > context:
            raise ValueError("Context window exceeded")
        self.ids = pad_sequence(rows, batch_first=True).to(device)
        self.last = torch.tensor(self.sizes, device=device) - 1
        steps = torch.arange(self.ids.size(1), device=device)
        self.positions = torch.tensor(starts, device=device)[:, None] + steps
        keys = torch.arange(self.width, device=device)
        valid = steps <= self.last[:, None]
        self.mask = ((keys <= self.positions[:, :, None]) & valid[:, :, None])[:, None]

    def append(self, index, key, value):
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
        return tuple(
            pad_sequence(
                [t.squeeze(0).transpose(0, 1) for t in tensors], batch_first=True
            ).transpose(1, 2)
            for tensors in zip(*packed, strict=True)
        )


@torch.inference_mode()
def next_logits(model, rows, caches):
    batch = Batch(rows, caches, model.device, model.config.max_position_embeddings)
    return model(batch.ids, use_cache=True, cache=batch).logits
