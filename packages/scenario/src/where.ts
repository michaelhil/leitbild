// Where a component is, counted from "/" (12, 102): where it is put, or where an engine has moved it to, in what is around it.
// A look that stays open says it of the component looked at alone. Whoever holds the look works it out for what is inside with the
// same functions: `further` from the component around it, with `atOf` of each on the way, and `told`.

import type { Copy, InCopy } from './copy.ts'
import { type At, type Use, checkVariableAt } from './form.ts'
import { scenarioOf } from './names.ts'

/** Metres of one degree of latitude. */
const DEGREE = 111_319.49
type Metres = { readonly x: number; readonly y: number; readonly z: number }
type Earth = { readonly lon: number; readonly lat: number; readonly up: number }
/** So far: a point of the earth, or "/" itself where nothing around says one; metres from there; how it is turned; and whether anything
 *  on the way said where. */
export type SoFar = { readonly earth?: Earth; readonly off: Metres; readonly turn: number; readonly said: boolean }
/** Where the way begins: at "/". */
export const NOTHING_SAID: SoFar = { off: { x: 0, y: 0, z: 0 }, turn: 0, said: false }

const exact = (x: number): number => Math.round(x * 1e9) / 1e9 + 0
/** One component further in: `at` as it says it itself, counted from what is around it. */
export const further = (so: SoFar, at: At | undefined): SoFar => {
  if (at === undefined) return so
  const turn = (at.turn ?? 0)
  // `lon` and `lat` are never counted from anything.
  if (!('pos' in at)) return { earth: { lon: at.lon, lat: at.lat, up: at.up ?? 0 }, off: NOTHING_SAID.off, turn, said: true }
  const [x, y, z] = at.pos, a = so.turn * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a)
  return { ...so, off: { x: so.off.x + x * cos - y * sin, y: so.off.y + x * sin + y * cos, z: so.off.z + z }, turn: so.turn + turn, said: true }
}
// Put on the earth, or in a scenario that is, a component is told in degrees; else in metres from "/".
export const told = ({ earth, off, turn }: SoFar): At => {
  const turned = exact(((turn % 360) + 360) % 360)
  if (earth === undefined) return { pos: [exact(off.x), exact(off.y), exact(off.z)], turn: turned }
  const lat = earth.lat + off.y / DEGREE, lon = earth.lon + off.x / (DEGREE * Math.max(Math.cos(earth.lat * Math.PI / 180), 1e-9))
  return { lon: exact(lon), lat: exact(lat), up: exact(earth.up + off.z), turn: turned }
}
type Put = Pick<Use, 'at' | 'variables'>
/** Where an engine has moved it to: the variable `at`. */
export const movedTo = ({ variables }: Put): At | undefined => (variables?.at === undefined ? undefined : checkVariableAt(variables.at).data)
/** Where an engine has moved it to; else where it is put. */
export const atOf = (here: Put): At | undefined => movedTo(here) ?? here.at
/** Whether its variable `at` is a place on the earth: then `where` would say the same again, and is left out. */
export const saysWhere = (here: Put): boolean => 'lon' in (movedTo(here) ?? {})
const soFar = (copy: Copy, name: string): SoFar => {
  const around = scenarioOf(name), here: InCopy | undefined = copy.get(name)
  return around === undefined || here === undefined ? NOTHING_SAID : further(soFar(copy, around), atOf(here))
}
/** Undefined where neither the component nor a scenario around it says where. */
export const whereOf = (copy: Copy, name: string): At | undefined => { const so = soFar(copy, name); return so.said ? told(so) : undefined }
/** A point that was sent, counted from the component it names or from this one. */
export const pointFrom = (copy: Copy, name: string, at: At): At => told(further(soFar(copy, name), at))
