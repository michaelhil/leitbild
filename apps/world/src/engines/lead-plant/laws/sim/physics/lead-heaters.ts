import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'

// Six electric rods in wells that stand in the cold lead: they keep it liquid once the core makes little heat. Each rod
// has two parts, switched apart: the upper heats the ring of cold lead, the lower the bottom of the vessel. Three rods
// hang on each bus. Left out: a rod that fails by itself, and the hotter lead right beside a rod.

const zoneSchema = z.object({
  on: z.boolean(),
  /** What its three rods on bus A and on bus B take now, kW. */
  takesKw: z.array(z.number().nonnegative()).length(2),
  /** What reaches the lead, kW: the rods warm up first. */
  givesKw: z.number().nonnegative(),
}).strict()
type HeaterZone = z.infer<typeof zoneSchema>
export const heatersSchema = z.object({ ring: zoneSchema, bottom: zoneSchema }).strict()
export type Heaters = z.infer<typeof heatersSchema>
export const startHeaters = (): Heaters => ({ ring: { on: false, takesKw: [0, 0], givesKw: 0 }, bottom: { on: false, takesKw: [0, 0], givesKw: 0 } })

/** The bottom gets a quarter of the heat: the lower 1.15 m of the 4.6 m that are hot. */
const bottomShare = 0.25
/** By hand a zone goes off at its limit, and comes back this much below it, so that it does not chatter. */
const backBelowLimitK = 5

export interface HeaterTask {
  readonly automatic: boolean
  /** By hand: share of all heat, 0 to 1. */
  readonly asked: number
  readonly buses: readonly [boolean, boolean]
  readonly ringC: number; readonly bottomC: number
}
/** What is switched on in this step, and what it takes from each bus. */
export const switchHeaters = (heaters: Heaters, { automatic, asked, buses, ringC, bottomC }: HeaterTask): Heaters => {
  const [onC, offC] = automatic ? [valueOf('heaterOnC'), valueOf('heaterOffC')] : [valueOf('heaterBlockC') - backBelowLimitK, valueOf('heaterBlockC')]
  const zone = (before: HeaterZone, celsius: number, share: number): HeaterZone => {
    const on = celsius < onC || before.on && celsius < offC, kw = on ? 1_000 * valueOf('leadHeaterMw') * share * (automatic ? 1 : asked) : 0
    return { ...before, on, takesKw: buses.map(live => live ? kw / 2 : 0) }
  }
  return { ring: zone(heaters.ring, ringC, 1 - bottomShare), bottom: zone(heaters.bottom, bottomC, bottomShare) }
}

const zoneKw = ({ takesKw }: HeaterZone): number => takesKw[0]! + takesKw[1]!
/** The heat follows the current. */
export const warmHeaters = ({ ring, bottom }: Heaters, seconds: number): Heaters => {
  const lagS = valueOf('heaterLagS'), zone = (before: HeaterZone): HeaterZone => ({ ...before, givesKw: (before.givesKw + zoneKw(before) * seconds / lagS) / (1 + seconds / lagS) })
  return { ring: zone(ring), bottom: zone(bottom) }
}
export const heatersTakeKw = ({ ring, bottom }: Heaters): readonly [number, number] => [ring.takesKw[0]! + bottom.takesKw[0]!, ring.takesKw[1]! + bottom.takesKw[1]!]
/** Heat in the rods above that of the lead around them, kJ. */
export const heatersKj = ({ ring, bottom }: Heaters): number => valueOf('heaterLagS') * (ring.givesKw + bottom.givesKw)
