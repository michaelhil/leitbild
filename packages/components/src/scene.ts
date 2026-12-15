// A scene: the one document people put together, in every program. A component is built and released; a scene places it,
// sets what it offers, joins it to others, and says the conditions, who takes part and what is planned to happen.
// Pure, like the model: parsed tables in, answers out. Places and connections are read by place.ts, as for every document.
// What a type offers and what a plugin allows comes from the app; a word nobody answers for is a fault, never dropped.
import { has, isObj, num, str, type Earth, type Finding } from './model.ts'
import { canonical } from './digest.ts'
import { type Offered } from './offers.ts'
import { PART, type End } from './parts.ts'
import { ends, tree, type At, type OfferOf, type Tree } from './place.ts'

export const SCENE = 'scene/1' as const
export type Value = string | number | boolean | null | readonly Value[] | { readonly [key: string]: Value }
export type Settings = Readonly<Record<string, Value>>

/** One thing of a scene. `is`: a component of the library, a kept setting of this scene (`types`), or another scene.
 *  `set`: the settings it offers, where they are not its own. `parts`: what stands in it, placed in its frame. */
export interface Thing { readonly is: string; readonly label?: string; readonly at?: At | Earth; readonly set?: Settings; readonly parts?: Things }
export type Things = Readonly<Record<string, Thing>>
/** What joins two sockets. `by`: the kind of connection or the cable's type. `via`: the things it runs through. */
export interface Link { readonly a: End; readonly b: End; readonly by?: string; readonly via?: readonly string[] }
/** A component with settings under a name: a blue ambulance. Here it is this scene's own; kept in a project it reads the same. */
export interface Kept { readonly is: string; readonly label?: string; readonly set?: Settings }
/** `sees`: everything, or the sides it names. */
export interface Role { readonly label: string; readonly class?: string; readonly sees: 'all' | readonly string[] }
export interface Side { readonly label: string; readonly colour: string }
/** What an event does: a thing comes, settings change, or a thing is told something (`to` absent: the plugin itself). */
export type Act =
  | { readonly add: Things }
  | { readonly set: Readonly<Record<string, Settings>> }
  | { readonly tell: string; readonly to?: string; readonly with?: Settings }
/** `at`: seconds after the beginning. */
export interface Happening { readonly id: string; readonly at: number; readonly label?: string; readonly do: readonly Act[] }

export interface Scene {
  readonly format: typeof SCENE
  readonly id: string
  readonly label: string
  readonly about?: string
  /** The scene it was made from; `at`: as that one stood so many seconds after its beginning. */
  readonly from?: { readonly scene: string; readonly at?: number }
  /** Where the scene's own ground lies, when its things are placed in metres. */
  readonly place?: Earth
  /** `date`: day and hour at the beginning. Every other one (weather, light) is in the words of the plugin that owns it. */
  readonly conditions: { readonly date?: string; readonly [name: string]: Value | undefined }
  readonly parts: Things
  readonly connections?: Readonly<Record<string, Link>>
  readonly types?: Readonly<Record<string, Kept>>
  readonly roles?: Readonly<Record<string, Role>>
  /** Several roles under one name, for one person who plays them all. */
  readonly seats?: Readonly<Record<string, { readonly label: string; readonly roles: readonly string[] }>>
  readonly sides?: Readonly<Record<string, Side>>
  readonly events?: readonly Happening[]
  /** A plugin's own rules for this scene, by plugin. */
  readonly rules?: Readonly<Record<string, Settings>>
  /** The first look at the map. */
  readonly opens?: { readonly lon: number; readonly lat: number; readonly zoom: number }
}

export interface Answers {
  /** What a type offers in places and sockets (place.ts); undefined when the app does not know it. */
  readonly offer?: OfferOf
  /** The settings of a type; undefined when the app does not say. */
  readonly settings?: (is: string) => Readonly<Record<string, Offered>> | undefined
  /** The plugins and the conditions the app knows. */
  readonly rules?: (plugin: string) => boolean
  readonly condition?: (name: string) => boolean
}

