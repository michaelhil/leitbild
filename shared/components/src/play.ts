// What happens to a scene: it is arranged, it plays, it goes back. Pure: a scene goes in, another comes out.
//
// One owner for every value. Where a thing stands and how it is set, when somebody put it so, a person or an event, is the
// scene's. What a calculation moves or works out is its plugin's state, and is never written into the scene.
import { canonical } from './digest.ts'
import { has, isObj } from './model.ts'
import { refs, things, type Act, type Alteration, type Answers, type Edit, type Happening, type Link, type Scene, type Section, type Settings, type Thing, type Things, type Value } from './scene.ts'

/** What a plugin's calculation remembers: of each thing, by its address, and of the rest. Read only by that plugin. */
export interface State { readonly things?: Readonly<Record<string, Value>>; readonly rest?: Value }
/** How far a scene has played. "done": the events that have happened. "inner": the scenes that stand in it, by address, as
 *  they were at Play and as they stand by now, so that a change of the quarry's own document waits for the next Reset. */
export interface Played { readonly time: number; readonly done: readonly string[]; readonly inner: Readonly<Record<string, Scene>>; readonly states: Readonly<Record<string, State>> }
/** A scene as it is kept: as arranged, and, once it has played, as it stands now. Only what is arranged stays. "begins": it
 *  was made from the middle of another, and begins there. */
export interface Stand { readonly arranged: Scene; readonly begins?: Played; readonly now?: Played & { readonly scene: Scene } }
/** What differs between two scenes: things by address, the rest as "connections.W1". */
export interface Difference { readonly came: readonly string[]; readonly gone: readonly string[]; readonly other: readonly string[] }

type Lookup = Answers['scene']
const SECTIONS: readonly Section[] = ['conditions', 'connections', 'types', 'roles', 'sides', 'events', 'rules']
const table = (s: Scene, k: Section) => (s[k] ?? {}) as Readonly<Record<string, unknown>>
const keep = <T>(x: Readonly<Record<string, T>>, f: (id: string, v: T) => T | undefined): Record<string, T> => Object.fromEntries(Object.entries(x).flatMap(([id, v]) => { const y = f(id, v); return y === undefined ? [] : [[id, y]] }))
/** Every thing, wherever it stands in the document, through f; undefined takes it out with all that stands in it. */
const each = (parts: Things, f: (id: string, t: Thing) => Thing | undefined): Things => keep(parts, (id, t) => { const x = f(id, t); return x && x.parts ? { ...x, parts: each(x.parts, f) } : x })
const own = (s: Scene) => things({ parts: s.parts }).parts
const last = (address: string) => { const i = address.lastIndexOf('/'); return [i < 0 ? '' : address.slice(0, i), address.slice(i + 1)] as const }

/** A value without what points at a thing that is gone; undefined when nothing of it is left. */
function without(v: Value, gone: (address: string) => boolean): Value | undefined {
  if (!refs(v).some(r => gone(r.to))) return v
  if (Array.isArray(v)) return v.flatMap(x => { const y = without(x, gone); return y === undefined ? [] : [y] })
  if (isObj(v) && !('to' in v)) { const left = keep(v as Record<string, Value>, (_, x) => without(x, gone)); return Object.keys(left).length ? left : undefined }
  return undefined
}
/** An event's acts without those that speak of a thing that is gone. */
const speaks = (a: Act, gone: (address: string) => boolean): boolean =>
  'tell' in a ? a.to !== undefined && gone(a.to) : 'alter' in a ? Object.keys(a.alter).some(gone) : 'remove' in a ? a.remove.some(gone) : 'add' in a ? a.in !== undefined && gone(a.in) : false

