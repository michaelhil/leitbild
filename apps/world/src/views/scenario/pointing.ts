// Sending something by pointing on the map: the component that is chosen has an action that takes where it is to go, and a mark or a
// place on the map that is pressed is what is sent. Its visual `map` says so (drawing.ts), and nothing here knows what is sent or why.
// The request is the same as a card sends. No page and no map in it.
import { type ActionSpec, type Data, type Definition, type Named, sortOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { type LonLat, dataOf, followed, visualOf } from '../visuals.ts'
import { stateOf } from './states.ts'

type Way = { readonly says: string; readonly if?: readonly string[]; readonly unless?: readonly string[]; readonly with?: Named<Data>; readonly from?: Named<string> }
/** As `pointing` in a visual `map` says it. */
type Pointing = { readonly action: string; readonly goal: string; readonly hint: string; readonly component: string; readonly places?: string; readonly ways: readonly Way[] }
/** A component that can be sent by pointing now, with what its definition says of the action. */
export type Sender = { readonly held: Held; readonly pointing: Pointing; readonly spec: ActionSpec }
/** What was pressed: a component, by its name, or a place. */
export type Onto = { readonly name: string } | { readonly at: LonLat }
export type Sending = { readonly says: string; readonly sent: Named<Data> }

/** Whether its state says that it is over: then it is sent nowhere, and nothing is sent to it. */
const isOver = (held: Held, definition: Definition | undefined): boolean => {
  const visual = visualOf(definition, 'map')
  return visual !== undefined && stateOf({ visual, follows: followed(visual, held) })?.over === true
}
/** Undefined: its visual says no pointing, or its action may not be requested now. */
export const senderOf = (held: Held | undefined, definition: Definition | undefined, may: (action: string) => boolean): Sender | undefined => {
  const pointing = visualOf(definition, 'map')?.pointing as unknown as Pointing | undefined, spec = pointing === undefined ? undefined : definition?.actions?.[pointing.action]
  return held === undefined || pointing === undefined || spec === undefined || !may(pointing.action) || isOver(held, definition) ? undefined : { held, pointing, spec }
}
/** Whether a component is one it can be sent to: the visual `map` of that says the same `goal`. */
export const isGoalOf = ({ held, pointing }: Sender, other: Held, definition: Definition | undefined): boolean =>
  other.name !== held.name && visualOf(definition, 'map')?.goal === pointing.goal && !isOver(other, definition)
/** Something stands there: a list with nothing in it is as good as not set. */
const isSet = (data: unknown): boolean => {
  if (data === undefined || data === null || data === '') return false
  const list = Array.isArray(data) ? data : (data as { readonly list?: unknown }).list
  return !Array.isArray(list) || list.length > 0
}
/** The hint of a visual, or the words of a way, with what the two are called. */
export const inCalled = (says: string, called: string, there = ''): string => says.replaceAll('{this}', () => called).replaceAll('{there}', () => there)
/** The ways it can be sent there as things are, each with what is sent: under the names, and of the sorts, that the action takes. */
export const waysTo = ({ held, pointing, spec }: Sender, onto: Onto): readonly Sending[] => {
  const { component, places, ways } = pointing, has = (names: readonly string[]): boolean => names.some(name => isSet(dataOf(held, name)))
  const takes = 'name' in onto ? spec.with?.[component] : places === undefined ? undefined : spec.with?.[places]
  if (takes === undefined) return []
  const goes: Named<Data> = 'name' in onto ? { [component]: Array.isArray(sortOf(takes)) ? [onto.name] : onto.name } : { [places!]: { list: [{ lon: onto.at.lon, lat: onto.at.lat }] } }
  return ways.filter(way => (way.if === undefined || has(way.if)) && (way.unless === undefined || !has(way.unless))).map(({ says, with: more = {}, from = {} }) => ({
    says, sent: { ...goes, ...more, ...Object.fromEntries(Object.entries(from).flatMap(([name, of]) => { const data = dataOf(held, of); return data === undefined || !isSet(data) ? [] : [[name, data]] })) },
  }))
}
