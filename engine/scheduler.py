"""Thread-safe admission. A single consumer advances the active batch."""

from collections import OrderedDict
from queue import Full
from threading import Condition


class Scheduler:
    def __init__(self, capacity: int, batch_size: int):
        if min(capacity, batch_size) < 1:
            raise ValueError("Queue and batch sizes must be positive")
        self.capacity = capacity
        self.batch_size = batch_size
        self._waiting = OrderedDict()
        self._active = {}
        self._ready = Condition()

    def submit(self, key, request):
        with self._ready:
            if key in self._waiting or key in self._active:
                raise ValueError("Duplicate request")
            if len(self._waiting) >= self.capacity:
                raise Full("Request queue is full")
            self._waiting[key] = request
            self._ready.notify()

    def batch(self, timeout=0):
        """Snapshot the next iteration. New submissions wait for the next call."""
        with self._ready:
            if timeout and not (self._active or self._waiting):
                self._ready.wait_for(lambda: self._active or self._waiting, timeout)
            while self._waiting and len(self._active) < self.batch_size:
                key, request = self._waiting.popitem(last=False)
                self._active[key] = request
            return tuple(self._active.items())

    def finish(self, key):
        with self._ready:
            return self._active.pop(key)

    def remove_waiting(self, key):
        with self._ready:
            return self._waiting.pop(key, None)

    def counts(self):
        with self._ready:
            return len(self._waiting), len(self._active)
