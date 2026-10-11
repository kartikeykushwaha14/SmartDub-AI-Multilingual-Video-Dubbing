// Step 3 — choose target language(s), translator and options, then translate (or paste your own).
import { json } from '../api.js';
import { state, notify, langName, trOf, history } from '../state.js';
import { h, banner, busyBlock, toast, put, add } from '../util.js';
import { langOptions } from './upload.js';
import { openDialog } from '../models.js';

const QUALITY = [
  ['fast', 'Fast', 'Quick, close to word-for-word.'],
  ['autofit', 'Autofit', 'Rewrites lines so they fit the timing (needs an AI translator).'],
  ['cinematic', 'Cinematic', 'Most natural phrasing: translate → reflect → adapt (needs an AI translator).'],
];
// Regional variants that meaningfully change vocabulary/grammar (same list the backend has hints for).
const DIALECTS = { es: ['es-ES', 'es-MX', 'es-AR', 'es-CO', 'es-CL'], pt: ['pt-BR', 'pt-PT'], en: ['en-US', 'en-GB', 'en-AU', 'en-IN'],
  fr: ['fr-FR', 'fr-CA', 'fr-BE'], de: ['de-DE', 'de-AT', 'de-CH'], ar: ['ar-EG', 'ar-SA', 'ar-MA'], nl: ['nl-NL', 'nl-BE'] };
const dialectLabel = (code) => { try { const [l, r] = code.split('-'); return `${new Intl.DisplayNames(['en'], { type: 'language' }).of(l)} (${new Intl.DisplayNames(['en'], { type: 'region' }).of(r)})`; } catch { return code; } };
let engines = null;

