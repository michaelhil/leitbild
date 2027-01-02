// A page of the few things that a panel in plain DOM asks of one, with no browser: elements, their text, clicks, keys, a store and the devices.
// Whoever asks whether something is an element gets a no: nothing here is written in.
(globalThis as { Element?: unknown }).Element ??= class {}

export class Made extends EventTarget {
  kids: (Made | string)[] = []; above: Made | undefined; className = ''; value = ''; disabled = false; hidden = false; open = false; onclick: (() => void) | undefined; onchange: ((event: unknown) => void) | undefined
  readonly said = new Map<string, string>(); readonly dataset: Record<string, string> = {}; readonly style: Record<string, string> = {}
  readonly classList = { toggle: (name: string, is: boolean): void => { const all = new Set(this.className.split(' ').filter(one => one !== '')); if (is) all.add(name); else all.delete(name); this.className = [...all].join(' ') }, add: (name: string): void => { this.classList.toggle(name, true) }, remove: (name: string): void => { this.classList.toggle(name, false) } }
  constructor(readonly tag: string, readonly page: MadePage) { super() }
  get tagName(): string { return this.tag.toUpperCase() }
  get isConnected(): boolean { return this === this.page.body || this.above?.isConnected === true }
  get textContent(): string { return this.kids.map(one => (typeof one === 'string' ? one : one.tag === 'style' ? '' : one.textContent)).join(' ') }
  set textContent(text: string) { this.kids = [text] }
  append(...all: (Made | string)[]): void { for (const one of all) { if (one instanceof Made) one.above = this; this.kids.push(one) } }
  replaceChildren(...all: (Made | string)[]): void { for (const one of this.kids) if (one instanceof Made) one.remove(); this.kids = []; this.append(...all) }
  remove(): void { if (this.page.activeElement !== undefined && this.has(this.page.activeElement)) this.page.activeElement = undefined; if (this.above !== undefined) this.above.kids = this.above.kids.filter(one => one !== this); this.above = undefined }
  contains(other: Made): boolean { return this.has(other) }
  setPointerCapture(): void { /* No finger here leaves what it is on. */ }
  has(other: Made): boolean { return other === this || this.kids.some(one => one instanceof Made && one.has(other)) }
  setAttribute(name: string, is: string): void { this.said.set(name, is) }
  all(tag?: string): readonly Made[] { return this.kids.flatMap(one => (one instanceof Made ? [...(tag === undefined || one.tag === tag ? [one] : []), ...one.all(tag)] : [])) }
  querySelectorAll(_: '[data-at]'): readonly Made[] { return this.all().filter(({ dataset }) => dataset.at !== undefined) }
  focus(): void { this.page.activeElement = this }
  click(): void { if (!this.disabled) this.onclick?.() }
  showModal(): void { this.open = true }
  close(): void { if (this.open) this.open = false, this.dispatchEvent(new Event('close')) }
}
export class MadePage extends EventTarget {
  readonly body: Made = new Made('body', this); activeElement: Made | undefined; readonly kept = new Map<string, string>(); pads: unknown[] = []; hidden = false
  readonly document = Object.assign(new EventTarget(), { body: this.body, createElement: (tag: string) => new Made(tag, this), hasFocus: () => true, querySelector: () => this.body.all('dialog').find(({ open }) => open) ?? null })
  readonly localStorage = { getItem: (name: string) => this.kept.get(name) ?? null, setItem: (name: string, is: string) => { this.kept.set(name, is) }, removeItem: (name: string) => { this.kept.delete(name) } }
  readonly performance = { now: (): number => 0 }
  readonly navigator = { getGamepads: () => this.pads }
  private readonly every = new Set<() => void>()
  private readonly waits = new Map<number, () => void>()
  private asked = 0
  constructor() { super(); Object.defineProperty(this.document, 'activeElement', { get: () => this.activeElement ?? null }) }
  setInterval(does: () => void): () => void { this.every.add(does); return does }
  clearInterval(one: () => void): void { this.every.delete(one) }
  setTimeout(does: () => void): number { this.waits.set(++this.asked, does); return this.asked }
  clearTimeout(one: number): void { this.waits.delete(one) }
  /** What waits for a time does it now. */
  late(): void { const now = [...this.waits.values()]; this.waits.clear(); for (const one of now) one() }
  get waiting(): number { return this.waits.size }
  /** The time of one reading goes by. */
  tick(): void { for (const one of [...this.every]) one() }
  get reads(): number { return this.every.size }
  key(code: string, type = 'keydown', more: object = {}): Event { const event = Object.assign(new Event(type, { cancelable: true }), { code, key: code, ...more }); this.dispatchEvent(event); return event }
  get window(): Window { return this as unknown as Window }
}
