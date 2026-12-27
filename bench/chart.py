"""Plot the median row of each concurrency level."""

import argparse

import matplotlib.pyplot as plt
import pandas as pd


def chart(path, output, label):
    data = pd.read_csv(path)
    med = data[data.run == "median"]
    fig, axes = plt.subplots(1, 3, figsize=(10, 3.6), layout="constrained")
    for ax, (key, name) in zip(
        axes,
        [
            ("tokens_s", "Tokens per second"),
            ("ttft_s", "Mean first token (s)"),
            ("p95_s", "p95 latency (s)"),
        ],
        strict=True,
    ):
        bars = ax.bar(med.users.astype(str), med[key], color="#177267", width=0.64)
        ax.bar_label(bars, fmt="%.2f", padding=3)
        ax.set_ylim(0, med[key].max() * 1.25)
        ax.set_xlabel("Concurrent clients")
        ax.set_title(name, loc="left", fontsize=11)
        ax.spines[["top", "right"]].set_visible(False)
    fig.suptitle(label, fontsize=14)
    fig.savefig(output, dpi=160)
    plt.close(fig)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("csv")
    parser.add_argument("output")
    parser.add_argument("label")
    args = parser.parse_args()
    chart(args.csv, args.output, args.label)
