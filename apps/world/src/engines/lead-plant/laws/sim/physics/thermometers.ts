import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'

// Thermometers that give no reading. Whoever goes by one holds what it last showed, and says so; none changes to another one by itself.

/** The four that this can happen to, by the order that makes it so: core outlet A and B, core inlet, bottom of the pool. */
export const silentPaths = ['CORE.outletASilent', 'CORE.outletBSilent', 'CORE.inletSilent', 'COLD.bottomSilent'] as const
export type Four<T> = readonly [T, T, T, T]

/** What the controllers go by in place of a thermometer that gave no reading, and for how many seconds it has given one again. Null while they simply go by what it shows. */
export const heldSchema = z.object({ heldC: z.number(), backS: z.number().nonnegative() }).strict().nullable()
export type Held = z.infer<typeof heldSchema>

/** The last reading stays while there is none and until there has been one again for some seconds. From there it runs to the new one slowly, so that no controller gets a jump. */
export const holdReading = (held: Held, silent: boolean, showsC: number, seconds: number): Held => {
  if (silent) return { heldC: held?.heldC ?? showsC, backS: 0 }
  if (held === null) return null
  const backS = held.backS + seconds, offC = showsC - held.heldC, mostC = valueOf('thermometerBackCPerMin') / 60 * seconds
  if (backS < valueOf('thermometerBackS')) return { ...held, backS }
  return Math.abs(offC) <= mostC ? null : { heldC: held.heldC + Math.sign(offC) * mostC, backS }
}
/** There is nothing to go by yet. */
export const onHold = (held: Held): boolean => held !== null && held.backS < valueOf('thermometerBackS')