export async function render(root, ctx) {
  root.replaceChildren();
  if (!engines) { try { engines = await json('/engines/translation'); } catch { engines = { engines: [], active: 'argos' }; } }
  const list = engines.engines || [];
  const llmReady = list.some((e) => e.category === 'llm' && e.ready);
  if (state.autoGlossary == null) state.autoGlossary = true;
  if (state.condense == null) state.condense = false;
  if (!state.view || !state.targets.some((t) => t.code === state.view)) state.view = state.targets[0].code;

  /* --- targets (multi-language) --- */
  const chips = h('div', { style: 'display:flex;gap:.4rem;flex-wrap:wrap;margin:.5rem 0' });
  const addSel = h('select', { 'aria-label': 'Add another language' }, h('option', { value: '' }, '+ Add another language'), langOptions(''));
  const target = h('select', { id: 'tgt' }, langOptions(state.targets[0].code));
  const dialect = h('select', { id: 'dia', 'aria-label': 'Regional dialect' });
  function drawTargets() {
    put(chips, state.targets.map((t, i) => h('span.chip.ok', {}, t.name, i ? h('button', { type: 'button', 'aria-label': `Remove ${t.name}`, style: 'border:0;background:none;cursor:pointer;color:inherit;font-weight:700', onclick: () => { state.targets.splice(i, 1); drawTargets(); } }, '×') : null)));
    const opts = DIALECTS[state.targets[0].code] || [];
    dialect.replaceChildren(h('option', { value: '' }, 'Default'), ...opts.map((c) => h('option', { value: c, selected: c === state.dialect }, dialectLabel(c))));
    dialect.disabled = !opts.length; if (!opts.includes(state.dialect)) state.dialect = '';
    dialect.title = opts.length ? 'Regional vocabulary and grammar, e.g. Argentina → “vos sos”' : 'No regional variants for this language';
  }
  target.onchange = () => { const code = target.value; state.targets[0] = { code, name: langName(code) }; state.targets = state.targets.filter((t, i) => i === 0 || t.code !== code); state.view = code; drawTargets(); };
  addSel.onchange = () => { const code = addSel.value; addSel.value = ''; if (code && !state.targets.some((t) => t.code === code)) { state.targets.push({ code, name: langName(code) }); drawTargets(); } };
  dialect.onchange = () => { state.dialect = dialect.value; };

  /* --- translator + style + options --- */
  const engine = h('select', { id: 'eng' }, ['offline', 'online', 'llm'].map((cat) =>
    h('optgroup', { label: { offline: 'Works offline', online: 'Online services', llm: 'AI (LLM)' }[cat] },
      list.filter((e) => e.category === cat).map((e) => h('option', { value: e.id, selected: e.id === (state.engine || engines.active) }, `${e.display_name}${e.ready ? '' : ' — not set up'}`)))));
  const note = h('p.muted');
  const showNote = () => { const e = list.find((x) => x.id === engine.value); note.textContent = e ? (e.notes || '') + (!e.ready && e.availability_reason ? ` (${e.availability_reason})` : '') : ''; };
  engine.onchange = () => { state.engine = engine.value; showNote(); }; showNote();
  let quality = state.quality || 'fast';
  const qBox = h('div.choice-grid', {}, QUALITY.map(([v, t, d]) => h('label.choice', {}, h('input', { type: 'radio', name: 'q', value: v, checked: v === quality, onchange: () => { quality = v; state.quality = v; } }), h('b', {}, t), h('span', {}, d))));
  const toggle = (label, hint, key) => h('label', { style: 'display:flex;gap:.6rem;align-items:flex-start;font-weight:400' },
    h('input', { type: 'checkbox', style: 'width:auto;margin-top:.3rem', checked: !!state[key], onchange: (e) => { state[key] = e.target.checked; } }), h('span', {}, h('b', {}, label), h('br'), h('small.muted', {}, hint)));
  const instr = h('textarea', { placeholder: 'e.g. “Use informal language. Keep product names in English.”', rows: 2 }, state.instructions || '');
  instr.oninput = () => { state.instructions = instr.value; };
  const out = h('div'), glossary = h('div'), result = h('div');
  const go = h('button.btn.primary.big', { onclick: translate }, state.translated ? 'Translate again' : 'Translate');

  async function glossaryDraw() {
    let terms = []; try { terms = await json('/glossary/' + encodeURIComponent(state.jobId)); } catch { /* none yet */ }
    const s = h('input', { placeholder: 'Original term' }), t = h('input', { placeholder: 'Translate as…' });
    glossary.replaceChildren(
      terms.length ? h('table.simple', {}, terms.map((x) => h('tr', {}, h('td', {}, x.source), h('td', {}, '→ ' + x.target),
        h('td', {}, h('button.btn.small.ghost.danger', { onclick: async () => { await json(`/glossary/${encodeURIComponent(state.jobId)}/${x.id}`, { method: 'DELETE' }).catch((e) => toast(e.message, 'bad')); glossaryDraw(); } }, 'Remove'))))) : h('p.muted', {}, 'No glossary terms yet.'),
      h('div.inline', { style: 'margin-top:.6rem' }, s, t, h('button.btn', { onclick: async () => {
        if (!s.value.trim() || !t.value.trim()) return;
        try { await json('/glossary/' + encodeURIComponent(state.jobId), { method: 'POST', body: { source: s.value.trim(), target: t.value.trim(), note: '' } }); glossaryDraw(); }
        catch (e) { toast(e.message, 'bad'); } } }, 'Add')));
  }

  async function ensureArgosPack(b, code) {
    const body = { source_lang: state.sourceLang || 'en', target_langs: [code], job_id: state.jobId };
    const st = await json('/engines/translation/argos/packs/status', { method: 'POST', body });
    if ((st.pairs || []).every((p) => p.installed)) return;
    b.set(`Downloading the Argos language pack for ${langName(code)} (one time)…`);
    await json('/engines/translation/argos/packs/install', { method: 'POST', body });
  }

  async function translate() {
    state.engine = engine.value; state.instructions = instr.value;
    go.disabled = true; out.replaceChildren(); const b = busyBlock('Preparing…'); out.append(b.el);
    const failed = [], noLlm = [];
    const terms = await json('/glossary/' + encodeURIComponent(state.jobId)).catch(() => []);
    for (const [n, t] of state.targets.entries()) {
      try {
        if (engine.value === 'argos') await ensureArgosPack(b, t.code);
        b.set(`Translating to ${t.name}${state.targets.length > 1 ? ` (${n + 1}/${state.targets.length})` : ''}…`);
        const sameBase = state.dialect && state.dialect.split('-')[0] === t.code;
        const r = await json('/dub/translate', { method: 'POST', body: {
          job_id: state.jobId, source_lang: state.sourceLang || undefined, target_lang: t.code, provider: engine.value, quality,
          translation_instructions: instr.value || undefined, auto_glossary: state.autoGlossary, reflect: quality !== 'fast', condense: state.condense,
          dialect: sameBase ? state.dialect : undefined,
          glossary: terms.length ? terms.map((x) => ({ source: x.source, target: x.target, note: x.note || '' })) : undefined,
          segments: state.segments.map((s) => ({ id: s.id, text: s.text, start: s.start, end: s.end, slot_seconds: s.end - s.start })),
        } });
        const rows = new Map(r.translated.map((x) => [String(x.id), x]));
        let bad = 0;
        state.segments.forEach((s) => { s.tr = s.tr || {}; const row = rows.get(String(s.id)); if (!row) return; if (row.error) bad++; else s.tr[t.code] = row.text; });
        if (bad === state.segments.length) throw new Error('No line could be translated.');
        if (r.cinematic_skipped === 'no-llm-configured') noLlm.push(t.name);
      } catch (e) { failed.push(`${t.name}: ${e.message}`); }
    }
    state.translated = state.targets.some((t) => state.segments.some((s) => trOf(s, t.code)));
    notify();
    const msgs = [];
    if (failed.length) msgs.push(banner('bad', `Could not translate ${failed.length} language${failed.length > 1 ? 's' : ''}`, failed.join('  ·  '),
      h('button.btn.small', { onclick: () => { state.segments.forEach((s) => { s.tr = s.tr || {}; state.targets.forEach((t) => { if (!s.tr[t.code]) s.tr[t.code] = s.text; }); }); state.translated = true; notify(); drawResult(); toast('Source text copied in — now type or paste your translation.'); } }, 'Write it myself'),
      h('button.btn.small', { onclick: () => openDialog('translate') }, 'Translator setup')));
    if (state.translated && !failed.length) msgs.push(banner('ok', 'Translation done', 'Read through it and fix anything you like.'));
    if (noLlm.length) msgs.push(banner('warn', 'No AI translator is set up', 'Used the fast translator instead for: ' + noLlm.join(', ')));
    out.replaceChildren(...msgs); drawResult(); go.textContent = 'Translate again'; go.disabled = false;
  }

  /* --- results + paste translation --- */
  function drawResult() {
    result.replaceChildren();
    if (!state.translated) return;
    const view = state.view, vname = langName(view);
    const tabs = state.targets.length > 1 ? h('div.tabs', { role: 'tablist' }, state.targets.map((t) => h('button', { role: 'tab', type: 'button', 'aria-selected': t.code === view ? 'true' : 'false', onclick: () => { state.view = t.code; drawResult(); } }, t.name))) : null;
    add(result, h('h3', {}, `Translation · ${vname}`), tabs,
      h('div.actions', { style: 'margin:.2rem 0 .8rem' }, h('button.btn.small', { onclick: () => pasteDialog(view, drawResult) }, '📋 Paste a translation'), h('span.muted', {}, 'Use text from ChatGPT, DeepL or a human translator.')),
      ...state.segments.map((s, i) => {
        s.tr = s.tr || {};
        const ta = h('textarea', { rows: 2, 'aria-label': `Line ${i + 1} translation` }, s.tr[view] ?? ''); ta.oninput = () => { s.tr[view] = ta.value; };
        return h('div.seg', { style: 'grid-template-columns:2.2rem 1fr 1fr' }, h('div.idx', {}, i + 1), h('div.src', {}, s.text), ta);
      }),
      h('div.actions', {}, h('span.grow'), h('button.btn.primary.big', { onclick: () => {
        const missing = state.targets.filter((t) => !state.segments.some((s) => trOf(s, t.code))).map((t) => t.name);
        if (missing.length) { toast(`No translation yet for: ${missing.join(', ')}`, 'bad'); return; }
        ctx.go(4);
      } }, 'Continue to voices →')));
  }

  root.append(h('div.card', {},
    h('h2', {}, 'Step 3 · Translate'),
    h('p.lead', {}, `Your video is in ${state.sourceLang ? langName(state.sourceLang) : 'its original language'}. Choose the language(s) to dub into.`),
    h('div.row', {}, h('div', {}, h('label', { for: 'tgt' }, 'Dub into'), target), h('div', {}, h('label', { for: 'dia' }, 'Dialect'), dialect)),
    h('label', {}, 'Dubbing into'), chips, addSel, h('p.muted', {}, 'Add several languages to make several dubs in one go.'),
    h('div.row', { style: 'margin-top:1rem' }, h('div', {}, h('label', { for: 'eng' }, 'Translator'), engine, note,
      h('button.btn.small.ghost', { type: 'button', onclick: () => openDialog('translate') }, 'Translator setup…'))),
    h('label', {}, 'Quality'), qBox,
    !llmReady ? h('p.muted', { style: 'margin-top:.5rem' }, 'Tip: Autofit and Cinematic need an AI translator. Add one in .env (TRANSLATE_*) to use them.') : null,
    h('div.stack', { style: 'margin-top:1rem' },
      toggle('Auto glossary', 'One extra AI pass reads the whole transcript and pins consistent translations for names and key terms.', 'autoGlossary'),
      toggle('Suggest shorter lines', 'When a translated line is predicted not to fit its time slot, ask the AI for a shorter rewrite (needs an AI translator).', 'condense')),
    h('details.adv', {}, h('summary', {}, 'Instructions & glossary'),
      h('label', {}, 'Instructions for the translator'), instr,
      h('label', { style: 'margin-top:1rem' }, 'Glossary (always translate these terms the same way)'), glossary),
    h('div.actions', {}, h('button.btn', { onclick: () => ctx.go(2) }, '← Back'), h('span.grow'),
      h('button.btn', { onclick: () => pasteDialog(state.view, () => { state.translated = true; drawResult(); notify(); }) }, '📋 Paste translation instead'), go),
    out), result);
  drawTargets(); drawResult(); glossaryDraw();
}