const WORDS = ['format', 'id', 'label', 'about', 'from', 'place', 'conditions', 'parts', 'connections', 'types', 'roles', 'seats', 'sides', 'events', 'rules', 'opens']
const THING = ['is', 'label', 'at', 'set', 'parts'], LINK = ['a', 'b', 'by', 'via'], KEPT = ['is', 'label', 'set'], EVENT = ['id', 'at', 'label', 'do']

/** Everything wrong with a document that claims to be a scene. Empty: it is one, and may be read as `Scene`. */
export function faults(raw: unknown, app: Answers = {}): Finding[] {
  const out: Finding[] = [], add = (code: string, where: string, text: string) => void out.push({ level: 'error', code, where, text: `${where}: ${text}` })
  if (!isObj(raw)) return add('bad-shape', 'scene', 'a scene is a table'), out
  const words = (t: object, list: string[], where: string) => { for (const k of Object.keys(t)) if (!list.includes(k)) add('unknown-key', where, `"${k}" is not a word here; the words are ${list.join(', ')}`) }
  const named = (key: string, each: (id: string, x: Record<string, any>, where: string) => void) => {
    if (raw[key] === undefined) return
    if (!isObj(raw[key])) return add('bad-shape', key, 'holds named tables')
    for (const [id, x] of Object.entries(raw[key])) {
      const where = `${key}.${id}`
      if (!PART.test(id)) add('bad-name', where, 'name it with a letter or digit, then letters, digits, dots, colons, hyphens or underscores')
      if (isObj(x)) each(id, x, where); else add('bad-shape', where, 'write it as a table')
    }
  }
  words(raw, WORDS, 'scene')
  if (raw.format !== SCENE) add('bad-format', 'format', `this program reads ${SCENE}`)
  if (!str(raw.id) || !PART.test(raw.id)) add('bad-name', 'id', 'a scene has a name')
  if (!str(raw.label) || !raw.label) add('bad-shape', 'label', 'a scene has a label')
  if (!isObj(raw.parts)) return add('bad-shape', 'parts', 'holds named tables'), out
  if (!isObj(raw.conditions)) add('bad-shape', 'conditions', 'is a table; it may be empty')
  else for (const [k, x] of Object.entries(raw.conditions)) {
    if (k === 'date') { if (!str(x) || Number.isNaN(Date.parse(x))) add('bad-date', 'conditions.date', 'is a day and an hour, like 2026-10-30T04:00:00Z') }
    else if (app.condition && !app.condition(k)) add('unknown-key', `conditions.${k}`, 'no plugin here knows this condition')
  }
  const types = isObj(raw.types) ? raw.types : {}
  // A kept setting stands for its component; a kept setting of a kept setting is followed, a circle is a fault.
  const component = (is: string): string => { const seen = new Set<string>(); while (has(types, is) && !seen.has(is) && isObj(types[is]) && str(types[is].is) && types[is].is !== is) { seen.add(is); is = types[is].is } return is }
  const settings = (is: string, set: unknown, where: string) => {
    if (set === undefined) return
    if (!isObj(set)) return add('bad-shape', `${where}.set`, 'is a table of settings')
    const offered = app.settings?.(component(is)); if (!offered) return
    for (const [k, v] of Object.entries(set)) {
      const o = has(offered, k) ? offered[k]! : undefined
      if (!o) add('not-offered', `${where}.set.${k}`, `${component(is)} offers ${Object.keys(offered).join(', ') || 'no settings'}`)
      else if (o.values && !o.values.some(x => JSON.stringify(x) === JSON.stringify(v))) add('not-allowed', `${where}.set.${k}`, `is one of ${o.values.map(x => JSON.stringify(x)).join(', ')}`)
      else if (o.count !== undefined && !(Array.isArray(v) && v.length === o.count && v.every(num))) add('not-allowed', `${where}.set.${k}`, `is ${o.count} numbers`)
      else if (o.allowed && !(num(v) && v >= o.allowed[0] && v <= o.allowed[1])) add('not-allowed', `${where}.set.${k}`, `is a number from ${o.allowed[0]} to ${o.allowed[1]}`)
    }
  }
  const things = (table: unknown, where: string) => {
    if (!isObj(table)) return
    for (const [id, x] of Object.entries(table)) {
      if (!isObj(x)) continue // said by the tree
      words(x, THING, `${where}.${id}`)
      if (str(x.is)) settings(x.is, x.set, `${where}.${id}`)
      things(x.parts, `${where}.${id}.parts`)
    }
  }
  const offer: OfferOf | undefined = app.offer && (is => app.offer!(component(is)))
  const t = tree(raw.parts, offer)
  out.push(...t.findings, ...ends(t, raw.connections, offer))
  things(raw.parts, 'parts')
  if (app.offer) for (const p of t.parts.values()) if (p.is !== undefined && !app.offer(component(p.is))) add('no-such-component', p.path.join('/'), `"${p.is}" is neither a component nor a kept setting of this scene`)
  named('connections', (_, k, where) => {
    words(k, LINK, where)
    if (k.via !== undefined) Array.isArray(k.via) ? k.via.forEach((v: unknown) => { if (!str(v) || !t.parts.has(v)) add('no-part', where, `via: "${v}" is not a thing of the scene`) }) : add('bad-shape', where, 'via is a list of things')
  })
  named('types', (id, k, where) => {
    words(k, KEPT, where)
    if (!str(k.is) || !k.is) add('bad-shape', where, 'is names a component')
    else if (has(types, component(id))) add('in-a-circle', where, 'a kept setting ends at a component, not at itself')
    else { if (app.offer && !app.offer(component(id))) add('no-such-component', where, `"${component(id)}" is not a component`); settings(k.is, k.set, where) }
  })
  const sides = isObj(raw.sides) ? raw.sides : {}
  named('sides', (_, x, where) => { words(x, ['label', 'colour'], where); if (!str(x.label) || !str(x.colour)) add('bad-shape', where, 'a side has a label and a colour') })
  named('roles', (_, x, where) => {
    words(x, ['label', 'class', 'sees'], where)
    if (!str(x.label)) add('bad-shape', where, 'a role has a label')
    if (x.sees !== 'all' && !(Array.isArray(x.sees) && x.sees.every((s: unknown) => str(s) && has(sides, s)))) add('no-side', where, 'sees is "all" or a list of sides of this scene')
  })
  named('seats', (_, x, where) => { words(x, ['label', 'roles'], where); if (!str(x.label) || !Array.isArray(x.roles) || !x.roles.length || !x.roles.every(str)) add('bad-shape', where, 'a seat has a label and at least one role') })
  named('rules', (id, _, where) => { if (app.rules && !app.rules(id)) add('unknown-key', where, 'no plugin here has this name') })
  if (raw.events !== undefined && !Array.isArray(raw.events)) add('bad-shape', 'events', 'is a list')
  // A thing an event brings may be told something by a later one, so names are gathered in the order of time.
  const there = new Set(t.parts.keys()), seen = new Set<string>()
  for (const e of [...(Array.isArray(raw.events) ? raw.events : [])].sort((a, b) => (isObj(a) && num(a.at) ? a.at : 0) - (isObj(b) && num(b.at) ? b.at : 0))) {
    const where = `events.${isObj(e) && str(e.id) ? e.id : '?'}`
    if (!isObj(e) || !str(e.id) || !num(e.at) || e.at < 0 || !Array.isArray(e.do) || !e.do.length) { add('bad-event', where, 'an event is { id, at = <seconds>, label, do = [...] }'); continue }
    words(e, EVENT, where)
    if (seen.has(e.id)) add('same-name', where, 'two events have this name'); seen.add(e.id)
    for (const a of e.do) {
      const kind = isObj(a) ? (['add', 'set', 'tell'] as const).filter(k => a[k] !== undefined) : []
      if (kind.length !== 1) { add('bad-event', where, 'each thing it does is one of add, set, tell'); continue }
      if (kind[0] === 'add') {
        words(a, ['add'], where); const come = tree(a.add, offer)
        out.push(...come.findings.map(f => ({ ...f, where: `${where}.${f.where}` }))); things(a.add, `${where}.add`)
        for (const [id, p] of come.parts) { if (there.has(id)) add('same-name', where, `"${id}" is there already`); there.add(id); if (app.offer && p.is !== undefined && !app.offer(component(p.is))) add('no-such-component', where, `"${p.is}" is neither a component nor a kept setting of this scene`) }
      } else if (kind[0] === 'set') {
        words(a, ['set'], where); if (!isObj(a.set)) { add('bad-shape', where, 'set names things and their settings'); continue }
        for (const [id, set] of Object.entries(a.set)) if (!there.has(id)) add('no-part', where, `"${id}" is not a thing of the scene at that time`); else { const p = t.parts.get(id); if (p?.is !== undefined) settings(p.is, set, where) }
      } else {
        words(a, ['tell', 'to', 'with'], where); if (!str(a.tell)) add('bad-event', where, 'tell names what it is told')
        if (a.to !== undefined && !(str(a.to) && there.has(a.to))) add('no-part', where, `"${a.to}" is not a thing of the scene at that time`)
      }
    }
  }
  return out
}