/** One change, done to one document. What goes takes its cables with it, what points at it, and what was planned for it. */
export function apply(scene: Scene, edit: Edit): Scene {
  const there = own(scene), must = (id: string) => { if (!there.has(id)) throw new Error('"' + id + '" is not a thing of ' + scene.label) }
  if ('add' in edit) {
    for (const id of things({ parts: edit.add }).parts.keys()) if (there.has(id)) throw new Error('"' + id + '" is there already')
    if (edit.in === undefined) return { ...scene, parts: { ...scene.parts, ...edit.add } }
    must(edit.in)
    return { ...scene, parts: each(scene.parts, (id, t) => id === edit.in ? { ...t, parts: { ...t.parts, ...edit.add } } : t) }
  }
  if ('alter' in edit) {
    Object.keys(edit.alter).forEach(must)
    return { ...scene, parts: each(scene.parts, (id, t) => {
      const a = has(edit.alter, id) ? edit.alter[id]! : undefined; if (!a) return t
      const { set: _, ...rest } = t, set = a.set ? keep({ ...t.set, ...a.set } as Record<string, Value>, (_, v) => v === null ? undefined : v) : t.set
      return { ...rest, ...(a.label !== undefined && { label: a.label }), ...(a.at && { at: a.at }), ...(set && Object.keys(set).length > 0 && { set }) }
    }) }
  }
  if ('write' in edit) {
    let s: Scene = scene
    for (const [k, x] of Object.entries(edit.write) as [Section, Record<string, unknown>][]) {
      const next = keep({ ...table(s, k), ...x }, (_, v) => v === null ? undefined : v), { [k]: _, ...rest } = s
      s = (k === 'conditions' || Object.keys(next).length ? { ...rest, [k]: next } : rest) as Scene
    }
    return s
  }
  edit.remove.forEach(must)
  const all = new Set<string>(edit.remove); for (const p of there.values()) if (p.path.some(id => all.has(id))) all.add(p.id)
  const gone = (address: string) => all.has(address) || all.has(address.split('/')[0]!)
  const parts = each(scene.parts, (id, t) => { if (all.has(id)) return undefined; const set = t.set && without(t.set, gone) as Settings | undefined; return set === t.set ? t : { ...t, set: set ?? {} } })
  const connections = scene.connections && keep<Link>(scene.connections, (_, k) => gone(k.a.part) || gone(k.b.part) ? undefined : k.via?.some(gone) ? { ...k, via: k.via.filter(v => !gone(v)) } : k)
  const events = scene.events && keep<Happening>(scene.events, (_, e) => { const acts = e.do.filter(a => !speaks(a, gone)); return acts.length === e.do.length ? e : acts.length ? { ...e, do: acts } : undefined })
  return { ...scene, parts, ...(connections && { connections }), ...(events && { events }) }
}

/** What differs from a to b. Before something is removed or Reset pressed, this is what the page names. */
export function difference(a: Scene, b: Scene): Difference {
  const came: string[] = [], gone: string[] = [], other: string[] = []
  const hold = (x: ReadonlyMap<string, unknown>, y: ReadonlyMap<string, unknown>) => {
    for (const [k, v] of y) if (!x.has(k)) came.push(k); else if (canonical(x.get(k)) !== canonical(v)) other.push(k)
    for (const k of x.keys()) if (!y.has(k)) gone.push(k)
  }
  const alone = (s: Scene) => new Map([...own(s)].map(([id, p]) => { const { parts: _, ...rest } = p.part; return [id, [p.parent ?? null, rest]] }))
  hold(alone(a), alone(b))
  for (const k of SECTIONS) hold(new Map(Object.entries(table(a, k)).map(([n, v]) => [k + '.' + n, v])), new Map(Object.entries(table(b, k)).map(([n, v]) => [k + '.' + n, v])))
  for (const k of ['label', 'about', 'place', 'opens'] as const) if (canonical(a[k] ?? null) !== canonical(b[k] ?? null)) other.push(k)
  return { came, gone, other }
}

