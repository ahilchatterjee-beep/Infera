"""Process configuration shared by command-line and service entry points."""

import logging
import os
from dataclasses import dataclass

PREFILL_CHUNK = 256
MAX_INPUT_TOKENS = 8192
DEFAULT_OUTPUT_TOKENS = 1024
MAX_OUTPUT_TOKENS = 4096
MAX_MESSAGE_CHARS = 32768
MAX_HISTORY_TURNS = 128


@dataclass(frozen=True)
class Settings:
    device: str = "auto"
    log_level: str = "INFO"
    cpu_dtype: str = "float32"

    def __post_init__(self):
        if self.device not in {"auto", "cpu", "cuda"}:
            raise ValueError("LLM_DEVICE must be auto, cpu or cuda")
        if self.log_level not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
            raise ValueError("Invalid LLM_LOG_LEVEL")
        if self.cpu_dtype not in {"float32", "bfloat16"}:
            raise ValueError("LLM_CPU_DTYPE must be float32 or bfloat16")

    @classmethod
    def from_env(cls):
        return cls(
            device=os.getenv("LLM_DEVICE", "auto").lower(),
            log_level=os.getenv("LLM_LOG_LEVEL", "INFO").upper(),
            cpu_dtype=os.getenv("LLM_CPU_DTYPE", "float32").lower(),
        )

    def configure_logging(self):
        logging.basicConfig(
            level=self.log_level,
            format="%(asctime)s %(levelname)s %(name)s %(message)s",
        )
