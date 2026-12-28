"""Produce three uploadable files without copying local settings or weights."""

from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MODULES = "__init__ batching cache chat config decoding loading model sampling".split()


def build(target):
    target.mkdir(exist_ok=True, parents=True)
    for name in ("app.py", "requirements.txt"):
        copyfile(HERE / name, target / name)
    with ZipFile(target / "engine.zip", "w") as archive:
        for module in MODULES:
            path = f"engine/{module}.py"
            archive.writestr(path, (ROOT / path).read_text(encoding="utf-8"))


if __name__ == "__main__":
    build(ROOT / ".cache" / "infera-space")
