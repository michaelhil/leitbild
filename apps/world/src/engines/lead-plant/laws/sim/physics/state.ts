import { z } from 'zod'
import { primarySchema, startPrimary } from './primary.ts'
import { startSteam, steamSchema } from './steam.ts'

/** All a unit's calculation remembers, one plain object: saving it saves everything. */
export const physicsStateSchema = z.object({ primary: primarySchema, steam: steamSchema }).strict()
export type PhysicsState = z.infer<typeof physicsStateSchema>
/** Full power, steady. */
export const startState = (): PhysicsState => {
  const primary = startPrimary()
  return { primary, steam: startSteam(primary.lead.hotC) }
}
