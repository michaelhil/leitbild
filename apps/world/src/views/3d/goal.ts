// Where something is going that the eye goes along with: a tall mark at that place, and how far it is still. The mark is no nearer in the picture
// than it is on the ground, and no farther off than `REACH`: from a seat the map draws little more than that, so of a place farther away the mark stands
// in its direction, as large as there.
import type { Visual } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { type LonLat, followed, isLonLat } from '../visuals.ts'
import type { Place } from './between.ts'
import { RADIUS, metresFrom } from './boxes.ts'
import type { Drawn } from './shown.ts'
import type { Body } from './visual.ts'

/** m */
const REACH = 60
const MARK: Body = { long: 0.8, wide: 0.8, high: 9, colour: '#ffb020' }
export type Goal = LonLat & {
  /** What it is called. */
  readonly to?: string
  /** m: so near it is there, and `there` says what then. */
  readonly within?: number; readonly there?: string
}
export const goalOf = (visual: Visual | undefined, held: Held | undefined): Goal | undefined => {
  const goal: unknown = visual === undefined || held === undefined ? undefined : followed(visual, held)['goes to']
  if (!isLonLat(goal)) return undefined
  const { to, within, there } = goal as { readonly to?: unknown; readonly within?: unknown; readonly there?: unknown }
  return { lon: goal.lon, lat: goal.lat, ...(typeof to === 'string' ? { to } : {}), ...(typeof within === 'number' ? { within } : {}), ...(typeof there === 'string' ? { there } : {}) }
}
const metresTo = (from: LonLat, to: LonLat): number => Math.hypot(...metresFrom(from, to))
/** The mark of it, as something that is drawn: seen from one who flies it lies lower the nearer it is. It
 *  faces whoever looks: a box is dark from behind. */
export const markOf = (from: Place, goal: LonLat): Drawn => {
  const metres = metresTo(from, goal), part = Math.min(1, REACH / Math.max(metres, 1)), up = (from.up ?? 0) * (1 - part), [east, north] = metresFrom(from, goal), degrees = 180 / Math.PI / RADIUS
  const place = { lon: from.lon + east * part * degrees / Math.cos(from.lat * Math.PI / 180), lat: from.lat + north * part * degrees, turn: from.turn + 180 }
  return { name: 'where it goes', body: MARK, place: up === 0 ? place : { ...place, up } }
}
/** For the card: "Kitchen, 640 m", and what it says of itself where that is near enough: "Tip here". */
export const goalInWords = (from: LonLat, goal: Goal): string => {
  const metres = metresTo(from, goal), far = metres < 995 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1_000).toFixed(metres < 9_950 ? 1 : 0)} km`
  if (goal.there !== undefined && goal.within !== undefined && metres <= goal.within) return goal.there
  return goal.to === undefined ? far : `${goal.to}, ${far}`
}
