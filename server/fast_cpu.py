"""Launch the measured Ryzen CPU profile without changing global settings."""

import argparse
import os


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--threads", type=int, default=8)
    args = parser.parse_args()
    if args.threads < 1:
        parser.error("--threads must be positive")
    # Set OpenMP configuration before the application imports PyTorch.
    os.environ.update(
        LLM_DEVICE="cpu",
        LLM_CPU_DTYPE="bfloat16",
        OMP_NUM_THREADS=str(args.threads),
    )
    import uvicorn

    uvicorn.run("server.app:app", host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
