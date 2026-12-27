# Mini LLM Inference Server

A PyTorch project for serving Qwen2-0.5B-Instruct on a single GPU. The goal is to stream text to concurrent clients using a custom decoding loop, KV cache and continuous batching.

**[Browse the code on develop](https://github.com/ahilchatterjee-beep/LLM/tree/develop)** · [Setup instructions](https://github.com/ahilchatterjee-beep/LLM/blob/develop/README.md) · [Progress and test results](https://github.com/ahilchatterjee-beep/LLM/blob/develop/PROJECT_PROGRESS.md)

Development is underway. The `main` branch is reserved for approved releases. To try the latest integrated code, clone `develop`.

```bash
git clone --branch develop https://github.com/ahilchatterjee-beep/LLM.git
cd LLM
```
