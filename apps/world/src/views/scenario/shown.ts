// What the page shows of a session, worked out from what its roles see: no page and no session in it.
import { type Data, type Definition, type Line, type Visual, fullName, isIn, scenarioOf } from '@leitbild/scenario'
import type { Watch } from '../client.ts'
import type { Shown } from '../drawing.ts'
import type { Held } from '../held.ts'
import { type LonLat, dataOf, followed, isLonLat, visualOf } from '../visuals.ts'

export type Definitions = ReadonlyMap<string, Definition>
export const definitionOf = (held: Held | undefined, definitions: Definitions): Definition | undefined => definitions.get(held?.of ?? '')
/** Everything the roles see, once each: a component that two roles see is one component. */
export const seenBy = (watches: readonly Watch[]): ReadonlyMap<string, Held> => new Map(watches.flatMap(watch => [...watch.components]))
export const linesOf = (watches: readonly Watch[]): readonly Line[] =>
  [...new Map(watches.flatMap(watch => watch.lines).map(line => [line.n, line])).values()].sort((a, b) => b.n - a.n)
/** What a component is called: the label its visual for the map or for a text follows, else the last part of its name, and of the
 *  scenario that was requested the name of its definition. */
export const calledIn = (held: Held, definition: Definition | undefined): string => {
  for (const visual of [visualOf(definition, 'map'), visualOf(definition, 'text')]) { const label = visual === undefined ? undefined : followed(visual, held).label; if (typeof label === 'string' && label !== '') return label }
  return held.name === '/' ? held.of?.replace(/#\d+$/, '') ?? '/' : held.name.slice(held.name.lastIndexOf('/') + 1)
}

/** What was worked out of a component once is given again while the component is the same data. */
const worked = new WeakMap<Held, { readonly by: Definition; readonly shown: Shown | undefined }>()
const shownOf = (held: Held, definition: Definition): Shown | undefined => {
  const visual = visualOf(definition, 'map'), own: unknown = dataOf(held, 'at'), at = isLonLat(own) ? own : undefined, { name } = held, { means } = definition
  // Of the whole scenario `at` says where its ground lies, not where something is.
  if (held.role !== undefined || name === '/') return undefined
  // With no visual for the map it is still shown where it says itself that it is on the earth, plainly, with what it means (110).
  if (visual === undefined) return at === undefined || held.engine !== undefined ? undefined : { name, visual: {}, follows: {}, at, means }
  const follows = followed(visual, held), where: unknown = held.where, place = at ?? (isLonLat(where) ? where : undefined)
  return place === undefined && follows.line === undefined ? undefined : { name, visual, follows, at: place, means }
}
/** The components that are on the map: those with a visual for it, and those that say a place on the earth. */
export const onMap = (all: ReadonlyMap<string, Held>, definitions: Definitions): readonly Shown[] => [...all.values()].flatMap(held => {
  const definition = definitionOf(held, definitions)
  if (definition === undefined) return []
  const has = worked.get(held), now = has?.by === definition ? has : { by: definition, shown: shownOf(held, definition) }
  worked.set(held, now)
  return now.shown ?? []
})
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
/** How the view opens from a role (111): its visual for the map says `opens`, or names under `shows` the parameter that does. */
export const opensFrom = (role: Held, definition: Definition | undefined): (LonLat & { readonly up?: number }) | undefined => {
  const visual = visualOf(definition, 'map'), opens: unknown = visual === undefined ? undefined : followed(visual, role).opens ?? visual.opens
  return isLonLat(opens) ? opens : undefined
}

/** The role to request an action from: of two that may, the one in the component itself, as a bridge is, else the one taken last. */
export const roleFor = (watches: readonly Watch[], component: string, action: string): string | undefined => {
  const may = [...watches].reverse().filter(({ components }) => { const held = components.get(component); return held?.['may be requested']?.includes(action) === true || held?.['may be changed']?.includes(action) === true })
  return (may.find(({ from }) => isIn(from, component)) ?? may[0])?.from
}
/** The actions of its own that may be requested of a component. */
export const requestable = (watches: readonly Watch[], component: string): readonly string[] => [...new Set(watches.flatMap(({ components }) => components.get(component)?.['may be requested'] ?? []))]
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
  if (typeof visual.action === 'string' && visual.opens !== 'by itself') {
    const from = roleFor(watches, held.name, visual.action)
    if (from === undefined || (!isIn(from, held.name) && held.contains.some(name => all.get(name)?.role !== undefined))) return undefined
  }
  return { held, definition, visual }
}
/** The panels that stand without being chosen: of each role taken, and where the visual says so. */
export const standing = (all: ReadonlyMap<string, Held>, definitions: Definitions, watches: readonly Watch[]): readonly Panel[] =>
  [...all.values()].flatMap(held => {
    const visual = visualOf(definitionOf(held, definitions), 'panel')
    return visual !== undefined && (visual.opens === 'by itself' || watches.some(({ from }) => from === held.name)) ? panelIn(held, all, definitions, watches) ?? [] : []
  })
/** The components of those panels whose own lines no look tells that is open: what an engine writes of itself, as what was said on a
 *  net, is told only by a look at it. Each with the role to look from. */
export const unheard = (panels: readonly Panel[], watches: readonly Watch[]): readonly { readonly name: string; readonly from: string }[] =>
  panels.flatMap(({ held: { name, engine } }) => {
    const seen = watches.filter(({ components }) => components.has(name))
    return engine === undefined || seen[0] === undefined || seen.some(({ places }) => places.includes(name)) ? [] : [{ name, from: seen[0].from }]
  })
/** What those panels point at now. */
export const pointedAt = (panels: readonly Panel[]): ReadonlySet<string> => new Set(panels.flatMap(({ held, visual }) => namesFrom(held, followed(visual, held).points)))

type Listed = { readonly role: { readonly for?: readonly string[] | null }; readonly 'may be changed'?: readonly string[] }
/** Whether this agent may take a role: the server says `take` in the list of roles (forms 11). STAND-IN: while the package tells it of no
 *  role at all, every role is offered but those for engines alone, and the server refuses. It goes when the package tells it. */
export const mayTake = (role: Listed, all: readonly Listed[]): boolean =>
  all.some(one => one['may be changed'] !== undefined) ? role['may be changed']?.includes('take') === true : role.role.for?.some(whom => whom !== 'engine') ?? true
