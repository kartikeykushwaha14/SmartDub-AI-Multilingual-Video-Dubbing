# backend/ — the server (Python / FastAPI)

You normally don't need to open this folder. `start.sh` runs `main.py`.

| Folder / file | What it is |
|---|---|
| `main.py` | Starts the server and serves `../web` |
| `api/routers/` | The web addresses (endpoints). The dubbing ones are `dub_core.py` (upload, transcribe), `dub_translate.py`, `dub_generate.py` (voices, timing), `dub_export.py` (FFmpeg) |
| `services/` | The real work: speech recognition, translation engines, timing planner, mixing |
| `engines/` | Optional alternative voice engines (most need extra software) |
| `core/` | Settings, database, paths, security |
| `migrations/`, `alembic.ini` | Database setup (runs automatically) |
| `schemas/` | Request shapes |
| `worker/` | Optional "remote GPU worker" feature (off by default) |
| `config/`, `assets/` | Model catalogue and one sample voice |
