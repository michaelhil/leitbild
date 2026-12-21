// A scene: the one document people put together, in every program. A component is built and released; a scene places it,
// sets what it offers, joins it to others, and says the conditions, who takes part and what is planned to happen.
// Pure, like the model: parsed tables in, answers out. Places and connections are read by place.ts, as for every document.
// What a type offers and what a plugin allows comes from the app (Answers); a word nobody answers for is a fault.
// A name is one for its scene. What stands in an inner scene has the address "quarry/loader-a", in every place a thing
// is named: a connection's end, an event, a setting that points at a thing.
import { has, isObj, num, str, type Earth, type Finding } from './model.ts'
import type { Names } from './names.ts'
import { type Offered } from './offers.ts'
import { PART, type End } from './parts.ts'
import { compose, ends, tree, type At, type OfferOf, type Placed, type Tree } from './place.ts'

export const SCENE = 'scene/1' as const
export type Value = string | number | boolean | null | readonly Value[] | { readonly [key: string]: Value }
export type Settings = Readonly<Record<string, Value>>
/** A setting, or a part of one, that points at a thing: a screen at what it shows, a room at its wall. The one way to do so. */
export type Ref = { readonly to: string; readonly view?: string }

/** One thing of a scene. "is": a component, a kept setting of this scene (types), or another scene, which then stands in
 *  this one. "set": the settings it offers, where they are not its own. "parts": what stands in it, placed in its frame. */
export interface Thing { readonly is: string; readonly label?: string; readonly at?: At | Earth; readonly set?: Settings; readonly parts?: Things }
export type Things = Readonly<Record<string, Thing>>
/** What joins two sockets. "by": the kind of connection or the cable's type. "via": the things it runs through. */
export interface Link { readonly a: End; readonly b: End; readonly by?: string; readonly via?: readonly string[] }
/** A component with settings under a name: a blue ambulance. Here it is this scene's own; kept in a project it reads the same. */
export interface Kept { readonly is: string; readonly label?: string; readonly set?: Settings }
/** "sees": everything, or the sides it names. "plays": it is several roles, or things a person may play (a crew), under one
 *  name, for one person who plays them all. */
export interface Role { readonly label: string; readonly class?: string; readonly sees?: 'all' | readonly string[]; readonly plays?: readonly string[] }
/** "hostile": the other sides it fights. */
export interface Side { readonly label: string; readonly colour: string; readonly hostile?: readonly string[] }
/** What changes of a thing; a setting that becomes null is the component's own again. */
export interface Alteration { readonly label?: string; readonly at?: At | Earth; readonly set?: Settings }
/** The named tables of a scene beside its things. */
export type Section = 'conditions' | 'connections' | 'types' | 'roles' | 'sides' | 'events'
/** A change of a scene, the same whether a person makes it or an event. In "write", null takes a name out. */
export type Edit =
  | { readonly add: Things; readonly in?: string }
  | { readonly alter: Readonly<Record<string, Alteration>> }
  | { readonly remove: readonly string[] }
  | { readonly write: { readonly [S in Section]?: Readonly<Record<string, unknown>> } }
/** What an event does: a change, or somebody is told something: a thing ("to") or a plugin ("by"). */
export type Act = Edit | { readonly tell: string; readonly to?: string; readonly by?: string; readonly with?: Settings }
/** "at": seconds after the beginning. Two at the same second happen in the order they are written. */
export interface Happening { readonly at: number; readonly label?: string; readonly do: readonly Act[] }

export interface Scene {
  readonly format: typeof SCENE
  readonly id: string
  readonly label: string
  readonly about?: string
  /** The scene it was made from; "at": as that one stood so many seconds after its beginning; "version": that one's
   *  version (written.ts, told.version). */
  readonly from?: { readonly scene: string; readonly at?: number; readonly version?: number }
  /** Where the scene's own ground lies. Needed when some of its things are placed in metres and others on the earth. */
  readonly place?: Earth
  /** "date": day and hour at the beginning, with its zone. Every other one (weather, light) is in the words of the plugin that owns it. */
  readonly conditions: { readonly date?: string; readonly [name: string]: Value | undefined }
  readonly parts: Things
  readonly connections?: Readonly<Record<string, Link>>
  readonly types?: Readonly<Record<string, Kept>>
  readonly roles?: Readonly<Record<string, Role>>
  readonly sides?: Readonly<Record<string, Side>>
  readonly events?: Readonly<Record<string, Happening>>
  /** The first look at the map. */
  readonly opens?: { readonly lon: number; readonly lat: number; readonly zoom: number }
}

