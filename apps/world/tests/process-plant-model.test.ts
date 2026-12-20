import { describe, expect, test } from 'bun:test'
import { objectIdSchema, pluginIdSchema } from '../src/core/model/index.ts'
import { processPlantIdForObject } from '../src/plugins/process-plant/model.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

const unit = {
  id: objectIdSchema.parse('halden-a1'),
  pluginId: pluginIdSchema.parse('process-plant'),
  pluginData: {
    type: 'process-plant',
    schemaVersion: 1,
    model: { ref: 'process-plant.pwr-reference', parameters: {} },
    operatingPoint: { ref: 'process-plant.pwr-full-power' },
    automation: { ref: 'process-plant.pwr-reference' },
    electricalPorts: [],
  },
} as const

describe('Process Plant object identity', () => {
  test('uses the canonical Operational Object id as the Plant id', () => {
    expect(processPlantIdForObject(unit)).toBe('halden-a1')
  })

  test('rejects objects that are not valid Process Plant units', () => {
    expect(processPlantIdForObject({ ...unit, pluginId: pluginIdSchema.parse('weather') })).toBeNull()
    expect(processPlantIdForObject({ ...unit, pluginData: { type: 'process-plant' } })).toBeNull()
  })
})
