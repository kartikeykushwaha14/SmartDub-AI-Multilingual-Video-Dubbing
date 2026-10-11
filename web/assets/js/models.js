// Model manager — organised by what each model is FOR.
// Tabs: Speech→Text · Voice · Translation · Speakers · Access.
import { json, stream } from './api.js';
import { $, h, toast, progressBar } from './util.js';

let data = null;                       // { models, asr, tts, translation, diar }
const listeners = new Set();
export const onReadiness = (fn) => listeners.add(fn);
export const getData = () => data;

async function safe(path) { try { return await json(path); } catch { return null; } }

export async function refresh() {
  const [cat, asr, tts, translation, diar] = await Promise.all(
    ['/models', '/engines/asr', '/engines/tts', '/engines/translation', '/engines/diarisation'].map(safe));
  data = cat ? { models: cat.models || [], disk: cat.disk_free_gb, dir: cat.hf_cache_dir, asr, tts, translation, diar } : null;
  const inst = (info) => !!data?.models.some((m) => m.repo_id === info?.active_model && m.installed);
  const ready = { loaded: !!data, tts: inst(tts), asr: inst(asr), disk: data?.disk };
  listeners.forEach((fn) => fn(ready));
  return ready;
}

/* ---------- what each model is for ---------- */
const splitLabel = (label = '') => {
  const i = label.indexOf(' ('), j = label.lastIndexOf(')');
  return i > 0 && j > i ? { name: label.slice(0, i), note: label.slice(i + 2, j) } : { name: label, note: '' };
};
const isMlx = (m) => /mlx|apple/i.test(m.label + m.repo_id);
const isDictation = (m) => /dictation|streaming|zipformer|paraformer/i.test(m.label);
const isFasterWhisper = (m) => m.repo_id.startsWith('Systran/faster-') || m.repo_id === 'deepdml/faster-whisper-large-v3-turbo-ct2';
const engineById = (list, id) => (list || []).find((e) => e.id === id);

const TABS = [
  { id: 'asr', icon: '🎧', title: 'Speech → Text', step: 'Step 1', blurb: 'Listens to your video and writes down what is said. You need exactly one.',
    help: 'Not sure? Start with “Whisper small” (about 0.5 GB) to try the app, then switch to “large-v3 Turbo” for final-quality work.' },
  { id: 'tts', icon: '🗣️', title: 'Voice', step: 'Step 4', blurb: 'Creates the new spoken voice in the target language. You need exactly one.',
    help: 'The default (OmniVoice) supports 600+ languages and can copy the original speaker’s voice. Other voices are advanced options.' },
  { id: 'translate', icon: '🌐', title: 'Translation', step: 'Step 3', blurb: 'Turns the transcript into the language you are dubbing into.',
    help: '“Argos” works offline and downloads small language packs automatically. AI (LLM) translators give more natural wording.' },
  { id: 'speakers', icon: '👥', title: 'Speakers', step: 'Step 1 · optional', blurb: 'Tells different speakers apart so each can get their own voice.',
    help: 'Only needed when several people talk. pyannote needs a free Hugging Face token (see the Access tab).' },
  { id: 'access', icon: '🔑', title: 'Access', step: 'Settings', blurb: 'Hugging Face token and disk space.', help: '' },
];

export async function openDialog(tab = 'asr') {
  const dlg = $('#modelsDialog');
  dlg.classList.add('wide');
  $('#modelsBody').replaceChildren(h('p.muted', {}, 'Loading…'));
  if (!dlg.open) dlg.showModal();
  await refresh();
  draw(tab);
}

function draw(tabId) {
  const body = $('#modelsBody');
  const tabs = h('div.tabs', { role: 'tablist' }, TABS.map((t) => h('button', { role: 'tab', type: 'button', 'aria-selected': t.id === tabId ? 'true' : 'false',
    onclick: () => draw(t.id) }, `${t.icon} ${t.title}`, statusDot(t))));
  const tab = TABS.find((t) => t.id === tabId);
  const panel = h('div', { role: 'tabpanel' });
  if (!data) panel.append(h('div.banner.bad', {}, h('div.body', {}, 'Could not read the model list from the server.')));
  else { panel.append(h('div.tabhead', {}, h('h3', {}, tab.title), h('span.chip', {}, tab.step)), h('p.muted', {}, tab.blurb)); ({ asr: asrTab, tts: ttsTab, translate: translationTab, speakers: speakersTab, access: accessTab })[tab.id](panel); }
  body.replaceChildren(tabs, panel);
}

