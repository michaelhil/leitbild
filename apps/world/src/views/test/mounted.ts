// A component of a page mounted as the page mounts it, with no browser: bundled in the form that is served (production, for a browser), and
// put into a document of the few things Svelte asks of one. It shows what a drawing to HTML on the server does not: a list with one key twice
// stops a page only where it is mounted. It lays nothing out. Of a person's events it knows one: what has the focus and is taken away loses it, and the
// page hears that while it is taken away, as in a browser.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compile, compileModule } from 'svelte/compiler'

class Node {
  parentNode: Node | null = null; childNodes: Node[] = []; nodeValue: string | null = null; ownerDocument: unknown
  constructor(readonly nodeType: number, readonly nodeName: string) {}
  get firstChild(): Node | null { return this.childNodes[0] ?? null }
  get lastChild(): Node | null { return this.childNodes.at(-1) ?? null }
  get nextSibling(): Node | null { const all = this.parentNode?.childNodes; return all?.[all.indexOf(this) + 1] ?? null }
  get textContent(): string { return this.nodeType === 3 ? this.nodeValue ?? '' : this.childNodes.map(one => (one.nodeType === 8 ? '' : one.textContent)).join('') }
  set textContent(text: string) { if (this.nodeType === 3 || this.nodeType === 8) this.nodeValue = text; else { for (const one of [...this.childNodes]) one.remove(); if (text !== '') this.append(new Text(text)) } }
  get data(): string { return this.nodeValue ?? '' }
  set data(text: string) { this.nodeValue = text }
  getRootNode(): Node { return this.parentNode?.getRootNode() ?? this }
  insertBefore(one: Node, next: Node | null): Node {
    for (const each of one.nodeType === 11 ? [...one.childNodes] : [one]) { each.remove(); this.childNodes.splice(next === null ? this.childNodes.length : this.childNodes.indexOf(next), 0, each); each.parentNode = this }
    return one
  }
  appendChild(one: Node): Node { return this.insertBefore(one, null) }
  append(...all: (Node | string)[]): void { for (const one of all) this.appendChild(typeof one === 'string' ? new Text(one) : one) }
  replaceChildren(...all: (Node | string)[]): void { for (const one of [...this.childNodes]) one.remove(); this.append(...all) }
  // As in a browser: beside what stands nowhere nothing is put.
  before(...all: (Node | string)[]): void { for (const one of all) this.parentNode?.insertBefore(typeof one === 'string' ? new Text(one) : one, this) }
  after(...all: (Node | string)[]): void { const next = this.nextSibling; for (const one of all) this.parentNode?.insertBefore(typeof one === 'string' ? new Text(one) : one, next) }
  removeChild(one: Node): Node { one.remove(); return one }
  remove(): void {
    const all = this.parentNode?.childNodes, above = this.parentNode
    if (all !== undefined) all.splice(all.indexOf(this), 1)
    this.parentNode = null
    const document = (globalThis as unknown as { document?: { activeElement: Node | null } }).document, had = document?.activeElement
    if (above === null || had == null || !this.contains(had)) return
    document!.activeElement = null
    had.hears('blur')
    for (let one: Node | null = had; one !== null; one = one.parentNode) one.hears('focusout')
  }
  contains(one: Node | null): boolean { for (let now = one; now !== null; now = now.parentNode) if (now === this) return true; return false }
  cloneNode(deep = false): Node { const one = this.alike(); if (deep) for (const each of this.childNodes) one.appendChild(each.cloneNode(true)); return one }
  protected alike(): Node { return new Node(this.nodeType, this.nodeName) }
  private readonly heard = new Map<string, Set<(event: unknown) => void>>()
  addEventListener(name: string, does: (event: unknown) => void): void { this.heard.set(name, (this.heard.get(name) ?? new Set()).add(does)) }
  removeEventListener(name: string, does: (event: unknown) => void): void { this.heard.get(name)?.delete(does) }
  /** Something happens here, and only here. */
  hears(type: string, more: object = {}): void { for (const does of [...this.heard.get(type) ?? []]) does.call(this, { type, target: this, currentTarget: this, relatedTarget: null, preventDefault: () => undefined, stopPropagation: () => undefined, ...more }) }
}
class Text extends Node { constructor(text = '') { super(3, '#text'); this.nodeValue = text }; protected override alike(): Node { return new Text(this.nodeValue ?? '') } }
class Comment extends Node { constructor(text = '') { super(8, '#comment'); this.nodeValue = text }; protected override alike(): Node { return new Comment(this.nodeValue ?? '') } }
class Element extends Node {
  readonly attributes = new Map<string, string>(); readonly dataset = {}; className = ''
  readonly style = { cssText: '', setProperty: (): void => {}, removeProperty: (): void => {} }
  readonly classList = { add: (): void => {}, remove: (): void => {}, toggle: (): void => {} }
  constructor(name: string, readonly namespaceURI = 'http://www.w3.org/1999/xhtml') { super(1, name) }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null }
  setAttribute(name: string, is: unknown): void { this.attributes.set(name, String(is)) }
  removeAttribute(name: string): void { this.attributes.delete(name) }
  hasAttribute(name: string): boolean { return this.attributes.has(name) }
  focus(): void { (globalThis as unknown as { document: { activeElement: Node | null } }).document.activeElement = this }
  setPointerCapture(): void {}
  /** Of a list to choose from: what it offers, also in groups. */
  get options(): readonly Node[] { const under = (one: Node): readonly Node[] => one.childNodes.flatMap(each => (each.nodeName.toLowerCase() === 'option' ? [each] : under(each))); return under(this) }
  protected override alike(): Node { const one = new Element(this.nodeName, this.namespaceURI); for (const [name, is] of this.attributes) one.setAttribute(name, is); return one }
}
class Document extends Node {
  readonly documentElement = new Element('html'); readonly body = new Element('body'); readonly head = new Element('head'); activeElement: Node | null = null
  constructor() { super(9, '#document') }
  /** No window is in front here, so no device is read. */
  hasFocus(): boolean { return false }
  createElement(name: string): Element { return new Element(name) }
  createElementNS(space: string, name: string): Element { return new Element(name, space) }
  createTextNode(text: string): Node { return new Text(text) }
  createComment(text: string): Node { return new Comment(text) }
  createDocumentFragment(): Node { return new Node(11, '#document-fragment') }
  importNode(one: Node, deep: boolean): Node { return one.cloneNode(deep) }
}

