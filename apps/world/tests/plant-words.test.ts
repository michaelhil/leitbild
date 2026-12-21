// Where a plant's values go: the checker (form-answers.ts) offers each variable of a plant of its loops as a word of the
// plant, and the plugin takes it there, as a value the plant starts with, as start-overrides' valueOverrides say one. A
// value written where the checker offers it compiles; one the checker refuses is refused.
import { faults } from '@shared/components'
import { expect, test } from 'bun:test'
import { worldPlugins } from '../src/app-assembly.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { processPlantUnitPluginDataSchema } from '../src/plugins/process-plant/model.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { worldForm } from '../src/scenes/definitions.ts'
import { plantAt, refusalOf, sceneOf } from './fixtures/scene.ts'

const plant = plantAt('Unit 1', 11.4, 59.1)
const withSet = (set: object) => sceneOf({ id: 'plant-words', parts: { unit: { ...plant, set: { ...plant.set, ...set } } } })
const started = async (set: object) => {
  const compiled = await compileScene(withSet(set), worldPlugins, { routing: createDirectRoutingAdapter() })
  return processPlantUnitPluginDataSchema.parse(compiled.initialObjects.find(object => object.id === 'unit')!.pluginData).operatingPoint
}

test('a variable set on a plant, where the checker offers it, compiles as a value the plant starts with', async () => {
  const values = { 'chargingPumpB.running': true, 'letdownValve.positionFraction': 0.4 }
  expect(faults(withSet(values).arranged, worldForm.answers)).toEqual([])
  expect((await started(values)).valueOverrides).toEqual(values)
  // The same values in start-overrides start it the same; one set on the plant is said over one in start-overrides.
  expect((await started({ 'start-overrides': { valueOverrides: values } })).valueOverrides).toEqual(values)
  expect((await started({ 'start-overrides': { valueOverrides: values }, 'letdownValve.positionFraction': 0.5 })).valueOverrides).toEqual({ ...values, 'letdownValve.positionFraction': 0.5 })
  expect(await started({})).not.toHaveProperty('valueOverrides')
})

test('a word the checker refuses on a plant is refused, as the checker says it', async () => {
  expect(await refusalOf(withSet({ 'no.such.variable': 1 }), worldPlugins)).toStartWith('parts.unit.set.no.such.variable: ')
})
