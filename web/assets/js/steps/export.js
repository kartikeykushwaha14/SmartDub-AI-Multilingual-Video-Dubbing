// Step 5 — download the finished dub.
import { request } from '../api.js';
import { state, langName } from '../state.js';
import { h, banner, busyBlock, saveBlob } from '../util.js';

const FORMATS = [
  ['mp4', '🎬 Video (MP4)', 'Your video with the new voice. The original audio is kept as a second track.'],
  ['wav', '🔊 Audio (WAV)', 'Lossless dubbed audio.'],
  ['mp3', '🎧 Audio (MP3)', 'Smaller dubbed audio file.'],
  ['srt', '💬 Subtitles (SRT)', 'Translated subtitles, works everywhere.'],
  ['vtt', '💬 Subtitles (VTT)', 'Web-friendly subtitles.'],
  ['clips', '📦 Each line (ZIP)', 'Every generated line as a numbered WAV — good for review, voice-over post, or datasets.'],
  ['stems', '📦 Stems (ZIP)', 'Isolated voice and background (music/FX) as separate WAVs.'],
];
const o = state.exportOpts || (state.exportOpts = { format: 'mp4', bg: true, burn: false, dual: false, karaoke: false, bitrate: '192' });

/** Same endpoint/query contract the backend documents for each format. */
function buildUrl(format, track) {
  const id = encodeURIComponent(state.jobId), q = new URLSearchParams();
  if (format === 'mp4') {
    q.set('include_tracks', state.tracks.join(',')); q.set('default_track', track);
    q.set('preserve_bg', String(o.bg)); q.set('burn_subs', String(o.burn)); q.set('dual', String(o.dual)); q.set('karaoke', String(o.karaoke && !o.dual));
    return { path: `/dub/download/${id}?${q}`, ext: 'mp4' };
  }
  q.set('lang', track);
  if (format === 'wav' || format === 'mp3') {
    q.set('preserve_bg', String(o.bg)); if (format === 'mp3') q.set('bitrate', o.bitrate + 'k');
    return { path: `/dub/${format === 'wav' ? 'download-audio' : 'download-mp3'}/${id}?${q}`, ext: format };
  }
  if (format === 'stems' || format === 'clips') return { path: `/dub/${format === 'stems' ? 'export-stems' : 'export-segments'}/${id}?${q}`, ext: 'zip' };
  q.set('dual', String(o.dual));
  return { path: `/dub/${format}/${id}?${q}`, ext: format };
}

export function render(root, ctx) {
  root.replaceChildren();
  if (!state.tracks.length) {
    root.append(h('div.card', {}, h('h2', {}, 'Nothing to export yet'), h('p.lead', {}, 'Generate the dub first.'), h('div.actions', {}, h('button.btn.primary', { onclick: () => ctx.go(4) }, '← Go to voices'))));
    return;
  }
  let track = state.tracks.includes(state.view) ? state.view : state.tracks[0];
  const status = h('div'), opt = h('div.stack');
  const check = (label, key, hint, disabled) => h('label', { style: 'font-weight:400;display:flex;gap:.6rem;align-items:flex-start' },
    h('input', { type: 'checkbox', style: 'width:auto;margin-top:.3rem', checked: o[key] && !disabled, disabled: !!disabled, onchange: (e) => { o[key] = e.target.checked; drawOpts(); } }), h('span', {}, label, hint ? h('br') : null, hint ? h('small.muted', {}, hint) : null));
  function drawOpts() {
    const f = o.format, audio = ['mp4', 'wav', 'mp3'].includes(f), subs = ['mp4', 'srt', 'vtt'].includes(f);
    const retimed = ['smart_fit', 'stretch_video'].includes(state.dubOpts?.timing);
    opt.replaceChildren(...[
      audio ? check('Keep the original background music & effects', 'bg', 'Mixes the separated background under the dubbed voice (when it was separated).') : null,
      f === 'mp4' ? check('Burn subtitles into the picture', 'burn', 'Hard-coded subtitles that cannot be turned off.') : null,
      subs ? check('Dual subtitles', 'dual', 'Translated text on top, the original in italics underneath.') : null,
      f === 'mp4' && o.burn ? check('Karaoke word highlight', 'karaoke', o.dual ? 'Not available together with dual subtitles.' : 'Highlights each word as it is spoken.', o.dual) : null,
      f === 'mp3' ? h('div', { style: 'max-width:12rem' }, h('label', {}, 'MP3 quality'), h('select', { onchange: (e) => { o.bitrate = e.target.value; } }, ['128', '192', '256', '320'].map((b) => h('option', { value: b, selected: b === o.bitrate }, b + ' kbps')))) : null,
      f === 'mp4' && retimed ? banner('warn', 'This export re-encodes the video', 'Smart Fit and Stretch Video change the video’s timing, so it can take roughly 0.5–2× the video’s length on a CPU.') : null,
    ].filter(Boolean));
  }
  const grid = h('div.choice-grid', {}, FORMATS.map(([v, t, d]) => h('label.choice', {}, h('input', { type: 'radio', name: 'fmt', value: v, checked: v === o.format, onchange: () => { o.format = v; drawOpts(); } }), h('b', {}, t), h('span', {}, d))));
  const go = h('button.btn.primary.big', { onclick: async () => {
    go.disabled = true; status.replaceChildren(); const b = busyBlock('Rendering your file — this can take a minute for video…'); status.append(b.el);
    try {
      const { path, ext } = buildUrl(o.format, track);
      const res = await request(path);
      if (!res.ok) { let m = `Export failed (${res.status})`; try { const j = await res.json(); m = j.detail?.message || j.detail || m; } catch { /* not json */ } throw new Error(typeof m === 'string' ? m : JSON.stringify(m)); }
      const blob = await res.blob();
      const base = (state.filename || 'dub').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_');
      saveBlob(blob, `${base}-${track}.${ext}`);
      status.replaceChildren(banner('ok', 'Downloaded', `${(blob.size / 1e6).toFixed(1)} MB saved to your computer.`));
    } catch (e) { status.replaceChildren(banner('bad', 'Could not export', e.message)); } finally { go.disabled = false; }
  } }, 'Download');

  root.append(h('div.card', {},
    h('h2', {}, 'Step 5 · Export'), h('p.lead', {}, 'Pick what you want to take away.'),
    state.tracks.length > 1 ? h('div', { style: 'max-width:16rem;margin-bottom:1rem' }, h('label', {}, 'Language (default track / file)'), h('select', { onchange: (e) => { track = e.target.value; } }, state.tracks.map((t) => h('option', { value: t, selected: t === track }, langName(t))))) : null,
    grid, h('div', { style: 'margin-top:1rem' }, opt),
    h('div.actions', {}, h('button.btn', { onclick: () => ctx.go(4) }, '← Back'), h('span.grow'), go), status));
  drawOpts();
}
