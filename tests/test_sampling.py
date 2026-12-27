import pytest
import torch

from engine.sampling import Sampler, Sampling


@pytest.mark.parametrize(
    "params",
    [
        {"temperature": -1},
        {"temperature": float("inf")},
        {"top_p": 0},
        {"top_p": 1.2},
        {"seed": -1},
        {"seed": 1.2},
    ],
)
def test_invalid(params):
    with pytest.raises(ValueError):
        Sampling(**params)


def test_greedy_and_nucleus():
    logits = torch.tensor([0.25, 0.5, 0.25]).log()
    assert Sampler(Sampling(), "cpu")(logits) == 1
    one = Sampler(Sampling(1, 0.5, 42), "cpu")
    assert {one(logits) for _ in range(30)} == {1}
    two = Sampler(Sampling(1, 0.6, 42), "cpu")
    assert len({two(logits) for _ in range(50)}) == 2
    with pytest.raises(ValueError):
        one(torch.tensor([float("nan")]))


def test_interleaving():
    logits = torch.arange(10, dtype=torch.float32)
    a, b = [Sampler(Sampling(3, 0.98, 321), "cpu") for _ in range(2)]
    noise = Sampler(Sampling(3, 0.98, 55), "cpu")
    expected = [a(logits) for _ in range(32)]
    actual = []
    for _ in range(32):
        noise(logits)
        actual.append(b(logits))
    assert actual == expected
    assert len(set(actual)) > 1
