// Small DOM + formatting helpers.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** h('div.card', {onclick}, 'text', child…) */
export function h(tag, attrs, ...kids) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'value') node.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') node[k] = !!v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export const fmtTime = (s) => {
  s = Math.max(0, Number(s) || 0);
  const m = Math.floor(s / 60), r = (s - m * 60).toFixed(1).padStart(4, '0');
  return `${m}:${r}`;
};
export const fmtBytes = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(0) + ' MB' : (b / 1e3).toFixed(0) + ' KB');

export function toast(msg, kind = '') {
  const t = h('div.toast' + (kind ? '.' + kind : ''), { role: 'status' }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), kind === 'bad' ? 9000 : 4500);
}

/** Banner element: kind = '' | warn | bad | ok */
export function banner(kind, title, text, ...actions) {
  return h('div.banner' + (kind ? '.' + kind : ''), { role: kind === 'bad' ? 'alert' : 'status' },
    h('div.body', {}, h('b', {}, title), text ? h('p', {}, text) : null), ...actions);
}

export function progressBar(pct) {
  const bar = h('div.progress' + (pct == null ? '.indeterminate' : ''), {}, h('i'));
  if (pct != null) bar.firstChild.style.width = Math.max(0, Math.min(100, pct)) + '%';
  return bar;
}

/** A status line + progress bar block you can update. */
export function busyBlock(label) {
  const text = h('span', {}, label), bar = progressBar(null);
  const el = h('div', { 'aria-live': 'polite' }, h('div.status-line', {}, h('div.spinner'), text), bar);
  return {
    el,
    set(msg, pct) {
      if (msg) text.textContent = msg;
      const next = progressBar(pct);
      bar.className = next.className; bar.firstChild.style.width = next.firstChild.style.width;
    },
  };
}

/** Human summary of a task event for the progress line. */
export function describeEvent(e) {
  const m = e.message || e.label || e.status_text || e.stage || e.step;
  const pct = [e.pct, e.percent, e.progress].find((v) => typeof v === 'number');
  return { msg: typeof m === 'string' ? m.replace(/_/g, ' ') : '', pct: pct == null ? null : (pct <= 1 ? pct * 100 : pct) };
}

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Replace an element's children, ignoring null/false and flattening arrays (never prints "null"). */
export const put = (el, ...kids) => { el.replaceChildren(...kids.flat(2).filter((k) => k != null && k !== false)); return el; };
/** Append children, ignoring null/false and flattening arrays. */
export const add = (el, ...kids) => { el.append(...kids.flat(2).filter((k) => k != null && k !== false)); return el; };
