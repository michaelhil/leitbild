// What the process-plant plugin answers about the plants of a scene (packages/components, Plugin): the schema it checks a
// plant's settings with (packages/components/src/common/pwr), which its words and the shapes describe gives are read from
// (core/scenes/words.ts); what is wrong with a plant's settings taken together; and what a plant can be told. All of it is
// read from the plugin's catalog, its actions and the plants its reference model makes; nothing is written down twice.
import { z } from 'zod'
import type { PluginAnswers, PluginRole } from '../../core/plugins/protocol.ts'
import { pwrReferenceParametersSchema } from '../../engines/plant/laws/assembly/pwr-reference-assembly.ts'
import { processPlantActions } from '../../engines/plant/laws/actions.ts'
import { processPlantAiOperationSchema, processPlantCoolingWaterSchema, processPlantStartOverridesSchema } from '../../engines/plant/laws/config.ts'
import { processPlantPluginId } from '../../engines/plant/laws/model.ts'
import { compileProcessPlant } from '../../engines/plant/laws/plant-compiler.ts'
import {
  processPlantDefinitionCatalog,
  processPlantPwrFullPowerOperatingPointRef,
  processPlantPwrReferenceAutomationRef,
  processPlantPwrReferenceModelRef,
} from '../../engines/plant/laws/plant-definitions.ts'

/** The role of a plant of the reference model. */
export const PLANT = 'power-plant'

/** The variables a scene may write of a plant with this many loops, each with the schema a value of it is checked with and
 *  what it is. */
const writable = (loopCount: number): ReadonlyMap<string, z.ZodType> => {
  const { graph } = compileProcessPlant({
    id: `pwr-${loopCount}-loops`,
    model: { ref: processPlantPwrReferenceModelRef, parameters: { loopCount } },
    operatingPoint: { ref: processPlantPwrFullPowerOperatingPointRef },
    automation: { ref: processPlantPwrReferenceAutomationRef },
  })
  return new Map(graph.signalBindings.filter(binding => binding.writable).map(binding => {
    const range = binding.limits?.hardRange
    const takes = binding.unit === 'boolean' ? z.boolean()
      : range !== undefined ? z.number().min(range.min).max(range.max)
      : binding.unit === 'fraction' ? z.number().min(0).max(1)
      : z.number()
    // What it is, in the binding's words, and what its number counts.
    const unit = binding.unit === 'boolean' ? '' : binding.unit === 'fraction' ? ', a fraction from 0 to 1' : `, in ${binding.unit}`
    return [String(binding.path), takes.describe(`${binding.description ?? binding.label}${unit}`)]
  }))
}

/**
 * What the plugin says of every plant: `own`, how many loops it has, where it starts and what holds it there, its
 * automation, its cooling water, and how an assistant operates it (a catalog entry is named as a scene names it, without
 * the plugin's name); `variables`, those a scene may write, for each loop count the reference model builds a plant of (those
 * the plant component allows, its loops in the library, to which a test holds the model: tests/scene-form.test.ts); and
 * `settings`, the schema a plant is checked with: its own words, and every variable of a plant of any loop count.
 */
const readPlant = () => {
  const { minValue: low, maxValue: high } = pwrReferenceParametersSchema.shape.loopCount
  if (low === null || high === null) throw new Error('the reference model does not say how many loops it builds')
  const variables = new Map(Array.from({ length: high - low + 1 }, (_, i) => [low + i, writable(low + i)] as const))
  const catalog = processPlantDefinitionCatalog()
  const ofModel = (entries: ReadonlyArray<{ readonly id: string; readonly compatibleModelRefs: ReadonlyArray<string> }>) =>
    z.enum(entries.filter(entry => entry.compatibleModelRefs.includes(processPlantPwrReferenceModelRef)).map(entry => entry.id.slice(processPlantPluginId.length + 1)))
  const own = {
    loops: pwrReferenceParametersSchema.shape.loopCount.describe('Primary loops, a whole number; a plant of each count has variables of its own'),
    start: ofModel(catalog.operatingPoints).describe('Operating point it starts at'),
    'start-overrides': processPlantStartOverridesSchema.optional().describe('Values of the operating point it starts at, set otherwise'),
    automation: ofModel(catalog.automations).optional().describe('Automation'),
    'cooling-water': processPlantCoolingWaterSchema.optional().describe('Where its cooling water comes from'),
    aiOperation: processPlantAiOperationSchema.optional().describe('How an assistant operates it: directly, or by proposing'),
  }
  const every: Record<string, z.ZodType> = {}
  for (const ofCount of variables.values()) for (const [path, takes] of ofCount) every[path] ??= takes.optional()
  return { own, variables, settings: z.object({ ...own, ...every }).strict() }
}
let read: ReturnType<typeof readPlant> | undefined
/** Read once, when the form is first read. */
const plant = () => read ??= readPlant()

/** The role it plays, with the schema it checks a plant with, made when the form is first read. */
export const processPlantPlays: Readonly<Record<string, PluginRole>> = {
  [PLANT]: { as: 'plant', at: true, get settings() { return plant().settings } },
}

/** The process-plant plugin's other answers (WorldPlugin.answers). */
export const processPlantAnswers: PluginAnswers = {
  // Its loops (in force: the component's, unless the scene sets them) are a whole number, and each variable it sets is one
  // of a plant of its own loops.
  whole: (_, set, roles) => {
    if (!roles.includes(PLANT)) return undefined
    const { own, variables, settings } = plant(), its = variables.get(set.loops as number)
    if (its === undefined) return 'loops is a whole number'
    const foreign = Object.keys(set).filter(word => Object.hasOwn(settings.shape, word) && !Object.hasOwn(own, word) && !its.has(word))
    return foreign.length === 0 ? undefined : `a plant of ${set.loops} loops has no ${foreign.join(', ')}`
  },
  tells: (_, roles) => roles.includes(PLANT) ? processPlantActions.map(action => action.id) : undefined,
}
