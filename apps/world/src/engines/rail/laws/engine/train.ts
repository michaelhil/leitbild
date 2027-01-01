import type { Direction } from '../line/schema.ts'
import type { TrainKind } from './country.ts'
import type { Network, Place, Stretch } from './network.ts'

/** One mass on a line: what the handle asks, what the train does with it, and where its two ends are. */

const G = 9.81
/** The handle: 5 full power, 0 rolling, -5 full brake, -6 emergency brake. */
export const NOTCHES = { least: -6, most: 5 } as const
/** Metres of a train's way kept behind its head beyond its own length. */
const SPARE = 50

export interface Motion {
  head: Place
  readonly direction: Direction
  /** The tracks it stands on or came over, its head's first. */
  way: string[]
  /** m/s */
  speed: number
  acceleration: number
  /** What pulls or brakes it now, by hand or by force: 1 full power, -1 full brake, -2 the emergency brake. */
  demand: number
  /** 0 to 1 of the service brake; above 1 for the emergency brake. */
  brake: number
  /** m run since it came onto the line. */
  run: number
}

/** From full power (1) to full brake (-1); -2 is the emergency brake. */
export const demandOf = (notch: number): number => notch <= NOTCHES.least ? -2 : Math.max(-5, Math.min(NOTCHES.most, notch)) / 5

export const body = (net: Network, m: Motion, lengthM: number): Stretch[] => {
  const out: Stretch[] = []
  let left = lengthM, at = m.head.at
  for (const id of m.way) {
    const t = net.track(id), long = Math.min(left, m.direction === 'down' ? at : t.lengthM - at)
    if (long > 0) out.push(m.direction === 'down' ? { track: id, from: at - long, to: at } : { track: id, from: at, to: at + long })
    left -= long
    if (left <= 1e-6) break
    at = m.direction === 'down' ? net.track(m.way[m.way.indexOf(id) + 1] ?? id).lengthM : 0
  }
  return out
}

/** N: what it pulls at full power at this speed, and what holds it back. */
const pulls = (kind: TrainKind, speed: number): number => Math.min(kind.pullN, kind.powerW / Math.max(speed, 0.1))
const holdsBack = ({ resistance: [a, b, c] }: TrainKind, kmh: number): number => (a + b * kmh + c * kmh * kmh) * 1_000
/** What the handle would have to ask for the train to keep a speed, m/s: as much as holds it back there, and more the further it is below. The line is taken
 *  to be flat, so nothing but the brake ever makes it slower than that, and nothing makes it faster. At 0 it is held by its brake. */
export const keeping = (speed: number, kind: TrainKind, keeps: number): number =>
  keeps === 0 ? -0.6 : Math.max(0, Math.min(1, holdsBack(kind, speed * 3.6) / pulls(kind, speed) + (keeps - speed) * 0.5))

/** m/s² the train gets, with the brake as it holds now. */
export const advance = (m: Motion, kind: TrainKind, demand: number, dt: number): void => {
  m.demand = demand
  const wants = demand < 0 ? (demand <= -2 ? kind.emergency / kind.service : -demand) : 0, most = demand <= -2 ? dt / kind.emergencyBuildUpS * kind.emergency / kind.service : dt / kind.buildUpS
  m.brake += Math.max(-most, Math.min(most, wants - m.brake))
  const kmh = m.speed * 3.6
  const pull = demand > 0 && kmh < kind.topKmh ? demand * pulls(kind, m.speed) : 0
  const force = pull - holdsBack(kind, kmh)
  let gain = (m.speed === 0 && force < 0 ? 0 : force / (kind.massKg * kind.turning)) - m.brake * kind.service
  if (m.speed + gain * dt <= 0) gain = -m.speed / dt
  m.speed = Math.max(0, m.speed + gain * dt)
  m.acceleration = gain
}

/** m to stop from a speed with a steady brake that needs its time to hold. */
export const stopsIn = (speed: number, brake: number, buildUpS: number, to = 0): number => speed <= to ? 0 : (speed * speed - to * to) / (2 * brake) + speed * buildUpS / 2

/** What a head meets as it moves on; the caller decides what each means. */
export interface Meets {
  /** The way on past the end of a track: the next track, or undefined where the train cannot go on. */
  readonly next: (track: string) => string | undefined
  readonly from: (track: string, from: number, to: number) => void
}
export const move = (net: Network, m: Motion, lengthM: number, metres: number, meets: Meets): void => {
  let left = metres
  while (left > 0) {
    const t = net.track(m.head.track), room = m.direction === 'down' ? t.lengthM - m.head.at : m.head.at, step = Math.min(left, room), was = m.head.at
    if (step > 0) {
      m.head = { track: t.id, at: m.direction === 'down' ? was + step : was - step }
      m.run += step; left -= step
      meets.from(t.id, was, m.head.at)
    }
    if (left <= 0) break
    const next = meets.next(t.id)
    if (next === undefined) { m.speed = 0; m.acceleration = 0; break }
    m.head = { track: next, at: m.direction === 'down' ? 0 : net.track(next).lengthM }
    m.way = [next, ...m.way]
  }
  let covered = m.direction === 'down' ? m.head.at : net.track(m.head.track).lengthM - m.head.at
  let keep = 1
  while (keep < m.way.length && covered < lengthM + SPARE) covered += net.track(m.way[keep++]!).lengthM
  if (keep < m.way.length) m.way = m.way.slice(0, keep)
}
