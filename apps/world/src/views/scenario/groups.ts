// Dots that lie so near each other that one covers the next, and each of which has a name of its own: they are one disc with their number, and a press on it brings the map
// nearer, until each is seen. What has no name, as a car among cars, is not put together: there the dots themselves say where it is full. Pure: no map in it.
import type { LonLat } from '../visuals.ts'

export type Dot = { readonly name: string; readonly at: LonLat }
/** Those that are one disc: it lies where the first of them does, and `all` are in the order of their names. */
export type Group = { readonly at: LonLat; readonly all: readonly Dot[] }
/** The edges of what lies in a group. */
export type Edges = readonly [west: number, south: number, east: number, north: number]

/** Nearer than so many pixels they are one: a little more than a disc is wide, so that no two discs lie on each other. */
export const APART = 40
/** From this zoom on nothing is a dot that has a name: what lies at one place then stands in a column (fan.ts), and a press brings no map nearer than this. */
export const DEEPEST = 16
/** Where a place lies on the whole earth drawn at a zoom, in pixels. It does not change when the map is moved, so no group does. */
const onEarthAt = ({ lon, lat }: LonLat, zoom: number): readonly [x: number, y: number] => {
  const wide = 512 * 2 ** zoom, sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180)
  return [((lon + 180) / 360) * wide, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * wide]
}
/** The groups at a zoom: two dots at least. In the order of their names each that is still free takes in the free ones around it, so the same places give the same groups. */
export const groupsAt = (dots: readonly Dot[], zoom: number, apart = APART): readonly Group[] => {
  type Lies = { readonly dot: Dot; readonly x: number; readonly y: number; isFree: boolean }
  const squares = new Map<string, Lies[]>(), squareOf = (x: number, y: number): string => `${Math.floor(x / apart)} ${Math.floor(y / apart)}`
  const lying = [...dots].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((dot): Lies => { const [x, y] = onEarthAt(dot.at, zoom); return { dot, x, y, isFree: true } })
  for (const one of lying) { const key = squareOf(one.x, one.y), has = squares.get(key); if (has === undefined) squares.set(key, [one]); else has.push(one) }
  const groups: Group[] = []
  for (const first of lying) {
    if (!first.isFree) continue
    const near = [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => squares.get(squareOf(first.x + i * apart, first.y + j * apart)) ?? [])).filter(one => one.isFree && Math.hypot(one.x - first.x, one.y - first.y) < apart)
    for (const one of near) one.isFree = false
    if (near.length > 1) groups.push({ at: first.dot.at, all: [first.dot, ...near.filter(one => one !== first).map(({ dot }) => dot)] })
  }
  return groups
}
export const edgesOf = ({ all }: Group): Edges => all.reduce<Edges>(([west, south, east, north], { at: { lon, lat } }) => [Math.min(west, lon), Math.min(south, lat), Math.max(east, lon), Math.max(north, lat)], [Infinity, Infinity, -Infinity, -Infinity])
/** So many names are said of a group, and of the rest their number. */
const NAMED = 5
export const saysOf = (names: readonly string[]): string => `${names.length} near each other: ${names.length <= NAMED + 1 ? names.join(', ') : `${names.slice(0, NAMED).join(', ')} and ${names.length - NAMED} more`}. Press to come nearer.`