/* ---------- Paste Translation ---------- */
const stamp = (t) => { const m = t.trim().replace(',', '.').match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/); return m ? (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3] : null; };

/** Returns {mode, texts: string[] (aligned to segments, '' = unmatched), used, total}. */
export function parsePasted(raw, segs) {
  const text = raw.replace(/\r/g, '').replace(/^WEBVTT.*\n/, '').trim(), out = segs.map(() => '');
  if (/-->/.test(text)) {
    const cues = text.split(/\n\s*\n/).map((b) => {
      const lines = b.split('\n').map((l) => l.trim()).filter(Boolean), k = lines.findIndex((l) => l.includes('-->'));
      if (k < 0) return null; const [a, z] = lines[k].split('-->').map((x) => stamp(x.split(/\s/)[0]));
      return a == null || z == null ? null : { a, z, text: lines.slice(k + 1).join(' ').replace(/<[^>]+>/g, '').trim() };
    }).filter(Boolean);
    let used = 0;
    for (const c of cues) {
      let best = -1, bestOv = 0;
      segs.forEach((s, i) => { const ov = Math.min(c.z, s.end) - Math.max(c.a, s.start); if (ov > bestOv) { bestOv = ov; best = i; } });
      if (best >= 0 && c.text) { out[best] = (out[best] ? out[best] + ' ' : '') + c.text; used++; }
    }
    return { mode: 'Timestamped (SRT/VTT)', texts: out, used, total: cues.length };
  }
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length && lines.filter((l) => /^\d+[.):]\s+\S/.test(l)).length >= Math.max(1, Math.floor(lines.length * 0.6))) {
    let used = 0;
    for (const l of lines) { const m = l.match(/^(\d+)[.):]\s+(.*)$/); if (m && +m[1] >= 1 && +m[1] <= segs.length) { out[+m[1] - 1] = m[2]; used++; } }
    return { mode: 'Numbered lines', texts: out, used, total: lines.length };
  }
  lines.slice(0, segs.length).forEach((l, i) => { out[i] = l; });
  return { mode: 'One line per segment', texts: out, used: Math.min(lines.length, segs.length), total: lines.length };
}

