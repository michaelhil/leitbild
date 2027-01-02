// What a view has in hand: a component and those in it, as far as something of them may be requested. Which key works what, and what is sent, `@leitbild/view`
// says; what the hands do the engine works out: nothing here moves anything.
import type { Definition } from '@leitbild/scenario'
import { type Held, type InHand, kindsOf, worksOf } from '@leitbild/view'
import { type Listed, type Stand, listsIn } from '@leitbild/view/checklist'
import { inWords } from './visuals.ts'

export type Components = ReadonlyMap<string, Held>
export type Definitions = ReadonlyMap<string, Definition>
export const withInner = (near: string, components: Components): readonly Held[] => [near, ...components.get(near)?.contains ?? []].flatMap(name => components.get(name) ?? [])
/** The lists that a component states of itself. */
export const listsOf = (near: string, components: Components, definitions: Definitions): readonly Listed[] =>
  listsIn(Object.entries(definitions.get(components.get(near)?.of ?? '')?.properties ?? {}).map(([name, { label, means, is }]) => ({ name, called: label ?? means, is })))
/** How a variable of a component stands, for a line of its lists; nothing where it has none of that name. */
export const standsIn = (near: string, components: Components, definitions: Definitions) => (variable: string): Stand | undefined => {
  const one = components.get(near), { label, means, unit } = definitions.get(one?.of ?? '')?.variables?.[variable] ?? {}, is = one?.variables?.[variable]
  return means === undefined ? undefined : { called: label ?? means, is, says: inWords(is, unit) }
}
/** Everything that can be done with it and in it by a key or a button, whether a lever works it or not. `may`: whether an action may be requested; left out, as the look told it. */
export const inHandOf = (near: string, components: Components, definitions: Definitions, may = (component: string, action: string): boolean => components.get(component)?.['may be requested']?.includes(action) === true): InHand => ({
  works: withInner(near, components).flatMap(({ name, of = '' }) => worksOf(name, definitions.get(of)?.actions, action => may(name, action), near, true)),
  ofs: kindsOf(components.get(near)?.of, definitions),
})
