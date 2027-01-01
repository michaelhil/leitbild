// The burning item: part 1 of the law of fire. One thing burns; its heat release follows the energy that has burnt, not the clock, so a
// fire that was held back goes on where it stood. Water puts it out by wetting its burning surface, counted per square metre against a
// critical rate; it is not asked to take up the heat. Plain functions of what they are given: no clock, nothing read, nothing kept.
import type { Thing } from './classes.ts'

/** The numbers of the law, each with where it comes from. */
export const LAW = {
  /** The share of the water from the nozzles that lands on the burning surface at a real fire. Fitted, not measured: chosen so that the
   *  flow that just holds a fully burning house of 120 m² is about half of what crews used at real fires of that size. */
  landingShare: 0.1,
  /** l/(m² s) on burning wood below which a fire is not held: the lowest working rate of the crib series was 0.0016. */
  criticalLPerM2S: 0.0015,
  /** Seconds to wet the surface = fit / (rate above the critical one): our own fit to the crib tests, within a factor of two. */
  fit: 0.25,
  /** s: no surface is wetted faster than this. */
  floorS: 20,
  /** s in which a wetted surface that gets too little water burns freely again. Ours. */
  dryS: 300,
  /** Damping down lasts this many times the seconds of water it took to hold the fire, at this flow, l/s (60 l/min). Ours; the crib
   *  report says spraying lasted at least five times the time to control. */
  dampingTimes: 3,
  dampingLPerS: 1,
  /** The share of its energy from which a thing's heat release falls towards nothing. */
  decayFrom: 0.8,
  /** kW below which a thing in decay has burnt out. */
  outBelowKW: 10,
  /** MJ a thing has burnt when it is lit: where the growth begins. */
  seedMJ: 0.05,
} as const

/**
 * Where a burning thing stands: `growing` burns with nothing winning against it, at its peak and in decay too; `falling` gets more water
 * than the critical rate, so its wetted share rises; `held` has no flame left and is damped down; `flared` was held, lost its water and
 * burns again; `out` was put out; `burnt out` has nothing left to burn.
 */
export const STAGES = ['growing', 'falling', 'held', 'flared', 'out', 'burnt out'] as const
export type Stage = typeof STAGES[number]

export interface Burning {
  readonly stage: Stage
  readonly burntMJ: number
  /** The wetted share, 0 to 1, of the surface water reaches at once, and of the hidden part. */
  readonly wetOpen: number
  readonly wetHidden: number
  /** s on which water has flowed onto it. */
  readonly waterS: number
  /** s of damping down still to come while it is held. */
  readonly dampingLeftS: number
  /** Its heat release in the last second, and the burning surface that second. */
  readonly nowKW: number
  readonly areaM2: number
}

export type BurningEvent = 'held' | 'out' | 'flared' | 'burnt out'
export interface Burnt { readonly state: Burning; readonly usedL: number; readonly happened: ReadonlyArray<BurningEvent> }

export const isOver = (stage: Stage): boolean => stage === 'out' || stage === 'burnt out'

/** A thing at the moment it is lit. */
export const lit = (): Burning => ({ stage: 'growing', burntMJ: LAW.seedMJ, wetOpen: 0, wetHidden: 0, waterS: 0, dampingLeftS: 0, nowKW: 0, areaM2: 0 })

/**
 * The heat release of a thing, unfought, when `burntMJ` of it are gone. Growth with the square of time written against the energy
 * burnt, Q = a^(1/3) (3E)^(2/3), up to the peak; from `decayFrom` of its energy it falls in a straight line to nothing. A thing with a
 * first room grows to that room's peak, and from the energy that room holds on to its own.
 */
export const freeKW = (thing: Thing, burntMJ: number): number => {
  const rise = (mj: number): number => Math.cbrt(thing.growth) * Math.pow(3 * mj * 1000, 2 / 3)
  const burning = Math.max(burntMJ, LAW.seedMJ), { first } = thing
  const kW = first === undefined ? Math.min(thing.peakKW, rise(burning))
    : burning <= first.holdMJ ? Math.min(first.peakKW, rise(burning))
      : Math.min(thing.peakKW, first.peakKW + rise(burning - first.holdMJ))
  const tail = thing.energyMJ * LAW.decayFrom
  return burntMJ > tail ? kW * Math.max(0, (thing.energyMJ - burntMJ) / (thing.energyMJ - tail)) : kW
}

/**
 * One second of a burning thing. `wantedLPerS` is what the nozzles at it would take and `givenLPerS` what they get; `landingShare` is
 * the share of that which lands on the burning surface. Returns the thing a second later, the litres used and what happened.
 */
export const burn = (thing: Thing, was: Burning, water: { readonly wantedLPerS: number; readonly givenLPerS: number }, landingShare: number = LAW.landingShare): Burnt => {
  if (isOver(was.stage)) return { state: { ...was, nowKW: 0 }, usedL: 0, happened: [] }
  const free = freeKW(thing, was.burntMJ), areaM2 = free / thing.kWPerM2
  if (was.stage === 'held') {
    // Damping down: a small flow, for a multiple of the time it took to hold it.
    const flow = Math.min(water.givenLPerS, water.wantedLPerS, LAW.dampingLPerS)
    if (flow > 0) {
      const dampingLeftS = was.dampingLeftS - 1, over = dampingLeftS <= 0
      return { state: { ...was, stage: over ? 'out' : 'held', waterS: was.waterS + 1, dampingLeftS, nowKW: 0, areaM2 }, usedL: flow, happened: over ? ['out'] : [] }
    }
  }
  // The water stopped before the last ember was out: it comes back, as fast as the surface dries.
  const flared = was.stage === 'held'
  const flow = water.givenLPerS
  const landing = areaM2 > 0 ? flow * landingShare / areaM2 : 0
  const gain = landing > LAW.criticalLPerM2S ? 1 / Math.max(LAW.floorS, LAW.fit / (landing - LAW.criticalLPerM2S)) : 0
  const waterS = was.waterS + (flow > 0 ? 1 : 0), dry = 1 / LAW.dryS
  const wetOpen = gain > 0 ? Math.min(1, was.wetOpen + gain) : Math.max(0, was.wetOpen - dry)
  const wetHidden = gain > 0 && waterS >= thing.openS ? Math.min(1, was.wetHidden + gain) : Math.max(0, was.wetHidden - dry)
  const held = wetOpen >= 1 && (thing.hiddenShare === 0 || wetHidden >= 1)
  const nowKW = free * ((1 - thing.hiddenShare) * (1 - wetOpen) + thing.hiddenShare * (1 - wetHidden))
  const burntMJ = was.burntMJ + nowKW / 1000
  const burntOut = burntMJ >= thing.energyMJ || (burntMJ > thing.energyMJ * LAW.decayFrom && free < LAW.outBelowKW)
  const stage: Stage = burntOut ? 'burnt out' : held ? 'held' : gain > 0 ? 'falling' : flared || was.stage === 'flared' ? 'flared' : 'growing'
  return {
    state: { stage, burntMJ, wetOpen, wetHidden, waterS, dampingLeftS: held ? LAW.dampingTimes * waterS : 0, nowKW: burntOut ? 0 : nowKW, areaM2 },
    usedL: flow,
    happened: [...flared ? ['flared' as const] : [], ...burntOut ? ['burnt out' as const] : held ? ['held' as const] : []],
  }
}
