import { expect } from 'bun:test'
import { readFileSync } from 'node:fs'
import type { UnitSave } from '../../src/engines/lead-plant/laws/sim/saves.ts'
import { keptStart, thirdDayFile } from '../../src/engines/lead-plant/laws/sim/starts.ts'
import { operate } from './lfr-1-operate.ts'
import { warmer } from './lfr-1-said.ts'

// The kept third day after a trip, changed as a test needs it, and what two test files do to it.

const file = readFileSync(thirdDayFile, 'utf8')
export type Unit = ReturnType<typeof operate>
/** The third day, its lead so many K warmer or colder than it was, its batteries as full as given, and so much of its decay heat left. */
export const thirdDay = ({ byK = 0, battery = 1, decay = 1 }: { readonly byK?: number; readonly battery?: number; readonly decay?: number } = {}): Unit => {
  const save = structuredClone(warmer(keptStart(file, 'LFR-01'), byK)) as UnitSave
  save.physics.steam.electrical.batteries = [battery, battery]
  const { products, uranium239, neptunium239 } = save.physics.primary.core.decay
  Object.assign(save.physics.primary.core.decay, { products: products.map(one => one * decay), uranium239: uranium239 * decay, neptunium239: neptunium239 * decay })
  return operate(save)
}
export const power = (unit: Unit, gone: boolean): void => { for (const path of ['GRID.lost', 'DGA.fails', 'DGB.fails']) unit.order(path, gone) }
export const dampers = (unit: Unit, percent: number): void => { unit.order('DMP.positionDemand', percent) }

/** The hours shown at some minutes, each with the time that has passed since the first of them: while nothing is changed they all have to name the same moment. */
export const namedMoments = (unit: Unit, path: string, minutes: ReadonlyArray<number>): ReadonlyArray<number> => {
  let passed = 0
  return minutes.map(minute => { unit.run(60 * (minute - passed)); passed = minute; return unit.read(path) + minute / 60 })
}
export const within = (moments: ReadonlyArray<number>, hours: number, share: number): void => { for (const moment of moments) expect(Math.abs(moment / hours - 1), `${moments.map(one => one.toFixed(1)).join(', ')} h, not ${hours}`).toBeLessThan(share) }