/** The things of a scene with their paths, parents and places: the tree of place.ts. */
export const things = (scene: Pick<Scene, 'parts'>, offer?: OfferOf): Tree => tree(scene.parts, offer)
/** The component behind a thing: its kept setting followed, and everything set on the way, the nearest last. */
export function behind(scene: Pick<Scene, 'types'>, thing: Pick<Thing, 'is' | 'set'>): { is: string; set: Settings } {
  let is = thing.is; const sets: Settings[] = [thing.set ?? {}], seen = new Set<string>()
  for (let k = scene.types && has(scene.types, is) ? scene.types[is] : undefined; k && !seen.has(is); k = scene.types && has(scene.types, is) ? scene.types[is] : undefined) { seen.add(is); sets.push(k.set ?? {}); is = k.is }
  return { is, set: Object.assign({}, ...sets.reverse()) }
}

/** How far a scene has played. `done`: the events that have happened. `states`: what each plugin's calculation
 *  remembers, read only by that plugin. */
export interface Played { readonly time: number; readonly done: readonly string[]; readonly states: Readonly<Record<string, Value>> }
/** A scene as it is kept: as arranged, and, once it has played, as it stands now. Only what is arranged stays. `begins`:
 *  it was made from the middle of another, and begins there. */
export interface Stand { readonly arranged: Scene; readonly begins?: Played; readonly now?: Played & { readonly scene: Scene } }