function statusDot(t) {
  if (!data) return null;
  const ok = t.id === 'asr' ? isReady('asr') : t.id === 'tts' ? isReady('tts') : null;
  return ok === null ? null : h('span', { class: 'dot ' + (ok ? 'ok' : 'warn'), title: ok ? 'Ready' : 'Needs a model' });
}
function isReady(kind) { const info = data[kind]; return data.models.some((m) => m.repo_id === info?.active_model && m.installed); }

/* ---------- shared pieces ---------- */
const inUseBox = (title, ok, text) => h('div.banner' + (ok ? '.ok' : '.warn'), {}, h('div.body', {}, h('b', {}, title), h('p', {}, text)));
const tip = (t) => (t ? h('p.tip', {}, '💡 ' + t) : null);

function group(title, hint, items, open) {
  if (!items.length) return null;
  return h('details.mgroup', { open }, h('summary', {}, `${title} `, h('span.muted', {}, `(${items.length})`)), hint ? h('p.muted', {}, hint) : null, ...items);
}

async function installAndUse(m, family, backendId, prog) {
  const label = h('small', {}, 'Starting…'), bar = progressBar(null);
  prog.replaceChildren(label, bar); prog.classList.remove('hidden');
  await install(m.repo_id, ({ pct, file }) => {
    label.textContent = (file ? file.split('/').pop() : 'Downloading') + (pct != null ? ` — ${pct.toFixed(0)}%` : '');
    const nb = progressBar(pct); bar.className = nb.className; bar.firstChild.style.width = nb.firstChild.style.width;
  });
  if (family) await useModel(m, family, backendId);
}

/** Download a model (live progress). Resolves when finished. */
export async function install(repoId, onProgress = () => {}) {
  const ctl = new AbortController();
  stream('/setup/download-stream', (e) => {
    if (e.repo_id === repoId || !e.repo_id) onProgress({ pct: typeof e.pct === 'number' ? e.pct : null, file: e.filename });
    return false;
  }, ctl.signal).catch(() => {});
  try { await json('/models/install', { method: 'POST', body: { repo_id: repoId } }); } finally { ctl.abort(); }
  await refresh();
}

/** Make a model the one in use for its family. */
export async function useModel(m, family, backendId) {
  const body = { family, backend_id: backendId };
  if (family === 'asr') body.model_id = m.repo_id;
  await json('/engines/select', { method: 'POST', body });
  await refresh();
}

/** Install an ASR model and make it the active one (used by the upload step). */
export async function installAsr(repoId, onProgress) {
  await install(repoId, onProgress);
  const m = data?.models.find((x) => x.repo_id === repoId);
  if (m && isFasterWhisper(m)) await useModel(m, 'asr', data.asr?.active === 'faster-whisper-isolated' ? 'faster-whisper-isolated' : 'faster-whisper');
  await refresh();
}

function card({ name, note, badges = [], status, actions = [], extra }) {
  const prog = h('div', { class: 'hidden' });
  const node = h('div.mcard' + (status?.kind === 'active' ? '.active' : ''), {},
    h('div.mmain', {}, h('div.mname', {}, name, ...badges), note ? h('div.mnote', {}, note) : null, status?.text ? h('div.mstatus ' + (status.kind || ''), {}, status.text) : null, extra),
    h('div.mact', {}, ...actions.map((a) => (typeof a === 'function' ? a(prog) : a))), prog);
  return node;
}
const blocked = (label) => () => h('button.btn.small', { disabled: true, title: 'This engine cannot run on this server yet' }, label);
const badge = (t, k = '') => h('span.badge' + (k ? '.' + k : ''), {}, t);
function actionBtn(label, cls, fn, tab) {
  return (prog) => { const b = h('button.btn.small' + (cls ? '.' + cls : ''), { onclick: async () => {
    b.disabled = true;
    try { await fn(prog); toast('Done', 'ok'); } catch (e) { toast(e.message, 'bad'); }
    draw(tab);
  } }, label); return b; };
}
const delBtn = (m, tab) => actionBtn('Delete', 'ghost danger', async () => {
  if (!confirm(`Remove ${m.label || m.repo_id} from this server? You can download it again later.`)) throw new Error('Cancelled');
  await json('/models/' + m.repo_id, { method: 'DELETE' }); await refresh();
}, tab);

