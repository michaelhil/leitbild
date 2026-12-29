// The state of a mark: its visual `map` says which of its data tells it, and for each value the words, a sign and a colour (drawing.ts).
// Pure: no page and no map in it.
import type { Data } from '@leitbild/scenario'
import type { Shown } from '../drawing.ts'

/** `sign`: a letter or a shape, so that the colour is never alone. `over`: it is done with, and its mark is faint. `if`: it is so while one of
 *  the data that these names under `shows` follow is set, whatever `state` follows. */
export type State = { readonly says: string; readonly sign: string; readonly colour: string; readonly over?: true; readonly if?: readonly string[] }
type Told = Pick<Shown, 'visual' | 'follows'>
const statesIn = (visual: Shown['visual']): { readonly [is: string]: State } => (visual.states ?? {}) as unknown as { readonly [is: string]: State }

/** Something stands there: a list with nothing in it is as good as not set, and so is what says false. */
export const isSet = (data: unknown): boolean => {
  if (data === undefined || data === null || data === '' || data === false) return false
  const list = Array.isArray(data) ? data : (data as { readonly list?: unknown }).list
  return !Array.isArray(list) || list.length > 0
}
/** Undefined: it tells none, or one its visual has no sign for. Of those that say `if` the first goes before what `state` follows. */
export const stateOf = ({ visual, follows }: Told): State | undefined => {
  const states = statesIn(visual), state: Data | undefined = follows.state
  return Object.values(states).find(one => one.if?.some(name => isSet(follows[name])) === true)
    ?? (state !== undefined && Object.hasOwn(states, String(state)) ? states[String(state)] : undefined)
}
/** The side something is of, in words, with the colour of the ring around its mark. Undefined: it says no side, or no colour of it. */
export const sideOf = ({ follows: { side, 'side colour': colour } }: Pick<Told, 'follows'>): { readonly side: string; readonly colour: string } | undefined =>
  (typeof side === 'string' && side !== '' && typeof colour === 'string' ? { side, colour } : undefined)
/** What the signs that are on the map now mean: each once, those of one visual in the order in which it says them. The rings of the sides
 *  come last: a sign with nothing in it is a ring. */
export const legendOf = (all: readonly Told[]): readonly State[] => {
  const now = new Set(all.map(stateOf)), found: State[] = []
  for (const visual of new Set(all.map(one => one.visual))) found.push(...Object.values(statesIn(visual)).filter(state => now.has(state)))
  for (const its of all.map(sideOf)) if (its !== undefined) found.push({ says: `Side: ${its.side}`, sign: '', colour: its.colour })
  return eachOnce(found)
}
/** Signs of several drawings together: two may explain the same one, as the side of a unit and that of a contact. The rings stay last. */
export const eachOnce = (all: readonly State[]): readonly State[] => {
  const found = [...new Map(all.map(state => [`${state.sign} ${state.colour} ${state.says}`, state])).values()]
  return [...found.filter(({ sign }) => sign !== ''), ...found.filter(({ sign }) => sign === '')]
}
