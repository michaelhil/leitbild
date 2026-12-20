import { describe, expect, test } from 'bun:test'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { sceneOf } from './fixtures/scene.ts'
import { electricGridPlugin } from '../src/plugins/electric-grid/plugin.ts'
import { describeElectricGridPhysicalTargets } from '../src/plugins/electric-grid/physical-targets.ts'
import { physicalTargetsDigest } from '../src/core/plugins/physical-targets.ts'

const gridObject = async () => (await compileScene(sceneOf({ id: 'physical-grid-targets', parts: { 'physical-target-test': {
  is: 'halden-four-unit-grid', label: 'Physical target owner', at: { lon: 11.48, lat: 59.08 }, set: { start: 'norway.summer-night-low', automation: 'frequency.nordic-2025' },
} } }), [electricGridPlugin], { routing: createDirectRoutingAdapter() })).initialObjects[0]!

describe('Grid-owned physical correspondence', () => {
  test('describes the structural graph and actual yard anchor without loading a simulator', async () => {
    const owner = await gridObject()
    const description = await describeElectricGridPhysicalTargets(owner)
    expect(description.objectId).toBe(owner.id)
    expect(description.modelRef).toBe('electric-grid.halden.four-unit')
    expect(physicalTargetsDigest(description)).toBe('0d3e28fed78e39906c86ca35e8e122231a23c32c803324ebe0511c6079edb381')
    expect(description.subjects).toHaveLength(6405)
    const subjects = new Map(description.subjects.map(subject => [subject.id, subject]))
    expect(subjects.get('bus:curated-halden-pwr-switchyard@420')?.location).toEqual([11.48, 59.08])
    for (const destination of ['hasle', 'tegneby']) for (const circuit of [1, 2, 3]) expect(subjects.has(`branch:curated-halden-pwr-${destination}-${circuit}`)).toBe(true)
    for (const unit of [1, 2, 3, 4]) expect(subjects.has(`unit-${unit}-420kv`)).toBe(true)
  })

  test('operating conditions do not change structural identity, while a different graph does', async () => {
    const owner = await gridObject()
    const before = await describeElectricGridPhysicalTargets(owner)
    const changedPoint = { ...owner, pluginData: { ...owner.pluginData as Record<string, unknown>, operatingPoint: { ref: 'electric-grid.norway.winter-weekday-peak' } } }
    expect(physicalTargetsDigest(await describeElectricGridPhysicalTargets(changedPoint))).toBe(physicalTargetsDigest(before))
    const otherModel = { ...owner, pluginData: { ...owner.pluginData as Record<string, unknown>, model: { ref: 'electric-grid.norway.transmission' } } }
    const other = await describeElectricGridPhysicalTargets(otherModel)
    expect(physicalTargetsDigest(other)).not.toBe(physicalTargetsDigest(before))
    expect(other.subjects.some(subject => subject.id === 'bus:curated-halden-pwr-switchyard@420')).toBe(false)
  })
})
