import { z } from 'zod'
import { defineSimulationQueryCapability } from '../../simulation/capabilities.ts'
import type { SimulationCapability } from '../../simulation/protocol.ts'

export const MARITIME_VESSELS = 'world.maritime.vessels'
export const maritimeCapabilities: ReadonlyArray<SimulationCapability> = [defineSimulationQueryCapability({
  id: MARITIME_VESSELS, title: 'Read where the vessels are and what they do',
  description: 'Every vessel with its place, heading, speed, what it does now, its next berth and when it is there; whether it is guided, when a drawn curve moves it and no law; and what the law that sails it leaves out.',
  input: z.object({}).strict(), output: z.record(z.string(), z.unknown()), searchTerms: ['vessel', 'ship', 'ferry', 'boat', 'skip', 'ferje', 'ferge'],
})]
