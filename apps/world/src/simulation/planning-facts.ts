import { planningProjectionInputSchema, planningProjectionOutputSchema } from '@leitbild/contracts'
import { defineSimulationQueryCapability } from './capabilities.ts'

/**
 * A plugin's planning projection, `world.<plugin>.planning-basis`. Only World core's
 * planning facts query reads it; the plugin owns every fact, its unit and basis.
 */
export const planningProjectionCapability = (id: string) => defineSimulationQueryCapability({
  id,
  title: 'Project planning facts',
  description: 'World-owned read of this plugin\'s planning subjects. index lists every subject without costly estimates; facts reads the named subjects together, each value with its unit, basis and simulation time. Unknown locators are left out.',
  audience: 'system',
  input: planningProjectionInputSchema,
  output: planningProjectionOutputSchema,
})
