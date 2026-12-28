// The bodies as triangles: a hull and a cabin of flat sides, lamps in front and behind, or a plain box; and lines on the ground where the map has none.
// Metres from a point on the ground: x to the east, y to the north, z up. Each corner is six numbers: where it is, and its colour.
import type { Drawn } from './shown.ts'
import { isPlainBox } from './visual.ts'

export type LonLat = { readonly lon: number; readonly lat: number }
type Colour = readonly [number, number, number]
/** As the map has the earth (maplibre-gl), a ball of this radius. */
export const RADIUS = 6_371_008.8
/** Metres to the east and to the north of a point near by. */
export const metresFrom = (from: LonLat, to: LonLat): readonly [number, number] =>
  [(to.lon - from.lon) * Math.PI / 180 * RADIUS * Math.cos(from.lat * Math.PI / 180), (to.lat - from.lat) * Math.PI / 180 * RADIUS]
/** The place so many metres ahead of one that is turned so; below 0 behind it. */
export const onFrom = ({ lon, lat, turn }: LonLat & { readonly turn: number }, ahead: number): LonLat => {
  const angle = turn * Math.PI / 180, part = 180 / Math.PI / RADIUS
  return { lon: lon - Math.sin(angle) * ahead * part / Math.cos(lat * Math.PI / 180), lat: lat + Math.cos(angle) * ahead * part }
}
const colourOf = (hex: string): Colour => { const n = Number.parseInt(hex.slice(1), 16); return Number.isNaN(n) ? [0.4, 0.4, 0.45] : [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255] }
const GLASS: Colour = [0.13, 0.17, 0.22], FRONT: Colour = [1, 0.97, 0.82], BACK: Colour = [0.75, 0.08, 0.08], SHADE: Colour = [0.2, 0.22, 0.24]
/** The six sides of a box by their corners, and how light each is: from above most, from behind least. */
const SIDES = [
  { corners: [4, 5, 6, 7], light: 1.12 }, { corners: [1, 2, 6, 5], light: 0.95 }, { corners: [3, 0, 4, 7], light: 0.7 },
  { corners: [2, 3, 7, 6], light: 0.86 }, { corners: [0, 1, 5, 4], light: 0.8 },
] as const
/** From `back` to `front` along it and from the right to `left` across it, both from its middle, between two heights. */
type Box = { readonly back: number; readonly front: number; readonly right: number; readonly left: number; readonly low: number; readonly high: number; readonly colour: Colour }
/** m: from farther off nobody sees its lamps. */
const NEAR = 200
const boxesOf = ({ body }: Drawn, isNear: boolean): readonly Box[] => {
  const { long, wide, high, colour, middle = 0 } = body
  const a = long / 2, b = wide / 2, waist = high * 0.58, paint = colourOf(colour), lamp = { low: high * 0.36, high: high * 0.5 }
  const all: readonly Box[] = isPlainBox(body) ? [{ back: -a, front: a, right: -b, left: b, low: 0.02, high, colour: paint }] : [
    { back: -a, front: a, right: -b, left: b, low: 0.02, high: 0.05, colour: SHADE },
    { back: -a, front: a, right: -b, left: b, low: high * 0.17, high: waist, colour: paint },
    { back: -a * 0.82, front: a * 0.32, right: -b * 0.86, left: b * 0.86, low: waist, high: high * 0.96, colour: GLASS },
    { back: -a * 0.74, front: a * 0.18, right: -b * 0.82, left: b * 0.82, low: high * 0.96, high, colour: paint },
    ...(isNear ? [-1, 1] : []).flatMap((side): Box[] => {
      const across = { right: side * b * 0.72 - b * 0.18, left: side * b * 0.72 + b * 0.18 }
      return [{ back: a, front: a + 0.03, ...across, ...lamp, colour: FRONT }, { back: -a - 0.03, front: -a, ...across, ...lamp, colour: BACK }]
    }),
  ]
  return middle === 0 ? all : all.map(box => ({ ...box, back: box.back + middle, front: box.front + middle }))
}
/** Where a corner of a body lies once that is tilted about its place: its left up by `roll`, then its nose down by `pitch`, in degrees. */
const tilted = ({ pitch = 0, roll = 0 }: Drawn['place'], along: number, across: number, z: number): readonly [along: number, across: number, z: number] => {
  if (pitch === 0 && roll === 0) return [along, across, z]
  const p = pitch * Math.PI / 180, r = roll * Math.PI / 180, up = z * Math.cos(r) + across * Math.sin(r)
  return [along * Math.cos(p) + up * Math.sin(p), across * Math.cos(r) - z * Math.sin(r), up * Math.cos(p) - along * Math.sin(p)]
}
/** All bodies as one list of corners, three for each triangle, in metres from `from`; behind what `out` has already. */
export const cornersOf = (all: readonly Drawn[], from: LonLat, out: number[] = []): number[] => {
  for (const one of all) {
    const [east, north] = metresFrom(from, one.place), angle = one.place.turn * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle), over = one.place.up ?? 0
    for (const { back, front, right, left, low, high, colour } of boxesOf(one, Math.hypot(east, north) < NEAR)) {
      const flat = [[back, right], [front, right], [front, left], [back, left]] as const
      // Its front is to the north at a turn of 0: `along` it is north, and to its left is west.
      const corners = [low, high].flatMap(z => flat.map(([k, l]) => { const [along, across, up] = tilted(one.place, k, l, z); return [east - sin * along - cos * across, north + cos * along - sin * across, over + up] as const }))
      for (const { corners: [a, b, c, d], light } of SIDES) for (const k of [a, b, c, a, c, d]) out.push(...corners[k]!, colour[0] * light, colour[1] * light, colour[2] * light)
    }
  }
  return out
}
/** The plain ground, as the style without a map has it, and the lines on it. */
const GROUND: Colour = [0.812, 0.875, 0.91], LINE: Colour = [0.55, 0.65, 0.71]
/** Lines on a plain ground about a point: they lie still on the earth, so that one sees that one moves. `dot` is how many metres one dot of
 *  the picture is there: from farther off they are fewer and broader, and to every side they fade into the ground before they are too thin to draw. */
export const linesOnGround = (middle: LonLat, dot: number): number[] => {
  const out: number[] = [], every = dot > 0.2 ? 100 : 10, reach = every * 12, wide = Math.max(0.12, dot * 1.5)
  // Counted from a point that is the same for every picture: the whole degree south and west of here.
  const [x, y] = metresFrom({ lon: Math.floor(middle.lon), lat: Math.floor(middle.lat) }, middle)
  const corner = (px: number, py: number): void => {
    const share = Math.max(0, 1 - Math.hypot(px, py) / reach)
    out.push(px, py, 0.01, ...LINE.map((one, i) => GROUND[i]! + (one - GROUND[i]!) * share))
  }
  for (let k = -reach; k <= reach; k += every) for (let part = -reach; part < reach; part += every * 2) {
    const a = k - x % every, b = k - y % every, on = part + every * 2
    for (const [px, py] of [[a, part], [a + wide, part], [a + wide, on], [a, part], [a + wide, on], [a, on]] as const) corner(px, py)
    for (const [px, py] of [[part, b], [on, b], [on, b + wide], [part, b], [on, b + wide], [part, b + wide]] as const) corner(px, py)
  }
  return out
}
