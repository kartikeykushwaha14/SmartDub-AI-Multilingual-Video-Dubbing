// Step 1 — add the video, prepare it, and transcribe it.
import { json, request, stream, ApiError } from '../api.js';
import { state, notify, resetJob, readDraft, applyDraft, clearDraft } from '../state.js';
import { h, banner, busyBlock, describeEvent, toast } from '../util.js';
import { ALL } from '../langs.js';
import { installAsr, refresh } from '../models.js';

const POPULAR = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'zh', 'ja', 'ko', 'ar', 'hi'];
const MEDIA = /\.(mp4|mov|mkv|webm|avi|m4v|mp3|wav|flac|m4a|ogg|aac)$/i;
let abort = null;

export function langOptions(selected, autoLabel) {
  const byCode = Object.fromEntries(ALL);
  const opt = (c) => h('option', { value: c, selected: c === selected }, byCode[c] || c);
  return [autoLabel ? h('option', { value: '' }, autoLabel) : null,
    h('optgroup', { label: 'Popular' }, POPULAR.filter((c) => byCode[c]).map(opt)),
    h('optgroup', { label: 'All languages' }, ALL.map(([c]) => c).filter((c) => !POPULAR.includes(c)).map(opt))];
}

const normalise = (segs) => (segs || []).map((s, i) => ({ ...s, id: String(s.id ?? i), text_original: s.text_original || s.text || '', tr: {} }));

export function render(root, ctx) {
  root.replaceChildren();
  if (state.jobId && state.segments.length) return renderLoaded(root, ctx);
  showForm(root, ctx);
}

function renderLoaded(root, ctx) {
  root.append(h('div.card', {},
    h('h2', {}, 'Your video is ready'),
    h('p.lead', {}, `${state.filename} — ${state.segments.length} lines of speech found.`),
    h('div.actions', {},
      h('button.btn.primary.big', { onclick: () => ctx.go(2) }, 'Review the transcript →'),
      h('button.btn', { onclick: () => { if (confirm('Discard this project and start a new one?')) { resetJob(); ctx.go(1); render(root, ctx); } } }, 'Start over'))));
}

async function jobExists(id) {
  try { return (await request('/dub/media/' + encodeURIComponent(id), { headers: { Range: 'bytes=0-0' } })).ok; } catch { return false; }
}

function showForm(root, ctx) {
  const resumeBox = h('div');
  const draft = readDraft();
  if (draft?.jobId && draft.segments?.length) jobExists(draft.jobId).then((ok) => {
    if (!ok) return clearDraft();
    resumeBox.replaceChildren(banner('', `Continue “${draft.filename}”?`, `${draft.segments.length} lines · saved ${new Date(draft.saved).toLocaleString()}`,
      h('button.btn.primary.small', { onclick: () => { applyDraft(draft); notify(); ctx.go(draft.step >= 2 ? draft.step : 2); } }, 'Resume'),
      h('button.btn.small', { onclick: () => { clearDraft(); resumeBox.replaceChildren(); } }, 'Discard')));
  });
  const file = h('input', { type: 'file', accept: 'video/*,audio/*,.mkv', class: 'sr-only', id: 'fileIn' });
  const srt = h('input', { type: 'file', accept: '.srt', id: 'srtIn' });
  const url = h('input', { type: 'url', placeholder: 'https://… (YouTube or direct video link)', 'aria-label': 'Video link' });
  const lang = h('select', { id: 'srcLang' }, langOptions('', 'Detect automatically'));
  const spk = h('select', {}, h('option', { value: '0' }, 'Detect automatically'), [1, 2, 3, 4, 5, 6, 7, 8].map((n) => h('option', { value: n }, `${n} speaker${n > 1 ? 's' : ''}`)));
  const drop = h('div.dropzone', { tabindex: '0', role: 'button', 'aria-label': 'Choose a video or audio file',
    onclick: () => file.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } },
    ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) pick(f); } },
    h('div.icon', {}, '🎬'), h('strong', {}, 'Drop a video or audio file here'), h('span.muted', {}, 'or click to choose — MP4, MOV, MKV, WEBM, MP3, WAV, M4A, FLAC'));
  let picked = null;
  const chosen = h('div');
  function pick(f) {
    if (!MEDIA.test(f.name) && !f.type.startsWith('video/') && !f.type.startsWith('audio/')) return toast('That file type is not supported.', 'bad');
    picked = f; chosen.replaceChildren(banner('ok', f.name, `${(f.size / 1e6).toFixed(1)} MB selected`));
  }
  file.addEventListener('change', () => file.files[0] && pick(file.files[0]));
  const go = h('button.btn.primary.big', { onclick: () => {
    if (picked) return begin(root, ctx, { file: picked, srt: srt.files[0], lang: lang.value, speakers: +spk.value });
    if (url.value.trim()) return begin(root, ctx, { url: url.value.trim(), lang: lang.value, speakers: +spk.value });
    toast('Choose a file or paste a link first.', 'bad');
  } }, 'Upload and transcribe');

  root.append(h('div.card', {},
    resumeBox,
    h('h2', {}, 'Step 1 · Add your video'),
    h('p.lead', {}, 'We will extract the speech, write it out as text, and you can fix any mistakes before dubbing.'),
    drop, file, chosen,
    h('div.or', {}, 'or paste a link'),
    url,
    h('div.row', { style: 'margin-top:1rem' },
      h('div', {}, h('label', { for: 'srcLang' }, 'Language spoken in the video'), lang),
      h('div', {}, h('label', {}, 'How many people speak?'), spk)),
    h('details.adv', {}, h('summary', {}, 'I already have subtitles (.srt) — skip speech recognition'),
      h('p.muted', {}, 'Your subtitle timings and text will be used instead of automatic transcription.'), srt),
    h('div.actions', {}, go)));
}

