"""One dynamic cache per request. Tensors use [batch, KV heads, time, dim]."""

import torch


class KVCache:
    def __init__(self):
        self.layers = {}

    @property
    def length(self):
        return self.layers[0][0].size(2) if self.layers else 0

    def append(self, index, key, value):
        if key.shape != value.shape or key.ndim != 4 or key.size(0) != 1:
            raise ValueError("Expected one request with matching keys and values")
        if index in self.layers:
            old_k, old_v = self.layers[index]
            key = torch.cat([old_k, key], dim=2)
            value = torch.cat([old_v, value], dim=2)
        self.layers[index] = (key, value)
        return key, value

    def clear(self):
        self.layers.clear()