/* ---------- Speech → Text ---------- */
function asrTab(panel) {
  const { asr, models } = data;
  const active = models.find((m) => m.repo_id === asr?.active_model);
  panel.append(inUseBox(active?.installed ? 'In use' : 'Nothing ready yet', !!active?.installed,
    active?.installed ? `${splitLabel(active.label).name} — ready to transcribe.` : `Pick and download a model below. (The server currently expects ${asr?.active_model || 'a Whisper model'}.)`), tip(TABS[0].help));
  const all = models.filter((m) => m.role === 'ASR' && m.supported !== false);
  const good = all.filter((m) => isFasterWhisper(m) && !isDictation(m)).sort((a, b) => (b.curated - a.curated) || (b.size_gb - a.size_gb));
  const apple = all.filter((m) => isMlx(m)), dict = all.filter((m) => isDictation(m) && !isMlx(m));
  const other = all.filter((m) => !good.includes(m) && !apple.includes(m) && !dict.includes(m));
  const backend = asr?.active === 'faster-whisper-isolated' ? 'faster-whisper-isolated' : 'faster-whisper';
  const mk = (m, usable) => {
    const { name, note } = splitLabel(m.label), isActive = m.repo_id === asr?.active_model && m.installed;
    const acts = [];
    if (!m.installed && !usable) acts.push(blocked('Needs extra software'));
    else if (!m.installed) acts.push(actionBtn(`Download · ${m.size_gb} GB`, 'primary', (p) => installAndUse(m, 'asr', backend, p), 'asr'));
    else { if (!isActive && usable) acts.push(actionBtn('Use this', 'primary', () => useModel(m, 'asr', backend), 'asr')); acts.push(delBtn(m, 'asr')); }
    return card({ name, note, badges: [m.curated ? badge('Recommended', 'ok') : null, isActive ? badge('In use', 'ok') : null, m.size_gb ? badge(`${m.size_gb} GB`) : null].filter(Boolean),
      status: m.installed ? { kind: isActive ? 'active' : '', text: isActive ? 'In use for transcription' : 'Downloaded' } : null, actions: acts });
  };
  panel.append(group('Recommended for dubbing', 'Whisper models — accurate, many languages, work on CPU or GPU.', good.map((m) => mk(m, true)), true),
    group('Other speech engines', 'Need extra software the server does not have yet (see Docs). Listed so you know they exist.', other.map((m) => mk(m, false)), false),
    group('Live dictation only', 'Built for typing by voice, not for dubbing videos.', dict.map((m) => mk(m, false)), false),
    group('Apple Silicon only', 'These only run on a Mac with an Apple chip.', apple.map((m) => mk(m, false)), false));
}

/* ---------- Voice ---------- */
function ttsTab(panel) {
  const { tts, models } = data;
  const active = models.find((m) => m.repo_id === tts?.active_model);
  panel.append(inUseBox(active?.installed ? 'In use' : 'Nothing ready yet', !!active?.installed,
    active?.installed ? `${splitLabel(active.label).name} — ready to create voices.` : 'Download the voice model below. This is required before you can generate a dub.'), tip(TABS[1].help));
  const all = models.filter((m) => m.role === 'TTS' && m.supported !== false);
  const usable = (m) => (m.engines || []).map((id) => engineById(tts?.backends, id)).filter((e) => e?.available);
  const main = all.filter((m) => m.required || m.repo_id === 'k2-fsa/OmniVoice');
  const apple = all.filter((m) => isMlx(m) && !main.includes(m));
  const rest = all.filter((m) => !main.includes(m) && !apple.includes(m));
  const mk = (m) => {
    const { name, note } = splitLabel(m.label), isActive = m.repo_id === tts?.active_model && m.installed, eng = usable(m)[0];
    const engines = (m.engines || []).map((id) => engineById(tts?.backends, id)).filter(Boolean);
    const cloning = engines.some((e) => e.supports_cloning);
    const acts = [];
    if (!m.installed && !eng) acts.push(blocked('Needs setup'));
    else if (!m.installed) acts.push(actionBtn(`Download · ${m.size_gb} GB`, 'primary', (p) => installAndUse(m, 'tts', eng.id, p), 'tts'));
    else { if (!isActive && eng) acts.push(actionBtn('Use this', 'primary', () => useModel(m, 'tts', eng.id), 'tts')); acts.push(delBtn(m, 'tts')); }
    const why = !eng ? (engines.find((e) => e.reason)?.reason || 'Needs extra software.') : null;
    return card({ name, note, badges: [m.required ? badge('Required', 'warn') : null, m.curated ? badge('Recommended', 'ok') : null, cloning ? badge('Clones voices') : null, isActive ? badge('In use', 'ok') : null, badge(`${m.size_gb} GB`)].filter(Boolean),
      status: m.installed ? { kind: isActive ? 'active' : '', text: isActive ? 'In use for dubbing' : 'Downloaded' } : (why ? { kind: 'warn', text: 'Cannot run yet — ' + why } : null), actions: acts });
  };
  panel.append(group('Default voice', null, main.map(mk), true), group('Other voices (advanced)', 'Alternative engines. Most need extra packages installed on the server first.', rest.map(mk), false),
    group('Apple Silicon only', 'These only run on a Mac with an Apple chip.', apple.map(mk), false));
}

