# Infera personal demo

Use one shared Oracle backend for two independent public UI addresses.
Each browser origin has separate chat storage. Both depend on the same VM.
Public access is anonymous. Never put credentials in the frontend or Space.

## Cost checks before publishing

- Use a personal, noncommercial [Vercel Hobby](https://vercel.com/docs/plans/hobby)
  account and a public [Hugging Face Static Space](https://huggingface.co/docs/hub/spaces-sdks-static).
  Decline upgrades, paid hardware and trial subscriptions.
- Confirm the [Oracle tenancy](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
  is still free, with enough unused Always Free A1 and boot storage quota in
  the home region. Use up to two OCPUs and 12 GB on one Ubuntu ARM instance,
  a free eligible boot volume and free networking only. Stop on any nonzero
  estimate, unavailable free capacity, or requirement to purchase a domain.
  Trial credits do not count. Idle machines can be reclaimed.

## API

1. Use Python 3.12 and a dedicated unprivileged user. Install the pinned
   CPU packages from requirements.txt in a virtual environment and run
   `python -m pip check` and `python -m engine.loading` before enabling offline
   mode. Check ARM wheel availability and performance on the actual host.
2. Start one worker with
   `HF_HUB_OFFLINE=1 OMP_NUM_THREADS=2 LLM_DEVICE=cpu python -m uvicorn server.app:app --host 127.0.0.1 --port 8000`.
   Keep the model port private. Use FP32 unless ARM testing supports a change.
3. Use an existing or no-cost HTTPS hostname and certificate. Replace all
   hostnames and certificate paths in `infera.conf.example`. Use the exact
   Vercel production origin and the Space's actual iframe origin ending in
   `.hf.space`. Use Nginx directly at the edge. Run `nginx -t` before enabling.
   Only allow public HTTPS and necessary certificate validation traffic.
   Restrict administrative access separately.
4. The template limits requests and concurrent generation, blocks unlisted
   paths and disables buffering for streaming. Origin checks are a browser
   control, not authentication. The public body cap is 256 KiB. If needed,
   shorten large conversations. Test preflight, streaming, rate limits and
   blocked routes before sharing links.

## Frontends

From `frontend/`, run `npm ci`. Set `VITE_PUBLIC_API_ORIGIN` to the actual
HTTPS origin without a trailing slash or path. Run `npm run build:public`.
This creates `dist-public/` separately from the local app.

- For Vercel use root `frontend`, the same environment variable, build
  command `npm run build:public` and output directory `dist-public`.
- Publish only the contents of `dist-public/` to a Static Space. Include its
  generated README at the root. Keep the Hugging Face SDK set to static.
- Verify both sites show Connected, run a fresh non-demo prompt, verify a
  streamed response and a follow-up, and confirm both provider dashboards
  show no billable resources. Do not claim a live deployment from replay.
