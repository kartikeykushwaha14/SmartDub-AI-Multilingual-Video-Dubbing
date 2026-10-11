// Step 4 — pick voices and timing, preview lines, generate the dub (one or many languages).
import { json, request, stream } from '../api.js';
import { state, notify, speakers, trOf, langName } from '../state.js';
import { h, banner, busyBlock, describeEvent, toast, put, add } from '../util.js';
import { openDialog, refresh } from '../models.js';

// Same four timing modes as the original app. "Lip sync" is the original name for strict_slot.
const TIMING = [
  ['strict_slot', 'Lip sync', 'Fits every line into the exact time slot of the original, speeding up or slowing down slightly (pitch kept) so speech starts and ends when the original did. Video untouched. This matches timing only — it does not re-animate lips.'],
  ['concise', 'Concise', 'Keeps natural speaking speed. If a translated line is too long for its slot, generation stops at that line so you can shorten it.'],
  ['smart_fit', 'Smart Fit', 'Splits the difference: slightly speeds up the audio (pitch kept, up to 1.5×) and slightly slows that part of the video (up to 2×). Export re-encodes the video.'],
  ['stretch_video', 'Stretch Video', 'Keeps natural speech and slows that part of the video so everything fits. Export re-encodes the video.'],
];
const VOICE_MATCH = [
  ['per_line', 'Per line', 'Each line clones from a clip of its own source audio. Best match to each line’s delivery, but the voice can drift from line to line.'],
  ['consistent', 'Consistent', 'Every line of a speaker clones from one shared reference. Steadier voice across the whole dub.'],
];
const QUALITY = [['', 'Automatic', 'Chosen for your computer'], ['8', 'Draft', 'Fastest, rougher'], ['16', 'Good', 'Balanced'], ['32', 'Best', 'Slowest, cleanest']];
const autoId = (spk) => 'auto:' + ([...String(spk || '').toLowerCase()].map((c) => (/[\p{L}\p{N}]/u.test(c) ? c : (c === ' ' || c === '-' ? '_' : ''))).join('') || 'speaker');

const opts = state.dubOpts || (state.dubOpts = { timing: 'strict_slot', quality: '', speed: 1, voiceMatch: 'per_line', voice: {}, style: {} });