/* ---------- Translation ---------- */
function translationTab(panel) {
  const t = data.translation, list = t?.engines || [];
  const act = list.find((e) => e.id === t?.active);
  panel.append(inUseBox('Default translator', !!act?.ready, act ? `${act.display_name}${act.ready ? ' — ready' : ' — not set up'}` : 'None selected'), tip(TABS[2].help));
  const cats = { offline: ['Works offline', 'No internet needed once language packs are downloaded.'], online: ['Online services', 'Send text to a web service; may need an API key.'], llm: ['AI (LLM) translators', 'Most natural wording. Configure TRANSLATE_* in your .env file or add a provider in Settings.'] };
  for (const [cat, [title, hint]] of Object.entries(cats)) {
    const items = list.filter((e) => e.category === cat).map((e) => card({ name: e.display_name, note: e.notes,
      badges: [e.id === t.active ? badge('Default', 'ok') : null, e.ready ? badge('Ready', 'ok') : badge('Not set up', 'warn')].filter(Boolean),
      status: !e.ready && e.availability_reason ? { kind: 'warn', text: e.availability_reason } : null,
      actions: e.ready && e.id !== t.active ? [actionBtn('Make default', 'primary', async () => { await json('/engines/translation/select', { method: 'POST', body: { engine_id: e.id } }); await refresh(); }, 'translate')] : [] }));
    panel.append(group(title, hint, items, cat === 'offline'));
  }
}

/* ---------- Speakers ---------- */
function speakersTab(panel) {
  const d = data.diar, opts = d?.options || [];
  panel.append(inUseBox('Speaker detection', !!opts.find((o) => o.id === d?.active)?.installed, opts.find((o) => o.id === d?.active)?.installed ? 'Ready.' : 'Optional. Without it every line is “Speaker 1” (you can still rename speakers by hand).'), tip(TABS[3].help));
  panel.append(...opts.map((o) => {
    const m = data.models.find((x) => x.repo_id === o.model);
    const acts = [];
    if (!o.installed && m) acts.push(actionBtn(`Download · ${m.size_gb} GB`, 'primary', async (p) => { await installAndUse(m, null, null, p); }, 'speakers'));
    if (o.installed && o.id !== d.active) acts.push(actionBtn('Use this', 'primary', async () => { await json('/engines/diarisation/select', { method: 'POST', body: { engine_id: o.id } }); await refresh(); }, 'speakers'));
    return card({ name: o.label, note: o.model, badges: [o.id === d.active ? badge('In use', 'ok') : null, o.installed ? badge('Ready', 'ok') : null, m ? badge(`${m.size_gb} GB`) : null].filter(Boolean),
      status: !o.installed ? { kind: 'warn', text: o.reason || 'Not installed' } : null, actions: acts });
  }));
}

/* ---------- Access ---------- */
async function accessTab(panel) {
  const tok = await safe('/api/settings/hf-token/state');
  const input = h('input', { type: 'password', placeholder: 'hf_…', autocomplete: 'off', 'aria-label': 'Hugging Face token' });
  panel.append(
    h('div.mcard', {}, h('div.mmain', {}, h('div.mname', {}, 'Hugging Face token', tok?.active ? badge('Saved', 'ok') : badge('Not set')),
      h('div.mnote', {}, 'A free token from huggingface.co/settings/tokens. Needed for some models (for example pyannote speaker detection).'),
      h('div.inline', { style: 'margin-top:.6rem' }, input, h('button.btn', { onclick: async () => {
        if (!input.value.trim()) return;
        try { await json('/api/settings/hf-token', { method: 'POST', body: { token: input.value.trim() } }); toast('Token saved', 'ok'); input.value = ''; draw('access'); } catch (e) { toast(e.message, 'bad'); }
      } }, 'Save')))),
    h('div.mcard', {}, h('div.mmain', {}, h('div.mname', {}, 'Disk space'),
      h('div.mnote', {}, `${data.disk ?? '?'} GB free. Models are stored in `, h('code', {}, data.dir || '?'), '. Change the folder with HF_HOME in your .env file.'),
      data.disk != null && data.disk < 10 ? h('div.mstatus.warn', {}, 'Low space — voice and speech models need several GB.') : null)));
}
