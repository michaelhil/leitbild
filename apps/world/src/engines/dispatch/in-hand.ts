// A unit in the hands of its crew. The engine moves it, by the same law as the traffic moves a car that somebody steers (@leitbild/street):
// from its levers alone, on a dry road. It knows no road edge, no house and no other vehicle: whoever steers it keeps it off them. Pure.
import { metresOfLat, metresOfLon } from '@leitbild/scenario'
import { brakingAfter, DRY, handled, TICK } from '@leitbild/street'
import { type GeoJsonPoint, geoPointFromLonLat } from '../../core/model/index.ts'

/** `heading`: rad, 0 east and to the left. `speed`: m/s, below 0 it backs. `wheels`: rad its front wheels are turned to the left. `brakes`: s its
 *  brake lamps stay lit yet. `wheel`, `go`, `brake`: the levers, as they were ordered last. `off`: s for which nobody has had a hand on them. */
export type InHand = { readonly heading: number; readonly speed: number; readonly wheels: number; readonly brakes: number; readonly wheel: number; readonly go: number; readonly brake: number; readonly off: number }
export type Levers = Pick<InHand, 'wheel' | 'go' | 'brake'>
/** After so many seconds with no hand on its levers a unit goes on by itself. */
export const HANDS_OFF = 10
const DEGREE = Math.PI / 180

/** As it is taken in hand: turned and as fast as it went, `heading` from true north. */
export const takenInHand = (heading: number, speed: number): InHand => ({ heading: (90 - heading) * DEGREE, speed, wheels: 0, brakes: 0, wheel: 0, go: 0, brake: 0, off: 0 })
export const withLevers = (hand: InHand, { wheel, go, brake }: Levers): InHand => ({ ...hand, wheel, go, brake, off: 0 })
/** From true north, clockwise. */
export const headingOf = ({ heading }: InHand): number => { const degrees = +((((90 - heading / DEGREE) % 360) + 360) % 360).toFixed(2); return degrees === 360 ? 0 : degrees }
/** It brakes: its brake lamps are lit then, and while it stands. */
export const brakes = (hand: InHand): boolean => hand.brakes > 1e-6 || stands(hand)
export const stands = ({ speed }: InHand): boolean => Math.abs(speed) < 0.05
export const backs = ({ speed, go, brake }: InHand): boolean => speed < -0.01 || (go < 0 && brake === 0 && speed <= 0.2)

/** So many seconds later: how it goes, and where it is. `length`, m, and `top`, m/s, are its own. */
export const drivenFor = (hand: InHand, from: GeoJsonPoint, seconds: number, { length, top }: { readonly length: number; readonly top: number }): { readonly hand: InHand; readonly point: GeoJsonPoint } => {
  const steps = Math.max(1, Math.round(seconds / TICK)), dt = seconds / steps, [lon, lat] = from.coordinates, how = { half: length / 2, top, ...DRY, steer: hand.wheel, go: hand.go, brake: hand.brake }
  let now = { x: 0, y: 0, h: hand.heading, v: hand.speed, steer: hand.wheels }, lit = hand.brakes
  for (let step = 0; step < steps; step++) {
    const { slows, ...next } = handled(now, how, dt)
    now = next
    lit = brakingAfter(lit, slows, dt)
  }
  const stood = now.x === 0 && now.y === 0
  return {
    hand: { ...hand, heading: now.h, speed: now.v, wheels: now.steer, brakes: lit, off: hand.wheel === 0 && hand.go === 0 && hand.brake === 0 ? hand.off + seconds : 0 },
    point: stood ? from : geoPointFromLonLat(lon + now.x / metresOfLon(lat), lat + now.y / metresOfLat(lat)),
  }
}