/** The changes that make b of a: what one person did, for everybody else who has the scene open; and from b to a, the way
 *  back. A thing that stands in another now, or is another component, or has lost its place or its label, goes and comes.
 *  What comes back comes last; the order of things says nothing. A scene's name and place are no change of this kind. */
export function edits(a: Scene, b: Scene): Edit[] {
  const out: Edit[] = [], there = own(b), same = (x: unknown, y: unknown) => canonical(x ?? null) === canonical(y ?? null)
  let s = a, mine = own(a)
  const go = (e: Edit) => { s = apply(s, e); mine = own(s); out.push(e) }
  const gone = new Set([...own(a)].filter(([id, p]) => { const q = there.get(id); return !q || q.parent !== p.parent || q.is !== p.is || (p.part.label !== undefined && q.part.label === undefined) || (p.part.at && !q.part.at) }).map(([id]) => id))
  const tops = [...own(a).values()].filter(p => gone.has(p.id) && !p.path.some(id => id !== p.id && gone.has(id))).map(p => p.id)
  if (tops.length) go({ remove: tops })
  for (const [id, p] of there) if (!mine.has(id)) go({ add: { [id]: p.part as unknown as Thing }, ...(p.parent !== undefined && { in: p.parent }) })
  const alter: Record<string, Alteration> = {}
  for (const [id, p] of mine) {
    const x = p.part as unknown as Thing, y = there.get(id)!.part as unknown as Thing, before = x.set ?? {}, after = y.set ?? {}
    const set = Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => !same(before[k], after[k])).map(k => [k, after[k] ?? null]))
    const one: Alteration = { ...(x.label !== y.label && { label: y.label! }), ...(!same(x.at, y.at) && { at: y.at! }), ...(Object.keys(set).length > 0 && { set }) }
    if (Object.keys(one).length) alter[id] = one
  }
  if (Object.keys(alter).length) go({ alter })
  const write = Object.fromEntries(SECTIONS.flatMap(k => { const x = table(s, k), y = table(b, k), d = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(n => !same(x[n], y[n])); return d.length ? [[k, Object.fromEntries(d.map(n => [n, y[n] ?? null]))]] : [] }))
  if (Object.keys(write).length) go({ write } as Edit)
  return out
}

/** What a change touched. "whole": what came or went; "set": single properties of what stayed, by thing; "written": entries of
 *  the named tables ("connections.W1"); "needs": what had to be there for it, what it stands in and what it points at. */
