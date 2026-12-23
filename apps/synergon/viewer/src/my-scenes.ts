// "My scenes": one menu, on the homepage bar and at the top of the editor's panel, of the scenes this browser opened
// (recent-scenes.ts), each a link to the session it last showed. In the editor its trigger names the open scene and the
// scene's version, and the menu copies the scene link, which gives whoever opens it a fresh session. No import from the engine:
// the homepage uses it.
import { h, link } from '../../packages/bar/dom.ts';
import { copyText } from './room-controls.ts'; import { icon } from '../../packages/bar/icons.ts';
import { recentLink, recentScenes } from './recent-scenes.ts';

export interface Here { scene: string; label: string; version: number; editing: boolean }
export function myScenes(o: { place: 'home' | 'editor'; here?: Here }) {
  const here = o.here;
  const label = h('span', 'hy-label'), summary = h('summary', 'hy-trigger', label, icon('chevron'));
  const list = h('div', 'hy-list'), details = h('details', 'hy-menu hy-scenes', summary, list);
  const nav = h('nav', 'hy hy-' + o.place, details);
  nav.setAttribute('aria-label', 'My scenes');
  function update() {
    const text = here ? here.label + ' · version ' + here.version + (here.editing ? ' · editing' : '') : 'My scenes';
    label.textContent = text; summary.title = text;
    summary.setAttribute('aria-label', here ? 'Scene: ' + text : 'My scenes');
  }
  function fill() {
    const entries = recentScenes().map(r => {
      const a = link('', recentLink(r), 'hy-item'); a.append(h('span', null, r.label));
      if (r.scene === here?.scene) { a.setAttribute('aria-current', 'page'); a.append(icon('check')); }
      return a;
    });
    const actions: HTMLElement[] = [];
    if (here) {
      const text = 'Copy scene link', url = location.origin + recentLink({ scene: here.scene });
      const copy = h('button', 'hy-item hy-action', icon('link'), h('span', null, text)); copy.type = 'button'; copy.title = url;
      const said = copy.querySelector('span')!, say = (t: string) => { said.textContent = t; setTimeout(() => { said.textContent = text; }, 1600); };
      copy.onclick = () => void copyText(url).then(() => say('Link copied'), (e: Error) => say(e.message));
      actions.push(copy);
    }
    list.replaceChildren(h('div', 'hy-entries', ...(entries.length ? entries : [h('p', 'hy-note', 'None yet. The scenes you open in this browser are listed here.')])),
      ...(actions.length ? [h('div', 'hy-divider'), ...actions] : []));
  }
  details.addEventListener('toggle', () => { if (details.open) fill(); });
  const close = (focus = false) => { details.open = false; if (focus) summary.focus(); };
  // Keyboard: Enter or Space opens (the summary does), an arrow opens too and moves, Escape closes and returns focus.
  nav.addEventListener('keydown', e => {
    if (e.key === 'Escape' && details.open) { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const move = () => {
      const items = [...list.querySelectorAll<HTMLElement>('a,button')], at = items.indexOf(document.activeElement as HTMLElement);
      items[at < 0 ? (e.key === 'ArrowDown' ? 0 : items.length - 1) : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    };
    if (details.open) move();
    else { details.addEventListener('toggle', move, { once: true }); details.open = true; }
  });
  document.addEventListener('pointerdown', e => { if (!nav.contains(e.target as Node)) close(); });
  nav.addEventListener('focusout', e => { const to = e.relatedTarget as Node | null; if (to && !nav.contains(to)) close(); });
  update();
  return {
    node: nav,
    /** The open scene's name or version changed (a live snapshot). */
    show(name: string, version: number) { if (here && (here.label !== name || here.version !== version)) { here.label = name; here.version = version; update(); } },
  };
}