/** Nothing is laid out here, so nobody is told of a size. */
class Observer { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): readonly never[] { return [] } }

export type Mounted = {
  /** What stands there to be read. */
  readonly text: () => string
  /** Gives it these in place of what it was given under the same names, and lets the page follow. */
  readonly change: (given: Readonly<Record<string, unknown>>) => void
  readonly close: () => void
  /** A person does this with the button whose words begin so, and the page hears it where it listens, which for most events is above all it has. */
  readonly does: (event: string, words: string) => void
}
/** The component of a file, bundled once. What a component throws where it is mounted or where it follows a change, this throws. `end` puts back what the document took the place of. `source` stands in place of what the file says: one part of a page that is too large to be mounted here. */
export const pageOf = async (file: string, source?: string): Promise<{ readonly mounted: (given: Readonly<Record<string, unknown>>) => Mounted; readonly end: () => Promise<void> }> => {
  const folder = await mkdtemp(join(tmpdir(), 'mounted-')), entry = `import { flushSync, mount, unmount } from 'svelte'
import Component from ${JSON.stringify(file.replaceAll('\\', '/'))}
export const put = (target, given) => { let props = $state.raw({ ...given }); const its = mount(Component, { target, props: new Proxy({}, { get: (_, name) => props[name], has: (_, name) => name in props, ownKeys: () => Reflect.ownKeys(props), getOwnPropertyDescriptor: (_, name) => name in props ? { configurable: true, enumerable: true, get: () => props[name] } : undefined }) }); flushSync(); return { change: more => { flushSync(() => { props = { ...props, ...more } }) }, close: () => unmount(its) } }
`
  const built = await Bun.build({
    entrypoints: [join(import.meta.dir, 'mounted-entry.svelte.js')], outdir: folder, target: 'browser', format: 'esm', conditions: ['production'], define: { 'process.env.NODE_ENV': '"production"' },
    files: { [join(import.meta.dir, 'mounted-entry.svelte.js')]: '' },
    plugins: [{ name: 'svelte', setup: build => {
      build.onLoad({ filter: /mounted-entry\.svelte\.js$/ }, () => ({ contents: compileModule(entry, { filename: 'mounted-entry.svelte.js', generate: 'client', dev: false }).js.code, loader: 'js' }))
      build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(source ?? await Bun.file(path).text(), { filename: path, generate: 'client', dev: false, fragments: 'tree', css: 'external' }).js.code, loader: 'js' }))
    } }],
  })
  if (!built.success) throw new AggregateError(built.logs, `${file} is not bundled`)
  const document = new Document(), here = globalThis as unknown as Record<string, unknown>
  const stands: Record<string, unknown> = { window: globalThis, document, Node, Element, Text, HTMLElement: Element, SVGElement: Element, HTMLMediaElement: class {}, ResizeObserver: Observer, MutationObserver: Observer, getComputedStyle: () => ({ lineHeight: 'normal' }), Comment, location: { origin: 'http://here', href: 'http://here/' } }
  const were = Object.keys(stands).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
  for (const [name, is] of Object.entries(stands)) Object.defineProperty(here, name, { configurable: true, writable: true, value: is })
  const { put } = await import(built.outputs.find(({ kind }) => kind === 'entry-point')!.path) as { put: (target: Element, given: Readonly<Record<string, unknown>>) => Omit<Mounted, 'text' | 'does'> }
  return {
    mounted: given => { const target = new Element('div'); return { ...put(target, given), text: () => target.textContent.replace(/\s+/g, ' ').trim(), does: (event, words) => {
      const under = (one: Node): readonly Node[] => [one, ...one.childNodes.flatMap(under)], button = under(target).find(one => one.nodeName.toLowerCase() === 'button' && one.textContent.trim().startsWith(words)), path: Node[] = []
      if (button === undefined) throw new Error(`no button says ${words}`)
      for (let one: Node | null = button; one !== null; one = one.parentNode) path.push(one)
      target.hears(event, { target: button, composedPath: () => path })
    } } },
    end: async () => { for (const [name, was] of were) if (was === undefined) delete here[name]; else Object.defineProperty(globalThis, name, was); await rm(folder, { recursive: true, force: true }) },
  }
}