export async function render(root, ctx) {
  root.replaceChildren();
  let profiles = []; try { profiles = await json('/profiles'); } catch { /* optional */ }
  const spks = speakers().length ? speakers() : [''];
  if (!state.view || !state.targets.some((t) => t.code === state.view)) state.view = state.targets[0].code;

  /* --- speaker voices --- */
  const cards = spks.map((spk) => {
    const sel = h('select', { 'aria-label': `Voice for ${spk || 'the speaker'}` },
      h('option', { value: autoId(spk) }, '🎙 Clone the original voice'), h('option', { value: '' }, '🔈 Default voice'),
      profiles.length ? h('optgroup', { label: 'Saved voices' }, profiles.map((p) => h('option', { value: p.id }, p.name))) : null);
    sel.value = opts.voice[spk] ?? (state.hasClones ? autoId(spk) : ''); if (sel.value !== (opts.voice[spk] ?? sel.value)) sel.value = '';
    sel.onchange = () => { opts.voice[spk] = sel.value; }; opts.voice[spk] = sel.value;
    const style = h('input', { placeholder: 'e.g. warm, calm, upbeat (optional)', value: opts.style[spk] || '' }); style.oninput = () => { opts.style[spk] = style.value; };
    return h('div.speaker-card', {}, h('div.who', {}, spk || 'Speaker'), h('div', {}, h('label', {}, 'Voice'), sel), h('div', {}, h('label', {}, 'Delivery style'), style));
  });

  const radio = (name, items, cur, set) => h('div.choice-grid', {}, items.map(([v, t, d]) =>
    h('label.choice', {}, h('input', { type: 'radio', name, value: v, checked: String(v) === String(cur), onchange: () => set(v) }), h('b', {}, t), h('span', {}, d))));
  const speed = h('input', { type: 'range', min: '0.7', max: '1.3', step: '0.05', value: opts.speed });
  const speedLbl = h('span', {}, opts.speed.toFixed(2) + '×');
  speed.oninput = () => { opts.speed = +speed.value; speedLbl.textContent = opts.speed.toFixed(2) + '×'; };

  const status = h('div'), lines = h('div');
  const go = h('button.btn.primary.big', { onclick: () => generate() }, state.tracks.length ? 'Generate again' : `Generate ${state.targets.length > 1 ? state.targets.length + ' dubs' : 'the dub'}`);
  const changedBtn = h('button.btn', { onclick: () => generate(null, true) });

  const segInputs = (s, code) => ({ text: trOf(s, code), instruct: [opts.style[s.speaker_id || ''], s.instruct].filter(Boolean).join(', '), profile_id: s.profile_id || opts.voice[s.speaker_id || ''] || '' });
  const changedIds = (code) => state.segments.filter((s) => trOf(s, code).trim() && trOf(s, code) !== state.genText[code]?.[s.id]).map((s) => s.id);
  const dubbed = (code) => state.tracks.includes(code);

  async function generate(onlyIds, changedOnly) {
    go.disabled = changedBtn.disabled = true; status.replaceChildren();
    const ready = await refresh();
    if (!ready.tts) {
      status.append(banner('warn', 'The voice model is not installed yet', 'Download it once, then press Generate again.', h('button.btn.primary', { onclick: () => openDialog('tts') }, 'Set up the voice')));
      go.disabled = changedBtn.disabled = false; return;
    }
    const b = busyBlock('Starting…'); status.append(b.el);
    const codes = onlyIds ? [state.view] : state.targets.map((t) => t.code), failed = [];
    for (const [n, code] of codes.entries()) {
      const ids = changedOnly ? changedIds(code) : onlyIds;
      if (changedOnly && !ids.length && dubbed(code)) continue;
      const label = codes.length > 1 ? ` ${langName(code)} (${n + 1}/${codes.length})` : '';
      try {
        const segs = state.segments;
        const { task_id } = await json('/dub/generate/' + encodeURIComponent(state.jobId), { method: 'POST', body: {
          segments: segs.map((s) => { const i = segInputs(s, code); return { start: s.start, end: s.end, text: i.text, instruct: i.instruct, profile_id: i.profile_id, cue_source_id: s.cue_source_id || undefined }; }),
          segment_ids: segs.map((s) => s.id), regen_only: dubbed(code) && ids?.length ? ids : null,
          language: langName(code), language_code: code, num_step: opts.quality ? +opts.quality : undefined, guidance_scale: 2, speed: opts.speed,
          timing_strategy: opts.timing, voice_match: opts.voiceMatch, preview: false } });
        await stream('/tasks/stream/' + task_id, (e) => {
          if (e.type === 'error' || e.type === 'cancelled') { const err = new Error(e.error || e.detail || e.reason || e.message || 'Generation failed.'); err.event = e; throw err; }
          const total = e.total || e.segments_total, i = e.index ?? e.segments_processed ?? e.done, d = describeEvent(e);
          if (total && typeof i === 'number') b.set(`Creating voice${label}… line ${Math.min(i + 1, total)} of ${total}`, (i / total) * 100); else if (d.msg) b.set(d.msg + label, d.pct);
          if (e.type === 'done') {
            state.tracks = [...new Set([...(state.tracks || []), ...(Array.isArray(e.tracks) ? e.tracks : []), code])];
            state.syncScores[code] = Array.isArray(e.sync_scores) ? e.sync_scores : []; (state.fitStatus ||= {})[code] = e.fit_status || [];
            state.genText[code] = Object.fromEntries(segs.map((s) => [s.id, trOf(s, code)]));
          }
          return e.type === 'done';
        });
      } catch (e) { failed.push(`${langName(code)}: ${friendly(e)}`); }
    }
    put(status, failed.length ? banner('bad', `Generation failed for ${failed.length} language${failed.length > 1 ? 's' : ''}`, failed.join('  ·  ')) : banner('ok', 'Your dub is ready', 'Listen to the lines below, fix any you dislike, then export.'));
    go.textContent = 'Generate again'; go.disabled = false; notify(); drawLines();
  }

  /* --- per-line list: edit, hear a preview, see how it fits, re-create --- */
  function fitBadge(code, i) {
    const f = state.fitStatus?.[code]?.[i], ratio = state.syncScores[code]?.[i];
    if (f?.status === 'fits') return h('span.badge.ok', { title: 'Fits its time slot' }, 'fits');
    if (f?.status === 'video_stretched') return h('span.badge.warn', {}, `video stretched ${f.stretch_ratio}×`);
    if (f?.status === 'audio_slowed') return h('span.badge.warn', {}, `slowed ${f.audio_rate ?? ''}×`);
    if (f?.status) return h('span.badge.warn', {}, f.status.replace(/_/g, ' ') + (f.overflow_s ? ` +${f.overflow_s}s` : ''));
    if (typeof ratio === 'number') return h('span.badge' + (ratio <= 1.02 ? '.ok' : ratio <= 1.25 ? '.warn' : '.bad'), { title: 'Natural speech length ÷ time available' }, `${ratio.toFixed(2)}× of slot`);
    return null;
  }
  async function hear(s, slot) {
    const code = state.view, btn = slot.querySelector('button'), reset = () => { btn.disabled = false; btn.textContent = '🔊 Hear'; };
    btn.disabled = true; btn.textContent = '…';
    try {
      const ready = await refresh();
      if (!ready.tts) { toast('Install the voice model first (Models → Voice).', 'bad'); reset(); openDialog('tts'); return; }
      const i = segInputs(s, code);
      const res = await request('/dub/preview-segment/' + encodeURIComponent(state.jobId), { method: 'POST', body: { segment_id: s.id, text: i.text, language: code, instruct: i.instruct || undefined, profile_id: i.profile_id || undefined,
        speed: opts.speed || 1, duration: opts.timing === 'strict_slot' ? Math.max(0.3, s.end - s.start) : undefined } });
      if (!res.ok) { let m = `Preview failed (${res.status})`; try { const j = await res.json(); m = j.detail?.message || j.detail || m; } catch { /* not json */ } throw new Error(typeof m === 'string' ? m : JSON.stringify(m)); }
      const url = URL.createObjectURL(await res.blob());
      put(slot, h('audio', { controls: true, autoplay: true, src: url, style: 'width:100%;height:34px' }));
    } catch (e) { toast(e.message, 'bad'); reset(); }
  }
  function drawLines() {
    const code = state.view, tabs = state.targets.length > 1 ? h('div.tabs', { role: 'tablist' }, state.targets.map((t) => h('button', { role: 'tab', type: 'button', 'aria-selected': t.code === code ? 'true' : 'false', onclick: () => { state.view = t.code; drawLines(); } }, t.name + (dubbed(t.code) ? ' ✓' : '')))) : null;
    const nChanged = dubbed(code) ? changedIds(code).length : 0;
    changedBtn.textContent = `Re-create ${nChanged} changed line${nChanged === 1 ? '' : 's'}`; changedBtn.classList.toggle('hidden', !nChanged);
    put(lines, h('h3', {}, dubbed(code) ? 'Listen & fix' : 'Lines to dub'), tabs, state.segments.map((s, i) => {
      const ta = h('textarea', { rows: 2, 'aria-label': `Line ${i + 1} (${langName(code)})` }, trOf(s, code));
      ta.oninput = () => { s.tr = s.tr || {}; s.tr[code] = ta.value; };
      ta.onchange = () => drawLines();
      const slot = h('div', {}, h('button.btn.small', { type: 'button', onclick: () => hear(s, slot) }, '🔊 Hear'));
      const gen = dubbed(code) ? h('audio', { controls: true, preload: 'none', src: `/dub/preview/${encodeURIComponent(state.jobId)}/${i}?lang=${code}`, style: 'width:100%;height:34px' }) : null;
      const edited = dubbed(code) && trOf(s, code) !== state.genText[code]?.[s.id];
      return h('div.seg', { style: 'grid-template-columns:2.2rem 1fr auto' }, h('div.idx', {}, i + 1),
        h('div.body', {}, h('div.meta', {}, h('small.muted', {}, s.speaker_id || 'Speaker'), dubbed(code) ? fitBadge(code, i) : null, edited ? h('span.badge.warn', {}, 'edited') : null), ta, gen, slot),
        h('div.tools', {}, dubbed(code) ? h('button.btn.small', { title: 'Re-create just this line', onclick: () => generate([s.id]) }, '↻') : null));
    }), dubbed(code) ? h('div.actions', {}, changedBtn, h('span.grow'), h('button.btn.primary.big', { onclick: () => ctx.go(5) }, 'Continue to export →')) : null);
  }

  root.append(h('div.card', {},
    h('h2', {}, 'Step 4 · Voices & timing'),
    h('p.lead', {}, `Choose who speaks each line in ${state.targets.map((t) => t.name).join(', ')}. “Clone the original voice” makes the dub sound like the person in your video.`),
    ...cards,
    h('h3', { style: 'margin-top:1.4rem' }, 'Timing'), h('p.muted', {}, 'What should happen when the translated speech is longer or shorter than the original?'),
    radio('timing', TIMING, opts.timing, (v) => { opts.timing = v; }),
    h('details.adv', {}, h('summary', {}, 'Voice match, quality & speed'),
      h('label', {}, 'Voice match'), radio('vm', VOICE_MATCH, opts.voiceMatch, (v) => { opts.voiceMatch = v; }),
      h('label', { style: 'margin-top:1rem' }, 'Voice quality'), radio('qual', QUALITY, opts.quality, (v) => { opts.quality = v; }),
      h('div', { style: 'margin-top:1rem;max-width:22rem' }, h('label', {}, 'Speaking speed ', speedLbl), speed)),
    h('div.actions', {}, h('button.btn', { onclick: () => ctx.go(3) }, '← Back'), h('span.grow'), go), status), h('div.card', {}, lines));
  drawLines();
}

function friendly(e) {
  const ev = e.event || {}, msg = e.message || 'Generation failed.';
  if (/timing_overflow/.test(ev.error_code || '') || /timing_overflow/.test(msg))
    return `Line ${typeof ev.segment === 'number' ? ev.segment + 1 : '?'} is too long for its time slot. Shorten it, or switch timing to Lip sync, Smart Fit or Stretch Video.`;
  if (/not (installed|ready|available)|missing|download/i.test(msg) && /model|tts|omnivoice/i.test(msg)) return msg + ' — open Models → Voice and install the voice model.';
  return msg;
}