export interface Touched { readonly whole: readonly string[]; readonly set: Readonly<Record<string, readonly string[]>>; readonly written: readonly string[]; readonly needs: readonly string[] }
/** Of a change and the way back from it, as edits() gives them. */
export function touched(there: readonly Edit[], back: readonly Edit[]): Touched {
  const whole = new Set<string>(), written = new Set<string>(), needs = new Set<string>(), set: Record<string, Set<string>> = {}
  const first = (address: string) => needs.add(address.split('/')[0]!), points = (v: unknown) => refs(v).forEach(r => first(r.to))
  const say = (e: Act) => {
    spoken(e as Edit).forEach(first)
    if ('add' in e) points(Object.values(e.add).map(t => [...things({ parts: { it: t } }).parts.values()].map(p => p.part.set)))
    if ('alter' in e) points(Object.values(e.alter).map(a => a.set))
    if ('tell' in e && e.to !== undefined) first(e.to)
  }
  for (const e of [...there, ...back]) {
    if ('add' in e) { say(e); for (const id of things({ parts: e.add }).parts.keys()) whole.add(id) }
    else if ('alter' in e) for (const [id, a] of Object.entries(e.alter)) { points(a.set); for (const k of [...(a.label !== undefined ? ['label'] : []), ...(a.at ? ['at'] : []), ...Object.keys(a.set ?? {}).map(k => 'set.' + k)]) (set[id] ??= new Set()).add(k) }
    else if ('write' in e) for (const [k, x] of Object.entries(e.write)) for (const [n, v] of Object.entries(x)) {
      written.add(k + '.' + n); points(v)
      if (k === 'connections' && v) { const { a, b, via } = v as Link; [a.part, b.part, ...via ?? []].forEach(first) }
      if (k === 'events' && v) (v as Happening).do.forEach(say)
    }
  }
  return { whole: [...whole], set: Object.fromEntries(Object.entries(set).map(([id, x]) => [id, [...x]])), written: [...written], needs: [...needs].filter(id => !whole.has(id)) }
}
/** What one or more later changes touched, to hold an earlier one against. */
interface Reach { readonly whole: Set<string>; readonly needs: Set<string>; readonly written: Set<string>; readonly set: Map<string, Set<string>> }
const reach = (): Reach => ({ whole: new Set(), needs: new Set(), written: new Set(), set: new Map() })
function extend(r: Reach, t: Touched): Reach {
  t.whole.forEach(id => r.whole.add(id)); t.needs.forEach(id => r.needs.add(id)); t.written.forEach(x => r.written.add(x))
  for (const [id, x] of Object.entries(t.set)) { const all = r.set.get(id) ?? new Set(); x.forEach(k => all.add(k)); r.set.set(id, all) }
  return r
}
const over = (r: Reach, t: Touched): boolean => t.whole.some(id => r.whole.has(id) || r.needs.has(id) || r.set.has(id)) || t.needs.some(id => r.whole.has(id)) || t.written.some(x => r.written.has(x))
  || Object.entries(t.set).some(([id, x]) => r.whole.has(id) || x.some(k => r.set.get(id)?.has(k)))
/** Whether a later change stands on an earlier one, or over it: then the earlier one cannot be taken back before it. */
export const standsOn = (later: Touched, earlier: Touched): boolean => over(extend(reach(), later), earlier)
/** Which of these changes, given the newest first, can be taken back now: those on which no later one stands. */
export function free(changes: readonly Touched[]): boolean[] {
  const later = reach()
  return changes.map(t => { const ok = !over(later, t); extend(later, t); return ok })
}

/** The scenes that stand in a scene, by address. */
function inside(scene: Scene, lookup: Lookup): Record<string, Scene> {
  const found: Record<string, Scene> = {}
  if (lookup) things(scene, { scene: (is, address) => { const s = lookup(is, address); if (s) found[address] = s; return s } })
  return found
}
/** The answer to "which scene stands there" in a scene that has played: the one that plays there, and for one that only
 *  comes, the library's. */
export const playing = (p: Pick<Played, 'inner'>, lookup?: Lookup): NonNullable<Lookup> => (is, address) => p.inner[address] ?? lookup?.(is, address)

export const play = (s: Stand, lookup?: Lookup): Stand => s.now ? s : { ...s, now: { time: 0, done: [], states: {}, inner: inside(s.arranged, lookup), ...s.begins, scene: s.arranged } }
/** Back to how it was arranged; what has played goes. Reads nothing of it, so a damaged one goes back too. */
export const reset = ({ arranged, begins }: Stand): Stand => ({ arranged, ...(begins && { begins }) })
/** What Reset would undo. */
export function changed(s: Stand, lookup?: Lookup): Difference {
  if (!s.now) return { came: [], gone: [], other: [] }
  const all = [difference(s.arranged, s.now.scene)], before = s.begins?.inner ?? inside(s.arranged, lookup), within = (at: string) => (id: string) => at + '/' + id
  for (const [at, scene] of Object.entries(s.now.inner)) if (before[at]) { const d = difference(before[at]!, scene); all.push({ came: d.came.map(within(at)), gone: d.gone.map(within(at)), other: d.other.map(within(at)) }) }
  return { came: all.flatMap(d => d.came), gone: all.flatMap(d => d.gone), other: all.flatMap(d => d.other) }
}

