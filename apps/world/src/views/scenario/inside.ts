// From which components a person looks out, in the picture that the page around this one shows. No definition is named here: the "3d" visual says it.
import { type Definition, scenarioOf } from '@leitbild/scenario'
import type { Held, Inside } from '@leitbild/view'
import { bodyOf, visual3d } from '../3d/visual.ts'
import { definitionOf, onEarth } from './shown.ts'

/** Something that moves about: its "3d" visual draws it and follows its speed, and it is somewhere now. */
const isVehicle = (held: Held | undefined, definition: Definition | undefined): boolean => {
  const visual = visual3d(definition)
  return held !== undefined && Object.hasOwn((visual?.shows ?? {}) as object, 'speed') && bodyOf(visual, held) !== undefined && onEarth(held) !== undefined
}
/** What the button says, and from where the picture is taken. */
export type Offer = { readonly words: string; readonly from: Inside }
/** The picture from a component: out of the seat that this agent has in it, a role it holds there, as "From the cab"; else along with it, from
 *  `sees`, a role that sees it. Which role the picture is taken from is chosen here and nowhere else. Undefined: it is no vehicle, or nowhere yet. */
export const insideOf = (component: string, mine: readonly string[], sees: string | undefined, all: ReadonlyMap<string, Held>, definitions: ReadonlyMap<string, Definition>): Offer | undefined => {
  const held = all.get(component)
  if (!isVehicle(held, definitionOf(held, definitions))) return undefined
  const role = mine.find(one => scenarioOf(one) === component)
  if (role !== undefined) return { words: `From the ${role.slice(role.lastIndexOf('/') + 1)}`, from: { role } }
  return sees === undefined ? undefined : { words: 'Ride along', from: { role: sees, component } }
}
/** The same from one role this agent has: only where that is itself a seat in a vehicle. */
export const insideFrom = (role: string, all: ReadonlyMap<string, Held>, definitions: ReadonlyMap<string, Definition>): Offer | undefined =>
  insideOf(scenarioOf(role) ?? '', [role], undefined, all, definitions)
