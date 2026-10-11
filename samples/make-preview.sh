#!/usr/bin/env bash
# Make a short silent preview GIF from the dubbed sample, for the README.
#   bash samples/make-preview.sh                       (uses samples/en-to-hi/dubbed-hi.mp4)
#   bash samples/make-preview.sh path/to/video.mp4 out.gif [start_seconds] [length_seconds]
# Needs ffmpeg. GIFs have no sound — the README links to the full video.
set -euo pipefail
cd "$(dirname "$0")"
IN="${1:-en-to-hi/dubbed-hi.mp4}"; OUT="${2:-en-to-hi/preview.gif}"; START="${3:-0}"; LEN="${4:-6}"
command -v ffmpeg >/dev/null || { echo "ERROR: ffmpeg not found"; exit 1; }
[ -f "$IN" ] || { echo "ERROR: $IN not found — put your dubbed video there first"; exit 1; }
ffmpeg -y -loglevel error -ss "$START" -t "$LEN" -i "$IN" \
  -vf "fps=10,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer" "$OUT"
echo "wrote $OUT ($(du -h "$OUT" | cut -f1))"