async function begin(root, ctx, opts) {
  resetJob();
  state.jobId = crypto.randomUUID();
  state.numSpeakers = opts.speakers || 0;
  state.sourceLang = opts.lang || '';
  const status = busyBlock('Uploading…');
  const log = h('div');
  root.replaceChildren(h('div.card', {}, h('h2', {}, 'Working on it…'), h('p.lead', {}, 'Keep this tab open. Long videos can take a few minutes.'), status.el, log,
    h('div.actions', {}, h('button.btn', { onclick: () => { abort?.abort(); request('/dub/abort/' + state.jobId, { method: 'POST' }).catch(() => {}); resetJob(); render(root, ctx); } }, 'Cancel'))));
  abort = new AbortController();
  try {
    let taskId;
    if (opts.file) {
      const form = new FormData();
      form.append('video', opts.file); form.append('job_id', state.jobId);
      form.append('input_type', /^audio\//.test(opts.file.type) || /\.(wav|mp3|m4a|flac|ogg|aac)$/i.test(opts.file.name) ? 'audio' : 'video');
      if (opts.lang) form.append('source_lang', opts.lang);
      const r = await json('/dub/upload', { method: 'POST', body: form, signal: abort.signal });
      taskId = r.task_id; state.filename = r.filename || opts.file.name; state.inputType = /audio/.test(form.get('input_type')) ? 'audio' : 'video';
    } else {
      const r = await json('/dub/ingest-url', { method: 'POST', body: { url: opts.url, job_id: state.jobId, source_lang: opts.lang || undefined, fetch_subs: true }, signal: abort.signal });
      taskId = r.task_id; state.jobId = r.job_id || state.jobId; state.filename = r.filename || opts.url;
    }
    status.set('Preparing the media (extracting audio)…');
    let subs = false;
    await stream('/tasks/stream/' + taskId, (e) => {
      if (e.duration > 0) state.duration = Number(e.duration);
      if (Array.isArray(e.youtube_subs) && e.youtube_subs.length) subs = true;
      failIfError(e);
      const d = describeEvent(e); if (d.msg) status.set(d.msg, d.pct);
      return e.type === 'ready';
    }, abort.signal);
    notify();                                  // lets the preview panel load the video
    if (opts.srt) return await importSrt(root, ctx, opts.srt, status);
    if (subs) { try { return await captions(root, ctx, status); } catch { /* fall back to speech recognition */ } }
    await transcribe(root, ctx, status);
  } catch (err) {
    if (err.name === 'AbortError') return;
    showFailure(root, ctx, err);
  }
}

function failIfError(e) {
  if (e.type !== 'error' && e.type !== 'cancelled') return;
  const err = new Error(typeof e.detail === 'string' ? e.detail : e.reason || e.message || (typeof e.error === 'string' ? e.error : 'The task failed.'));
  err.event = e; throw err;
}

async function transcribe(root, ctx, status) {
  status.set('Listening to the speech…');
  let got = false;
  abort = new AbortController();
  await stream('/dub/transcribe-stream/' + encodeURIComponent(state.jobId) + (state.numSpeakers ? `?num_speakers=${state.numSpeakers}` : ''), (e) => {
    if (e.type === 'final') {
      got = true; applyTranscript(e.segments, e.source_lang, e.cast_sources || e.speaker_clones);
    }
    failIfError(e);
    const d = describeEvent(e); if (d.msg) status.set(d.msg, d.pct);
    return e.type === 'done';
  }, abort.signal);
  if (!got) throw new Error('Transcription finished without any text. Try the subtitle option, or check the audio has speech.');
  finished(root, ctx);
}

function applyTranscript(segs, lang, clones) {
  state.segments = normalise(segs);
  if (lang) state.sourceLang = String(lang);
  state.hasClones = !!(clones && Object.keys(clones).length);
  state.translated = false;
}

async function importSrt(root, ctx, file, status) {
  status.set('Reading your subtitles…');
  const form = new FormData(); form.append('file', file);
  const r = await json('/dub/import-srt/' + encodeURIComponent(state.jobId), { method: 'POST', body: form });
  applyTranscript(r.segments, state.sourceLang, null);
  if (!state.segments.length) throw new Error('No subtitle lines were found in that file.');
  finished(root, ctx);
}

async function captions(root, ctx, status) {
  status.set('Using the captions that came with the video…');
  const r = await json('/dub/use-downloaded-captions/' + encodeURIComponent(state.jobId), { method: 'POST' });
  applyTranscript(r.segments, r.source_lang, null);
  if (!state.segments.length) throw new Error('empty captions');
  finished(root, ctx);
}

function finished(root, ctx) {
  notify(); toast('Transcript ready', 'ok');
  ctx.go(2);
}

function showFailure(root, ctx, err) {
  const ev = err.event || {};
  const missing = ev.error === 'asr_model_missing' || /asr_model_missing/.test(err.message) || err.body?.error === 'asr_model_missing';
  const rec = ev.recommended || err.body?.recommended || {};
  const nodes = [h('h2', {}, missing ? 'One more thing: a speech recognition model' : 'That did not work')];
  if (missing) {
    const repo = rec.repo_id || ev.missing_repo_id || 'Systran/faster-whisper-small';
    const status = h('div');
    const btn = h('button.btn.primary', { onclick: async () => {
      btn.disabled = true; const b = busyBlock(`Downloading ${repo}…`); status.replaceChildren(b.el);
      try { await installAsr(repo, ({ pct, file }) => b.set(`Downloading ${file ? file.split('/').pop() : repo}…`, pct)); await refresh(); toast('Model installed', 'ok');
        status.replaceChildren(); resumeTranscribe(root, ctx); }
      catch (e) { status.replaceChildren(banner('bad', 'Download failed', e.message)); btn.disabled = false; }
    } }, `Download ${rec.label || repo}${rec.size_gb ? ` (${rec.size_gb} GB)` : ''}`);
    nodes.push(banner('warn', 'Speech recognition is not installed yet', 'Your video was uploaded fine. To turn the speech into text we need to download a model once (needs internet access to huggingface.co).'),
      h('div.actions', {}, btn, h('button.btn', { onclick: () => resumeTranscribe(root, ctx) }, 'I installed it — retry')), status);
  } else {
    nodes.push(banner('bad', 'Something went wrong', err.message));
    nodes.push(h('div.actions', {}, state.jobId && state.duration ? h('button.btn.primary', { onclick: () => resumeTranscribe(root, ctx) }, 'Try transcribing again') : null,
      h('button.btn', { onclick: () => { resetJob(); render(root, ctx); } }, 'Start over')));
  }
  root.replaceChildren(h('div.card', {}, ...nodes));
}

async function resumeTranscribe(root, ctx) {
  const status = busyBlock('Listening to the speech…');
  root.replaceChildren(h('div.card', {}, h('h2', {}, 'Working on it…'), status.el));
  try { await transcribe(root, ctx, status); } catch (e) { if (e.name !== 'AbortError') showFailure(root, ctx, e); }
}
