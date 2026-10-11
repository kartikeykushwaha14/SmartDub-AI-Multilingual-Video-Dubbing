// One shared in-memory state object + tiny pub/sub + undo history + draft persistence.
import { ALL } from './langs.js';

export const state = {
  jobId: null, filename: '', inputType: 'video', duration: 0,
  sourceLang: '', numSpeakers: 0, hasClones: false,
  segments: [],              // {id,start,end,text (source),speaker_id,tr:{[lang]:text},…}
  targets: [{ code: 'es', name: 'Spanish' }],   // languages to dub into (first = primary)
  translated: false,
  tracks: [], syncScores: {}, genText: {},      // per language: scores[code][i], genText[code][segId]
  step: 1,
};
const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const notify = () => subs.forEach((fn) => fn(state));

export const langName = (code) => (ALL.find((l) => l[0] === code) || [code, code])[1];
export const trOf = (s, code) => (s.tr && s.tr[code]) ?? '';
export const speakers = () => [...new Set(state.segments.map((s) => s.speaker_id).filter(Boolean))];
export const primary = () => state.targets[0];

export function resetJob() {
  Object.assign(state, { jobId: null, filename: '', duration: 0, sourceLang: '', segments: [], translated: false,
    tracks: [], syncScores: {}, genText: {}, hasClones: false, step: 1, targets: [{ code: 'es', name: 'Spanish' }] });
  history.reset(); clearDraft(); notify();
}

/* ---------- undo / redo over the segment list ---------- */
const snap = () => JSON.stringify(state.segments);
export const history = {
  undo: [], redo: [], last: '[]',
  reset() { this.undo = []; this.redo = []; this.last = snap(); },
  /** Call after any change to state.segments. Records one undo step if something changed. */
  commit() {
    const now = snap();
    if (now === this.last) return false;
    this.undo.push(this.last); if (this.undo.length > 100) this.undo.shift();
    this.redo = []; this.last = now; return true;
  },
  canUndo() { return this.undo.length > 0; },
  canRedo() { return this.redo.length > 0; },
  doUndo() { if (!this.undo.length) return false; this.redo.push(this.last); this.last = this.undo.pop(); state.segments = JSON.parse(this.last); return true; },
  doRedo() { if (!this.redo.length) return false; this.undo.push(this.last); this.last = this.redo.pop(); state.segments = JSON.parse(this.last); return true; },
};

/* ---------- draft: lets you resume after closing the tab ---------- */
const KEY = 'dubbing-studio.draft.v1';
export function saveDraft() {
  if (!state.jobId || !state.segments.length) return;
  try {
    const { jobId, filename, inputType, duration, sourceLang, numSpeakers, hasClones, segments, targets, translated, tracks, syncScores, genText, step } = state;
    localStorage.setItem(KEY, JSON.stringify({ jobId, filename, inputType, duration, sourceLang, numSpeakers, hasClones, segments, targets, translated, tracks, syncScores, genText, step, saved: Date.now(),
      opts: { dub: state.dubOpts, exp: state.exportOpts, tr: { engine: state.engine, quality: state.quality, instructions: state.instructions, dialect: state.dialect, autoGlossary: state.autoGlossary, condense: state.condense } } }));
  } catch { /* storage full or blocked: drafts are best-effort */ }
}
export function readDraft() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
export function clearDraft() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
export function applyDraft(d) {
  Object.assign(state, { jobId: d.jobId, filename: d.filename, inputType: d.inputType, duration: d.duration, sourceLang: d.sourceLang, numSpeakers: d.numSpeakers,
    hasClones: d.hasClones, segments: d.segments, targets: d.targets?.length ? d.targets : state.targets, translated: d.translated, tracks: d.tracks || [],
    syncScores: d.syncScores || {}, genText: d.genText || {} });
  const o = d.opts || {};
  if (o.dub) state.dubOpts = o.dub; if (o.exp) state.exportOpts = o.exp;
  Object.assign(state, { engine: o.tr?.engine, quality: o.tr?.quality, instructions: o.tr?.instructions, dialect: o.tr?.dialect, autoGlossary: o.tr?.autoGlossary, condense: o.tr?.condense });
  history.reset();
}
