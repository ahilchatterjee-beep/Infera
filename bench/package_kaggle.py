"""Create a private notebook from committed sources without credentials."""

import json
import subprocess
from pathlib import Path


def git(*args):
    return subprocess.check_output(["git", *args], encoding="utf8")


def package(destination):
    notebook = json.loads(Path("demo/kaggle.ipynb").read_text(encoding="utf8"))
    files = git(
        "ls-files",
        "engine/*.py",
        "server/*.py",
        "bench/*.py",
        "requirements.txt",
        "requirements-dev.txt",
    ).splitlines()
    sources = {name: git("show", f"HEAD:{name}") for name in files}
    revision = git("rev-parse", "HEAD").strip()
    cell = notebook["cells"][1]
    code = (
        "from pathlib import Path\n"
        "import os\n"
        "root = Path('/kaggle/working/LLM')\n"
        "root.mkdir(exist_ok=True)\n"
        f"files = {sources!r}\n"
        "for name, data in files.items():\n"
        "    p = root / name\n"
        "    p.parent.mkdir(exist_ok=True, parents=True)\n"
        "    p.write_text(data, encoding='utf8')\n"
        "os.chdir(root)\n"
        f"print('Source {revision}')\n"
    )
    cell["source"] = code.splitlines(keepends=True)
    with destination.open("x", encoding="utf8") as file:
        json.dump(notebook, file)


if __name__ == "__main__":
    package(Path("qwen-private.ipynb"))
