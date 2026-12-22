// Small helpers for the pages. Nothing here may pull three.js in: the homepage uses it too. Every text goes in with textContent, never as markup.

/** A new element with a class and children (strings become text). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string | null, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}
/** A button that does not submit a form. */
export function button(label: string, onClick: () => void, cls?: string): HTMLButtonElement {
  const b = h('button', cls, label); b.type = 'button'; b.addEventListener('click', onClick); return b;
}
/** New content in place of the old, with the keyboard where it was: on what has the same key, address, name or words. */
export function refill(into: HTMLElement, ...nodes: Node[]): void {
  const key = (e: Element) => (e as HTMLElement).dataset.key ?? e.getAttribute("href") ?? e.getAttribute("aria-label") ?? e.textContent, was = document.activeElement, kept = was && was !== into && into.contains(was) ? key(was) : undefined;
  into.replaceChildren(...nodes); if (kept === undefined) return;
  const all = [...into.querySelectorAll<HTMLElement>("a, button, input, summary, [tabindex]")].filter((e) => !(e as HTMLButtonElement).disabled); (all.find((e) => key(e) === kept) ?? all[0])?.focus({ preventScroll: true });
}
/** A link to another site, in a tab of its own. */
export function away(label: string, href: string): HTMLAnchorElement { const a = h("a", null, label); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a; }
/** A text whose addresses are links. They read "link" and not the site's name: a maker's or a dealer's name is no word of ours. */
export const linked = (text: string): (Node | string)[] => text.split(/(https:\/\/[^\s),]*[^\s),.])/).map((x) => x.startsWith("https://") ? away("link", x) : x);
/** A link to an address of this site; one that follows from what is shown is given as a function, and `relink` asks it again. */
const asked = new WeakMap<HTMLAnchorElement, () => string>();
export function link(label: string, href: string | (() => string), cls?: string): HTMLAnchorElement {
  const a = h('a', cls, label); if (typeof href === "string") a.href = href; else { asked.set(a, href); a.href = href(); } return a;
}
export function relink(all: Element): void { for (const a of all.querySelectorAll("a")) { const href = asked.get(a); if (href) a.href = href(); } }
/** What this browser keeps for a page, by a name; nothing where it keeps nothing. */
export function stored(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
export function store(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* session still works */ } }
