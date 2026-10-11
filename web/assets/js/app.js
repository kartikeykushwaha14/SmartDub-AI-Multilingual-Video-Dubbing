// Dubbing Studio — wizard controller.
import { json, request, login, onAuthRequired } from './api.js';
import { state, subscribe, notify, resetJob, trOf, langName, saveDraft } from './state.js';
import { $, h, toast, fmtTime } from './util.js';
import { SOURCE_URL, APP_NAME } from './config.js';
import { openDialog, refresh, onReadiness } from './models.js';
import * as upload from './steps/upload.js';
import * as transcript from './steps/transcript.js';
import * as translate from './steps/translate.js';
import * as voices from './steps/voices.js';
import * as exporter from './steps/export.js';

const STEPS = [
  { n: 1, label: 'Add video', sub: 'Upload & transcribe', mod: upload },
  { n: 2, label: 'Check text', sub: 'Fix the transcript', mod: transcript },
  { n: 3, label: 'Translate', sub: 'Pick the language', mod: translate },
  { n: 4, label: 'Voices', sub: 'Create the dub', mod: voices },
  { n: 5, label: 'Export', sub: 'Download', mod: exporter },
];
const hasTr = () => state.targets.every((t) => state.segments.some((x) => trOf(x, t.code)));
const allowed = (n) => n === 1 || ((n === 2 || n === 3) && state.segments.length > 0) || (n === 4 && state.segments.length > 0 && hasTr()) || (n === 5 && state.tracks.length > 0);

const stage = $('#stage');
const ctx = { go, play };

function drawNav() {
  const ol = $('#stepList');
  ol.replaceChildren(...STEPS.map((s) => {
    const done = s.n < state.step && allowed(s.n + 1);
    const b = h('button', { type: 'button', class: done ? 'done' : '', disabled: !allowed(s.n), 'aria-current': s.n === state.step ? 'step' : null, onclick: () => go(s.n) },
      h('span.num', {}, done ? '✓' : s.n), h('span', {}, s.label, h('small', {}, s.sub)));
    return h('li', {}, b);
  }));
}

async function go(n) {
  if (!allowed(n)) return;
  state.step = n; drawNav();
  const step = STEPS[n - 1];
  await step.mod.render(stage, ctx);
  stage.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- video preview panel ---------- */
let videoFor = null, video = null, stopAt = null, activeRow = null;
function drawAside() {
  const aside = $('#aside'), shell = $('#shell');
  const show = !!state.jobId && state.duration > 0;
  aside.hidden = !show; shell.classList.toggle('no-aside', !show);
  $('#jobTitle').textContent = state.filename || '';
  if (!show) { videoFor = null; aside.replaceChildren(); return; }
  if (videoFor !== state.jobId) {
    videoFor = state.jobId;
    video = h('video', { controls: true, preload: 'metadata', playsinline: true, src: `/dub/media/${encodeURIComponent(state.jobId)}`, poster: `/dub/thumb/${encodeURIComponent(state.jobId)}` });
    video.addEventListener('timeupdate', () => { if (stopAt != null && video.currentTime >= stopAt) { video.pause(); stopAt = null; activeRow?.classList.remove('active'); } });
    aside.replaceChildren(h('div.card', {}, h('h3', {}, 'Original video'), video, h('dl.kv', { id: 'facts', style: 'margin-top:.8rem' })));
  }
  const f = $('#facts');
  if (f) f.replaceChildren(...[
    h('dt', {}, 'File'), h('dd', {}, state.filename), h('dt', {}, 'Length'), h('dd', {}, fmtTime(state.duration)),
    state.sourceLang ? [h('dt', {}, 'Spoken'), h('dd', {}, state.sourceLang)] : null,
    h('dt', {}, 'Lines'), h('dd', {}, String(state.segments.length)),
    hasTr() ? [h('dt', {}, 'Dubbing into'), h('dd', {}, state.targets.map((t) => t.name).join(', '))] : null,
  ].flat().filter(Boolean));
}
function play(start, end, row) {
  if (!video) return;
  activeRow?.classList.remove('active'); activeRow = row || null; row?.classList.add('active');
  video.currentTime = start; stopAt = end; video.play().catch(() => {});
}

/* ---------- status chips ---------- */
function chip(label, cls, title, tab) { return h('button.chip' + (cls ? '.' + cls : ''), { type: 'button', title, onclick: () => openDialog(tab) }, label); }
onReadiness((r) => {
  $('#chips').replaceChildren(
    chip('Server', r.loaded ? 'ok' : 'bad', r.loaded ? 'Connected' : 'Cannot read models from the server', 'access'),
    chip('Voice', r.tts ? 'ok' : 'warn', r.tts ? 'Ready' : 'Not installed — click to set up', 'tts'),
    chip('Speech → Text', r.asr ? 'ok' : 'warn', r.asr ? 'Ready' : 'Not installed — click to set up', 'asr'));
});

/* ---------- theme ---------- */
const root = document.documentElement;
const savedTheme = localStorage.getItem('theme'); if (savedTheme) root.dataset.theme = savedTheme;
$('#themeBtn').onclick = () => {
  const next = { '': 'light', light: 'dark', dark: '' }[root.dataset.theme || ''];
  if (next) { root.dataset.theme = next; localStorage.setItem('theme', next); } else { delete root.dataset.theme; localStorage.removeItem('theme'); }
  toast(`Theme: ${next || 'automatic'}`);
};

/* ---------- login ---------- */
onAuthRequired(() => new Promise((resolve) => {
  const dlg = $('#authDialog'), key = $('#authKey'), err = $('#authErr');
  err.classList.add('hidden'); key.value = '';
  dlg.addEventListener('close', async function done() {
    dlg.removeEventListener('close', done);
    if (dlg.returnValue !== 'ok' || !key.value) return resolve(false);
    const ok = await login(key.value); key.value = '';
    if (!ok) { err.classList.remove('hidden'); toast('Access key not accepted', 'bad'); }
    resolve(ok);
  });
  dlg.showModal(); key.focus();
}));

/* ---------- boot ---------- */
async function waitForServer() {
  const msg = h('div.card', {}, h('h2', {}, 'Starting up…'), h('p.lead', {}, 'The server is loading its speech engines. This can take a minute the first time.'), h('div.progress.indeterminate', {}, h('i')));
  let shown = false;
  for (let i = 0; i < 180; i++) {
    try { const r = await request('/health'); if (r.ok) { const j = await r.json(); if (j.status === 'ok') return true; } } catch { /* not up yet */ }
    if (!shown) { stage.replaceChildren(msg); shown = true; }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

$('#appName').textContent = APP_NAME;
$('#sourceLink').href = SOURCE_URL;
$('#modelsBtn').onclick = () => openDialog();
$('#mdClose').onclick = () => $('#modelsDialog').close();
subscribe(() => { drawAside(); drawNav(); });
setInterval(saveDraft, 4000);
addEventListener('pagehide', saveDraft);

(async () => {
  drawNav();
  if (!(await waitForServer())) {
    stage.replaceChildren(h('div.banner.bad', {}, h('div.body', {}, h('b', {}, 'Cannot reach the server'), h('p', {}, 'Check that it is running, then reload this page.'))));
    return;
  }
  refresh();
  await go(1);
})();
