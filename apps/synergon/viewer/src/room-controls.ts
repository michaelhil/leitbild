// Small controls shared by the room editor and its workspace directory.
import { h, store, stored } from '../../packages/bar/dom.ts'; import { icon, type Glyph } from '../../packages/bar/icons.ts';

export function action(label: string, run: () => void, glyph?: Glyph, cls = '') {
  const el = h('button', 'rm-button ' + cls, glyph && icon(glyph), h('span', null, label));
  el.type = 'button'; el.addEventListener('click', run); return el;
}
export function iconAction(label: string, run: () => void, glyph: Glyph) {
  const el = action(label, run, glyph, 'rm-icon-action'); el.title = label; return el;
}
export function brand() {
  const el = h('a', 'rm-brand', icon('logo'), 'Synergon'); el.href = '/'; el.setAttribute('aria-label', 'Synergon home'); return el;
}
export type Choice = { value: string; label: string };
export function select(label: string, choices: Choice[], selected?: string) {
  const el = h('select'); el.setAttribute('aria-label', label);
  for (const { value, label: text } of choices) el.add(new Option(text, value, false, value === selected));
  return el;
}
export function field(label: string, input: HTMLElement) { return h('label', 'rm-field', h('span', 'rm-field-label', label), input); }
export const displayNumber = (n: number, precision = 3) => Number(n.toFixed(precision)).toString();
/** The one way a length in metres reads in the panel, its fields and the plan: to the centimetre, with a point ("3.90"). */
export const metresNumber = (n: number) => (Math.abs(n) < .005 ? 0 : n).toFixed(2);
export const metresText = (n: number) => metresNumber(n) + ' m';
/** The key that reverses what a drag of a part of a workstation moves, as its keyboard labels it: "Option (Alt)" on a Mac,
 *  where the key is labelled Option, else "Alt". */
export const ALT_KEY = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? 'Option (Alt)' : 'Alt';
/** A number as a field shows it: metres to the centimetre (finer when the field steps finer, as a joint's millimetres),
 *  other units as before; always with a point, whatever the browser's language. */
export function fieldNumber(n: number, unit: string, step = .01) {
  if (unit !== 'm') return displayNumber(n, 3);
  const places = Math.max(2, Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)));
  return places === 2 ? metresNumber(n) : n.toFixed(places);
}
/** A typed number: a comma reads as a point; null when it is none. */
export function readNumber(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
  const n = Number(t); return Number.isFinite(n) ? n : null;
}
export function section(title: string, ...content: (Node | string)[]) {
  return h('section', 'rm-section', h('h2', 'rm-section-title', title), ...content);
}

/** Copies a text, also where the browser keeps its clipboard to itself; fails when it allows neither way. */
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* the older way */ }
  const t = h('textarea'), was = document.activeElement; t.value = text; t.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.append(t); t.select();
  const done = document.execCommand('copy'); t.remove(); if (was instanceof HTMLElement) was.focus({ preventScroll: true });
  if (!done) throw new Error('This browser does not let the page copy.');
}
/** Copies an address, as it is when pressed, and says so for a moment in a tag under it. Built once; it stands beside a title. */
export function linkButton(address: () => string): HTMLElement {
  const said = h('span', 'rm-copied'), b = iconAction('Copy link to this view', () => void copyText(address()).then(() => say('Link to this view copied', 'check', 1600), () => say('Copy it from the address bar', 'link', 4000)), 'link');
  let back = 0; said.setAttribute('role', 'status');
  const show = (text: string, glyph: Glyph) => { said.textContent = text; b.firstElementChild!.replaceWith(icon(glyph)); };
  const say = (text: string, glyph: Glyph, ms: number) => { show(text, glyph); clearTimeout(back); back = window.setTimeout(() => show('', 'link'), ms); };
  return h('span', 'rm-copy', b, said);
}

/** What differs between the pages with a panel. `key`: where its width is kept; `closed`: where it is kept that it is folded away, if at all.
 *  `leave`: what always stays for the drawing beside it. On a window as narrow as `narrow` it lies `over` the drawing and starts folded
 *  away, or else is always there. */
