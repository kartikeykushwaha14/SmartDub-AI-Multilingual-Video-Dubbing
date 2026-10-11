#!/usr/bin/env bash
# Start the server. It serves both the API and the web UI (default http://127.0.0.1:3900).
set -euo pipefail
cd "$(dirname "$0")"
[ -f web/index.html ] || { echo "web/index.html is missing"; exit 1; }
PY="$(pwd)/.venv/bin/python"; [ -x "$PY" ] || PY="$(command -v python3)"
cd backend
exec "$PY" main.py "$@"
