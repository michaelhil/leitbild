import { createHash } from 'node:crypto'
import { rulesDigest, type CompiledPlant } from '../plant-kit.ts'

/**
 * Which LFR-01 a save or a kept start is of: its calculation (the graph, its kinds and its values at full power) and its
 * rules, the alarms and trips. A save made with other rules does not run on: an alarm of the same name that asked for
 * something else then would stand in it as if it still did.
 */
export const plantVersion = (plant: CompiledPlant): string => createHash('sha256').update(`${plant.modelDigest}\n${rulesDigest(plant.automation)}`).digest('hex')