const BEGINNING: Played = { time: 0, done: [], states: {} }
export const play = (s: Stand): Stand => s.now ? s : { ...s, now: { ...(s.begins ?? BEGINNING), scene: s.arranged } }
/** Back to how it was arranged; what has played goes. Reads nothing of it, so a damaged one goes back too. */
export const reset = ({ arranged, begins }: Stand): Stand => ({ arranged, ...(begins && { begins }) })
/** A change. Before the first Play everything arranges; afterwards only what is done while arranging, and then in both. */
export const change = (s: Stand, edit: (scene: Scene) => Scene, arranging = false): Stand =>
  s.now ? { ...s, arranged: arranging ? edit(s.arranged) : s.arranged, now: { ...s.now, scene: edit(s.now.scene) } } : { ...s, arranged: edit(s.arranged) }
/** A new scene from this one, as it stands: what has played so far is its beginning, and Reset returns there. */
export const another = (s: Stand, id: string, label: string): Stand => {
  if (!s.now) return { ...s, arranged: { ...s.arranged, id, label, from: { scene: s.arranged.id } } }
  const { scene, ...played } = s.now
  return { arranged: { ...scene, id, label, from: { scene: s.arranged.id, at: played.time } }, begins: played }
}
/** The things Reset would change: come since, gone since, or standing or set otherwise than arranged. */
export function changed(s: Stand): { came: string[]; gone: string[]; other: string[] } {
  if (!s.now) return { came: [], gone: [], other: [] }
  const own = (scene: Scene) => new Map([...tree(scene.parts).parts].map(([id, p]) => { const { parts: _, ...rest } = p.part; return [id, canonical([p.parent ?? null, rest])] as const }))
  const then = own(s.arranged), now = own(s.now.scene)
  return { came: [...now.keys()].filter(k => !then.has(k)), gone: [...then.keys()].filter(k => !now.has(k)), other: [...now].filter(([k, x]) => then.has(k) && then.get(k) !== x).map(([k]) => k) }
}
