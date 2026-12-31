import { describe, expect, test } from 'bun:test'
import { worldPlugins } from '../src/app-assembly.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { processPlantPluginId } from '../src/plugins/process-plant/model.ts'
import { atmosphereAt, weatherInfluences } from '../src/engines/weather/laws/influence.ts'
import { weatherPluginConfigSchema, weatherPluginId } from '../src/engines/weather/laws/model.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene } from '../src/scenes/definitions.ts'

const scene = builtinScene('halden-normal-operation'), { arranged: quiet, told } = scene
const { arranged: offsite } = builtinScene('halden-offsite-power-restoration')
/** The scene as World compiles it: the weather and the plants as their plugins make them. */
const compiled = await compileScene(scene, worldPlugins, { routing: createDirectRoutingAdapter() })

// The walkthrough scene: the loss-of-offsite-power demo's setup with
// nothing scheduled, plus a rain shower that drifts over the units.
describe('Halden: normal operation', () => {
  test('keeps the offsite demo\'s units, grid, connections, start time and view', () => {
    expect(quiet.label).toBe('Halden: normal operation')
    const plants = Object.entries(offsite.parts).filter(([, thing]) => ['pwr', 'halden-four-unit-grid'].includes(thing.is))
    expect(plants).toHaveLength(5)
    for (const [id, thing] of plants) expect(quiet.parts[id]).toEqual(thing)
    expect(quiet.connections).toEqual(offsite.connections)
    expect(quiet.conditions.date).toBe(offsite.conditions.date!)
    expect(quiet.opens).toEqual(offsite.opens)
  })

  test('schedules nothing: no events and nothing said, so no brief, fault or guidance', () => {
    expect([quiet.events, told.says]).toEqual([undefined, undefined])
  })

  test('moves a rain shower over the four units and on past them', () => {
    const baseline = weatherPluginConfigSchema.parse(compiled.pluginConfigs[weatherPluginId]).atmosphere
    const entries = weatherInfluences(compiled.initialObjects)
    const units = compiled.initialObjects.filter(object => object.pluginId === processPlantPluginId).map(object => object.spatial.position!.point)
    expect(units).toHaveLength(4)
    const rainAt = (seconds: number): number[] => units.map(point => atmosphereAt(
      baseline, entries, point, new Date(Date.parse(compiled.world.startsAt) + seconds * 1000).toISOString(),
    ).atmosphere.precipitation.intensityMmPerHour)
    expect(rainAt(0).every(rain => rain === 0)).toBe(true)
    expect(rainAt(900).every(rain => rain > 5)).toBe(true)
    expect(rainAt(2700).every(rain => rain === 0)).toBe(true)
  })
})