/** The addresses a change speaks of. */
const spoken = (e: Edit): string[] => 'alter' in e ? Object.keys(e.alter) : 'remove' in e ? [...e.remove] : 'add' in e && e.in !== undefined ? [e.in] : []
/** The change as the document at "at" reads it. */
const local = (e: Edit): Edit => 'alter' in e ? { alter: Object.fromEntries(Object.entries(e.alter).map(([k, v]) => [last(k)[1], v])) } : 'remove' in e ? { remove: e.remove.map(k => last(k)[1]) } : 'add' in e && e.in !== undefined ? { ...e, in: last(e.in)[1] } : e
/** What only came while it played, put into the arranged scene whole, with what it stands in, so that arranging it stays. */
function bring(arranged: Scene, now: Scene, id: string): Scene {
  const there = own(arranged), all = own(now)
  if (there.has(id) || !all.has(id)) return arranged
  let top = all.get(id)!; while (top.parent !== undefined && !there.has(top.parent)) top = all.get(top.parent)!
  return apply(arranged, { add: { [top.id]: top.part as unknown as Thing }, ...(top.parent !== undefined && { in: top.parent }) })
}
const forget = (p: Played, gone: (address: string) => boolean): Played => ({ ...p, states: keep<State>(p.states, (_, x) => x.things ? { ...x, things: keep(x.things as Record<string, Value>, (a, v) => gone(a) ? undefined : v) } : x) })

/** A change. Before the first Play everything arranges; afterwards only what is done while arranging, and then in both.
 *  What belongs to an inner scene is arranged there; while it plays it can be changed from here too. */
export function change(s: Stand, edit: Edit, arranging = false, lookup?: Lookup): Stand {
  const at = new Set(spoken(edit).map(a => last(a)[0])), [where = ''] = at
  if (at.size > 1) throw new Error('one change speaks of one scene')
  const own_ = new Set('remove' in edit ? edit.remove : []), gone = (a: string) => [...own_].some(r => a === r || a.startsWith(r + '/'))
  if (where !== '') {
    if (!s.now || arranging) throw new Error('"' + where + '" is a scene of its own; arrange it there')
    const inner = s.now.inner[where]; if (!inner) throw new Error('no scene stands at "' + where + '"')
    return { ...s, now: { ...forget(s.now, gone), scene: s.now.scene, inner: { ...s.now.inner, [where]: apply(inner, local(edit)) } } }
  }
  if ('remove' in edit) for (const p of own(s.now?.scene ?? s.arranged).values()) if (p.path.some(id => own_.has(id))) own_.add(p.id)
  if (!s.now) return { arranged: apply(s.arranged, edit), ...(s.begins && { begins: forget(s.begins, gone) }) }
  const scene = apply(s.now.scene, edit), now = { ...forget(s.now, gone), scene, inner: inside(scene, playing(s.now, lookup)) }
  if (!arranging) return { ...s, now }
  const there = own(s.arranged)
  const arranged = 'remove' in edit ? apply(s.arranged, { remove: edit.remove.filter(id => there.has(id)) }) : apply(spoken(edit).reduce((a, id) => bring(a, s.now!.scene, id), s.arranged), edit)
  return { ...s, arranged, now }
}

/** A new scene from this one, as it stands. What has played so far is its beginning, and Reset returns there; the events
 *  that have happened are no longer planned. */
export function another(s: Stand, id: string, label: string): Stand {
  if (!s.now) return { ...s, arranged: { ...s.arranged, id, label, from: { scene: s.arranged.id } } }
  const { scene, done, ...played } = s.now, rest = (x: Scene, at: string): Scene => { if (!x.events) return x; const events = keep(x.events, (e, v) => done.includes(at + e) ? undefined : v); return { ...x, events } }
  return { arranged: { ...rest(scene, ''), id, label, from: { scene: s.arranged.id, at: played.time } }, begins: { ...played, done: [], inner: keep(played.inner, (at, x) => rest(x, at + '/')) } }
}
