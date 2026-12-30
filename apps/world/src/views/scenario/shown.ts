// What the page shows of a session, worked out from what its roles see: no page and no session in it.
import { type Data, type Definition, type Line, type Visual, fullName, isIn, scenarioOf } from '@leitbild/scenario'
import { type Held, type Watch, placeOf } from '@leitbild/view'
import { type Alarmed, alarmedIn, offOf, rankOf } from '../at-a-glance.ts'
import type { Shown } from '../drawing.ts'
import { type LonLat, dataOf, followed, inMinutes, isLonLat, visualOf } from '../visuals.ts'

export type Definitions = ReadonlyMap<string, Definition>
export const definitionOf = (held: Held | undefined, definitions: Definitions): Definition | undefined => definitions.get(held?.of ?? '')
/** Everything the roles see, once each: a component that two roles see is one component. */
export const seenBy = (watches: readonly Watch[]): ReadonlyMap<string, Held> => new Map(watches.flatMap(watch => [...watch.components]))
export const linesOf = (watches: readonly Watch[]): readonly Line[] =>
  [...new Map(watches.flatMap(watch => watch.lines).map(line => [line.n, line])).values()].sort((a, b) => b.n - a.n)
/** What is wrong in the session, each fault once: every role that sees the whole session is told all of them. */
export const faultsIn = (watches: readonly Pick<Watch, 'faults'>[]): Watch['faults'] =>
  [...new Map(watches.flatMap(watch => watch.faults).map(fault => [`${fault.component} ${fault.why}`, fault])).values()]
/** Why nothing is told just now, and undefined while all is. In words and not as the watch itself: that stays the same one when the reason is another. */
export const brokenIn = (watches: readonly Pick<Watch, 'is' | 'why'>[]): string | undefined => {
  const one = watches.find(({ is }) => is === 'broken')
  return one === undefined ? undefined : one.why ?? 'the way to the server is lost'
}
/** What a component is called: the label its visual for the map or for a text follows, else the last part of its name, and of the
 *  scenario that was requested the name of its definition. */
