// Sending something by pointing on the map: the component that is chosen has an action that takes where it is to go, and a mark or a
// place on the map that is pressed is what is sent. Its visual `map` says so (drawing.ts), and nothing here knows what is sent or why.
// The request is the same as a card sends. No page and no map in it.
import { type ActionSpec, type Answer, type Data, type Definition, type Named, sortOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { type LonLat, dataOf, followed, inMinutes, visualOf } from '../visuals.ts'
import { stateOf } from './states.ts'

type Way = { readonly says: string; readonly if?: readonly string[]; readonly unless?: readonly string[]; readonly with?: Named<Data>; readonly from?: Named<string>; readonly done?: string; readonly arrives?: string }
type Back = Required<Pick<Way, 'says' | 'if' | 'done'>> & { readonly action: string }
/** As `pointing` in a visual `map` says it. */
type Pointing = { readonly action: string; readonly goal: string; readonly hint: string; readonly component: string; readonly places?: string; readonly ways: readonly Way[]; readonly back?: Back }
/** A component that can be sent by pointing now, with what its definition says of the action. */
export type Sender = { readonly held: Held; readonly pointing: Pointing; readonly spec: ActionSpec
  /** What takes back what was sent last, where that can be requested now. */
  readonly back?: Back }
/** What was pressed: a component, by its name, or a place. */
export type Onto = { readonly name: string } | { readonly at: LonLat }
export type Sending = Pick<Way, 'says' | 'done' | 'arrives'> & { readonly sent: Named<Data> }
/** What was sent where, in short, and the time at which it will be there. */
export type Sent = { readonly says: string; readonly arrives?: number }

/** Whether its state says that it is over: then it is sent nowhere, and nothing is sent to it. */
const isOver = (held: Held, definition: Definition | undefined): boolean => {
  const visual = visualOf(definition, 'map')
  return visual !== undefined && stateOf({ visual, follows: followed(visual, held) })?.over === true
}
/** Something stands there: a list with nothing in it is as good as not set, and so is what says false. */
const isSet = (data: unknown): boolean => {
  if (data === undefined || data === null || data === '' || data === false) return false
  const list = Array.isArray(data) ? data : (data as { readonly list?: unknown }).list
  return !Array.isArray(list) || list.length > 0
}
const saysOneOf = (held: Held, names: readonly string[]): boolean => names.some(name => isSet(dataOf(held, name)))
/** Undefined: its visual says no pointing, or its action may not be requested now. */
export const senderOf = (held: Held | undefined, definition: Definition | undefined, may: (action: string) => boolean): Sender | undefined => {
  const pointing = visualOf(definition, 'map')?.pointing as unknown as Pointing | undefined, spec = pointing === undefined ? undefined : definition?.actions?.[pointing.action]
  if (held === undefined || pointing === undefined || spec === undefined || !may(pointing.action) || isOver(held, definition)) return undefined
  const { back } = pointing
  return { held, pointing, spec, ...(back !== undefined && may(back.action) && saysOneOf(held, back.if) ? { back } : {}) }
}
/** Whether a component is one it can be sent to: the visual `map` of that says the same `goal`. */
export const isGoalOf = ({ held, pointing }: Sender, other: Held, definition: Definition | undefined): boolean =>
  other.name !== held.name && visualOf(definition, 'map')?.goal === pointing.goal && !isOver(other, definition)
/** The hint of a visual, or the words of a way, with what the two are called. */
export const inCalled = (says: string, called: string, there = ''): string => says.replaceAll('{this}', () => called).replaceAll('{there}', () => there)
/** The ways it can be sent there as things are, each with what is sent: under the names, and of the sorts, that the action takes. */
export const waysTo = ({ held, pointing, spec }: Sender, onto: Onto): readonly Sending[] => {
  const { component, places, ways } = pointing
  const takes = 'name' in onto ? spec.with?.[component] : places === undefined ? undefined : spec.with?.[places]
  if (takes === undefined) return []
  const goes: Named<Data> = 'name' in onto ? { [component]: Array.isArray(sortOf(takes)) ? [onto.name] : onto.name } : { [places!]: { list: [{ lon: onto.at.lon, lat: onto.at.lat }] } }
  return ways.filter(way => (way.if === undefined || saysOneOf(held, way.if)) && (way.unless === undefined || !saysOneOf(held, way.unless)))
    .map(({ says, done, arrives, with: more = {}, from = {} }) => ({
      says, ...(done === undefined ? {} : { done }), ...(arrives === undefined ? {} : { arrives }), sent: { ...goes, ...more, ...Object.fromEntries(Object.entries(from).flatMap(([name, of]) => { const data = dataOf(held, of); return data === undefined || !isSet(data) ? [] : [[name, data]] })) },
    }))
}
/** What is said of what was sent, by what the way says and what was answered. Undefined: it was not done, or the way has no words for it; then the answer says it. */
export const sentBy = ({ done, arrives }: Pick<Way, 'done' | 'arrives'>, { held }: Sender, answer: Answer, called: string, there: string): Sent | undefined => {
  if (!answer.done || done === undefined) return undefined
  const time = arrives === undefined ? undefined : answer.now?.variables?.[arrives] ?? dataOf(held, arrives)
  return { says: inCalled(done, called, there), ...(typeof time === 'number' ? { arrives: time } : {}) }
}
/** "A4 goes to this place, there in 8 min". Undefined: the time at which it was to be there is over, and it says so itself. */
export const sentInWords = ({ says, arrives }: Sent, time: number): string | undefined => (arrives === undefined ? says : arrives > time ? `${says}, there in ${inMinutes(arrives - time)}` : undefined)
