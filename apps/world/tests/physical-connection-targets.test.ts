import { expect, test } from 'bun:test'
import { compileScene } from '../src/core/scenes/compile.ts'
import { processPlantPlugin } from '../src/plugins/process-plant/plugin.ts'
import { describeProcessPlantPhysicalTargets } from '../src/plugins/process-plant/physical-targets.ts'
import { physicalDesignTargets } from '../src/plugins/physical-layout/targets.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { plantAt, sceneOf } from './fixtures/scene.ts'

test('physical Designs opt into exact owner graph connections without changing retained component-only coverage', async () => {
  const compiled = await compileScene(sceneOf({ id: 'targets-test', parts: { 'targets': plantAt('Targets', 11.47, 59.087) } }), [processPlantPlugin], { routing: createDirectRoutingAdapter() })
  const owner = compiled.initialObjects.find(object => object.id === 'targets')!, description = describeProcessPlantPhysicalTargets(owner)
  expect(physicalDesignTargets(description, false)).toBe(description.subjects)
  const all = physicalDesignTargets(description, true)
  expect(all.length).toBe(description.subjects.length + description.connections!.length)
  const surge = description.connections!.find(connection => connection.id === 'pressurizer-surge-line')!
  expect(surge.from).toEqual({ subjectId: 'core', port: 'hotLegA' }); expect(surge.to).toEqual({ subjectId: 'pressurizer', port: 'surgeLine' })
  expect(surge.kind).toBe('fluidFlow')
  expect(description.subjects.some(subject => subject.id === surge.id)).toBe(false)
  expect(new Set(all.map(subject => subject.id)).size).toBe(all.length)
})
test('unsupported or ambiguous graph target identities are refused explicitly', () => {
  const data = { objectId: 'owner', modelRef: 'model', subjects: [{ id: 'same', label: 'Pump', kind: 'centrifugalPump' }] }
  expect(() => physicalDesignTargets(data, true)).toThrow('does not supply')
  expect(() => physicalDesignTargets({ ...data, connections: [{ id: 'same', label: 'Line', kind: 'fluidFlow', from: { subjectId: 'same', port: 'out' }, to: { subjectId: 'tank', port: 'in' } }] }, true)).toThrow('ambiguous')
})