export const calledIn = (held: Held, definition: Definition | undefined): string => {
  for (const visual of [visualOf(definition, 'map'), visualOf(definition, 'text')]) { const label = visual === undefined ? undefined : followed(visual, held).label; if (typeof label === 'string' && label !== '') return label }
  return held.name === '/' ? held.of?.replace(/#\d+$/, '') ?? '/' : held.name.slice(held.name.lastIndexOf('/') + 1)
}

/** Where a component is, if that is on the earth. Every place on the page is read here. */
export const onEarth = (held: Held | undefined): LonLat | undefined => {
  const at = held && placeOf(held)
  return isLonLat(at) ? at : undefined
}
/** What was worked out of a component once is given again while the component is the same data. */
const worked = new WeakMap<Held, { readonly by: Definition; readonly shown: Shown | undefined }>()
const shownOf = (held: Held, definition: Definition): Shown | undefined => {
  const visual = visualOf(definition, 'map'), own: unknown = dataOf(held, 'at'), at = isLonLat(own) ? own : undefined, { name } = held, { means } = definition
  // Of the whole scenario `at` says where its ground lies, not where something is.
  if (held.role !== undefined || name === '/') return undefined
  // With no visual for the map it is still shown where it says itself that it is on the earth, plainly, with what it means (110).
  if (visual === undefined) return at === undefined || held.engine !== undefined ? undefined : { name, visual: {}, follows: {}, at, means }
  const follows = followed(visual, held), place = onEarth(held)
  // One that says no heading and moves points as it is turned: a turn is counted the other way round than a heading (12).
  const turn = (at as { readonly turn?: unknown } | undefined)?.turn, points = typeof turn === 'number' && follows.heading === undefined ? { heading: (360 - turn) % 360 } : {}
  const off = offOf(held, definition)
  return { name, visual, follows: { ...follows, ...points }, at: place, means, ...(off === undefined ? {} : { off }) }
}
/** Where the components lie that one is connected with: a line of a grid goes from one to the other. The same data while they lie still. */
const betweenOf = new WeakMap<Shown, Shown>()
const withEnds = (shown: Shown, held: Held, all: ReadonlyMap<string, Held>): Shown | undefined => {
  const ends = namesFrom(held, held.connected as Data | undefined).flatMap(name => { const at = onEarth(all.get(name)); return at === undefined ? [] : [{ lon: at.lon, lat: at.lat }] })
  if (ends.length < 2) return undefined
  const has = betweenOf.get(shown), now = has?.ends?.length === ends.length && has.ends.every((at, i) => at.lon === ends[i]!.lon && at.lat === ends[i]!.lat) ? has : { ...shown, ends }
  betweenOf.set(shown, now)
  return now
}
/** With what stands in alarm there, unless it is only a notice. The same data while that is the same. */
const alarmedOf = new WeakMap<Shown, Shown>()
const withAlarms = (shown: Shown, alarmed: Alarmed | undefined): Shown => {
  if (alarmed === undefined || rankOf(alarmed.priority) < 1) return shown
  const has = alarmedOf.get(shown), was = has?.alarmed, now = has !== undefined && was?.count === alarmed.count && was.priority === alarmed.priority && was.label === alarmed.label ? has : { ...shown, alarmed }
  alarmedOf.set(shown, now)
  return now
}
/** With how long it needs until it is there, where its visual says when it arrives. The same data while that is the same in words. */
const arrivingOf = new WeakMap<Shown, Shown>()
const withArrival = (shown: Shown, time: number): Shown => {
  const { arrives } = shown.follows
  if (typeof arrives !== 'number') return shown
  const arrivesIn = inMinutes(arrives - time), has = arrivingOf.get(shown), now = has?.arrivesIn === arrivesIn ? has : { ...shown, arrivesIn }
  arrivingOf.set(shown, now)
  return now
}
/** The components that are on the map at that time: those with a visual for it, and those that say a place on the earth. */
export const onMap = (all: ReadonlyMap<string, Held>, definitions: Definitions, time: number): readonly Shown[] => {
  const alarmed = alarmedIn(all)
  return [...all.values()].flatMap(held => { const shown = placed(held, all, definitions); return shown === undefined ? [] : [withAlarms(withArrival(shown, time), alarmed.get(held.name))] })
}
const placed = (held: Held, all: ReadonlyMap<string, Held>, definitions: Definitions): Shown | undefined => {
  const definition = definitionOf(held, definitions)
  if (definition === undefined) return undefined
  const has = worked.get(held), now = has?.by === definition ? has : { by: definition, shown: shownOf(held, definition) }
  worked.set(held, now)
  const { shown } = now
  if (shown === undefined) return undefined
  // One that says no place of its own lies between those it is connected with, and where it is in only if that is not two places.
  const between = isLonLat(dataOf(held, 'at')) || shown.follows.line !== undefined ? undefined : withEnds(shown, held, all)
  // Marks that it tells lie where each of them says, wherever it is itself.
  return between ?? (shown.at === undefined && shown.follows.line === undefined && shown.follows.marks === undefined ? undefined : shown)
}
type Point = { readonly at: LonLat; readonly name?: string }
type Has = { readonly [name: string]: unknown }
const isHas = (x: unknown): x is Has => typeof x === 'object' && x !== null && !Array.isArray(x)
const nameIn = (x: Has): string | undefined => (typeof x.name === 'string' ? x.name : undefined)
/** The lines in what a component says, each a list of points with where they are and what they are called. */
export const linesIn = (said: Data | undefined): readonly (readonly Point[])[] => {
  if (!isHas(said)) return []
  if (Array.isArray(said.lines)) return said.lines.flatMap(line => linesIn(line as Data))
  if (!Array.isArray(said.points)) return []
  return [said.points.flatMap((point: unknown): Point[] => {
    if (!isHas(point) || !isLonLat(point.at)) return []
    const name = nameIn(point) ?? Object.values(point).flatMap(x => (isHas(x) ? nameIn(x) ?? [] : []))[0]
    return [{ at: point.at, ...(name === undefined ? {} : { name }) }]
  })]
}
/** Whether a line may be the edge of an area: what says of itself what it `is` says so, and what does not say it is taken for one. */
export const isAreaIn = (said: Data | undefined): boolean => isHas(said) && (said.is === undefined || said.is === 'area')
/** The areas inside these lines, each closed; a line of fewer than three points has nothing inside it. */
export const areasOf = (lines: ReturnType<typeof linesIn>): [number, number][][][] => lines.flatMap(points => {
  const ring = points.map(({ at }): [number, number] => [at.lon, at.lat]), first = ring[0], last = ring.at(-1)
  if (first === undefined || last === undefined) return []
  const closed = first[0] === last[0] && first[1] === last[1] ? ring : [...ring, first]
  return closed.length < 4 ? [] : [[closed]]
})
/** Where it goes on to after its way now, as a line from there: the places of a list, in their order. The same data for the same list. */
const onwards = new WeakMap<object, Data>()
export const onwardIn = (said: Data | undefined): Data | undefined => {
  const list = isHas(said) ? said.list : undefined
  if (!Array.isArray(list)) return undefined
  const line = onwards.get(list) ?? { points: list.filter(isLonLat).map(({ lon, lat }) => ({ at: { lon, lat } })) }
  onwards.set(list, line)
  return line
}
/** How the view opens from a role (111): its visual for the map says `opens`, or names under `shows` the parameter that does. */
export const opensFrom = (role: Held, definition: Definition | undefined): (LonLat & { readonly up?: number }) | undefined => {
  const visual = visualOf(definition, 'map'), opens: unknown = visual === undefined ? undefined : followed(visual, role).opens ?? visual.opens
  return isLonLat(opens) ? opens : undefined
}
/** So many metres a view is to be up where nothing says it, and the least it is. */
const ALONE = 2400, LOWEST = 200, HIGHEST = 24_000
export const metres = (a: LonLat, b: LonLat): number => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180), a.lat - b.lat) * 111_195
/** How it opens from a role that says nothing and is in a component with a place, as a driver is in a machine: over that component, so
 *  near that it and the one nearest to it lie apart. */
