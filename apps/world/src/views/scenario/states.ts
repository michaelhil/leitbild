// The state of a mark: its visual `map` says which of its data tells it, and for each value the words, a sign and a colour (drawing.ts).
// Pure: no page and no map in it.
import type { Shown } from '../drawing.ts'

/** `sign`: a letter or a shape, so that the colour is never alone. `over`: it is done with, and its mark is faint. */
export type State = { readonly says: string; readonly sign: string; readonly colour: string; readonly over?: true }
type Told = Pick<Shown, 'visual' | 'follows'>
const statesIn = (visual: Shown['visual']): { readonly [is: string]: State } => (visual.states ?? {}) as unknown as { readonly [is: string]: State }

/** Undefined: it tells none, or one its visual has no sign for. */
export const stateOf = ({ visual, follows: { state } }: Told): State | undefined =>
  state !== undefined && Object.hasOwn(statesIn(visual), String(state)) ? statesIn(visual)[String(state)] : undefined
/** What the signs that are on the map now mean: each once, those of one visual in the order in which it says them. */
export const legendOf = (all: readonly Told[]): readonly State[] => {
  const now = new Set(all.map(stateOf)), found = new Map<string, State>()
  for (const visual of new Set(all.map(one => one.visual))) for (const state of Object.values(statesIn(visual)))
    if (now.has(state)) found.set(`${state.sign} ${state.colour} ${state.says}`, state)
  return [...found.values()]
}
