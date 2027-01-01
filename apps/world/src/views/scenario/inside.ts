// From where a person looks out, in the picture that the page around this one shows: a vehicle, or a place in the air. No definition is named here: the
// "3d" visual says it, and the role whether something is driven from there.
import { type Definition, fullName, isIn, scenarioOf } from '@leitbild/scenario'
import type { Held, Inside } from '@leitbild/view'
import { bodyOf, eyeOf, visual3d } from '../3d/visual.ts'
import { followed, isLonLat } from '../visuals.ts'
import type { Role } from './holders.ts'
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
/** m: from higher the picture shows haze, and nothing that moves is to be made out: the design site's page looks down from no higher (HIGHEST there).
 *  Most desks open a map from some kilometres up. */
const HIGHEST = 900
/** From over a place, for a role whose own visual says one with a height, while it sees something that moves about. One that says a way to look
 *  as well (`turn`) is somebody who stands there. */
const fromTheAir = (role: string, all: ReadonlyMap<string, Held>, definitions: ReadonlyMap<string, Definition>): Offer | undefined => {
  const held = all.get(role), visual = visual3d(definitionOf(held, definitions)), opens: unknown = held === undefined || visual === undefined ? undefined : followed(visual, held).opens
  const { up, turn } = (isLonLat(opens) ? opens : {}) as { readonly up?: unknown; readonly turn?: unknown }
  if (typeof up !== 'number' || up > HIGHEST) return undefined
  return [...all.values()].some(one => isVehicle(one, definitionOf(one, definitions))) ? { words: typeof turn === 'number' ? 'From where you stand' : 'From the air', from: { role } } : undefined
}
/** The same from one role this agent has: where that is itself a seat in a vehicle, looks down from the air, or stands somewhere and looks about. */
export const insideFrom = (role: string, all: ReadonlyMap<string, Held>, definitions: ReadonlyMap<string, Definition>): Offer | undefined =>
  insideOf(scenarioOf(role) ?? '', [role], undefined, all, definitions) ?? fromTheAir(role, all, definitions)
/** What the button says that takes a role and opens the picture from it at once: only at a seat in a vehicle. What it is in may not be seen before the
 *  role is taken; it is a seat then where its own visual says that the eye goes along with that. It drives where it may request of the vehicle itself, and
 *  not only of something in it. */
export const seatIn = ({ name, of }: Pick<Role, 'name' | 'of'>, all: ReadonlyMap<string, Held>, definitions: ReadonlyMap<string, Definition>): string | undefined => {
  const around = scenarioOf(name) ?? '/', held = all.get(around), its = definitions.get(of)
  if (its?.role === undefined || around === '/' || !(held === undefined ? eyeOf(visual3d(its)) !== undefined : isVehicle(held, definitionOf(held, definitions)))) return undefined
  const drives = (its.role.requests ?? []).some(place => { const full = fullName(around, place); return full !== undefined && isIn(around, full.split('.')[0]!) })
  return drives ? 'Drive it' : 'Ride in it'
}
