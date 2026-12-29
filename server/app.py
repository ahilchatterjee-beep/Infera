"""Run with python -m uvicorn server.app:app."""

import asyncio
import json
from contextlib import asynccontextmanager
from pathlib import Path
from queue import Empty, Full

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from engine.config import (
    DEFAULT_OUTPUT_TOKENS,
    MAX_HISTORY_TURNS,
    MAX_MESSAGE_CHARS,
    MAX_OUTPUT_TOKENS,
    Settings,
)
from engine.inference import Engine, PromptTooLong
from engine.sampling import Sampling
from server.retrieval import router as retrieval_router


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    user: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)
    assistant: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)


class Generate(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)
    prompt: str = Field(min_length=1)
    history: list[Turn] = Field(default_factory=list, max_length=MAX_HISTORY_TURNS)
    max_new_tokens: int = Field(
        default=DEFAULT_OUTPUT_TOKENS, ge=1, le=MAX_OUTPUT_TOKENS
    )
    temperature: float = Field(default=0, ge=0)
    top_p: float = Field(default=1, gt=0, le=1)
    seed: int | None = Field(default=None, ge=0, lt=2**63)


def event(name, **payload):
    return f"event: {name}\ndata: {json.dumps(payload)}\n\n"


async def stream(engine, req):
    pending = []
    try:
        while True:
            try:
                item = await asyncio.to_thread(req.output.get, True, 0.1)
            except Empty:
                continue
            if isinstance(item, Exception):
                raise item
            if item is None:
                tail = engine.tokenizer.decode(
                    pending, clean_up_tokenization_spaces=False
                )
                yield event("done", text=tail, finish_reason=req.finish_reason)
                return
            pending.append(item)
            text = engine.tokenizer.decode(pending, clean_up_tokenization_spaces=False)
            if text.endswith("\ufffd"):
                text = ""
            else:
                pending.clear()
            yield event("token", token_id=item, text=text)
    except Exception:
        yield event("error", message="Generation failed")


class GenerationResponse(StreamingResponse):
    def __init__(self, engine, req, **kwargs):
        self.engine = engine
        self.req = req
        super().__init__(stream(engine, req), **kwargs)

    async def __call__(self, scope, receive, send):
        try:
            await super().__call__(scope, receive, send)
        finally:
            self.engine.cancel(self.req)


UI_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"


def create_app(factory=None, *, ui_dist=UI_DIST):
    @asynccontextmanager
    async def lifespan(app):
        settings = Settings.from_env()
        settings.configure_logging()
        engine = factory() if factory else Engine.load(settings)
        app.state.engine = engine
        try:
            yield
        finally:
            await asyncio.to_thread(engine.close)

    api = FastAPI(lifespan=lifespan)
    api.include_router(retrieval_router)

    @api.get("/api/health", include_in_schema=False)
    @api.get("/health")
    async def health():
        engine = api.state.engine
        if engine.closed or not engine.worker.is_alive():
            raise HTTPException(503, "Inference worker unavailable")
        return {"status": "ok"}

    @api.get("/api/metrics", include_in_schema=False)
    @api.get("/metrics")
    async def metrics():
        engine = api.state.engine
        queued, active = engine.scheduler.counts()
        return dict(
            engine.metrics.snapshot(),
            queue_length=queued,
            active_requests=active,
            device=engine.model.device.type,
            precision=str(engine.model.lm_head.weight.dtype).removeprefix("torch."),
        )

    @api.post("/api/generate", include_in_schema=False)
    @api.post("/generate", response_class=StreamingResponse)
    async def generate(body: Generate):
        engine = api.state.engine
        try:
            req = await asyncio.to_thread(
                engine.submit,
                body.prompt,
                body.max_new_tokens,
                Sampling(body.temperature, body.top_p, body.seed),
                history=[(turn.user, turn.assistant) for turn in body.history],
            )
        except PromptTooLong as exc:
            raise HTTPException(413, str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        except Full as exc:
            raise HTTPException(429, "Request queue full") from exc
        return GenerationResponse(
            engine,
            req,
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    index = ui_dist / "index.html"
    assets = ui_dist / "assets"
    if index.is_file() and assets.is_dir():
        api.mount("/assets", StaticFiles(directory=assets), name="infera-assets")

        @api.get("/", include_in_schema=False)
        async def frontend():
            return FileResponse(index, headers={"Cache-Control": "no-cache"})

    return api


app = create_app()
