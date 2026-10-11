#!/usr/bin/env bash
# One-time setup: creates .venv and installs the Python dependencies.
# The web UI (web/) is plain HTML, CSS and JavaScript — nothing to build or install.
#   setup.sh          NVIDIA GPU (Linux/Windows): CUDA PyTorch
#   CPU=1 setup.sh    no GPU / macOS / cannot reach download.pytorch.org
set -euo pipefail
cd "$(dirname "$0")"

command -v uv >/dev/null || { echo "ERROR: install uv first:  curl -LsSf https://astral.sh/uv/install.sh | sh"; exit 1; }
command -v ffmpeg >/dev/null || echo "WARN: ffmpeg not found on PATH (e.g. apt install ffmpeg)"

[ -f .env ] || { cp .env.example .env; echo "created .env from .env.example"; }
if [ "${CPU:-0}" = "1" ]; then uv sync --no-sources; else uv sync; fi
echo "Setup done. Start with:  bash start.sh"
