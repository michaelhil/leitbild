import { z } from 'zod'
import { fieldworkConfigSchema } from '../../../engines/dispatch/laws/config-validation.ts'
import { fieldworkRuntimeStateSchema } from '../engine/objects.ts'

/**
 * What the Fieldwork runtime keeps beside the canonical objects, never
 * journaled: the configuration in force and its revision, the next serial
 * of the unit and task ids it gives, how many unit orders it refused, and the engine's per-cycle values (scene
 * time, leg progress with the leg it measures, failed reflex attempts, fire
 * received by each unit, when it last fired and was last hit, the last
 * engagement step, and each track's last fire-control fix).
 * Saved with every checkpoint and scene copy, and read back on connect.
 */
export const savedStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  config: fieldworkConfigSchema,
  serials: z.object({ unit: z.number().int().positive(), task: z.number().int().positive() }).strict(),
  /** The unit orders refused since the scene began (world.fieldwork.outcomes). */
  ordersRefused: z.number().int().nonnegative().default(0),
  engine: fieldworkRuntimeStateSchema,
}).strict()
export type SavedState = z.output<typeof savedStateSchema>