export interface PanelOptions { key: string; closed?: string; min: number; max: number; start: number; leave?: number; narrow: string; over: boolean }
/** A panel as wide as its edge is dragged (or moved with the arrow keys). Dragged to less than half its least width it folds away at once, and
 *  comes back when pulled out again, also by the tab that is left on the edge. Pressed, that tab opens it as wide as it was. */
export function wirePanel(shell: HTMLElement, panel: HTMLElement, grip: HTMLElement, reopen: HTMLButtonElement, collapse: HTMLButtonElement, { key, closed, min, max, start, leave = 0, narrow, over }: PanelOptions) {
  const small = matchMedia(narrow), opens = () => small.matches ? !over : !(closed && stored(closed) === 'yes');
  const saved = Number(stored(key)); let width = start, folded = false;
  // the style itself holds what the window has no room for, so a smaller window needs nothing done
  const setWidth = (w: number) => {
    width = Math.min(max, Math.max(min, Math.round(w))); shell.style.setProperty('--rm-panel-width', `min(${width}px, 100vw - ${leave}px)`);
    grip.setAttribute('aria-valuenow', String(Math.min(width, innerWidth - leave)));
  };
  const fold = (away: boolean) => {
    folded = away; shell.classList.toggle('rm-panel-closed', away); panel.inert = away;
    reopen.setAttribute('aria-expanded', String(!away)); grip.tabIndex = away ? -1 : 0;
  };
  function show(open: boolean) { fold(!open); if (closed && !small.matches) store(closed, open ? 'no' : 'yes'); }
  const away = () => { show(false); reopen.focus(); };
  setWidth(saved >= min && saved <= max ? saved : start); show(opens());
  reopen.addEventListener('click', () => { show(true); collapse.focus(); });
  collapse.addEventListener('click', away);
  if (over) {
    const backdrop = h('button', 'rm-backdrop'); backdrop.type = 'button'; backdrop.setAttribute('aria-label', 'Close the panel');
    backdrop.tabIndex = -1; backdrop.onclick = () => show(false); shell.append(backdrop);
    for (const el of [panel, collapse]) el.addEventListener('keydown', e => { if (e.key === 'Escape' && small.matches) away(); });
  }
  small.addEventListener('change', () => show(opens()));
  grip.setAttribute('role', 'separator'); grip.setAttribute('aria-orientation', 'vertical'); grip.setAttribute('aria-label', 'Panel width');
  grip.setAttribute('aria-valuemin', String(min)); grip.setAttribute('aria-valuemax', String(max));
  grip.title = 'Drag to resize. Click to collapse.';
  /** `from`: the width the drag started at, as shown, so 0 from the tab; `was`: the one to come back to when it ends folded away. */
  let drag: { id: number; x: number; from: number; was: number; moved: boolean } | null = null;
  const press = (held: HTMLElement, e: PointerEvent, from: number) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, from, was: width, moved: false }; held.setPointerCapture(e.pointerId); e.preventDefault();
  };
  const pull = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return;
    const by = e.clientX - drag.x; if (!(drag.moved ||= Math.abs(by) > 3)) return;
    grip.setPointerCapture(e.pointerId);  // the tab is gone once the panel is there
    const less = drag.from + by < min / 2; if (less !== folded) fold(less);
    if (!less) setWidth(drag.from + by);
  };
  grip.addEventListener('pointerdown', e => press(grip, e, panel.offsetWidth)); grip.addEventListener('pointermove', pull);
  // over the drawing a panel has one width, so there the tab is only pressed
  reopen.addEventListener('pointerdown', e => { if (!small.matches) press(reopen, e, 0); }); reopen.addEventListener('pointermove', pull);
  for (const end of ['pointerup', 'pointercancel']) reopen.addEventListener(end, () => { drag = null; });
  grip.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    if (folded || !drag.moved) { setWidth(drag.was); away(); } else { show(true); store(key, String(width)); }
    drag = null;
  });
  grip.addEventListener('pointercancel', () => { if (drag) { setWidth(drag.was); fold(!drag.from); } drag = null; });
  grip.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setWidth(panel.offsetWidth + (e.key === 'ArrowLeft' ? -16 : 16)); store(key, String(width)); }
    if (e.key === 'Enter' || e.key === 'Home') { e.preventDefault(); away(); }
  });
}
