import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { ActorId, AlertState, IsoTimestamp, OperationalObject } from '../src/core/model/index.ts'
import type { WorldPlugin } from '../src/core/plugins/protocol.ts'
import type { SceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import { assembleSceneContext } from '../src/features/displays/context/scene-context.ts'
import { createFixtureObject, fixturePlugin } from './fixtures/fixture-plugin.ts'
import { createRoleSceneRegistry } from './fixtures/role-scenes.ts'
import { sceneOf } from './fixtures/scene.ts'
import { geoPointFromLonLat } from '../src/core/model/index.ts'
import { weatherAdvisories } from '../src/engines/weather/laws/conditions.ts'
import { weatherItemSchema, weatherPluginConfigSchema, weatherPluginDataSchema } from '../src/engines/weather/laws/model.ts'
import { weatherPlugin } from '../src/plugins/weather/plugin.ts'
import { createWeatherObject } from '../src/plugins/weather/scene.ts'

// The scene context (plan v3.1 §2.4, architecture A4): its line rules and caps, and
// one number, one source: nothing from a presentation summary or field reaches it.

const written = sceneOf({ id: 'context-run', label: 'Context drill', parts: {
  base: { is: 'fixture-site', label: 'Base', at: { lon: 10.7387, lat: 59.9365 } },
  'task-north': { is: 'fixture-task', label: 'North pickup', at: { lon: 10.7874, lat: 59.946 }, set: { priority: 'high' } },
  'task-south': { is: 'fixture-task', label: 'South pickup', at: { lon: 10.7874, lat: 59.846 }, set: { priority: 'low' } },
  ...Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`u${index}`, { is: 'fixture-unit', label: `Unit ${index}`, at: { lon: 10.7 + index / 100, lat: 59.9 }, set: { speedMps: 13.37 } }])),
} })
const person = { id: 'actor:human:context' as ActorId, label: 'Context', role: 'operator' as const }
const at = '2026-01-01T08:00:00.000Z' as IsoTimestamp
const alert = (id: string, extra: Partial<AlertState> = {}): AlertState => ({ id, kind: 'k', severity: 'warning', message: `Message ${id}`, raisedAt: at, acknowledged: false, ...extra })

let registry: SceneRegistry
let scene: SceneRuntime
beforeAll(async () => {
  registry = await createRoleSceneRegistry([written])
  scene = await registry.create({ preparedId: 'context-run' })
  await scene.setClock({ paused: true })
})
afterAll(async () => { await registry.shutdown() })

const contextFor = async (change: { objects?: (objects: ReadonlyArray<OperationalObject>) => ReadonlyArray<OperationalObject>; plugins?: ReadonlyArray<WorldPlugin>; dashboards?: ReadonlyArray<{ scope: string; pins: number }> } = {}) => {
  const objects = scene.snapshot().objects
  return await assembleSceneContext({
    title: 'Context drill', objects: change.objects?.(objects) ?? objects,
    clock: scene.snapshot().clock, plugins: change.plugins ?? scene.plugins(), port: scene.observations(person), dashboards: change.dashboards ?? [],
  })
}

