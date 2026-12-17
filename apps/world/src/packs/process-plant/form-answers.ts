// What the process-plant plugin answers about the plants of a scene (packages/components, Plugin): the words it adds to
// the settings of a `pwr` (packages/components/src/common/pwr), what is wrong with a plant's settings taken together, and
// what a plant can be told. All of it is read from the plugin's catalog, its actions and the plants its reference model
// makes; nothing is written down twice.
import type { Offered, Plugin, Settings } from '@shared/components'
import { pwrReferenceParametersSchema } from './assembly/pwr-reference-assembly.ts'
import { processPlantActions } from './actions.ts'
import { processPlantPackId } from './model.ts'
import { compileProcessPlant } from './plant-compiler.ts'
import {
  processPlantDefinitionCatalog,
  processPlantPwrFullPowerOperatingPointRef,
  processPlantPwrReferenceAutomationRef,
  processPlantPwrReferenceModelRef,
} from './plant-definitions.ts'

/** The component a plant of the reference model is. */
const PLANT = 'pwr'

const once = <T>(make: () => T): (() => T) => { let made: { value: T } | undefined; return () => (made ??= { value: make() }).value }

/** Every loop count the reference model builds a plant of: those the plant component allows (its loops, in the library),
 *  to which a test holds the model (tests/scene-form.test.ts). */
const loopCounts = once(() => {
  const { minValue: low, maxValue: high } = pwrReferenceParametersSchema.shape.loopCount
  if (low === null || high === null) throw new Error('the reference model does not say how many loops it builds')
  return Array.from({ length: high - low + 1 }, (_, i) => low + i)
})

/** The variables a scene may write of a plant with this many loops, each as a setting takes it; made once per count. */
const writable = (() => {
  const made = new Map<number, ReadonlyMap<string, Offered>>()
  return (count: number): ReadonlyMap<string, Offered> => {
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
      const takes: Offered = binding.unit === 'boolean' ? { values: [true, false] }
        : range !== undefined ? { allowed: [range.min, range.max] }
        : binding.unit === 'fraction' ? { allowed: [0, 1] }
        : { holds: 'number' }
      return [String(binding.path), takes] as const
    }))
    made.set(count, variables)
    return variables
  }
})()

/** What the plugin says of every plant: where it starts and what holds it there, its automation, its cooling water, and
 *  how an assistant operates it. A catalog entry is named as a scene names it, without the plugin's name. */
const ownWords = once((): Readonly<Record<string, Offered>> => {
  const catalog = processPlantDefinitionCatalog()
  const ofModel = (entries: ReadonlyArray<{ readonly id: string; readonly compatibleModelRefs: ReadonlyArray<string> }>) =>
    entries.filter(entry => entry.compatibleModelRefs.includes(processPlantPwrReferenceModelRef)).map(entry => entry.id.slice(processPlantPackId.length + 1))
  return {
    start: { values: ofModel(catalog.operatingPoints), label: 'Operating point it starts at' },
    'start-overrides': { holds: 'table', label: 'Values of the operating point it starts at, set otherwise' },
    automation: { values: ofModel(catalog.automations), label: 'Automation' },
    'cooling-water': { holds: 'text', label: 'Where its cooling water comes from' },
    aiOperation: { values: ['direct', 'propose'], label: 'How an assistant operates it: directly, or by proposing' },
  }
})

/** The words of a plant: its own, and every variable a plant of any loop count lets a scene write. */
const plantWords = once((): Readonly<Record<string, Offered>> => {
  const variables: Record<string, Offered> = {}
  for (const count of loopCounts()) for (const [path, takes] of writable(count)) variables[path] ??= takes
  return { ...ownWords(), ...variables }
})

/** The process-plant plugin's answers (WorldPack.answers). */
export const processPlantAnswers: Omit<Plugin, 'id' | 'plays'> = {
  words: is => is === PLANT ? plantWords() : undefined,
  // Its loops (in force: the component's, unless the scene sets them) are a whole number, and each variable it sets is one
  // of a plant of its own loops.
  whole: (is: string, set: Settings) => {
    if (is !== PLANT) return undefined
    const count = set.loops
    if (typeof count !== 'number' || !Number.isInteger(count)) return 'loops is a whole number'
    const own = ownWords(), every = plantWords(), variables = writable(count)
    const foreign = Object.keys(set).filter(word => Object.hasOwn(every, word) && !Object.hasOwn(own, word) && !variables.has(word))
    return foreign.length === 0 ? undefined : `a plant of ${count} loops has no ${foreign.join(', ')}`
  },
  tells: is => is === PLANT ? processPlantActions.map(action => action.id) : undefined,
}