export const opensAround = (role: string, components: ReadonlyMap<string, Held>): (LonLat & { readonly up: number }) | undefined => {
  const around = scenarioOf(role), at = around === undefined || around === '/' ? undefined : onEarth(components.get(around))
  if (at === undefined) return undefined
  const far = [...components.values()].flatMap(held => { const its = onEarth(held); return its === undefined ? [] : [metres(at, its)] }).filter(each => each > 1)
  return { lon: at.lon, lat: at.lat, up: far.length === 0 ? ALONE : Math.min(HIGHEST, Math.max(LOWEST, 10 * Math.min(...far))) }
}

/** So many times as far out as the places lie apart: all of them are in sight then, on a narrow map too. */
const AROUND = 2
/** How the map opens at a component: over its place, so near as `near` says; over what it lies between, as a line does, for its place is then only
 *  that of what it is in; over all it contains where that lies far apart, as a grid does, or where it has no place; of a role as that opens.
 *  Undefined: nothing says where it is. */
export const opensOver = (held: Held, all: ReadonlyMap<string, Held>, definitions: Definitions, near: number): (LonLat & { readonly up?: number }) | undefined => {
  if (held.role !== undefined) return opensFrom(held, definitionOf(held, definitions)) ?? opensAround(held.name, all)
  const own = onEarth(held), inside = [...all.values()].filter(({ name }) => held.contains.length > 0 && name !== held.name && isIn(name, held.name)).flatMap(each => onEarth(each) ?? [])
  const between = held.contains.length > 0 || dataOf(held, 'at') !== undefined ? [] : namesFrom(held, held.connected as Data | undefined).flatMap(name => onEarth(all.get(name)) ?? [])
  const over = (places: readonly LonLat[]): LonLat & { readonly up: number } => {
    const lons = places.map(({ lon }) => lon), lats = places.map(({ lat }) => lat), [west, east, south, north] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)]
    return { lon: (west + east) / 2, lat: (south + north) / 2, up: Math.max(near, AROUND * metres({ lon: west, lat: south }, { lon: east, lat: north })) }
  }
  if (between.length > 1) return over(between)
  const spread = inside.length > 0 ? over(inside) : undefined
  if (spread !== undefined && (own === undefined || spread.up > near)) return spread
  return own !== undefined ? { lon: own.lon, lat: own.lat, up: near } : between.length > 0 ? over(between) : undefined
}
/** Whether a role, or what it is in, is connected with a component (13), as a desk is with the net it speaks on: as far as any role of
 *  this agent sees it, for a role need not see itself. */
const isConnected = (from: string, component: string, watches: readonly Watch[]): boolean => watches.some(({ components }) => {
  const says = (at: string, to: (name: string) => boolean): boolean => (components.get(at)?.connected ?? []).some(name => to(fullName(scenarioOf(at) ?? '/', name) ?? ''))
  return says(component, name => name !== '/' && isIn(from, name)) || [...components.keys()].some(name => name !== '/' && isIn(from, name) && says(name, to => to === component))
})
/** The role to request an action from: of two that may, `first`, whose panel it is requested in; else the one in the component itself,
 *  as a bridge is; else one connected with it; else the one taken last. */
