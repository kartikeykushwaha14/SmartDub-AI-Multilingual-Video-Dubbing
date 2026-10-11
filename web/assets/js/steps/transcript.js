// Step 2 — review and fix the transcript: edit, split, merge, delete, undo/redo, clean up.
import { state, notify, speakers, history } from '../state.js';
import { h, fmtTime, toast } from '../util.js';
import { waveform } from '../waveform.js';

export function render(root, ctx) {
  root.replaceChildren();
  history.reset();
  const selected = new Set();
  let activeId = null;
  const list = h('div'), count = h('span.muted'), bulk = h('div.actions', { style: 'margin:.2rem 0 .8rem' });
  const datalist = h('datalist', { id: 'spk' });
  const undoBtn = h('button.btn.small', { type: 'button', title: 'Undo (Ctrl+Z)', onclick: () => { if (history.doUndo()) { selected.clear(); draw(); } } }, '↶ Undo');
  const redoBtn = h('button.btn.small', { type: 'button', title: 'Redo (Ctrl+Y)', onclick: () => { if (history.doRedo()) { selected.clear(); draw(); } } }, '↷ Redo');
  const wf = waveform((t, seg) => { if (seg) { setActive(seg.id); } ctx.play(seg ? seg.start : t, seg ? seg.end : null, seg ? list.querySelector(`[data-id="${seg.id}"]`) : null); }, () => activeId);
  const setActive = (id) => { activeId = id; wf.redraw(); };

  const commit = () => { history.commit(); syncBar(); };
  function syncBar() {
    undoBtn.disabled = !history.canUndo(); redoBtn.disabled = !history.canRedo();
    count.textContent = `${state.segments.length} lines · ${speakers().length || 1} speaker${speakers().length > 1 ? 's' : ''}`;
    datalist.replaceChildren(...speakers().map((s) => h('option', { value: s })));
    bulk.replaceChildren(...(selected.size ? [
      h('b', {}, `${selected.size} selected`),
      h('button.btn.small', { onclick: mergeSelected, title: 'Join the selected lines into one' }, 'Merge'),
      h('button.btn.small.danger', { onclick: () => { state.segments = state.segments.filter((s) => !selected.has(s.id)); selected.clear(); commit(); draw(); } }, 'Delete'),
      h('button.btn.small.ghost', { onclick: () => { selected.clear(); draw(); } }, 'Clear'),
    ] : []));
    wf.redraw();
  }

  function mergeSelected() {
    const idx = state.segments.map((s, i) => (selected.has(s.id) ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 2) return toast('Select at least two lines to merge.', 'bad');
    if (idx[idx.length - 1] - idx[0] + 1 !== idx.length) return toast('Only lines that are next to each other can be merged.', 'bad');
    const group = idx.map((i) => state.segments[i]);
    const merged = { ...group[0], end: Math.max(...group.map((g) => g.end)), text: group.map((g) => g.text.trim()).join(' '), text_original: group.map((g) => (g.text_original || g.text).trim()).join(' '), tr: {} };
    state.segments.splice(idx[0], idx.length, merged); selected.clear(); commit(); draw(); toast(`Merged ${group.length} lines`, 'ok');
  }

  /** Join tiny fragments (very short, or one–two words) into a neighbour from the same speaker. */
  function cleanUp() {
    const before = state.segments.length, out = [];
    for (const s of state.segments) {
      const prev = out[out.length - 1], tiny = (s.end - s.start) < 1.0 || s.text.trim().split(/\s+/).length <= 2;
      if (prev && prev.speaker_id === s.speaker_id && s.start - prev.end < 0.5 && (tiny || (prev.end - prev.start) < 1.0)) {
        prev.end = s.end; prev.text = `${prev.text.trim()} ${s.text.trim()}`.trim(); prev.text_original = prev.text; prev.tr = {};
      } else out.push({ ...s });
    }
    if (out.length === before) return toast('Nothing to clean up — no tiny fragments found.');
    state.segments = out; selected.clear(); commit(); draw(); toast(`Merged ${before - out.length} fragment(s)`, 'ok');
  }

  function splitAt(seg, i, ta) {
    const pos = ta.selectionStart;
    if (!pos || pos <= 0 || pos >= seg.text.length) return toast('Click inside the text where the line should be split, then press ✂.', 'bad');
    const a = seg.text.slice(0, pos).trim(), b = seg.text.slice(pos).trim();
    if (!a || !b) return toast('Both halves need some text.', 'bad');
    const mid = seg.start + (seg.end - seg.start) * (pos / seg.text.length);
    state.segments.splice(i, 1, { ...seg, end: mid, text: a, text_original: a, tr: {} }, { ...seg, id: 'new_' + Date.now(), start: mid, text: b, text_original: b, tr: {} });
    commit(); draw();
  }

  function row(seg, i) {
    const start = h('input', { type: 'number', step: '0.1', min: '0', value: seg.start.toFixed(2), 'aria-label': `Line ${i + 1} start (seconds)` });
    const end = h('input', { type: 'number', step: '0.1', min: '0', value: seg.end.toFixed(2), 'aria-label': `Line ${i + 1} end (seconds)` });
    const check = () => { const bad = !(+end.value > +start.value); start.classList.toggle('invalid', bad); end.classList.toggle('invalid', bad); };
    start.oninput = () => { seg.start = +start.value; check(); wf.redraw(); }; end.oninput = () => { seg.end = +end.value; check(); wf.redraw(); };
    start.onchange = end.onchange = commit;
    const text = h('textarea', { 'aria-label': `Line ${i + 1} text`, rows: 2 }, seg.text);
    const grow = () => { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight + 2, 260) + 'px'; };
    text.oninput = () => { seg.text = text.value; seg.text_original = text.value; seg.tr = {}; grow(); };
    text.onchange = commit;
    const spk = h('input', { list: 'spk', value: seg.speaker_id || '', placeholder: 'Speaker', 'aria-label': 'Speaker' });
    spk.onchange = () => { seg.speaker_id = spk.value.trim(); commit(); };
    const pick = h('input', { type: 'checkbox', checked: selected.has(seg.id), 'aria-label': `Select line ${i + 1}`, style: 'width:auto', onchange: (e) => { e.target.checked ? selected.add(seg.id) : selected.delete(seg.id); syncBar(); } });
    const el = h('div.seg' + (seg.id === activeId ? '.active' : ''), { 'data-id': seg.id },
      h('div.idx', {}, pick, h('div', {}, i + 1)),
      h('div.times', {}, start, end, h('small.muted', {}, fmtTime(seg.end - seg.start) + ' long')),
      h('div.body', {}, h('div.meta', {}, spk), text),
      h('div.tools', {},
        h('button.btn.small', { title: 'Play this part of the video', onclick: () => { setActive(seg.id); ctx.play(seg.start, seg.end, el); } }, '▶'),
        h('button.btn.small', { title: 'Split here: put the cursor in the text first', onclick: () => splitAt(seg, i, text) }, '✂'),
        h('button.btn.small', { title: 'Add a line after this one', onclick: () => insertAfter(i) }, '+'),
        h('button.btn.small.danger', { title: 'Delete this line', onclick: () => { state.segments.splice(i, 1); selected.delete(seg.id); commit(); draw(); } }, '✕')));
    queueMicrotask(grow);
    return el;
  }

  function insertAfter(i) {
    const prev = state.segments[i];
    const s = Math.min(prev.end + 0.1, Math.max(prev.end, state.duration - 0.5));
    state.segments.splice(i + 1, 0, { id: 'new_' + Date.now(), start: s, end: s + 2, text: '', text_original: '', speaker_id: prev.speaker_id, tr: {} });
    commit(); draw();
  }
  function draw() { list.replaceChildren(...state.segments.map(row)); syncBar(); }

  const rename = () => {
    const from = prompt('Rename which speaker? (current name)', speakers()[0] || ''); if (!from) return;
    const to = prompt(`New name for “${from}”`, from); if (!to || to === from) return;
    state.segments.forEach((s) => { if (s.speaker_id === from) s.speaker_id = to; });
    commit(); draw();
  };
  const onKey = (e) => {
    if (!root.isConnected) return document.removeEventListener('keydown', onKey);
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !(e.ctrlKey || e.metaKey)) return;
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) {
      e.preventDefault(); (e.key.toLowerCase() === 'z' && !e.shiftKey ? undoBtn : redoBtn).click();
    }
  };
  document.addEventListener('keydown', onKey);

  root.append(h('div.card', {},
    h('h2', {}, 'Step 2 · Check the transcript'),
    h('p.lead', {}, 'Fix any words the computer misheard — correct text means a better dub. Click the waveform or press ▶ to hear a line. Times are in seconds.'),
    wf.el,
    h('div.actions', { style: 'margin:1rem 0 .4rem' }, count, h('span.grow'), undoBtn, redoBtn,
      h('button.btn.small', { onclick: cleanUp, title: 'Merge tiny fragments into the previous line' }, '✨ Clean up'),
      h('button.btn.small', { onclick: rename }, 'Rename a speaker'),
      h('button.btn.small', { onclick: () => state.segments.length && insertAfter(state.segments.length - 1) }, '+ Add line')),
    bulk, datalist, list,
    h('div.actions', {}, h('button.btn', { onclick: () => ctx.go(1) }, '← Back'), h('span.grow'),
      h('button.btn.primary.big', { onclick: () => {
        const bad = state.segments.filter((s) => !(s.end > s.start));
        if (bad.length) return toast(`${bad.length} line(s) end before they start — highlighted in red.`, 'bad');
        const empty = state.segments.filter((s) => !s.text.trim());
        if (empty.length && !confirm(`${empty.length} line(s) are empty and will be skipped. Continue?`)) return;
        state.segments = state.segments.filter((s) => s.text.trim()); notify(); ctx.go(3);
      } }, 'Continue to translation →'))));
  draw();
}
