"""Bridge local FastAPI requests to the same keyless reader used on Vercel."""

import json
import shutil
import subprocess
from pathlib import Path
from threading import BoundedSemaphore
from typing import Literal

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

router = APIRouter()
SCRIPT = Path(__file__).resolve().parents[1] / "frontend/scripts/local-retrieve.mjs"
slots = BoundedSemaphore(2)


class Lookup(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=500)
    mode: Literal["web", "wikipedia"] = "wikipedia"
    readPages: bool = False


def result(status, body):
    return JSONResponse(body, status, headers={"Cache-Control": "private, no-store"})


@router.post("/api/retrieve", include_in_schema=False)
@router.post("/retrieve")
def retrieve(body: Lookup):
    # Sync route runs in FastAPI's worker pool, separate from inference.
    node = shutil.which("node")
    if not node or not SCRIPT.is_file():
        return result(
            503, {"error": "Local search requires Node.js and frontend files."}
        )
    if not slots.acquire(blocking=False):
        return result(503, {"error": "Local search busy. Retry shortly."})
    try:
        process = subprocess.run(
            [node, str(SCRIPT)],
            input=body.model_dump_json().encode(),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=24,
            check=True,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        data = json.loads(process.stdout)
        return result(data["status"], data["body"])
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        return result(503, {"error": "Local search unavailable. Retry or turn it off."})
    finally:
        slots.release()