export const roleFor = (watches: readonly Watch[], component: string, action: string, first?: string): string | undefined => {
  const may = [...watches].reverse().filter(({ components }) => { const held = components.get(component); return held?.['may be requested']?.includes(action) === true || held?.['may be changed']?.includes(action) === true })
  return (may.find(({ from }) => from === first) ?? may.find(({ from }) => isIn(from, component)) ?? (may.length > 1 ? may.find(({ from }) => isConnected(from, component, watches)) : undefined) ?? may[0])?.from
}
/** The actions of its own that may be requested of a component. */
export const requestable = (watches: readonly Watch[], component: string): readonly string[] => [...new Set(watches.flatMap(({ components }) => components.get(component)?.['may be requested'] ?? []))]
/** Whether a component of this definition is the one the speed of the session is set from. Other things have an action `set speed` too: a pump. */
export const setsTheSpeed = (of: string | undefined): boolean => of?.replace(/#\d+$/, '') === 'tools/moments/speed'
/** The component a role sets the speed from that may not change "/" itself: one that offers `set speed`, or another action of it. */
export const speedFrom = (watches: readonly Watch[], action = 'set speed'): string | undefined => watches.flatMap(({ components }) => [...components.values()]).find(held => setsTheSpeed(held.of) && held['may be requested']?.includes(action))?.name
/** The role that may change "/", and which actions of the session it may request there. */
export type ToChange = { readonly from: string; readonly may: readonly string[] }

/** The names in data that a component says, as full names of components (11). */
export const namesFrom = (held: Held, data: Data | undefined): readonly string[] =>
  (Array.isArray(data) ? data : [data]).flatMap(name => (typeof name === 'string' ? fullName(scenarioOf(held.name) ?? '/', name)?.replace(/\.[^./]*$/, '') ?? [] : []))
export type Panel = { readonly held: Held; readonly definition: Definition; readonly visual: Visual }
/** The panel of a component, while it stands: one that requests an action stands where that may be requested; and of a component with a
 *  role inside it, as a vessel with its bridge, only from there. One that opens by itself stands also for who only looks. */
export const panelIn = (held: Held | undefined, all: ReadonlyMap<string, Held>, definitions: Definitions, watches: readonly Watch[]): Panel | undefined => {
  const definition = definitionOf(held, definitions), visual = visualOf(definition, 'panel')
  if (held === undefined || definition === undefined || visual === undefined) return undefined
  if (typeof visual.action === 'string' && visual.opens !== 'by itself' && visual.opens !== 'once') {
    const from = roleFor(watches, held.name, visual.action)
    if (from === undefined || (!isIn(from, held.name) && held.contains.some(name => all.get(name)?.role !== undefined))) return undefined
  }
  return { held, definition, visual }
}
/** Whether a panel is of this role: its own, or the one from which it steers what it is in, as a vessel's helm is of its bridge. */
export const isPanelOf = ({ held, visual }: Pick<Panel, 'held' | 'visual'>, role: string): boolean => role === held.name || (typeof visual.action === 'string' && scenarioOf(role) === held.name)
/** The panels that stand without being chosen: of each role taken, and where the visual says so. One that opens `once` stands once for
 *  everything on the page that has it, and gathers by itself what it is for (`togetherWith`). */
export const standing = (all: ReadonlyMap<string, Held>, definitions: Definitions, watches: readonly Watch[]): readonly Panel[] => {
  const once = new Set<string>()
  return [...all.values()].flatMap(held => {
    const visual = visualOf(definitionOf(held, definitions), 'panel'), code = String(visual?.code)
    if (visual?.opens === 'once') { if (once.has(code)) return []; once.add(code) }
    return visual !== undefined && (visual.opens === 'by itself' || visual.opens === 'once' || watches.some(({ from }) => isPanelOf({ held, visual }, from))) ? panelIn(held, all, definitions, watches) ?? [] : []
  })
}
/** Every component whose panel is drawn by the same code as this one's, in order. */
export const togetherWith = (visual: Visual, all: ReadonlyMap<string, Held>, definitions: Definitions): readonly Held[] =>
  [...all.values()].filter(held => visualOf(definitionOf(held, definitions), 'panel')?.code === visual.code)
/** What a panel is about beside its own component, wherever it lies: what its visual names as `shown` or `about`. */
export const namedBy = (held: Held, visual: Visual): readonly string[] => { const { shown, about } = followed(visual, held); return [...namesFrom(held, shown), ...namesFrom(held, about)] }
/** Whose data a panel shows: its own component's, that of each a panel for many gathers, and what its visual names. */
export const restsOn = ({ held, visual }: Panel, all: ReadonlyMap<string, Held>, definitions: Definitions): readonly string[] =>
  [...(visual.opens === 'once' ? togetherWith(visual, all, definitions).map(({ name }) => name) : [held.name]), ...namedBy(held, visual)]
/** What a shelf offers: its definition says it. `about`: the components it is a drawing of, their names counted from the shelf. */
export type Offer = { readonly of: string; readonly label: string; readonly about?: readonly string[] }
export const offersOf = (shelf: Held | undefined, definitions: Definitions): readonly Offer[] =>
  ((shelf && definitionOf(shelf, definitions)?.properties?.offers?.is) as { readonly list?: readonly Offer[] } | undefined)?.list ?? []
const isOfferOf = (held: Held) => ({ of }: Offer): boolean => of === held.of?.replace(/#\d+$/, '')
/** Whether a display is of a whole plant: the shelf it was taken into says of its others which part each is of, and of this one none. A shelf
 *  kept from before says it of no display. */
export const isOfTheWhole = (held: Held, all: ReadonlyMap<string, Held>, definitions: Definitions): boolean => {
  const offers = offersOf(takenInAt(held, all), definitions), its = offers.find(isOfferOf(held))
  return its !== undefined && its.about === undefined && offers.some(({ about }) => about !== undefined)
}
/** The parts a display is of, the chief one first, as the shelf it was taken into names them: their names in what it shows. A shelf kept from before names none. */
export const partsOf = (held: Held, shows: string, all: ReadonlyMap<string, Held>, definitions: Definitions): readonly string[] => {
  const shelf = takenInAt(held, all), named = offersOf(shelf, definitions).find(isOfferOf(held))?.about ?? []
  return named.flatMap(name => { const full = fullName(shelf?.name ?? '', name); return full?.startsWith(`${shows}/`) ? [full.slice(shows.length + 1)] : [] })
}
/** What each shelf in a component offers first, the name it is taken in with, and its component where it is open already. */
export type First = { readonly shelf: string; readonly offer: Offer; readonly name: string; readonly open: string | undefined }
const offered = (shelf: Held, offer: Offer, all: ReadonlyMap<string, Held>): First =>
  ({ shelf: shelf.name, offer, name: offer.of.slice(offer.of.lastIndexOf('/') + 1), open: inside(shelf, all).find(({ of }) => of?.replace(/#\d+$/, '') === offer.of)?.name })
export const firstsIn = (held: Held, all: ReadonlyMap<string, Held>, definitions: Definitions): readonly First[] => held.contains.flatMap(shelf => {
  const its = all.get(shelf), offer = offersOf(its, definitions)[0]
  return its === undefined || offer === undefined ? [] : [offered(its, offer, all)]
})
/** What the shelves offer that is about a component, as the display of a pump: in the order of the shelf, where its own stands before those of what is in it. */
export const aboutIn = (held: Held, all: ReadonlyMap<string, Held>, definitions: Definitions): readonly First[] =>
  [...all.values()].flatMap(shelf => offersOf(shelf, definitions).filter(({ about = [] }) => about.some(name => fullName(shelf.name, name) === held.name)).map(offer => offered(shelf, offer, all)))
/** The components in one, in the order they were taken in. */
export const inside = (held: Held, all: ReadonlyMap<string, Held>): readonly Held[] => held.contains.flatMap(name => all.get(name) ?? [])
/** The component that this one was taken into. */
export const takenInAt = (held: Held, all: ReadonlyMap<string, Held>): Held | undefined => all.get(scenarioOf(held.name) ?? '')
/** What a component is part of, in words: of the alarms of a unit, the unit. */
export const partOfIn = (held: Held, all: ReadonlyMap<string, Held>, definitions: Definitions): string => {
  const around = takenInAt(held, all)
  if (around === undefined || around.name === '/') return ''
  return typeof around.parameters?.label === 'string' ? around.parameters.label : calledIn(around, definitionOf(around, definitions))
}
/** The components of those panels whose own lines no look tells that is open: what an engine writes of itself, as what was said on a
 *  net, is told only by a look at it. Each with the role to look from. */
export const unheard = (panels: readonly Panel[], watches: readonly Watch[]): readonly { readonly name: string; readonly from: string }[] =>
  panels.flatMap(({ held: { name, engine } }) => {
    const seen = watches.filter(({ components }) => components.has(name))
    return engine === undefined || seen[0] === undefined || seen.some(({ places }) => places.includes(name)) ? [] : [{ name, from: seen[0].from }]
  })
/** What those panels point at now. */
export const pointedAt = (panels: readonly Panel[]): ReadonlySet<string> => new Set(panels.flatMap(({ held, visual }) => namesFrom(held, followed(visual, held).points)))
