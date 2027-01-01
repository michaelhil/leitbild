// A fire with the water at it: the burning thing (burning.ts) and one tank that every vehicle at the fire empties into and every nozzle
// draws from, fed by a hydrant where the place has one. One function steps it a second. No clock, nothing read, nothing kept.
import { burn, isOver, LAW, lit, type Burning, type BurningEvent } from './burning.ts'
import type { Thing } from './classes.ts'

/** s from the first water on a fire until a hydrant feeds: the time to lay the line. */
export const HYDRANT_AFTER_S = 180

/** The water at a fire. */
export interface Water {
  /** l in the tanks at the fire now, and what they hold when full. */
  readonly tankL: number
  readonly capacityL: number
  /** The second water first flowed. */
  readonly firstOnS?: number
  /** Whether water flowed in the last second, and whether the nozzles then got less than they would take. */
  readonly flowing: boolean
  readonly short: boolean
}

export interface Fire { readonly burning: Burning; readonly water: Water }

export type FireEvent = 'lit' | 'water on' | 'tank empty' | BurningEvent
export const FIRE_EVENTS = ['lit', 'water on', 'tank empty', 'held', 'out', 'flared', 'burnt out'] as const satisfies ReadonlyArray<FireEvent>

/** A fire at the moment it is lit, with no water at it. */
export const litFire = (): Fire => ({ burning: lit(), water: { tankL: 0, capacityL: 0, flowing: false, short: false } })

/** A vehicle's tank joins the water at the fire, full. */
export const withTank = (fire: Fire, litres: number): Fire => ({ ...fire, water: { ...fire.water, tankL: fire.water.tankL + litres, capacityL: fire.water.capacityL + litres } })

export interface Second {
  readonly fire: Fire
  /** l that left the nozzles in this second. */
  readonly usedL: number
  readonly happened: ReadonlyArray<FireEvent>
}

/**
 * The second that ends at `s`. `wantedLPerS` is what the nozzles that are ready would take together; `hydrantLPerS` is what the hydrant
 * at the place gives (0: none), which fills the tanks from HYDRANT_AFTER_S after the first water and never above what they hold.
 */
export const second = (thing: Thing, fire: Fire, s: number, nozzles: { readonly wantedLPerS: number; readonly hydrantLPerS: number }, landingShare: number = LAW.landingShare): Second => {
  if (isOver(fire.burning.stage)) return { fire, usedL: 0, happened: [] }
  const { water } = fire
  const fed = water.firstOnS !== undefined && s >= water.firstOnS + HYDRANT_AFTER_S ? Math.min(water.capacityL, water.tankL + nozzles.hydrantLPerS) : water.tankL
  const givenLPerS = Math.min(nozzles.wantedLPerS, fed)
  const { state, usedL, happened } = burn(thing, fire.burning, { wantedLPerS: nozzles.wantedLPerS, givenLPerS }, landingShare)
  const flowing = usedL > 0, short = givenLPerS < nozzles.wantedLPerS
  return {
    fire: { burning: state, water: { tankL: fed - usedL, capacityL: water.capacityL, ...(water.firstOnS !== undefined ? { firstOnS: water.firstOnS } : flowing ? { firstOnS: s } : {}), flowing, short } },
    usedL,
    happened: [...flowing && !water.flowing ? ['water on' as const] : [], ...short && !water.short ? ['tank empty' as const] : [], ...happened],
  }
}
