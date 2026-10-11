// Waveform timeline: draws the extracted audio with each line as a coloured region.
// Click anywhere to play the video from that moment. Pure canvas, no libraries.
import { request } from './api.js';
import { h, fmtTime } from './util.js';
import { state } from './state.js';

const peaksCache = new Map();           // jobId -> Float32Array of 0..1 peaks

async function loadPeaks(jobId, buckets = 1600) {
  if (peaksCache.has(jobId)) return peaksCache.get(jobId);
  const res = await request('/dub/audio/' + encodeURIComponent(jobId));
  if (!res.ok) throw new Error('audio not available');
  const buf = await res.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    const audio = await ctx.decodeAudioData(buf);
    const data = audio.getChannelData(0), step = Math.max(1, Math.floor(data.length / buckets));
    const peaks = new Float32Array(buckets);
    for (let i = 0; i < buckets; i++) {
      let max = 0; const from = i * step, to = Math.min(data.length, from + step);
      for (let j = from; j < to; j += 8) { const v = Math.abs(data[j]); if (v > max) max = v; }
      peaks[i] = max;
    }
    const top = Math.max(...peaks) || 1;
    for (let i = 0; i < buckets; i++) peaks[i] /= top;
    peaksCache.set(jobId, peaks);
    return peaks;
  } finally { ctx.close?.(); }
}

/** Returns {el, redraw()}. onSeek(seconds, segmentOrNull) is called on click. */
export function waveform(onSeek, getActive) {
  const canvas = h('canvas', { height: '110', role: 'img', 'aria-label': 'Audio waveform with the lines of speech highlighted. Click to play from that point.', style: 'width:100%;height:110px;cursor:pointer;display:block;border-radius:8px;background:var(--surface-2)' });
  const note = h('small.muted', {}, 'Loading waveform…');
  const el = h('div', {}, canvas, h('div', { style: 'display:flex;justify-content:space-between;margin-top:.3rem' }, note, h('small.muted', {}, '0:00.0 — ' + fmtTime(state.duration))));
  let peaks = null;

  function redraw() {
    const w = canvas.clientWidth || 800, dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(110 * dpr);
    const g = canvas.getContext('2d'); g.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue('--accent').trim() || '#4f46e5', soft = css.getPropertyValue('--accent-soft').trim() || '#eceafd', mid = css.getPropertyValue('--muted').trim() || '#888';
    g.clearRect(0, 0, w, 110);
    const dur = state.duration || 1, x = (t) => (t / dur) * w;
    state.segments.forEach((s, i) => {
      const active = getActive?.() === s.id;
      g.fillStyle = active ? accent : soft; g.globalAlpha = active ? 0.35 : 1;
      g.fillRect(x(s.start), 0, Math.max(2, x(s.end) - x(s.start)), 110); g.globalAlpha = 1;
      g.fillStyle = accent; g.font = '600 11px system-ui'; g.fillText(String(i + 1), x(s.start) + 4, 13);
    });
    if (peaks) {
      g.fillStyle = mid; const n = peaks.length, bw = w / n;
      for (let i = 0; i < n; i++) { const hgt = Math.max(1, peaks[i] * 78); g.fillRect(i * bw, 55 - hgt / 2 + 6, Math.max(1, bw - 0.5), hgt); }
    }
  }
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect(), t = ((e.clientX - r.left) / r.width) * (state.duration || 0);
    const seg = state.segments.find((s) => t >= s.start && t <= s.end) || null;
    onSeek(t, seg);
  });
  loadPeaks(state.jobId).then((p) => { peaks = p; note.textContent = 'Click the waveform to play from that point.'; redraw(); })
    .catch(() => { note.textContent = 'Waveform unavailable — lines are still shown on the timeline.'; redraw(); });
  new ResizeObserver(redraw).observe(canvas);
  return { el, redraw };
}