describe('Scene context', () => {
  test('a header, up to 8 assets worst first with their lead refs, then a line per category for every other object', async () => {
    const withAlerts = (objects: ReadonlyArray<OperationalObject>) => objects.map(object =>
      object.id === 'u7' ? { ...object, alerts: [alert('a1', { severity: 'critical', priority: 'alarm', firstOut: { group: 'g', rank: 1 } }), alert('a2', { acknowledged: true })] }
        : object.id === 'u9' ? { ...object, alerts: [alert('a3', { priority: 'caution' })] }
          : object.id === 'u10' ? { ...object, alerts: [alert('a4')] } : object)
    const context = await contextFor({ objects: withAlerts })
    const lines = context.text.split('\n')
    expect(context).toMatchObject({ at: scene.snapshot().clock!.currentTime, clock: 'simulation' })
    expect(lines[0]).toBe(`Context drill · simulation time ${scene.snapshot().clock!.currentTime} · PAUSED`)
    const assets = lines.filter(entry => /^- u\d+ /.test(entry))
    expect(assets).toHaveLength(8)
    expect(assets.slice(0, 3).map(entry => entry.split(' · ')[0])).toEqual(['- u7', '- u9', '- u10'])
    expect(assets[0]).toBe('- u7 · Unit 7 · available · alerts 2 (1 unacknowledged, worst alarm): Message a1 (first out) · lead: u7#speed, u7#status')
    expect(assets[2]).toContain('worst warning (priority not declared)): Message a4')
    // All acknowledged reads as alerts in force, never as handled.
    expect((await contextFor({ objects: objects => objects.map(object => object.id === 'u7' ? { ...object, alerts: [alert('a2', { acknowledged: true })] } : object) })).text)
      .toContain('- u7 · Unit 7 · available · alerts 1 (worst warning (priority not declared)): Message a2 ·')
    expect(assets[3]).toBe('- u0 · Unit 0 · available · no alerts · lead: u0#speed, u0#status')
    expect(lines).toContain('- Units (fixture): 3 · available 3')
    expect(lines).toContain('- Tasks (fixture): 2 · open 2')
    expect(lines).toContain('- Sites (fixture): 1 · open 1')
    expect(lines.at(-1)).toBe('Dashboards: none stored (each scope shows World\'s default)')
    // A4: the scopes that hold pins, as dashboards.ts names them.
    expect((await contextFor({ dashboards: [{ scope: 'scene', pins: 3 }, { scope: 'u7', pins: 1 }] })).text.split('\n').at(-1))
      .toBe('Dashboards stored: scene (3 pins), u7 (1 pin); other scopes show World\'s default')
  })

  test('takes no number from a presentation summary or field', async () => {
    const { text } = await contextFor()
    // The fixture presents each unit's speed as a field, "13.37 m/s"; the context's words come from presentation only.
    expect(text).not.toContain('13.37')
    expect(text).not.toContain('m/s')
  })

  test('adds one fenced guidance line per plugin and a line per record-only plugin', async () => {
    const records = { ...fixturePlugin, descriptor: { ...fixturePlugin.descriptor, id: 'records', name: 'Records' }, presentation: { ...fixturePlugin.presentation, categories: [] } } as WorldPlugin
    const guided = { ...fixturePlugin, knowledge: { wikiRefs: [], guidance: 'Read the unit\'s status before its speed.' } }
    const lines = (await contextFor({ plugins: [guided, records] })).text.split('\n')
    expect(lines).toContain('- Records (records): records, no operational objects')
    expect(lines).toContain('```guidance fixture: Read the unit\'s status before its speed.```')
  })

  test('holds 40 lines and 8,000 characters: categories give way first, named by count', async () => {
    const many: WorldPlugin = {
      ...fixturePlugin,
      descriptor: { ...fixturePlugin.descriptor, id: 'many' },
      presentation: {
        categories: Array.from({ length: 60 }, (_, index) => ({ id: `c${index}`, label: `Category ${index} ${'x'.repeat(150)}`, emptyLabel: 'none', matches: () => false })),
        presentObject: object => ({ categoryId: `c${Number(object.id.split('-')[1])}`, icon: 'i', color: '#000', summary: 'unused', fields: [] }),
      },
    }
    const objects = Array.from({ length: 60 }, (_, index) => ({ ...createFixtureObject({ type: 'site', id: `site-${index}` as never, label: `Site ${index}`, position: [10, 59] }, { at, objectById: () => undefined }), pluginId: 'many' as never }))
    const { text } = await assembleSceneContext({ title: 'Many', objects, clock: scene.snapshot().clock, plugins: [many], port: scene.observations(person), dashboards: [] })
    const lines = text.split('\n')
    expect(lines.length).toBeLessThanOrEqual(40)
    expect(text.length).toBeLessThanOrEqual(8_000)
    expect(lines.find(entry => entry.startsWith('+'))).toMatch(/^\+\d+ more categories/)
    expect(lines.every(entry => entry.length <= 400)).toBe(true)
  })

  test('a weather advisory counts apart as in force with its worst message, never as unacknowledged, yet ranks its probe first (R42a, R43, G1)', async () => {
    const probe = createWeatherObject(weatherItemSchema.parse({ plugin: 'weather', type: 'weather_probe', id: 'weather-probe-halden', label: 'Halden probe', point: geoPointFromLonLat(11.39, 59.12).coordinates }), at, weatherPluginConfigSchema.parse({}), at)
    const state = weatherPluginDataSchema.parse(probe.pluginData).sample.state
    // A hazard: visibility under the hazard rung, so one hazard and one adverse advisory hold.
    const advisories = weatherAdvisories(probe, { ...state, atmosphere: { ...state.atmosphere, visibilityM: 500 } }, at)
    expect(advisories.map(alert => [alert.advisory, alert.acknowledged, alert.priority])).toEqual([[true, false, 'warning'], [true, false, 'caution']])
    const calm = { ...probe, id: 'calm' as never, label: 'Calm probe' }
    const port = { declarations: async () => [], read: async () => ({ observations: [], unknown: [], refused: [], leads: [[]] }), topology: async () => { throw new Error('unused') } }
    const { text } = await assembleSceneContext({ title: 'Fog', objects: [calm, { ...probe, alerts: advisories }], clock: scene.snapshot().clock, plugins: [weatherPlugin], port: port as never, dashboards: [] })
    const assets = text.split('\n').filter(line => /^- (weather-probe-halden|calm) /.test(line))
    expect(assets[0]).toStartWith('- weather-probe-halden · Halden probe · ')
    expect(assets[0]).toContain(`· 2 advisories in force (worst warning): ${advisories[0]!.message} ·`)
    expect(assets[0]).not.toContain('unacknowledged')
    expect(assets[1]).toContain('calm · Calm probe · ')
  })
})

