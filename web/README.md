# web/ — the website

Plain HTML, CSS and JavaScript. No Node.js, no build step: edit a file, refresh the browser.
The server (`backend/`) serves this folder at `/`.

| File | What it does |
|---|---|
| `index.html` | The page shell: top bar, step list, dialogs |
| `assets/css/tokens.css` | Colours and sizes (change the look here; dark mode included) |
| `assets/css/base.css`, `layout.css`, `components.css` | Styles |
| `assets/js/app.js` | Starts the app, moves between steps, video preview, status chips |
| `assets/js/api.js` | Talks to the server (requests, live progress streams, login) |
| `assets/js/state.js` | Everything the app remembers: lines, languages, undo, saved draft |
| `assets/js/models.js` | The **Models** window (download / choose models) |
| `assets/js/waveform.js` | The waveform timeline |
| `assets/js/util.js`, `langs.js`, `config.js` | Helpers, language list, your settings (`SOURCE_URL`) |
| `assets/js/steps/` | One file per step: `upload` · `transcript` · `translate` · `voices` · `export` |
