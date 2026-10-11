"""Export-stage integration test for the real /dub/download FFmpeg path.

WHAT THIS IS: a real video goes through the real /dub/upload prep pipeline
(FFmpeg extraction, thumbnail), then the real /dub/download route muxes a
dubbed audio track into it with FFmpeg and we verify the output with ffprobe.

WHAT THIS IS NOT: a model-backed dub. Transcription, translation and TTS are
not run here (they need models from huggingface.co / argos-net.com). The
"dubbed track" is Spanish speech synthesised by espeak-ng, placed into the job
the way /dub/generate would record it. This test therefore proves the
mux/mix/export code works; it does not prove dub quality or the model stages.
"""
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

FIX = Path(__file__).parent / "fixtures"


def _ffprobe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=index,codec_type,codec_name:stream_tags=language,title:format=duration",
         "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def _ffprobe_field(path, stream, field):
    return json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", stream, "-show_entries", f"stream={field}",
         "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout)["streams"][0][field]


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    os.environ["OMNIVOICE_DATA_DIR"] = str(tmp_path_factory.mktemp("dub-data"))
    import sys
    root = Path(__file__).resolve().parents[1]
    sys.path[:0] = [str(root / "backend"), str(root)]
    from fastapi.testclient import TestClient
    import main
    with TestClient(main.app) as c:
        yield c


def test_upload_prep_then_export(client):
    assert shutil.which("ffmpeg") and shutil.which("ffprobe")

    # 1. real upload + prep (FFmpeg audio extraction, thumbnail)
    # The API answers 503 "still starting" until deferred startup (migrations,
    # settings restore) has finished; wait for it instead of racing it.
    deadline = time.time() + 120
    while True:
        with open(FIX / "narrated_en.mp4", "rb") as fh:
            r = client.post("/dub/upload", files={"video": ("narrated_en.mp4", fh, "video/mp4")})
        if r.status_code != 503 or time.time() > deadline:
            break
        time.sleep(1)
    assert r.status_code == 202, r.text
    job_id, task_id = r.json()["job_id"], r.json()["task_id"]

    events = []
    with client.stream("GET", f"/tasks/stream/{task_id}") as s:
        for line in s.iter_lines():
            if line.startswith("data:"):
                events.append(json.loads(line[5:]))
                if events[-1].get("type") in ("ready", "error"):
                    break
    assert events[-1]["type"] == "ready", events[-3:]

    from services import dub_pipeline
    from core.config import DUB_DIR
    job = dub_pipeline.get_job(job_id)
    job_dir = Path(DUB_DIR) / job_id
    for name in ("original.mp4", "audio.wav", "thumb.jpg"):
        assert (job_dir / name).is_file(), name
    assert client.get(f"/dub/thumb/{job_id}").status_code == 200

    # 2. record a dubbed track the way /dub/generate does (substitute audio!)
    track = job_dir / "dubbed_es.wav"
    shutil.copy(FIX / "substitute_dub_es.wav", track)
    dur = float(_ffprobe(track)["format"]["duration"])
    job.setdefault("dubbed_tracks", {})["es"] = {
        "path": str(track), "language": "Spanish", "language_code": "es",
        "duration": round(dur, 4), "timing_strategy": "fit",
        "source_segments": [{"start": 0.0, "end": dur}],
    }

    # 3. real export: FFmpeg mux of video + original + dubbed tracks
    r = client.get(f"/dub/download/{job_id}", params={"preserve_bg": "false"})
    assert r.status_code == 200, r.text[:400]
    out = job_dir / "final.mp4"
    out.write_bytes(r.content)

    info = _ffprobe(out)
    kinds = [s["codec_type"] for s in info["streams"]]
    assert kinds.count("video") == 1
    # original + the Spanish dub are both muxed as selectable audio tracks
    assert kinds.count("audio") == 2, info["streams"]
    # NOTE (upstream behaviour, unchanged): dub_export writes language=<2-letter
    # code> and a title per track; the MP4 muxer keeps neither (only 3-letter
    # ISO 639-2 codes), so tracks are told apart by order and disposition.
    full = json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
         "stream=duration:stream_disposition=default", "-of", "json", str(out)],
        capture_output=True, text=True, check=True).stdout)["streams"]
    durs = [float(a["duration"]) for a in full]
    defaults = [a["disposition"]["default"] for a in full]
    assert defaults == [0, 1], defaults          # dub is the default track
    src_audio = float(json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=duration",
         "-of", "json", str(FIX / "narrated_en.mp4")], capture_output=True, text=True, check=True
    ).stdout)["streams"][0]["duration"])
    assert abs(durs[0] - src_audio) < 0.3, (durs, src_audio)  # original audio preserved
    assert abs(durs[1] - dur) < 0.3, (durs, dur)  # dub track length preserved
    vid = float(_ffprobe_field(out, "v", "duration"))
    src_vid = float(_ffprobe_field(FIX / "narrated_en.mp4", "v", "duration"))
    assert abs(vid - src_vid) < 0.5, (vid, src_vid)  # video not truncated
    print("EXPORT STREAMS:", json.dumps(info["streams"]), "duration", info["format"]["duration"])
