"""One model worker advances all requests, one token per iteration."""

import logging
from dataclasses import dataclass, field
from queue import Queue
from threading import Event, Lock, Thread
from time import monotonic
from uuid import uuid4

from engine.batching import next_logits
from engine.cache import KVCache
from engine.decoding import encode_recent, stop_ids
from engine.loading import load_reference
from engine.metrics import Metrics
from engine.model import Qwen2
from engine.sampling import Sampler, Sampling
from engine.scheduler import Scheduler


class PromptTooLong(ValueError):
    pass


@dataclass
class Request:
    row: object
    limit: int
    sampler: Sampler
    key: str = field(default_factory=lambda: uuid4().hex)
    cache: KVCache = field(default_factory=KVCache)
    output: Queue = field(default_factory=Queue)
    generated: int = 0
    finish_reason: str | None = None
    cancelled: Event = field(default_factory=Event)
    started: float = field(default_factory=monotonic)

    def tokens(self):
        while (item := self.output.get()) is not None:
            if isinstance(item, Exception):
                raise item
            yield item


class Engine:
    def __init__(self, model, tokenizer, capacity=64, batch_size=8):
        self.model = model
        self.tokenizer = tokenizer
        self.stops = stop_ids(model)
        self.scheduler = Scheduler(capacity, batch_size)
        self.metrics = Metrics()
        self.lock = Lock()
        self.closed = False
        self.worker = Thread(target=self._run, name="inference", daemon=True)
        self.worker.start()

    @classmethod
    def load(cls, settings, **kwargs):
        reference, tokenizer = load_reference(settings)
        return cls(Qwen2.from_reference(reference), tokenizer, **kwargs)

    def submit(self, prompt, limit=32, sampling=None, *, history=()):
        if len(prompt) > 16384:
            raise PromptTooLong("Prompt exceeds 16384 characters")
        budget = min(1024, self.model.config.max_position_embeddings - limit)
        ids = encode_recent(self.tokenizer, prompt, history, budget)
        if len(ids) > 1024:
            raise PromptTooLong("Chat input exceeds 1024 tokens")
        if (
            not 1 <= limit <= 512
            or len(ids) + limit > self.model.config.max_position_embeddings
        ):
            raise ValueError("Invalid generation length for context window")
        req = Request(ids, limit, Sampler(sampling or Sampling(), self.model.device))
        with self.lock:
            if self.closed:
                raise RuntimeError("Engine closed")
            self.scheduler.submit(req.key, req)
        return req

    def cancel(self, req):
        req.cancelled.set()
        if self.scheduler.remove_waiting(req.key) is not None:
            self.metrics.finish("cancelled")
            req.output.put(None)

    def close(self):
        with self.lock:
            self.closed = True
        self.worker.join()

    def _finish(self, req, error=None):
        self.scheduler.finish(req.key)
        req.cache.clear()
        if error:
            self.metrics.finish("failed")
        else:
            self.metrics.finish("cancelled" if req.cancelled.is_set() else "completed")
        req.output.put(error)

    def _step(self, batch):
        try:
            scores = next_logits(
                self.model, [r.row for r in batch], [r.cache for r in batch]
            )
        except Exception:
            logging.exception("Batch inference failed")
            for req in batch:
                self._finish(req, RuntimeError("Batch inference failed"))
            return
        for req, logits in zip(batch, scores, strict=True):
            if req.cancelled.is_set():
                self._finish(req)
                continue
            try:
                token = req.sampler(logits)
                req.generated += 1
                if token not in self.stops:
                    self.metrics.token(req)
                    req.output.put(token)
                if token in self.stops or req.generated >= req.limit:
                    req.finish_reason = "stop" if token in self.stops else "length"
                    self._finish(req)
                else:
                    req.row = req.row.new_tensor([token])
            except Exception:
                logging.exception("Sampling failed")
                self._finish(req, RuntimeError("Sampling failed"))

    def _iteration(self):
        # Keep all request references in this frame, including the loop variable.
        batch = []
        for _, req in self.scheduler.batch(timeout=0.05):
            if req.cancelled.is_set():
                self._finish(req)
            else:
                batch.append(req)
        if batch:
            self._step(batch)

    def _run(self):
        while True:
            self._iteration()
            if self.closed and self.scheduler.counts() == (0, 0):
                return