/** What the app knows. A question it leaves out is not asked, and faults says nothing about it. */
export interface Answers {
  /** What a component offers in places and sockets; undefined when there is none of that name. */
  readonly offer?: OfferOf
  /** Where a component can be looked at or touched, the names a pointer's "view" takes; undefined when nobody knows, and for
   *  a component whose views are open (`views = "open"`: another program's, as another scene's or a page's are). */
  readonly views?: (is: string) => readonly string[] | undefined
  /** What a component is called today, and all it offers, each with its earlier names; asked by any name it ever had. */
  readonly names?: (is: string) => Names | undefined
  /** Whether a socket takes one connection only, as a generator's does. An outlet takes two: the fixed cable behind it and
   *  the cord in front. */
  readonly once?: (is: string, port: string) => boolean
  /** The settings of a component: its own and those its plugin adds (offers.ts, joined). */
  readonly settings?: (is: string) => Readonly<Record<string, Offered>> | undefined
  /** What a thing of a component holds where neither it nor a kept setting sets a word (`set`: for each setting that
   *  names a property, the value the library gives it, in the unit it is declared in), and a sentence for each value the
   *  library cannot give: contested, out of its limits, or in another unit. Read through inForce. */
  readonly values?: (is: string) => Values
  /** What a component's plugin finds wrong with all the settings of a thing taken together, once each is right by itself;
   *  `set` holds them all, as inForce gives them. */
  readonly whole?: (is: string, set: Settings) => string | undefined
  /** The scene of that name, as it stands at the address: in a played scene the one that plays there. */
  readonly scene?: (is: string, address: string) => Scene | undefined
  /** What a thing of a component can be told. */
  readonly tells?: (is: string) => readonly string[] | undefined
  /** What a plugin itself can be told: an event's "tell" that names it by "by". */
  readonly pluginTells?: (id: string) => readonly string[] | undefined
  /** What is wrong with a condition; undefined when nothing is. */
  readonly condition?: (name: string, value: Value) => string | undefined
  /** Whether a person may play a thing of this component, as a role plays another: a crew that commands units, say. */
  readonly role?: (is: string) => boolean
}

export const isRef = (x: unknown): x is Ref => isObj(x) && str(x.to) && Object.keys(x).every(k => k === 'to' || (k === 'view' && str(x.view)))
/** Every thing a setting points at. */
export const refs = (v: unknown): Ref[] => isRef(v) ? [v] : Array.isArray(v) ? v.flatMap(refs) : isObj(v) ? Object.values(v).flatMap(refs) : []

/** Why a value is not what a setting takes; undefined when it is. */
export function misfit(o: Offered, v: unknown): string | undefined {
  if (o.list) { const { list: _, ...one } = o, why = Array.isArray(v) ? v.map(x => misfit(one, x)).find(x => x) : ''; return why === undefined ? undefined : 'is a list' + (why && ', of which each ' + why) }
  if (o.values) return o.values.some(x => same(x, v)) ? undefined : 'is one of ' + o.values.map(x => JSON.stringify(x)).join(', ')
  if (o.count !== undefined) return !(Array.isArray(v) && v.length === o.count && v.every(num)) ? 'is ' + o.count + ' numbers' : o.each?.some(([lo, hi], i) => (v[i] as number) < lo || (v[i] as number) > hi) ? 'is ' + o.each.map(l => l.join(' to ')).join(', ') : undefined
  if (o.allowed) return num(v) && v >= o.allowed[0] && v <= o.allowed[1] ? undefined : 'is a number from ' + o.allowed[0] + ' to ' + o.allowed[1]
  if (o.unit !== undefined || o.holds === 'number') return num(v) ? undefined : 'is a number'
  if (o.holds === 'text' || o.holds === 'component') return str(v) ? undefined : 'is a text'
  if (o.holds === 'truth') return typeof v === 'boolean' ? undefined : 'is true or false'
  if (o.holds === 'thing') return isRef(v) ? undefined : 'is a thing, written { to: "its name" }'
  return o.holds === 'table' && !isObj(v) ? 'is a table' : undefined
}

