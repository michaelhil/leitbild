// What burns: the classes of thing a fire is made of, and the one draw that makes this thing of its class.
// The middles are the values the sums were done with before any code; where each comes from stands beside it. The spread about them is ours.
import { draw, seedOf } from './chance.ts'

/** How a thing burns when nobody fights it: its heat release grows with the square of time (kW/s²) to a peak, until its energy is gone. */
export interface Curve {
  /** kW/s² */
  readonly growth: number
  readonly peakKW: number
  readonly energyMJ: number
}

/** A class of thing. `growth`, `peakKW` and `energyMJ` are the middles of the ranges a thing's own are drawn from. */
export interface FireClass extends Curve {
  /** Heat release per m² of burning fuel surface. */
  readonly kWPerM2: number
  /** The part of the burning surface no water reaches until a crew has opened it (doors, a bonnet, linings). */
  readonly hiddenShare: number
  /** s of water on before a crew reaches the hidden part. */
  readonly openS: number
  /** A thing that burns in two steps: first one room of it, to that room's peak, and on to the whole once so much energy has burnt. */
  readonly first?: { readonly peakKW: number; readonly holdMJ: number }
}

/** A thing's own numbers are drawn within this share of its class's, either way. Ours. */
export const SPREAD = 0.2

export const FIRE_CLASSES = {
  // A refuse bin: a slow fire that stays small. Ours.
  bin: { growth: 0.012, peakKW: 300, energyMJ: 300, kWPerM2: 150, hiddenShare: 0, openS: 0 },
  // A car: 0.012 kW/s² to 5 MW, 6,000 MJ (the design fires of the wiki); 200 kW/m², and half of it under the bonnet and in the cabin, are ours.
  car: { growth: 0.012, peakKW: 5_000, energyMJ: 6_000, kWPerM2: 200, hiddenShare: 0.5, openS: 180 },
  // One room: "fast" growth to 4 MW (design fires) over the 67 m² of fuel surface of the test room, 60 kW/m²; a fifth of it hidden is ours.
  room: { growth: 0.047, peakKW: 4_000, energyMJ: 14_000, kWPerM2: 60, hiddenShare: 0.2, openS: 120 },
  // A wooden house of 120 m²: that room, and after 2,400 MJ on to 40 MW. The peak of the whole house is ours and has no source.
  house: { growth: 0.047, peakKW: 40_000, energyMJ: 125_000, kWPerM2: 60, hiddenShare: 0.2, openS: 180, first: { peakKW: 4_000, holdMJ: 2_400 } },
} as const satisfies Record<string, FireClass>
export type FireClassId = keyof typeof FIRE_CLASSES
export const FIRE_CLASS_IDS = Object.keys(FIRE_CLASSES) as ReadonlyArray<FireClassId>

/** One burning thing: its own curve and its class's other numbers. */
export type Thing = FireClass

/** The thing every other of its class is drawn about. */
export const middleOf = (kind: FireClassId): Thing => FIRE_CLASSES[kind]

const WORDS = ['growth', 'peakKW', 'energyMJ'] as const

/**
 * A thing's own growth, peak and energy: each drawn once within SPREAD of its class's, by the seed and the thing's name, so the same
 * seed and name give the same thing whatever else burns. A number that is `given` is taken as it is and not drawn.
 */
export const curveOf = (kind: FireClassId, seed: string, id: string, given: Partial<Curve> = {}): Curve => {
  const of = FIRE_CLASSES[kind], s = seedOf(seed), key = seedOf(id)
  const [growth, peakKW, energyMJ] = WORDS.map((word, k) => given[word] ?? of[word] * (1 + SPREAD * (2 * draw(s, key, k) - 1))) as [number, number, number]
  return { growth, peakKW, energyMJ }
}

/** The thing with this curve. Refused in words when the curve is none a thing of this class can have. */
export const thingOf = (kind: FireClassId, curve: Curve): Thing => {
  const of: FireClass = FIRE_CLASSES[kind]
  for (const word of WORDS) if (!(Number.isFinite(curve[word]) && curve[word] > 0)) throw new Error(`${word} must be a number above 0`)
  if (of.first !== undefined && curve.peakKW <= of.first.peakKW) throw new Error(`a ${kind} burns hotter than its first room: peakKW must be above ${of.first.peakKW}`)
  if (of.first !== undefined && curve.energyMJ <= of.first.holdMJ) throw new Error(`a ${kind} holds more than its first room burns: energyMJ must be above ${of.first.holdMJ}`)
  return { ...of, ...curve }
}
