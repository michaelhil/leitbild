// How a machine of the quarry goes on by one step: plain sums on flat ground, and no more. What drives, digs and tips a real one
// (engine, tyres, oil, the stone's own slope) is worked out elsewhere and not here; LEFT_OUT and ASSUMED say so to whoever asks.
// Everything a machine needs to go on is in its variables, rounded at each step, so that nothing is held beside them.
import type { Data, Named, ReadComponent } from '@leitbild/scenario'

/** Seconds a step takes. */
export const STEP = 0.1
/** m/s2: how it gains speed, how it loses it, and the most it is pushed sideways in a bend. */
const GAINS = 1, BRAKES = 2, SIDEWAYS = 1
/** Seconds until the bucket is full. */
const DIGS = 8
const KMH = 3.6, EARTH = 6_371_000, RAD = Math.PI / 180
/** Slower than this it stands, km/h. */
export const STANDS = 0.5

export const LEFT_OUT = [
  'The ground is flat and hard everywhere; no slope, no wall and no edge.',
  'Machines and heaps do not touch: nothing stops a machine that drives into another or into a heap.',
  'A machine drives by go, turn and brake alone. Engine, gears, tyres, grip and weight are not worked out, and nothing tips over.',
  'The bucket and the body are not moved by levers: dig and empty take a stated time, and all of the stone moves at one moment.',
  'Stone is counted in tonnes. A heap keeps its place and its size on the ground, and stone on the ground lies in nobody\'s way.',
]
export const ASSUMED = [
  `A machine gains ${GAINS} m/s and loses ${BRAKES} m/s of its speed in a second.`,
  `In a bend it goes no faster than pushes it sideways by ${SIDEWAYS} m/s2.`,
  `Filling the bucket takes ${DIGS} seconds, and always gives a full bucket while the heap has that much.`,
  'A truck takes as much as it may carry on the road.',
]

export type Levers = { readonly go: number; readonly turn: number; readonly brake: number; readonly horn: number }
export const AT_REST: Levers = { go: 0, turn: 0, brake: 0, horn: 0 }
export type Does = 'stands' | 'drives' | 'digs' | 'empties'
export type Machine = {
  readonly name: string; readonly label: string; readonly digs: boolean
  readonly length: number; readonly radius: number; readonly pace: number
  /** The most it carries, t. */
  readonly takes: number
  /** When, after it began to empty, the stone leaves it, and when it is done, s. */
  readonly empties: { readonly stone: number; readonly done: number }
  /** The full name of the role that drives it, and whether that is taken. */
  readonly driver: string; readonly taken: boolean
  /** The full name of its component for what it does with stone. */
  readonly stoneWork: string
  readonly lon: number; readonly lat: number
  /** Degrees counter-clockwise from north, as in `at`. */
  readonly turned: number
  /** km/h; below 0 it goes back. */
  readonly speed: number
  readonly levers: Levers; readonly load: number; readonly does: Does; readonly doesFor: number
}

const rounded = (x: number, places: number): number => +x.toFixed(places)
/** Tonnes, to the kilogram. */
export const tonnes = (x: number): number => rounded(x, 3)
const around = (degrees: number): number => rounded(((degrees % 360) + 360) % 360, 4) % 360

type Inner = readonly [name: string, ReadComponent]
/** A machine as its component and those two in it say it. */
export const machineOf = (name: string, here: ReadComponent, driver: Inner, stoneWork: Inner): Machine => {
  const at = here.variables.at as ReadComponent['where'] ?? here.where
  if (at === undefined || !('lon' in at)) throw new Error(`${name} is not put on the earth: say its lon and lat, or those of the scenario around it`)
  const number = (from: Named<Data>, what: string): number => { const x = from[what]; if (typeof x !== 'number') throw new Error(`${name} says no ${what}`); return x }
  const fact = (what: string): number => number(here.properties, what), now = (what: string): number => (here.variables[what] as number | null | undefined) ?? 0
  const digs = here.ofs.includes('quarry/wheel-loader')
  return {
    name, label: String(here.parameters.label ?? name), digs, driver: driver[0], taken: driver[1].taken === true, stoneWork: stoneWork[0],
    length: fact('length'), radius: fact('turning-circle') / 2, pace: number(here.parameters, 'pace'),
    takes: fact(digs ? 'bucket-load' : 'payload') / 1_000,
    empties: digs ? { stone: fact('lift-time') + fact('dump-time'), done: fact('hydraulic-time') } : { stone: fact('raise-time'), done: fact('raise-time') + fact('lower-time') },
    lon: at.lon, lat: at.lat, turned: at.turn ?? 0, speed: now('speed') * (now('gear') < 0 ? -1 : 1),
    levers: { go: now('go'), turn: now('turn'), brake: now('brake'), horn: now('horn') }, load: now('load'),
    does: stoneWork[1].variables.does as Does, doesFor: stoneWork[1].variables['does for'] as number,
  }
}

export const works = (m: Machine): boolean => m.does === 'digs' || m.does === 'empties'
export const stands = (m: Machine): boolean => Math.abs(m.speed) < STANDS

/** What a look tells of a machine, and of what it does with stone. */
export const variablesOf = (m: Machine): Named<Named<Data>> => ({
  [m.name]: { at: { lon: m.lon, lat: m.lat, turn: m.turned }, speed: Math.abs(m.speed), gear: Math.sign(m.speed), load: m.load, ...m.levers },
  [m.stoneWork]: { does: works(m) ? m.does : stands(m) ? 'stands' : 'drives', 'does for': m.doesFor },
})

/** By how much it changes its speed in a step, towards what the levers ask. While it digs or empties, and with no driver, it stands. */
const speedNext = (m: Machine): number => {
  const { go, turn, brake } = m.levers, bend = Math.sqrt(SIDEWAYS * m.radius / Math.max(Math.abs(turn), 1e-6)) * KMH
  const wants = works(m) || brake > 0 ? 0 : Math.sign(go) * Math.min(m.pace * Math.abs(go), bend)
  const by = (m.speed * wants >= 0 && Math.abs(wants) > Math.abs(m.speed) ? GAINS : BRAKES) * KMH * STEP
  return rounded(wants > m.speed ? Math.min(wants, m.speed + by) : Math.max(wants, m.speed - by), 4)
}

/** On by one step. `lets go`: this is the step in which the bucket is full, or in which the stone leaves the machine. */
export const onward = (was: Machine): { readonly machine: Machine; readonly 'lets go': boolean } => {
  const m = was.taken ? was : { ...was, levers: AT_REST }, speed = speedNext(m), way = speed / KMH * STEP
  // It turns as its wheels stand, so going back it swings the other way.
  const turned = around(m.turned + way / m.radius * m.levers.turn / RAD), ahead = turned * RAD
  const moved: Machine = way === 0 ? { ...m, speed } : {
    ...m, speed, turned, lon: rounded(m.lon - Math.sin(ahead) * way / (EARTH * RAD * Math.cos(m.lat * RAD)), 9), lat: rounded(m.lat + Math.cos(ahead) * way / (EARTH * RAD), 9),
  }
  if (!works(m)) return { machine: moved, 'lets go': false }
  const doesFor = rounded(m.doesFor + STEP, 1), { stone, done } = m.does === 'digs' ? { stone: DIGS, done: DIGS } : m.empties
  return { machine: doesFor >= done ? { ...moved, does: 'stands', doesFor: 0 } : { ...moved, doesFor }, 'lets go': m.doesFor < stone && doesFor >= stone }
}
