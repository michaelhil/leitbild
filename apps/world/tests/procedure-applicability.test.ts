import { expect, test } from 'bun:test'
import { assertPwrReferenceProcedureTarget } from '../src/plugins/process-plant/procedure-applicability.ts'
import { createPwrReferencePlantDefinition } from '../src/plugins/process-plant/plant-definitions.ts'
import { pluginIdSchema } from '../src/core/model/index.ts'
import { procedureSources } from '../src/procedure-sources.ts'

const definition = createPwrReferencePlantDefinition({ id: 'target' })
const target = { pluginId: pluginIdSchema.parse('process-plant'), pluginData: { type: 'process-plant', schemaVersion: 1,
  model: definition.model, operatingPoint: definition.operatingPoint, automation: definition.automation, electricalPorts: [] } }

test('native archive source has mandatory owner admission and accepts only its actual reference configuration', () => {
  expect(procedureSources[0]!.assertTargetApplicable).toBeFunction()
  expect(() => assertPwrReferenceProcedureTarget(target)).not.toThrow()
  for (const pluginId of ['fixture', 'electric-grid']) expect(() => assertPwrReferenceProcedureTarget({ ...target, pluginId: pluginIdSchema.parse(pluginId) })).toThrow('actual Process Plant')
  for (const pluginData of [
    { ...target.pluginData, model: { ...definition.model, ref: 'process-plant.ld01' } },
    { ...target.pluginData, model: { ...definition.model, parameters: { loopCount: 2 } } },
    { ...target.pluginData, operatingPoint: { ref: 'other-initialization' } },
    { ...target.pluginData, operatingPoint: { ...definition.operatingPoint, valueOverrides: { 'core.powerMw': 0 } } },
    { ...target.pluginData, automation: { ref: 'custom-automation' } },
  ]) expect(() => assertPwrReferenceProcedureTarget({ ...target, pluginData })).toThrow('unmodified four-loop')
})
