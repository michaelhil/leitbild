// Where the eye is that goes along with something, and what it looks at, when somebody looks elsewhere than straight ahead: from outside it goes round it, and in a
// seat the head turns. Pure.
import type { EyeMoves } from '@leitbild/view'
import { PACE } from '../eye-on-map.ts'
import { type LonLat, onFrom } from './boxes.ts'
import type { Eye } from './visual.ts'

/** How it looks other than its visual says: degrees to the left and up, and so many times as near. */
export type Look = { readonly turn: number; readonly tilt: number; readonly near: number }
export const AHEAD: Look = { turn: 0, tilt: 0, near: 1 }
/** Degrees down that the eye looks, or stands over what it goes round, at least and at most: the map shows no sky above, and straight down no way is up. */
const LEAST = 10, MOST = 85, NEAREST = 0.35, FARTHEST = 6
const STILL: EyeMoves = { ahead: 0, aside: 0, up: 0, turn: 0, tilt: 0, near: 0, lean: 0, faster: false }
const RAD = Math.PI / 180, within = (x: number, from: number, to: number): number => Math.max(from, Math.min(to, x))
/** It stands in it or ahead of it, as in a seat: then the head turns. Else it goes round it. */
const isHead = ({ seated, back }: Eye): boolean => seated === true || back <= 0
const downOf = (eye: Eye): number => Math.atan2(eye.up, isHead(eye) ? eye.back + eye.ahead : eye.back) / RAD
/** So far on, after so many seconds of what is held. What is pushed past its end is not kept, so that the way back begins at once. */
export const lookOn = (look: Look, { turn, tilt, near, faster }: EyeMoves, seconds: number, eye: Eye): Look => {
  const fast = seconds * (faster ? PACE.faster : 1), down = downOf(eye)
  return { turn: (look.turn + turn * PACE.turn * seconds) % 360, tilt: within(look.tilt + tilt * PACE.tilt * seconds, down - MOST, Math.max(0, down - LEAST)), near: within(look.near * Math.exp(near * PACE.near * fast), 1 / FARTHEST, 1 / NEAREST) }
}
/** The same by a mouse or a finger that is dragged so many dots to the right and down, or a wheel turned so far towards one: to the right it looks to the right, and down it looks down, as in every view. */
export const lookBy = (look: Look, { right = 0, down = 0, wheel = 0 }: { readonly right?: number; readonly down?: number; readonly wheel?: number }, eye: Eye): Look =>
  lookOn(look, { ...STILL, turn: -right * 0.3 / PACE.turn, tilt: -down * 0.2 / PACE.tilt, near: -wheel * 0.0015 / PACE.near }, 1, eye)
/** `place`: of what it goes along with. `from` and `to`: where the eye is and what it looks at, and `up`: how high the eye is over that, in metres. */
export const lookingFrom = (place: LonLat & { readonly turn: number }, eye: Eye, { turn, tilt, near }: Look): { readonly from: LonLat; readonly up: number; readonly to: LonLat } => {
  const way = place.turn + (eye.turned === true ? 180 : 0), to = way + turn
  if (turn === 0 && tilt === 0 && near === 1) return { from: onFrom({ ...place, turn: way }, -eye.back), up: eye.up, to: onFrom({ ...place, turn: way }, eye.ahead) }
  const down = downOf(eye) - tilt
  if (isHead(eye)) { const from = onFrom({ ...place, turn: way }, -eye.back); return { from, up: eye.up, to: onFrom({ ...from, turn: to }, eye.up / Math.tan(down * RAD)) } }
  // What is ahead counts less the more it looks down, so that what it goes along with stays in the picture.
  const far = Math.hypot(eye.back, eye.up) / near, ahead = eye.ahead / near * Math.min(1.5, Math.cos(down * RAD) / Math.cos(downOf(eye) * RAD))
  return { from: onFrom({ ...place, turn: to }, -far * Math.cos(down * RAD)), up: far * Math.sin(down * RAD), to: onFrom({ ...place, turn: to }, ahead) }
}