/** What a component's library gives a thing that sets nothing, and why it gives no more (Answers.values). */
export type Values = { readonly set: Settings; readonly faults: readonly string[] }

type Kinds = Pick<Scene, 'types'>
/** The component behind a thing: its kept setting followed, and everything set on the way, the nearest last. */
export function behind(scene: Kinds, thing: Pick<Thing, 'is' | 'set'>): { is: string; set: Settings } {
  const types = isObj(scene.types) ? scene.types as Record<string, Kept> : {}, sets: Settings[] = [thing.set ?? {}], seen = new Set<string>()
  let is = thing.is
  while (has(types, is) && !seen.has(is) && isObj(types[is]) && str(types[is]!.is)) { seen.add(is); sets.push(types[is]!.set ?? {}); is = types[is]!.is }
  return { is, set: Object.assign({}, ...sets.reverse()) }
}

/** The settings in force of a thing, or of a kept setting: its own and its kept settings' (behind) over what its
 *  component's library gives (Answers.values), and a sentence for each value the library cannot give. The one way to
 *  have them: the check hands them to the plugins' whole, and a program makes its things from them. A thing whose
 *  library has faults is refused (faults), so nothing is made from values that are not all there. */
export function inForce(scene: Kinds, thing: Pick<Thing, 'is' | 'set'>, app: Pick<Answers, 'values'>): { is: string; set: Settings; faults: readonly string[] } {
  const all = behind(scene, thing), given = app.values?.(all.is)
  return { is: all.is, set: { ...given?.set, ...all.set }, faults: given?.faults ?? [] }
}

/** The things of a scene by address, those of its inner scenes among them, with paths, parents and places (place.ts).
 *  A scene that would stand in itself is a fault, and is not entered. */
export function things(scene: Pick<Scene, 'parts' | 'types'> & { id?: string }, app: Pick<Answers, 'offer' | 'scene'> = {}): Tree {
  const enter = (s: Pick<Scene, 'parts' | 'types'>, at: string, above: string[]): Tree => {
    const t = tree(s.parts, app.offer && (is => app.offer!(behind(s, { is }).is)))
    for (const p of [...t.parts.values()]) {
      if (p.is === undefined) continue
      const is = behind(s, { is: p.is }).is, address = at + p.id, inner = app.scene?.(is, address)
      if (!inner) continue
      if (above.includes(is)) { t.findings.push({ level: 'error', code: 'in-a-circle', where: p.id, text: p.id + ': "' + is + '" would stand in itself' }); continue }
      const sub = enter(inner, address + '/', [...above, is]), named = (id: string) => p.id + '/' + id
      t.findings.push(...sub.findings.filter(f => f.code === 'in-a-circle').map(f => ({ ...f, where: named(f.where) })))
      for (const [id, q] of sub.parts) {
        const own = q.ground === undefined ? { ...(p.pose && q.pose && { pose: compose(p.pose, q.pose) }), ...(p.ground !== undefined && { ground: p.ground }) } : { ...(q.pose && { pose: q.pose }), ground: named(q.ground) }
        const { pose: _, ground: __, ...rest } = q
        t.parts.set(named(id), { ...rest, id: named(id), path: [...p.path, ...q.path], parent: q.parent === undefined ? p.id : named(q.parent), ...(q.is !== undefined && { is: behind(inner, { is: q.is }).is }), ...own } as Placed)
      }
    }
    return t
  }
  return enter(scene, '', scene.id === undefined ? [] : [scene.id])
}

const WORDS = ['format', 'id', 'label', 'about', 'from', 'place', 'conditions', 'parts', 'connections', 'types', 'roles', 'sides', 'events', 'opens']
const THING = ['is', 'label', 'at', 'set', 'parts'], DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Everything wrong with a document that claims to be a scene; empty: it is one, as far as the app was asked. "done": the
 *  events that have happened, when it is the scene as it stands; what they brought is among its things by now. */
