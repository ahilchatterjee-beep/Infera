"""Run over loopback in an offline container using the runtime dependencies."""

import json
import threading
import time
from urllib.request import Request, urlopen

import torch
import uvicorn
from transformers import Qwen2Config, Qwen2ForCausalLM

from engine.inference import Engine
from engine.model import Qwen2
from server.app import create_app


class Tokenizer:
    def apply_chat_template(self, *args, **kwargs):
        return torch.tensor([[1, 2]])

    def decode(self, ids, **kwargs):
        return "x" * len(ids)


def factory():
    cfg = Qwen2Config(
        vocab_size=32,
        hidden_size=16,
        intermediate_size=32,
        num_hidden_layers=1,
        num_attention_heads=2,
        num_key_value_heads=1,
        eos_token_id=None,
    )
    return Engine(Qwen2.from_reference(Qwen2ForCausalLM(cfg).eval()), Tokenizer())


def main():
    server = uvicorn.Server(
        uvicorn.Config(create_app(factory), host="127.0.0.1", port=18766)
    )
    worker = threading.Thread(target=server.run, daemon=True)
    worker.start()
    url = "http://127.0.0.1:18766"
    try:
        for _ in range(200):
            if server.started:
                break
            time.sleep(0.1)
        with urlopen(url + "/health", timeout=5) as r:
            assert json.load(r)["status"] == "ok"
        request = Request(
            url + "/generate",
            data=b'{"prompt":"hi","max_new_tokens":2}',
            headers={"Content-Type": "application/json"},
        )
        with urlopen(request, timeout=15) as r:
            body = r.read()
            assert body.count(b"event: token") == 2 and b"event: done" in body
    finally:
        server.should_exit = True
        worker.join(10)
    assert not worker.is_alive()


if __name__ == "__main__":
    main()
