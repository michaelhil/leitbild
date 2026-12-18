// What the process-plant plugin answers about the plants of a scene (packages/components, Plugin): the schema it checks a
// plant's settings with (packages/components/src/common/pwr), which its words and the shapes describe gives are read from
// (core/scenes/words.ts); what is wrong with a plant's settings taken together; and what a plant can be told. All of it is
// read from the plugin's catalog, its actions and the plants its reference model makes; nothing is written down twice.
import type { Plugin, Settings } from '@shared/components'
import { z } from 'zod'
import type { PackRole } from '../../core/packs/protocol.ts'
import { pwrReferenceParametersSchema } from './assembly/pwr-reference-assembly.ts'
import { processPlantActions } from './actions.ts'
import { processPlantAiOperationSchema, processPlantCoolingWaterSchema, processPlantStartOverridesSchema } from './config.ts'
import { processPlantPackId } from './model.ts'
import { compileProcessPlant } from './plant-compiler.ts'
import {
  processPlantDefinitionCatalog,
  processPlantPwrFullPowerOperatingPointRef,
  processPlantPwrReferenceAutomationRef,
  processPlantPwrReferenceModelRef,
} from './plant-definitions.ts'

/** The role of a plant of the reference model. */
export const PLANT = 'power-plant'

const once = <T>(make: () => T): (() => T) => { let made: { value: T } | undefined; return () => (made ??= { value: make() }).value }

/** Every loop count the reference model builds a plant of: those the plant component allows (its loops, in the library),
 *  to which a test holds the model (tests/scene-form.test.ts). */
const loopCounts = once(() => {
  const { minValue: low, maxValue: high } = pwrReferenceParametersSchema.shape.loopCount
  if (low === null || high === null) throw new Error('the reference model does not say how many loops it builds')
  return Array.from({ length: high - low + 1 }, (_, i) => low + i)
})

/** The variables a scene may write of a plant with this many loops, each with the schema a value of it is checked with;
 *  made once per count. */
const writable = (() => {
  const made = new Map<number, ReadonlyMap<string, z.ZodType>>()
  return (count: number): ReadonlyMap<string, z.ZodType> => {
    const known = made.get(count)
    if (known !== undefined) return known
    const plant = compileProcessPlant({
      id: `plant:pwr-${count}-loops`,
      model: { ref: processPlantPwrReferenceModelRef, parameters: { loopCount: count } },
      operatingPoint: { ref: processPlantPwrFullPowerOperatingPointRef },
      automation: { ref: processPlantPwrReferenceAutomationRef },
    })
    const variables = new Map(plant.graph.signalBindings.filter(binding => binding.writable).map(binding => {
      const range = binding.limits?.hardRange
      const takes = binding.unit === 'boolean' ? z.boolean()
        : range !== undefined ? z.number().min(range.min).max(range.max)
        : binding.unit === 'fraction' ? z.number().min(0).max(1)
        : z.number()
      return [String(binding.path), takes] as const
    }))
    made.set(count, variables)
    return variables
  }
})()

/** What the plugin says of every plant: how many loops it has, where it starts and what holds it there, its automation,
 *  its cooling water, and how an assistant operates it. A catalog entry is named as a scene names it, without the plugin's
 *  name. */
const own = once(() => {
  const catalog = processPlantDefinitionCatalog()
  const ofModel = (entries: ReadonlyArray<{ readonly id: string; readonly compatibleModelRefs: ReadonlyArray<string> }>) =>
    z.enum(entries.filter(entry => entry.compatibleModelRefs.includes(processPlantPwrReferenceModelRef)).map(entry => entry.id.slice(processPlantPackId.length + 1)))
  return {
    loops: pwrReferenceParametersSchema.shape.loopCount.describe('Primary loops, a whole number; a plant of each count has variables of its own'),
    start: ofModel(catalog.operatingPoints).describe('Operating point it starts at'),
    'start-overrides': processPlantStartOverridesSchema.optional().describe('Values of the operating point it starts at, set otherwise'),
    automation: ofModel(catalog.automations).optional().describe('Automation'),
    'cooling-water': processPlantCoolingWaterSchema.optional().describe('Where its cooling water comes from'),
    aiOperation: processPlantAiOperationSchema.optional().describe('How an assistant operates it: directly, or by proposing'),
  }
})

/** The schema a plant is checked with: its own words, and every variable a plant of any loop count lets a scene write. */
const plantSettings = once(() => {
  const variables: Record<string, z.ZodType> = {}
  for (const count of loopCounts()) for (const [path, takes] of writable(count)) variables[path] ??= takes.optional()
  return z.object({ ...own(), ...variables }).strict()
})

/** The role it plays, with the schema it checks a plant with, made when the form is first read. */
export const processPlantPlays: Readonly<Record<string, PackRole>> = {
  [PLANT]: { as: 'plant', get settings() { return plantSettings() } },
}

/** The process-plant plugin's other answers (WorldPack.answers). */
export const processPlantAnswers: Omit<Plugin, 'id' | 'plays' | 'words' | 'conditions'> = {
  // Its loops (in force: the component's, unless the scene sets them) are a whole number, and each variable it sets is one
  // of a plant of its own loops.
  whole: (_: string, set: Settings, roles) => {
    if (!roles.includes(PLANT)) return undefined
    const count = set.loops
    if (typeof count !== 'number' || !Number.isInteger(count)) return 'loops is a whole number'
    const every = plantSettings().shape, variables = writable(count)
    const foreign = Object.keys(set).filter(word => Object.hasOwn(every, word) && !Object.hasOwn(own(), word) && !variables.has(word))
    return foreign.length === 0 ? undefined : `a plant of ${count} loops has no ${foreign.join(', ')}`
  },
  tells: (_, roles) => roles.includes(PLANT) ? processPlantActions.map(action => action.id) : undefined,
}