export function faults(raw: unknown, app: Answers = {}, done: readonly string[] = []): Finding[] {
  const out: Finding[] = [], add = (code: string, where: string, text: string) => void out.push({ level: 'error', code, where, text: where + ': ' + text })
  if (!isObj(raw)) return add('bad-shape', 'scene', 'a scene is a table'), out
  const words = (t: object, list: string[], where: string) => { for (const k of Object.keys(t)) if (!list.includes(k)) add('unknown-key', where, '"' + k + '" is not a word here; the words are ' + list.join(', ')) }
  const named = (key: string, each: (id: string, x: Record<string, any>, where: string) => void) => {
    if (raw[key] === undefined) return
    if (!isObj(raw[key])) return add('bad-shape', key, 'holds named tables')
    for (const [id, x] of Object.entries(raw[key])) {
      const where = key + '.' + id
      if (!PART.test(id)) add('bad-name', where, 'name it with a letter or digit, then letters, digits, dots, hyphens or underscores')
      if (isObj(x)) each(id, x, where); else add('bad-shape', where, 'write it as a table')
    }
  }
  const earth = (x: unknown, more: string[]) => isObj(x) && num(x.lon) && Math.abs(x.lon) <= 180 && num(x.lat) && Math.abs(x.lat) <= 90 && Object.entries(x).every(([k, v]) => ['lon', 'lat', ...more].includes(k) && num(v))
  words(raw, WORDS, 'scene')
  if (raw.format !== SCENE) add('bad-format', 'format', 'this program reads ' + SCENE)
  if (!str(raw.id) || !PART.test(raw.id)) add('bad-name', 'id', 'a scene has a name')
  if (!str(raw.label) || !raw.label) add('bad-shape', 'label', 'a scene has a label')
  if (raw.place !== undefined && !earth(raw.place, ['up', 'turn'])) add('bad-at', 'place', 'is { lon, lat, up, turn }; up and turn may be left out')
  if (raw.opens !== undefined && !(earth(raw.opens, ['zoom']) && num(raw.opens.zoom))) add('bad-at', 'opens', 'is { lon, lat, zoom }')
  if (!isObj(raw.parts)) return add('bad-shape', 'parts', 'holds named tables'), out
  const condition = (k: string, x: unknown, where: string) => {
    if (k === 'date') { if (!str(x) || !DATE.test(x) || Number.isNaN(Date.parse(x))) add('bad-date', where, 'is a day and an hour with its zone, like 2026-10-30T04:00:00Z') }
    else { const wrong = app.condition?.(k, x as Value); if (wrong) add('bad-condition', where, wrong) }
  }
  if (!isObj(raw.conditions)) add('bad-shape', 'conditions', 'is a table; it may be empty')
  else for (const [k, x] of Object.entries(raw.conditions)) condition(k, x, 'conditions.' + k)

  const scene = raw as unknown as Scene, component = (is: string) => behind(scene, { is }).is, offer: OfferOf | undefined = app.offer && (is => app.offer!(component(is)))
  const t = things(scene, app), there = new Map<string, string | undefined>([...t.parts].map(([id, p]) => [id, p.is]))
  const exists = (is: string, where: string, address = '') => { const c = component(is); if (app.offer && !app.offer(c) && !app.scene?.(c, address)) add('no-such-component', where, '"' + is + '" is neither a component, nor a scene, nor a kept setting of this scene') }
  // A value the library cannot give is said once for its component, where the scene first uses it.
  const blamed = new Set<string>(), blame = (held: { is: string; faults: readonly string[] }, where: string) => {
    if (held.faults.length === 0) return
    if (!blamed.has(held.is)) for (const fault of held.faults) add('library-fault', where, held.is + "'s " + fault)
    blamed.add(held.is)
  }
  const seen = (is: string | undefined, view: string, where: string) => { const views = is === undefined ? undefined : app.views?.(component(is)); if (views && !views.includes(view)) add('no-view', where, '"' + view + '" is nothing that ' + component(is!) + ' has') }
  const points = (v: unknown, where: string) => { for (const r of refs(v)) if (!there.has(r.to)) add('no-part', where, 'points at "' + r.to + '", which is not a thing of the scene'); else if (r.view !== undefined) seen(there.get(r.to), r.view, where) }
  const settings = (is: string, set: unknown, where: string, altered = false) => {
    if (set === undefined) return
    if (!isObj(set)) return add('bad-shape', where + '.set', 'is a table of settings')
    points(set, where + '.set')
    const offered = app.settings?.(component(is)); if (!offered) return
    for (const [k, v] of Object.entries(set)) {
      const o = has(offered, k) ? offered[k]! : undefined, at = where + '.set.' + k
      if (!o) add('not-offered', at, component(is) + ' offers ' + (Object.keys(offered).join(', ') || 'no settings'))
      else if (v === null && altered) continue
      else { const why = misfit(o, v); if (why) add('not-allowed', at, why); else if (o.by === 'view') for (const s of Object.keys(v as object)) seen(is, s, at); else if (o.holds === 'component') exists(v as string, at) }
    }
  }
  const stand = (table: unknown, where: string) => {
    if (!isObj(table)) return
    for (const [id, x] of Object.entries(table)) {
      if (!isObj(x)) continue // said by the tree
      words(x, THING, where + '.' + id)
      if (str(x.is)) {
        const before = out.length; exists(x.is, where + '.' + id, id); settings(x.is, x.set, where + '.' + id)
        const held = inForce(scene, x as unknown as Thing, app); blame(held, where + '.' + id)
        // Judged whole only when each setting is right and the library gave every value.
        const why = out.length === before && held.faults.length === 0 ? app.whole?.(held.is, held.set) : undefined; if (why) add('not-allowed', where + '.' + id, why)
      }
      stand(x.parts, where + '.' + id + '.parts')
    }
  }
  out.push(...t.findings, ...ends(t, raw.connections, offer))
  stand(raw.parts, 'parts')
  // Names that differ only in capitals are one name to a reader, and to some file systems.
  const low = new Map<string, string>()
  for (const id of t.parts.keys()) { const l = id.toLowerCase(), o = low.get(l); if (o !== undefined) add('same-name', id, 'differs from "' + o + '" only in capitals'); low.set(l, id) }
  const tops = Object.values(raw.parts).map(x => isObj(x) ? x.at : undefined).filter(isObj)
  if (raw.place === undefined && tops.some(a => a.pos !== undefined) && tops.some(a => a.lon !== undefined)) add('no-ground', 'place', 'some things are placed in metres and others on the earth; say where the scene itself lies')
  const taken = new Map<string, string>()
  named('connections', (id, k, where) => {
    words(k, ['a', 'b', 'by', 'via'], where)
    for (const e of [k.a, k.b]) if (isObj(e) && str(e.port) && app.once?.(there.get(e.part) ?? '', e.port.split('#')[0]!)) { const s = e.part + ' ' + e.port, o = taken.get(s); if (o !== undefined) add('socket-taken', where, e.part + "'s " + e.port + ' is joined by ' + o + ' already'); taken.set(s, id) }
    if (k.via !== undefined) Array.isArray(k.via) ? k.via.forEach((v: unknown) => { if (!str(v) || !t.parts.has(v)) add('no-part', where, 'via: "' + v + '" is not a thing of the scene') }) : add('bad-shape', where, 'via is a list of things')
  })
  named('types', (id, k, where) => {
    words(k, ['is', 'label', 'set'], where)
    if (!str(k.is) || !k.is) return add('bad-shape', where, 'is names a component')
    if (has(scene.types!, component(id))) return add('in-a-circle', where, 'a kept setting ends at a component, not at itself')
    if (app.offer?.(id)) add('same-name', where, 'there is a component of this name; a kept setting has its own')
    exists(k.is, where); settings(k.is, k.set, where); blame(inForce(scene, { is: id }, app), where)
  })
  named('sides', (id, x, where) => {
    words(x, ['label', 'colour', 'hostile'], where)
    if (!str(x.label) || !str(x.colour)) add('bad-shape', where, 'a side has a label and a colour')
    if (x.hostile !== undefined && !(Array.isArray(x.hostile) && x.hostile.every((s: unknown) => str(s) && s !== id && isObj(raw.sides) && has(raw.sides, s)))) add('no-side', where, 'hostile is a list of other sides of this scene')
  })
  const sides = isObj(raw.sides) ? raw.sides : {}, roles = isObj(raw.roles) ? raw.roles : {}
  // A role plays other roles of the scene, or things a person may play.
  const played = (r: string) => { const is = there.get(r); return is !== undefined && (!app.role || app.role(component(is))) }
  named('roles', (id, x, where) => {
    words(x, ['label', 'class', 'sees', 'plays'], where)
    if (!str(x.label)) add('bad-shape', where, 'a role has a label')
    if ((x.sees === undefined) === (x.plays === undefined)) add('bad-shape', where, 'a role says what it sees, or which roles it plays')
    if (x.sees !== undefined && x.sees !== 'all' && !(Array.isArray(x.sees) && x.sees.every((s: unknown) => str(s) && has(sides, s)))) add('no-side', where, 'sees is "all" or a list of sides of this scene')
    if (x.plays !== undefined && !(Array.isArray(x.plays) && x.plays.length && x.plays.every((r: unknown) => str(r) && r !== id && (has(roles, r) || played(r))))) add('no-role', where, 'plays is a list of other roles, or of things a person may play')
  })
  // A thing an event brings may be told something by a later one, so events are read in the order they happen.
  const events: [string, Record<string, any>][] = []
  named('events', (id, e, where) => {
    words(e, ['at', 'label', 'do'], where)
    if (!num(e.at) || e.at < 0 || !Array.isArray(e.do) || !e.do.length) add('bad-event', where, 'an event is { at = <seconds>, label, do = [...] }'); else if (!done.includes(id)) events.push([id, e])
  })
  for (const [id, e] of events.sort((a, b) => a[1].at - b[1].at)) for (const a of e.do) {
    const where = 'events.' + id, kinds = ['add', 'alter', 'remove', 'write', 'tell'], kind = isObj(a) ? kinds.filter(k => a[k] !== undefined) : []
    const at = (x: unknown) => { const ok = str(x) && there.has(x); if (!ok) add('no-part', where, '"' + x + '" is not a thing of the scene at that time'); return ok }
    if (kind.length !== 1) { add('bad-event', where, 'each thing it does is one of ' + kinds.join(', ')); continue }
    if (kind[0] === 'add') {
      words(a, ['add', 'in'], where); if (a.in !== undefined) at(a.in)
      const come = things({ parts: a.add, ...(scene.types && { types: scene.types }) }, app)
      out.push(...come.findings.map(f => ({ ...f, where: where + '.' + f.where })))
      for (const [n, p] of come.parts) { if (there.has(n)) add('same-name', where, '"' + n + '" is there already'); there.set(n, p.is) }
      stand(a.add, where + '.add')
    } else if (kind[0] === 'alter') {
      words(a, ['alter'], where)
      if (!isObj(a.alter)) add('bad-shape', where, 'alter names things and what changes of them')
      else for (const [n, x] of Object.entries(a.alter)) if (at(n)) { if (!isObj(x)) { add('bad-shape', where, 'write what changes as a table'); continue } words(x, ['label', 'at', 'set'], where); const is = there.get(n); if (is !== undefined) settings(is, x.set, where + '.' + n, true) }
    } else if (kind[0] === 'remove') {
      words(a, ['remove'], where); if (!Array.isArray(a.remove)) add('bad-shape', where, 'remove is a list of things'); else for (const n of a.remove) if (at(n)) there.delete(n)
    } else if (kind[0] === 'write') {
      words(a, ['write'], where); if (!isObj(a.write) || !same(Object.keys(a.write), ['conditions']) || !isObj(a.write.conditions)) add('bad-event', where, 'an event writes conditions, and no other table')
      else for (const [k, x] of Object.entries(a.write.conditions)) if (x !== null) condition(k, x, where + '.conditions.' + k)
    } else {
      words(a, ['tell', 'to', 'by', 'with'], where)
      if ((a.to === undefined) === (a.by === undefined)) { add('bad-event', where, 'tell says whom: to = "<thing>", or by = "<plugin>"'); continue }
      if (a.to !== undefined && !at(a.to)) continue
      const who = a.by ?? there.get(a.to), can = !str(who) ? undefined : a.by !== undefined ? app.pluginTells?.(who) : app.tells?.(component(who))
      if (!str(a.tell) || (can && !can.includes(a.tell))) add('cannot-be-told', where, who + ' can be told ' + (can?.join(', ') || 'nothing'))
      points(a.with, where)
    }
  }
  return out
}
