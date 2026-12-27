"""Bounded process statistics, independent of request lifetime."""

from collections import Counter
from threading import Lock
from time import monotonic


class Metrics:
    def __init__(self):
        self.started = monotonic()
        self.lock = Lock()
        self.totals = Counter(completed=0, failed=0, cancelled=0, generated_tokens=0)
        self.first_seconds = 0.0
        self.first_count = 0

    def token(self, request):
        with self.lock:
            self.totals["generated_tokens"] += 1
            if request.generated == 1:
                self.first_seconds += monotonic() - request.started
                self.first_count += 1

    def finish(self, outcome):
        with self.lock:
            self.totals[outcome] += 1

    def snapshot(self):
        with self.lock:
            elapsed = max(monotonic() - self.started, 1e-9)
            return dict(
                self.totals,
                tokens_per_second=self.totals["generated_tokens"] / elapsed,
                mean_ttft_seconds=self.first_seconds / self.first_count
                if self.first_count
                else None,
            )
