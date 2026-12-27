// Where a component is, counted from "/" (12, 102): where it is put, or where an engine has moved it to, in what is around it.

import type { Copy, InCopy } from './copy.ts'
import { type At, checkVariableAt } from './form.ts'
import { scenarioOf } from './names.ts'

/** Metres of one degree of latitude. */
const DEGREE = 111_319.49
type Metres = { readonly x: number; readonly y: number; readonly z: number }
type Earth = { readonly lon: number; readonly lat: number; readonly up: number }
/** So far: a point of the earth, or "/" itself where nothing around says one; metres from there; and how it is turned. */
type SoFar = { readonly earth?: Earth; readonly off: Metres; readonly turn: number }

const exact = (x: number): number => Math.round(x * 1e9) / 1e9 + 0
const further = (so: SoFar, at: At): SoFar => {
  const turn = (at.turn ?? 0)
  // `lon` and `lat` are never counted from anything.
  if (!('pos' in at)) return { earth: { lon: at.lon, lat: at.lat, up: at.up ?? 0 }, off: { x: 0, y: 0, z: 0 }, turn }
  const [x, y, z] = at.pos, a = so.turn * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a)
  return { ...so, off: { x: so.off.x + x * cos - y * sin, y: so.off.y + x * sin + y * cos, z: so.off.z + z }, turn: so.turn + turn }
}
// Put on the earth, or in a scenario that is, a component is told in degrees; else in metres from "/".
const told = ({ earth, off, turn }: SoFar): At => {
  const turned = exact(((turn % 360) + 360) % 360)
  if (earth === undefined) return { pos: [exact(off.x), exact(off.y), exact(off.z)], turn: turned }
  const lat = earth.lat + off.y / DEGREE, lon = earth.lon + off.x / (DEGREE * Math.max(Math.cos(earth.lat * Math.PI / 180), 1e-9))
  return { lon: exact(lon), lat: exact(lat), up: exact(earth.up + off.z), turn: turned }
}
/** Where an engine has moved it to is the variable `at`; else where it is put. */
export const atOf = (here: InCopy): At | undefined => (here.variables.at === undefined ? undefined
  : checkVariableAt(here.variables.at).data) ?? here.at
const soFar = (copy: Copy, name: string): SoFar & { readonly said: boolean } => {
  const around = scenarioOf(name), here = copy.get(name)
  if (around === undefined || here === undefined) return { off: { x: 0, y: 0, z: 0 }, turn: 0, said: false }
  const so = soFar(copy, around), at = atOf(here)
  return at === undefined ? so : { ...further(so, at), said: true }
}
/** Undefined where neither the component nor a scenario around it says where. */
export const whereOf = (copy: Copy, name: string): At | undefined => { const so = soFar(copy, name); return so.said ? told(so) : undefined }
/** A point that was sent, counted from the component it names or from this one. */
export const pointFrom = (copy: Copy, name: string, at: At): At => told(further(soFar(copy, name), at))
