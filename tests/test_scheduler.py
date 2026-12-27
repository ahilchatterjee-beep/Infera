from concurrent.futures import ThreadPoolExecutor
from queue import Full

import pytest

from engine.scheduler import Scheduler


def test_continuous():
    scheduler = Scheduler(2, 2)
    scheduler.submit(1, "a")
    first = scheduler.batch()
    scheduler.submit(2, "b")
    scheduler.submit(3, "c")
    with pytest.raises(Full):
        scheduler.submit(4, "d")
    assert first == ((1, "a"),)
    assert scheduler.batch() == ((1, "a"), (2, "b"))
    assert scheduler.counts() == (1, 2)
    assert scheduler.finish(2) == "b"
    scheduler.submit(4, "d")
    assert scheduler.batch() == ((1, "a"), (3, "c"))
    for key in (1, 3):
        scheduler.finish(key)
    assert scheduler.batch() == ((4, "d"),)
    scheduler.finish(4)
    assert scheduler.batch() == ()


def test_atomic_admission():
    scheduler = Scheduler(8, 4)

    def submit(key):
        try:
            scheduler.submit(key, key)
        except Full:
            return False
        return True

    with ThreadPoolExecutor(8) as pool:
        assert sum(pool.map(submit, range(50))) == 8
    assert len(scheduler.batch()) == 4
    assert scheduler.counts() == (4, 4)


def test_invalid_and_duplicate():
    with pytest.raises(ValueError):
        Scheduler(0, 1)
    scheduler = Scheduler(2, 1)
    scheduler.submit("id", 1)
    for _ in range(2):
        with pytest.raises(ValueError):
            scheduler.submit("id", 2)
        scheduler.batch()