function pasteDialog(code, done) {
  const ta = h('textarea', { rows: 8, placeholder: 'Paste subtitles (SRT/VTT), numbered lines (1. …), or one translated line per segment…', 'aria-label': 'Pasted translation' });
  const info = h('p.muted'), preview = h('div', { style: 'max-height:240px;overflow:auto' });
  const file = h('input', { type: 'file', accept: '.srt,.vtt,.txt', 'aria-label': 'Load a subtitle file' });
  const apply = h('button.btn.primary', { disabled: true }, 'Apply');
  const dlg = h('dialog', { 'aria-label': 'Paste a translation' }, h('div.head', {}, h('h2', {}, `Paste a translation · ${langName(code)}`), h('button.btn.small', { onclick: () => dlg.close() }, 'Close')),
    h('p.muted', {}, 'It is matched to your lines by timestamp, line number, or order.'), ta, h('div.inline', { style: 'margin:.6rem 0' }, file), info, preview, h('div.actions', {}, apply));
  let parsed = null;
  const run = () => {
    if (!ta.value.trim()) { parsed = null; info.textContent = ''; preview.replaceChildren(); apply.disabled = true; return; }
    parsed = parsePasted(ta.value, state.segments);
    const matched = parsed.texts.filter(Boolean).length;
    info.textContent = `${parsed.mode} · ${state.segments.length} lines · ${matched} matched · ${Math.max(0, parsed.total - parsed.used)} pasted line(s) unused`;
    preview.replaceChildren(h('table.simple', {}, state.segments.slice(0, 40).map((s, i) => h('tr', {}, h('td.muted', {}, i + 1), h('td', {}, parsed.texts[i] || h('span.muted', {}, 'no match — left unchanged'))))));
    apply.disabled = matched === 0;
  };
  ta.oninput = run;
  file.onchange = async () => { if (file.files[0]) { ta.value = await file.files[0].text(); run(); } };
  apply.onclick = () => {
    state.segments.forEach((s, i) => { s.tr = s.tr || {}; if (parsed.texts[i]) s.tr[code] = parsed.texts[i]; });
    state.translated = true; dlg.close(); toast(`Applied ${parsed.texts.filter(Boolean).length} lines`, 'ok'); done();
  };
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); ta.focus();
}
