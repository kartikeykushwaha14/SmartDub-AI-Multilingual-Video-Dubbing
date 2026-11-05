<div align="center">

<img src="web/assets/img/favicon.svg" alt="Dubbing Studio logo" width="84" height="84">

# Dubbing Studio

**Dub any video into another language — right in your browser.**<br>
Speech recognition → translation → cloned voice → timing fit → mix → export.

<br>

[![License](https://img.shields.io/badge/license-AGPL--3.0-blue)](#-credits--licence)
[![Python](https://img.shields.io/badge/python-3.11%2B-3776AB)](#-quick-start)
[![FastAPI](https://img.shields.io/badge/server-FastAPI-009688)](#-how-it-works)
[![FFmpeg](https://img.shields.io/badge/media-FFmpeg-007808)](#-models--tech-stack)
[![Frontend](https://img.shields.io/badge/frontend-plain%20HTML%20%2F%20CSS%20%2F%20JS-F7DF1E)](#-project-structure)
[![Node.js](https://img.shields.io/badge/Node.js-not%20required-brightgreen)](#-project-structure)
[![Status](https://img.shields.io/badge/model%20stages-not%20yet%20verified-yellow)](#-results--verification)

[**Quick start**](#-quick-start) ·
[**How it works**](#-how-it-works) ·
[**Using the app**](#-using-the-app) ·
[**Sample**](#-sample-english--hindi) ·
[**API**](#-api-reference) ·
[**Troubleshooting**](#-troubleshooting)

</div>

---

> [!IMPORTANT]
> **Honest status.** This project was assembled and tested on a small CPU-only machine that **could not download AI models**.
> Everything *around* the models is tested (upload, FFmpeg prep, editor, timing options, paste-translation, export, resume, model manager).
> The **model-backed stages — real transcription, translation and voice generation — have not been run end to end.**
> Your server will be the first real run. See [Results & verification](#-results--verification) for exactly what is and isn't proven.

## 📑 Contents

1. [What it is](#-what-it-is)
2. [Features](#-features)
3. [How it works](#-how-it-works) — architecture, the 12-stage pipeline, one dub step by step, data on disk
4. [Languages](#-languages)
5. [Models & tech stack](#-models--tech-stack)
6. [Quick start](#-quick-start) — install, run, first use, remote server
7. [Using the app](#-using-the-app) — each step, timing modes, export formats
8. [Sample: English → Hindi](#-sample-english--hindi)
9. [Configuration](#-configuration)
10. [API reference](#-api-reference)
11. [Project structure](#-project-structure)
12. [Results & verification](#-results--verification)
13. [Troubleshooting](#-troubleshooting)
14. [Security & privacy](#-security--privacy)
15. [Known limitations](#-known-limitations) · [FAQ](#-faq) · [Ideas](#-ideas-not-promises)
16. [Credits & licence](#-credits--licence)

---

## 🎯 What it is

Dubbing Studio takes a video (or audio) in one language and produces a version spoken in another — keeping the
**original speaker's voice**, the **original timing**, and the **background music and effects**. You stay in control:
you can fix the transcript, edit the translation, pick a voice and a timing strategy, and re-create any single line.

| | |
|---|---|
| **Input** | Video or audio file — MP4, MOV, MKV, WEBM, AVI, M4V, MP3, WAV, FLAC, M4A, OGG, AAC — or a link (via yt-dlp). Optional `.srt` subtitles. |
| **Output** | Dubbed **MP4** (original + dubbed audio tracks), **WAV**, **MP3**, **SRT / VTT** (optionally dual-language), burned-in or karaoke subtitles, per-line **WAV ZIP**, voice/background **stems ZIP** |
| **Languages** | 99 spoken languages recognised (default Whisper large-v3); 600+ catalogued for the default voice model; 93 selectable in the UI — see [Languages](#-languages) |
| **Interface** | A guided 5-step website in **plain HTML, CSS and JavaScript** — no framework, no Node.js, no build step |
| **Server** | Python 3.11+ · FastAPI. One process serves the API **and** the website (default `http://localhost:3900`) |
| **Runs** | On your own machine or server. Your files stay there (see [privacy](#-security--privacy)) |
| **Tested on** | Linux, CPU-only. macOS, Windows and GPU/CUDA are **untested** |

<details>
<summary><b>What the screen looks like</b> (text mockup of the editing step)</summary>

```
+------------------------------------------------------------------------------------------+
| [#] Dubbing Studio   interview.mp4    (o) Server (o) Voice (o) Speech->Text  [Models]    |
+--------------------+--------------------------------------------+------------------------+
| [x] 1 Add video    | Step 2 - Check the transcript              | Original video         |
|     Upload         | [waveform: |1|  |2|   |3|  |4| ]           | +----------------+     |
| (2) 2 Check text   | [ ] 1  0.30  Hello and welcome to          | |  > 0:00 / 0:11 |     |
|     Fix the text   |         3.40  this short demo... [>][x]    | +----------------+     |
| ( ) 3 Translate    | [ ] 2  3.90  Today we are testing          | File  interview.mp4    |
| ( ) 4 Voices       |         7.20  a video dubbing pipeline     | Length 0:11.5          |
| ( ) 5 Export       | [Undo][Redo][Clean up] [Back][Next ->]     | Lines  4               |
+------------------------------------------------------------------------------------------+
```

The left list is progress, the centre is the current step, and the right panel shows the original video (it plays
the part you select). Status chips in the top bar show whether the **Voice** and **Speech → Text** models are ready;
click a chip to open the matching tab of the **Models** window.
</details>

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

**Understand**
- Transcribe with Whisper (or 9 other engines)
- Detect and label speakers (pyannote / Sortformer)
- Separate voice from background (Demucs)
- Or skip recognition: import `.srt` / use the video's own captions

**Edit**
- Waveform timeline with every line marked
- Fix text and times · split ✂ · merge · delete
- Bulk-select · undo / redo (100 steps) · ✨ clean-up
- Rename speakers · play any line

**Translate**
- One **or several** target languages at once
- Offline (Argos, NLLB), online (Google, DeepL, …) or LLM
- Quality: **Fast / Autofit / Cinematic**
- Dialects · auto-glossary · your own glossary
- 📋 **Paste a translation** (SRT/VTT, numbered, or plain lines)

</td>
<td width="50%" valign="top">

**Voice**
- **Clone each original speaker** (zero-shot) or use a saved voice
- Delivery-style prompt per speaker · speed · quality steps
- 🔊 **Hear any line** before generating
- ↻ Re-create one line, or only the lines you changed

**Timing**
- Four strategies: **Lip sync · Concise · Smart Fit · Stretch Video**
- Per-line fit badges (`fits`, `audio_slowed`, `video_stretched`, overflow)

**Export & operate**
- MP4 · WAV · MP3 · SRT/VTT · dual & karaoke subtitles · ZIPs
- **Models window** organised by job, with recommendations
- **Resume** an unfinished project after reloading
- Light / dark theme · progress streaming for every long task
- Optional API-key login for non-local access

</td>
</tr>
</table>

---

## 🧠 How it works

### Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser · web/ (plain HTML, CSS, JS)"]
    UI["5-step wizard<br/>waveform editor<br/>Models window"]
  end
  subgraph Server["FastAPI server · backend/"]
    API["API routers<br/>dub_core · dub_translate<br/>dub_generate · dub_export"]
    SVC["Services<br/>ASR · diarisation · translation<br/>TTS · fit planner · mixer"]
    STORE[("SQLite + data/ folder")]
  end
  UI -- "HTTP + server-sent events" --> API
  API --> SVC
  SVC --> STORE
  SVC --> FF["FFmpeg / ffprobe"]
  SVC --> MODELS["Models<br/>(Hugging Face cache)"]
```

The browser never talks to a model directly. Every long task (upload prep, transcription, generation) runs on the
server and **streams progress events** back to the page, so the UI can show a live progress bar and survive a slow machine.

### The pipeline

```mermaid
flowchart TB
  subgraph U["UNDERSTAND the video"]
    direction LR
    A["① Ingest<br/>FFmpeg · yt-dlp"] --> B["② Voice isolation<br/>Demucs"] --> C["③ Speech recognition<br/>Whisper &amp; others"] --> D["④ Speaker detection<br/>pyannote · Sortformer"] --> E["⑤ Voice references<br/>one per speaker"]
  end
  subgraph T["EDIT and TRANSLATE"]
    direction LR
    R{{"⑥ You review<br/>and edit the transcript"}} --> F["⑦ Translation<br/>Argos · NLLB · online · LLM"]
  end
  subgraph V["CREATE the dub"]
    direction LR
    G["⑧ Speech synthesis<br/>OmniVoice · cloned voices"] --> H["⑨ Fit / sync<br/>Lip sync · Concise<br/>Smart Fit · Stretch"] --> I["⑩ Mix<br/>dub + background"] --> K["⑫ Export<br/>MP4 · WAV · MP3<br/>SRT/VTT · ZIP"]
    I -.-> J["⑪ Quality check<br/>(API only)"]
  end
  U ==> T ==> V
  classDef human fill:#eceafd,stroke:#4f46e5,color:#1b2033;
  class R human;
```

| # | Stage | What happens | Code ¹ | Origin |
|---|---|---|---|---|
| ① | **Ingest** | Accept a file or URL. FFmpeg extracts a 16 kHz mono `audio.wav` for recognition plus a high-quality `audio_hq.wav`, makes a thumbnail, and converts the video to a browser-playable MP4. Video jobs also run scene detection. **Identical files are recognised by content hash and reused.** Audio-only inputs skip scene detection, the thumbnail and the final video mux. | `dub_pipeline.py` | upstream |
| ② | **Voice isolation** | Demucs `htdemucs` splits **vocals** from **background**. The background is kept for the final mix. If Demucs is unavailable the pipeline **falls back to the mixed audio** and carries on. | `dub_pipeline.py` · `dub_background.py` | upstream |
| ③ | **Speech recognition** | Transcribes with timestamps. Default **faster-whisper**. Pluggable: WhisperX, PyTorch Whisper, MLX Whisper, NeMo Parakeet, Moonshine, FunASR, sherpa-onnx, any OpenAI-compatible ASR. Can be skipped via `.srt` import or the video's own captions. | `asr_backend.py` · `api/routers/dub_core.py` | upstream |
| ④ | **Speaker detection** | Labels who speaks each line (pyannote 3.1, or Sortformer). Optional — without it every line is "Speaker 1". | `diarization_local.py` | upstream |
| ⑤ | **Voice references** | Per speaker, the longest clean passage of the isolated vocals is cut as a **reference clip**, so a zero-shot voice model can clone *that* person in the new language. | `speaker_clone.py` | upstream |
| ⑥ | **Human review** | Edit text and times, split/merge/delete, rename speakers, undo/redo, hear any line, waveform timeline. | `web/assets/js/steps/transcript.js` · `waveform.js` | **this project** |
| ⑦ | **Translation** | One or several targets. Engines: Argos, NLLB (offline); Google, DeepL, Microsoft, Google Cloud, Amazon, MyMemory (online); LLMs via LiteLLM. Quality tiers, dialects, auto-glossary, user glossary, translator instructions, "shorter lines". Or **paste** your own translation. | `api/routers/dub_translate.py` · `translator.py` · `translation_engines.py` · `speech_rate.py` | upstream engine · **UI: this project** |
| ⑧ | **Speech synthesis** | Generates each line. Default **OmniVoice** (zero-shot cloning). Catalogue also lists CosyVoice, GPT-SoVITS, VoxCPM2, MOSS-TTS-Nano, KittenTTS, sherpa-onnx, MLX-audio. Per-speaker voice, delivery style, speed, quality steps, per-line vs consistent voice matching. | `api/routers/dub_generate.py` · `tts_backend.py` · `omnivoice/` | upstream |
| ⑨ | **Fit / sync** | Reconciles new-speech length with the original time slot — [four strategies](#timing-modes). Each line gets a fit status. | `fit_planner.py` · `dub_generate.py` | upstream |
| ⑩ | **Mix** | Lays per-line audio on the original timeline over the preserved background ("original outside speech, separated bed inside"). | `dub_generate.py` · `dub_background.py` | upstream |
| ⑪ | **Quality check** | Re-recognises the generated audio and flags lines that drift from the script. **API only** (`POST /dub/qc/{job}`) — no button in this UI yet. | `dub_qc.py` | upstream |
| ⑫ | **Export** | FFmpeg muxes MP4 (original + dub tracks, dub as default), WAV, MP3, SRT/VTT, burned-in or karaoke subtitles, per-line ZIP, stems ZIP. | `api/routers/dub_export.py` | upstream engine · **UI: this project** |

<sub>¹ Files are in `backend/services/` unless a folder is shown (`api/routers/`, `web/…`, `omnivoice/`).</sub>

> [!NOTE]
> **"Lip sync" means timing, not mouth animation.** As in the original engine, the mode fits each translated line into
> the time slot of the original so speech starts and ends when the original did. It does **not** re-animate lips — the
> engine's own docs say it does not promise phoneme-level sync.

<details>
<summary><b>One dub, step by step</b> (what the browser and server say to each other)</summary>

```mermaid
sequenceDiagram
  autonumber
  actor U as You
  participant B as Browser (web/)
  participant S as Server (FastAPI)
  participant F as FFmpeg
  participant M as Models

  U->>B: drop video, press "Upload and transcribe"
  B->>S: POST /dub/upload (multipart)
  S-->>B: 202 {job_id, task_id}
  S->>F: extract audio, thumbnail, MP4
  S->>M: Demucs (vocals / background)
  S-->>B: SSE /tasks/stream/{task_id} … "ready"
  B->>S: GET /dub/transcribe-stream/{job}
  S->>M: Whisper, diarisation, voice references
  S-->>B: SSE … "final" (segments, speakers)
  U->>B: fix text, press "Translate"
  B->>S: POST /dub/translate (per language)
  S-->>B: translated lines
  U->>B: pick voices + timing, press "Generate"
  B->>S: POST /dub/generate/{job}
  S->>M: OmniVoice (one line at a time)
  S-->>B: SSE … "done" (tracks, sync scores, fit status)
  U->>B: choose "MP4", press "Download"
  B->>S: GET /dub/download/{job}
  S->>F: mix + mux
  S-->>B: dubbed.mp4
```

If a model is missing, the stage returns a clear error (for example `asr_model_missing`) and the UI offers a
one-click download instead of failing silently.
</details>

### Data on disk

Everything lives in `data/` next to the project (override with `OMNIVOICE_DATA_DIR`). Delete it to reset.

```
data/
├─ omnivoice.db            SQLite database (18 tables; migrations run automatically)
├─ prefs.json              your choices (selected models, …)
├─ dub_jobs/<job_id>/      one folder per project
│   ├─ original.mp4        browser-playable copy of your upload
│   ├─ audio.wav           16 kHz mono — what speech recognition hears
│   ├─ audio_hq.wav        high-quality audio used for mixing and voice references
│   ├─ thumb.jpg           poster frame
│   └─ exports/            files you downloaded
├─ voices/ · outputs/ · preview/
└─ omnivoice.log           server log
```

---

## 🌍 Languages

| | Coverage | Where the number comes from |
|---|---|---|
| **Spoken (source)** | Whatever the active speech model supports. Default **Whisper large-v3 = 99 languages**, or auto-detect. | Model catalogue: *"faster-whisper — cross-platform, 99 langs"* |
| **Dubbed (target)** | Default voice model **OmniVoice: 600+ languages**, zero-shot. The UI offers **93** language names/codes (including Hindi `hi`). | Catalogue: *"k2-fsa/OmniVoice, 600+ languages, zero-shot"* · `web/assets/js/langs.js` |
| **Translation pairs** | Depends on the translator. **Argos** downloads one pack per language pair on first use (the UI does it for you); NLLB, Google, DeepL, Microsoft, Amazon and LLMs cover many more. | `services/translation_engines.py` |
| **Dialects** | Regional variants for Spanish, Portuguese, English, French, German, Arabic, Dutch (e.g. `es-AR`, `pt-BR`, `en-GB`). | `web/assets/js/steps/translate.js` |

> [!NOTE]
> These are the **upstream models' claims**, not results of this project. Quality varies a lot by language, and I have
> **not** verified which of the 600+ languages actually sound good. Always have a native speaker review a short test clip.

---

## 🧩 Models & tech stack

### Models you choose from (the **Models** window)

| Job | Model | Size | Notes |
|---|---|---|---|
| **Speech → Text** | Whisper large-v3 | 2.9 GB | Most accurate · *recommended* |
| | Whisper large-v3 Turbo | 1.6 GB | ~5× faster · *recommended* |
| | Distil-Whisper large-v3 | 1.5 GB | Distilled, fast |
| | Whisper medium | 1.5 GB | Balanced, lower VRAM |
| | Whisper small | 0.5 GB | Fast preview — good first try |
| | Whisper base | 0.15 GB | Minimal, fastest |
| **Voice** | OmniVoice (default) | 2.4 GB | **Required** · zero-shot · clones voices · 600+ languages |
| | CosyVoice, GPT-SoVITS, VoxCPM2, MOSS-TTS-Nano, KittenTTS, … | 0.08–5 GB | Advanced; most need extra packages — shown as *"Needs setup"* |
| **Speakers** | pyannote 3.1 · Sortformer | — | Optional · pyannote needs a free Hugging Face token |
| **Translation** | Argos · NLLB · online services · LLM | — | Argos is the default offline option |

The Models window groups these **by job**, says which one is in use, recommends a starting point, and **disables
downloads for engines that cannot run on your server** so you never download 5 GB for something that can't work.
Installing a speech or voice model also makes it the active one.

### Tech stack

| Layer | Tools |
|---|---|
| **Web UI** | Plain **HTML5 / CSS / ES-module JavaScript** · `fetch` + server-sent events · `<canvas>` waveform · Web Audio API · `<dialog>` · CSS variables with automatic dark mode. **No framework, no bundler.** |
| **Server** | **Python 3.11+** · **FastAPI** · Uvicorn · Pydantic · SQLite + **Alembic** migrations |
| **Speech recognition** | **faster-whisper** · WhisperX · PyTorch Whisper · NeMo Parakeet · Moonshine · FunASR · sherpa-onnx |
| **Diarisation** | **pyannote 3.1** · Sortformer |
| **Source separation** | **Demucs** (`htdemucs`, two-stem vocals) |
| **Translation** | **Argos Translate** · NLLB · Google / DeepL / Microsoft / Amazon · **LLMs via LiteLLM** (any OpenAI-compatible endpoint) |
| **Speech synthesis** | **OmniVoice** (`omnivoice/`, Apache-2.0) · CosyVoice · GPT-SoVITS · VoxCPM2 · MOSS-TTS-Nano · KittenTTS |
| **Audio / video** | **FFmpeg + ffprobe** · yt-dlp · pedalboard · soundfile · pydub |
| **ML runtime** | **PyTorch 2.8** (CUDA 12.8 or CPU) · Hugging Face Hub |
| **Packaging** | `uv` + `pyproject.toml` · two shell scripts (`setup.sh`, `start.sh`) |

---

## 🚀 Quick start

### 1 · Prerequisites

| Need | Why | Get it |
|---|---|---|
| **uv** | creates the Python environment and installs everything | `curl -LsSf https://astral.sh/uv/install.sh \| sh` |
| **FFmpeg** (+ ffprobe) | all audio/video work | `sudo apt install ffmpeg` · or set `FFMPEG_PATH` |
| **~8 GB RAM, ~10 GB free disk** | the app's own preflight check asks for this for the models | — |
| **GPU** *(optional)* | the app's own check warns CPU is "~10× slower" | NVIDIA driver only; CUDA libraries come with PyTorch |
| **Internet** *(first run)* | downloads models from Hugging Face | — |

You do **not** need to install Python or Node.js yourself — `uv` fetches Python 3.11 if you lack it.

### 2 · Install and run

```bash
unzip dubbing-studio.zip && cd dubbing-studio
cp .env.example .env              # optional — defaults work

bash setup.sh                     # NVIDIA GPU (Linux/Windows): CUDA PyTorch
# CPU=1 bash setup.sh             # no GPU / macOS / can't reach download.pytorch.org

bash start.sh                     # then open  http://localhost:3900
```

> [!TIP]
> **First start is slow** (about a minute on a small machine) while PyTorch loads. Until it finishes, `/health`
> answers `503` and the page shows *"Starting up…"* — that is normal.

<details>
<summary><b>Windows or manual install</b></summary>

The scripts are `bash`. Manually:

```bash
uv sync                              # or: uv sync --no-sources      (CPU / macOS)
cd backend
..\.venv\Scripts\python main.py      # Linux/macOS: ../.venv/bin/python main.py
```
</details>

### 3 · First use

1. Open **http://localhost:3900** and click **Models** (top right).
2. **Speech → Text** tab → download one model (try *Whisper small* first; use *large-v3 Turbo* for final quality).
3. **Voice** tab → download **OmniVoice** (required).
4. Back on **Step 1**, drop in a short video (30–60 s is plenty for a first try).

### 4 · Reach it from another computer

| Option | How | Tested? |
|---|---|---|
| **SSH tunnel** *(safest)* | Keep the defaults. On your computer: `ssh -L 3900:127.0.0.1:3900 user@server`, then open `http://127.0.0.1:3900` | not tested here |
| **Open the port** | In `.env`: `OMNIVOICE_BIND_HOST=0.0.0.0` **and** `OMNIVOICE_API_KEY=<long-random-secret>`; put it behind HTTPS. The page asks for the key and exchanges it for a session cookie. | not tested here |

<details>
<summary><b>Keep it running (systemd) and HTTPS (Caddy)</b> — examples, untested</summary>

`/etc/systemd/system/dubbing.service`
```ini
[Unit]
Description=Dubbing Studio
After=network.target

[Service]
User=youruser
WorkingDirectory=/home/youruser/dubbing-studio
ExecStart=/bin/bash /home/youruser/dubbing-studio/start.sh
Restart=on-failure

[Install]
WantedBy=multi-user.target
```
```bash
sudo systemctl daemon-reload && sudo systemctl enable --now dubbing
journalctl -u dubbing -f
```

`Caddyfile`
```
dubbing.example.com {
    reverse_proxy 127.0.0.1:3900
}
```
</details>

---

## 🧭 Using the app

| Step | You do | Controls |
|---|---|---|
| **1 · Add video** | Drop a file or paste a link. Pick the spoken language and number of speakers (1–8 or auto). Optionally supply `.srt` subtitles to skip recognition. | A **resume banner** appears for an unfinished project |
| **2 · Check text** | Fix words and times; click the **waveform** or ▶ to hear a line | ✂ split · ☑ select + **Merge** / **Delete** · ↶ ↷ undo/redo (`Ctrl/⌘+Z`, `Ctrl/⌘+Y`) · ✨ clean-up · rename speaker · + add line |
| **3 · Translate** | Choose language(s), dialect, translator and quality | **Auto glossary** · **Suggest shorter lines** · instructions · glossary · 📋 **Paste a translation** |
| **4 · Voices** | Choose a voice per speaker, delivery style, timing mode | 🎙 clone original · 🔊 hear a line · ↻ re-create a line · **Re-create N changed lines** |
| **5 · Export** | Choose a format | See [export formats](#export-formats) |

### Timing modes

What should happen when the translated speech is longer or shorter than the original line?

| Mode | Behaviour | Video |
|---|---|---|
| **Lip sync** *(default)* | Compresses each line to fit its original slot (speed-up is guard-railed at about 1.8×) so speech starts and ends when the original did. | untouched |
| **Concise** | Keeps natural speaking speed. If a line is too long for its slot, **generation stops at that line** so you can shorten it. | untouched |
| **Smart Fit** | Uses the silent gap after the line first; then a pitch-preserving speed-up up to **1.2×**; beyond that the remainder is split between audio (capped **1.5×**) and a per-line video slow-down (capped **2×**); anything left is trimmed at mix time. Lines that finish early are gently slowed (never below 0.85×). | slowed in places · **re-encoded on export** |
| **Stretch Video** | Keeps natural speech and slows that part of the video to match. | slowed · **re-encoded on export** |

### Voice matching

| Mode | Behaviour |
|---|---|
| **Per line** *(default)* | Each line clones from a clip of its **own** source audio — best match to that line's delivery, but the voice can drift between lines. |
| **Consistent** | Every line of a speaker clones from **one shared** reference — steadier voice across the whole dub. |

Other voice options: **Default voice**, saved voices (profiles that already exist on the server — this build has no screen to create new ones), a free-text **delivery style** per speaker (e.g. "warm, calm"), **speed** 0.7×–1.3×, and **quality** (Automatic / Draft 8 / Good 16 / Best 32 steps).

### Export formats

| Format | Options | Notes |
|---|---|---|
| **MP4** | keep background · burn subtitles · dual subtitles · karaoke highlight | Original audio kept as track 1, dub as the **default** track 2. Multi-language dubs become extra tracks. |
| **WAV** | keep background | Lossless dubbed audio |
| **MP3** | keep background · 128 / 192 / 256 / 320 kbps | Smaller file |
| **SRT / VTT** | dual (translation on top, original underneath) | Translated subtitles |
| **Per-line ZIP** | — | Every generated line as a numbered WAV |
| **Stems ZIP** | — | Isolated voice and background |

> [!NOTE]
> Smart Fit and Stretch Video **re-encode the video**, which can take roughly 0.5–2× the video's length on a CPU.
> Also, the MP4 muxer drops per-track language/title tags, so tracks are told apart by order (original first, dub default).

---

## 🎬 Sample: English → Hindi

<!--
  GitHub does NOT play a video that sits in the repo folder; it needs an uploaded copy. To activate the players:
  1. bash samples/compress-for-github.sh yourvideo.mp4     (H.264, under ~10 MB)
  2. On GitHub: edit this README, drag the MP4 into the editor -> it inserts a github.com/user-attachments/assets/<id> URL
  3. Paste each URL into the matching src="" below (replace PASTE-...-ID-HERE). Full steps: samples/README.md
-->
<table>
<tr>
<th width="50%">Original — English</th>
<th width="50%">Dubbed — Hindi</th>
</tr>
<tr>
<td><video src="https://github.com/user-attachments/assets/PASTE-ORIGINAL-ID-HERE" controls muted playsinline width="100%"></video></td>
<td><video src="https://github.com/user-attachments/assets/PASTE-DUBBED-ID-HERE" controls playsinline width="100%"></video></td>
</tr>
</table>

Player not showing? Download the files: [original-en.mp4](samples/en-to-hi/original-en.mp4) · [dubbed-hi.mp4](samples/en-to-hi/dubbed-hi.mp4)

- **Language pair:** English (`en`) → Hindi (`hi`); both are in the app's language lists.
- **To make the same kind of dub:** Step 1 spoken language **English** → Step 3 *Dub into* **Hindi** → Step 4 pick a voice and timing mode → Step 5 export **MP4**.
- **Add or replace the sample, shrink the video, record how it was made:** see [`samples/README.md`](samples/README.md).

---|---|
| [▶ original-en.mp4](samples/en-to-hi/original-en.mp4) | [▶ dubbed-hi.mp4](samples/en-to-hi/dubbed-hi.mp4) |

- **Language pair:** English (`en`) → Hindi (`hi`); both are in the app's language lists.
- **To make the same kind of dub:** Step 1 spoken language **English** → Step 3 *Dub into* **Hindi** → Step 4 pick a voice and timing mode → Step 5 export **MP4**.
- **Add or replace the sample, make a preview GIF, record how it was made:** see [`samples/README.md`](samples/README.md).

<!-- Optional inline preview (GitHub cannot play MP4 in a README). Run `bash samples/make-preview.sh`, then uncomment:
[![Preview of the Hindi dub](samples/en-to-hi/preview.gif)](samples/en-to-hi/dubbed-hi.mp4)
-->

---

## 🔧 Configuration

Everything is optional — copy [`.env.example`](.env.example) to `.env` (loaded from the project root at startup).

| Variable | Default | Purpose |
|---|---|---|
| `OMNIVOICE_PORT` | `3900` | Port for the API and website |
| `OMNIVOICE_BIND_HOST` | `127.0.0.1` | `127.0.0.1` = this machine only; `0.0.0.0` = network (**also set an API key**) |
| `OMNIVOICE_API_KEY` | *(unset)* | Clients **not** on loopback must present this key |
| `OMNIVOICE_DATA_DIR` | `./data` | Database, uploads, projects, exports |
| `HF_HOME` | `~/.cache/huggingface` | Where models are stored (several GB) |
| `HF_TOKEN` | *(unset)* | Needed for gated models such as pyannote |
| `HF_ENDPOINT` | *(unset)* | Use a Hugging Face mirror |
| `FFMPEG_PATH` | *(auto)* | Explicit ffmpeg binary. Search order: this → bundled `imageio-ffmpeg` → `PATH` |
| `OMNIVOICE_DEVICE` | auto | Pin `cuda`, `mps` or `cpu` |
| `OMNIVOICE_ASR_BACKEND` | auto | Pin the speech engine (e.g. `faster-whisper`, `whisperx`) |
| `TRANSLATE_BASE_URL` / `TRANSLATE_API_KEY` / `TRANSLATE_MODEL` | *(unset)* | Any OpenAI-compatible LLM (OpenAI, Ollama, LM Studio, vLLM) for Autofit / Cinematic |

Website-side settings (your repository link for the footer) are in `web/assets/js/config.js`.

---

## 📡 API reference

Interactive docs: **`http://localhost:3900/docs`**. Long tasks return a `task_id` and stream progress as server-sent events.

| Stage | Endpoint |
|---|---|
| **Ingest** | `POST /dub/upload` (multipart) · `POST /dub/ingest-url` → `GET /tasks/stream/{task_id}` |
| **Transcribe** | `GET /dub/transcribe-stream/{job}?num_speakers=` · `POST /dub/import-srt/{job}` · `POST /dub/use-downloaded-captions/{job}` |
| **Translate** | `POST /dub/translate` · `GET/POST/DELETE /glossary/{job}` · `POST /engines/translation/argos/packs/{status,install}` |
| **Voice + fit** | `POST /dub/generate/{job}` → `GET /tasks/stream/{task_id}` · `GET /dub/preview/{job}/{i}?lang=` · `POST /dub/preview-segment/{job}` |
| **Quality check** | `POST /dub/qc/{job}` |
| **Export** | `GET /dub/download/{job}` (MP4) · `/dub/download-audio/{job}` · `/dub/download-mp3/{job}` · `/dub/srt/{job}` · `/dub/vtt/{job}` · `/dub/export-segments/{job}` · `/dub/export-stems/{job}` |
| **Models** | `GET /models` · `POST /models/install` · `POST /engines/select` · `GET /engines/{asr,tts,translation,diarisation}` |
| **Health** | `GET /health` → `{"status":"ok","device":"cpu","version":"…"}` (`503` while starting) |

<details>
<summary><b>Example: start a job from the command line</b></summary>

```bash
# 1) upload — returns 202 with {"job_id": "...", "task_id": "...", "filename": "..."}
curl -F "video=@interview.mp4" -F "source_lang=en" http://localhost:3900/dub/upload

# 2) watch the prep task (server-sent events) until it reports "ready"
curl -N http://localhost:3900/tasks/stream/<task_id>

# 3) transcribe (streams events; the "final" event carries the segments)
curl -N "http://localhost:3900/dub/transcribe-stream/<job_id>"
```
Open `/docs` for the request bodies of translate, generate and the exports.
</details>

---

## 📁 Project structure

```
dubbing-studio/
├─ README.md · setup.sh · start.sh · .env.example · pyproject.toml · LICENSE
│
├─ web/                     THE WEBSITE — plain HTML / CSS / JS (edit a file, refresh the browser)
│   ├─ index.html
│   └─ assets/
│       ├─ css/             tokens.css (colours, dark mode) · base · layout · components
│       ├─ js/              app (wizard) · api · state (undo, draft) · models · waveform · util · langs · config
│       │   └─ steps/       upload · transcript · translate · voices · export
│       └─ img/             favicon.svg
│
├─ backend/                 THE SERVER — Python / FastAPI
│   ├─ main.py · alembic.ini · migrations/ · config/ · assets/
│   ├─ api/routers/         dub_core · dub_translate · dub_generate · dub_export · engines · setup · …
│   └─ services/ · engines/ · core/ · schemas/ · utils/ · worker/
│
├─ omnivoice/               voice-model code (Apache-2.0)
├─ samples/                 English → Hindi example + compress / preview scripts
├─ tests/                   test_export_stage.py + fixtures
└─ legal/                   NOTICE.md · UPSTREAM-LICENSE-NOTICE.md
```

**Developing the UI:** there is no build. Edit `web/` and refresh. Each step is one ES-module file in
`web/assets/js/steps/`; shared state and undo live in `state.js`; every server call goes through `api.js`.

---

## ✅ Results & verification

**Legend:** ✅ verified · ⚠️ partly · ❌ not verified. Test machine: Linux, 1 CPU, ~4 GB RAM, no GPU, headless Chromium.

| Area | Status | Evidence |
|---|:---:|---|
| Server boots; database migrates (18 tables, head `0013`); website loads with no JS errors | ✅ | run repeatedly |
| Upload a real MP4 → FFmpeg makes `audio.wav`, `audio_hq.wav`, `original.mp4`, thumbnail; video plays in the page | ✅ | UI + backend |
| Real waveform drawn from the extracted audio, lines shown as regions | ✅ | UI |
| Editor: merge, split, bulk-select, undo/redo, clean-up, speakers | ✅ | **32 automated browser checks** (development-time; they need Node, so they are not shipped) |
| Paste translation maps numbered lines correctly · dialect list · multi-language chips · timing modes · voice-match options | ✅ | same 32 checks |
| Missing models → clear guidance, buttons recover, no stray `null` text | ✅ | same 32 checks |
| Resume an unfinished project after reload | ✅ | same 32 checks |
| Real FFmpeg export: video + dubbed track → MP4 with 2 audio tracks, dub default, durations kept, video not truncated | ✅ | `tests/test_export_stage.py` (~6 s on this CPU) |
| Model manager lists and explains every model, disables ones that cannot run | ⚠️ | rendered and inspected; downloads not exercised |
| Downloading models · transcription · diarisation · translation · voice generation & cloning | ❌ | build machine could not reach huggingface.co / argos-net.com |
| Fit/sync and mix on *generated* audio · 🔊 Hear · every export format except MP4 (MP4 only with a stand-in track) | ❌ | needs the voice model |
| A complete upload → dubbed-video run | ❌ | — |
| API-key login · GPU/CUDA · macOS · Windows · Docker · Hindi font rendering | ❌ | not available here |

### Measured performance and quality: none yet

There are **no speed, accuracy or quality numbers** for the model stages, and none are claimed. To get them on your
hardware:

| Metric | How to get it |
|---|---|
| Transcription speed (real-time factor) | time for Step 1 ÷ video length |
| Transcript accuracy (WER) | compare with a reference `.srt` you trust |
| Voice-generation speed | time for Step 4 ÷ video length |
| How well the dub fits | per-line **fit badges** in Step 4 (`fits` vs `audio_slowed` / overflow) |
| Dub intelligibility | `POST /dub/qc/{job}` re-recognises the dub and reports per-line drift |
| Which languages actually work | dub a short clip per language and review with a native speaker |

**Deployed / used by others:** not that I know of — this is a packaged project, not a running service.

### What this project adds on top of the original engine

The new interface (5-step wizard, waveform editor, model manager organised by job, paste-translation,
multi-language dubbing, resume) · the pruned and re-packaged backend · two fixes for imports broken by pruning
(`settings.py`, `profiles.py`) · a project-local data folder · removal of all telemetry · the tests.
**The recognition, translation, voice and timing engines are upstream code** — describe it that way if you present it.

---

## 🩺 Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Permission denied` running `setup.sh` / `start.sh` | The executable bit was lost on unzip. Run `bash setup.sh` / `bash start.sh`, or `chmod +x *.sh`. |
| `uv: command not found` | Restart the shell, or `export PATH="$HOME/.local/bin:$PATH"`. |
| Page says **"Starting up…"**, `/health` returns `503` | Normal for the first minute while PyTorch loads. Wait. |
| *"No speech-to-text model is installed"* | **Models → Speech → Text** → download one (Whisper small is a good first try). |
| *"The voice model is not installed yet"* | **Models → Voice** → download **OmniVoice**. |
| Model download fails / hangs | The server must reach huggingface.co. Use a mirror (`HF_ENDPOINT`), a proxy, or pre-populate `HF_HOME`. Gated models need `HF_TOKEN`. |
| `No module named 'argostranslate'` | Dependencies incomplete — re-run `setup.sh`. |
| Translation fails for a language | Argos needs a pack per pair (auto-downloaded; needs internet). Switch translator in Step 3, or use **Write it myself** / **Paste a translation**. |
| *"Line N is too long for its time slot"* | You chose **Concise**. Shorten the line, or switch to **Lip sync**, **Smart Fit** or **Stretch Video**. |
| Out of disk space | Models need several GB. Point `HF_HOME` at a larger disk. |
| Out of memory | Use a smaller speech model (Whisper small/base) or process shorter clips. |
| MP4 export is slow | **Smart Fit** / **Stretch Video** re-encode the video. Use **Lip sync** or **Concise** for a fast mux. |
| Port already in use | Set `OMNIVOICE_PORT` in `.env`. |
| Asks for an access key | You are connecting from a non-local address and `OMNIVOICE_API_KEY` is set. Enter it, or use an SSH tunnel. |
| FFmpeg not found | `sudo apt install ffmpeg`, or set `FFMPEG_PATH`. |
| Logs | `data/omnivoice.log` (and `journalctl -u dubbing -f` under systemd). |

---

## 🔒 Security & privacy

- **Local by default.** The server binds to `127.0.0.1` and only the same machine can reach it. Your uploads, transcripts and
  results stay in `data/` on your server.
- **No telemetry.** The analytics code and token were removed; the website contains no trackers or third-party scripts
  (its content-security policy only allows its own files).
- **Network use.** The server contacts the internet only to **download models** (Hugging Face), **fetch URLs you paste** (yt-dlp),
  and — **only if you choose them** — **online translators or an LLM**, which receive your transcript text.
- **Opening it up.** If you set `OMNIVOICE_BIND_HOST=0.0.0.0`, you **must** set `OMNIVOICE_API_KEY` and put the server behind HTTPS
  (or use an SSH tunnel / VPN). Plain HTTP exposes the key.
- **Voice cloning is powerful.** Only clone voices you have permission to use, and label synthetic audio as such.
  An optional invisible **AudioSeal** watermark is applied to synthesised audio when the `audioseal` package is installed.

---

## 🚧 Known limitations

- Model-backed stages are **unverified** here (see [Results](#-results--verification)).
- **"Lip sync" is timing only** — it does not animate mouths.
- **Clean-up** is a simplified local version (it merges tiny fragments); the original app's server-side version is not used.
- Not included compared with the original application: draggable region editing on the timeline, live "preview while typing",
  cast-board voice presets, YouTube sign-in/cookie import, a **button** for the quality check (the API exists),
  "Translate with Agent" (needs the desktop app), a Projects library, a screen to create saved voices, and every non-dubbing
  feature (audiobooks, dictation, voice design, …).
- Exported MP4s do not keep per-track language/title tags (an MP4-container limit).
- The default voice model's **weights are non-commercial** (CC-BY-NC).

---

## ❓ FAQ

<details><summary><b>Is "Lip sync" real mouth animation?</b></summary>

No. It is a **timing** mode: each translated line is fitted into the time slot of the original line. The picture is unchanged.
</details>

<details><summary><b>Does it need the internet?</b></summary>

Only to download models (first run), to fetch a video by URL, and if you pick an online translator or an LLM.
After the models are downloaded, transcription, offline translation (Argos/NLLB) and voice generation run locally.
</details>

<details><summary><b>Can I dub into several languages at once?</b></summary>

Yes. In Step 3 add more languages; each is translated and generated in turn, and the MP4 export carries every dub as an extra audio track.
</details>

<details><summary><b>Will the dub sound like the original speaker?</b></summary>

That is the goal of the default **"Clone the original voice"** option: a short clean passage per speaker is used as a reference for zero-shot cloning.
How close it sounds depends on the audio quality and the voice model — and has **not** been measured here.
</details>

<details><summary><b>Where is my data, and how do I reset?</b></summary>

In `data/` (or `OMNIVOICE_DATA_DIR`). Delete it to start fresh. Models live separately in `HF_HOME`.
</details>

<details><summary><b>Can I use a different speech or voice engine?</b></summary>

The **Models** window lists the alternatives. Most need extra packages on the server and are marked *"Needs setup"* until then.
</details>

<details><summary><b>Can I use it commercially?</b></summary>

The code is **AGPL-3.0** (you must offer the source to people who use your running copy). The default voice model's weights are
**CC-BY-NC** (non-commercial). Check every model's licence first.
</details>

---

## 💡 Ideas (not promises)

A button for the quality check · draggable region editing on the timeline · a screen to create saved voices ·
Docker image · a benchmark script that records the metrics above · verified Hindi/Indic font rendering · more samples.

---

## 📜 Credits & licence

- **AGPL-3.0-only** — see [`LICENSE`](LICENSE). This is a derived work of an AGPL-3.0 project (all recognition, translation,
  voice and timing engines); its copyright holders and the list of changes are in [`legal/NOTICE.md`](legal/NOTICE.md).
- **`omnivoice/`** — Apache-2.0, Han Zhu / Xiaomi Corp. ([`omnivoice/LICENSE`](omnivoice/LICENSE)).
- **Model weights have their own licences.** The default voice model is non-commercial (CC-BY-NC); Whisper, pyannote, Demucs
  and Argos models carry their publishers' terms. Check each before commercial use.
- **AGPL §13:** if other people use your running copy, you must offer them the source. Set `SOURCE_URL` in
  `web/assets/js/config.js` to your repository — it is the footer's "Source code" link.

---

*Derived from [VoiceStudio](https://github.com/debpalash/VoiceStudio) by Palash Debnath and contributors (AGPL-3.0).*
