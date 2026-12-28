# Infera on ZeroGPU

The [public Space](https://huggingface.co/spaces/Ahilgotlost/Infera) uses
Gradio 6.34.0, Python 3.12 and free ZeroGPU. Keep those settings in its
existing README and hardware panel. No billing setup or token is needed
for the public Qwen2 checkpoint.

From the repository root run `python deploy/zerogpu/package_space.py`.
Upload only `app.py`, `requirements.txt` and `engine.zip` from
`.cache/infera-space/` together at the Space root. Python imports the
allowlisted engine sources directly from the ZIP. Rebuild it after any
engine changes. Keep Space dependencies separate from local requirements.

The custom model loads once at module scope. Each chat turn requests up
to 60 seconds of GPU time and streams up to 1,024 generated tokens. Recent
whole turns fit within the 8192-token input budget. Gradio queues up to
eight waiting requests. Visitors have [daily quotas](https://huggingface.co/docs/hub/en/spaces-zerogpu).
This demo uses Gradio chat and its /chat API. The local web client and
FastAPI endpoints are separate.

After the build reaches Running, send "My name is Mira", then "What is
my name?" in the same chat. Check streamed text and start a fresh chat
to verify isolation. For rollback, revert the upload commit in the Space
or re-upload a previously validated bundle.

## Custom frontend

The Gradio `generate` endpoint takes one JSON string with prompt, history
(user/assistant pairs), max_new_tokens (1–1024), temperature, top_p and
optional seed. POST it as the sole element of `data` to
`/gradio_api/call/generate`, then read SSE from the same URL plus
`/{event_id}`. Each update contains a JSON string with cumulative
[token ID, text fragment] pairs. Consume only new pairs. The final
snapshot includes finish_reason. No browser credentials are needed.

The web API reserves 11–60 seconds based on output length and input size. The native chat retains 60 seconds. ZeroGPU can require additional quota for anonymous access.
