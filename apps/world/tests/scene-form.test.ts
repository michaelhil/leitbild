// The proof of the one form of a scene (packages/components/src/scene.ts): every scenario of Leitbild goes into it and
// comes out with the same content, and compiles to the same beginning.
import { faults, things, type Offered, type Scene, type Settings, type Value } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compileScenarioDefinition } from '../src/core/scenarios/compiler.ts'
import { scenarioDefinitionSchema, type ScenarioDefinition } from '../src/core/scenarios/definition.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { pwrShutdownCoolingCampusPhysicalDesignRef as campus, pwrShutdownCoolingUnitPhysicalDesignRef as unit } from '../src/packs/physical-layout/design.ts'
import { AREA, BUILDING, CALL, CAMPUS, GRIDS, PLANT, PROBE, STANDARD, toScenario, toScene, WANTED } from '../src/core/scenes/form.ts'
import { builtinScenario, builtinScenarioDefinitions } from '../src/scenarios/definitions.ts'

type Raw = Record<string, any>

/** What each thing offers a scene today, written down: what its component.toml has to say when World reads scenes. */
const words = (...w: string[]): Record<string, Offered> => Object.fromEntries(w.map(x => [x, {}]))
const VEHICLE = { ...words('side', 'group', 'base', 'components', 'lexicon', 'standingOrders', 'properties', 'accepting'), payloadKg: { allowed: [0, 20_000] as const }, waterL: { allowed: [0, 20_000] as const } }
const GRID = words('start', 'automation')
const SETTINGS: Record<string, Record<string, Offered>> = {
  [PLANT.is]: { start: { values: ['pwr.full-power'] }, automation: { values: [STANDARD] }, 'cooling-water': {}, 'rcp-a-to-core.leak.areaFraction': { allowed: [0, 1] }, 'dieselGeneratorA.available': { values: [true, false] }, 'dieselGeneratorB.available': { values: [true, false] } }, ...Object.fromEntries(Object.keys(GRIDS).map(k => [k, GRID])),
  [CAMPUS]: words('joins'), [BUILDING]: {}, [PROBE]: {}, [AREA]: words('semiMajorAxisM', 'semiMinorAxisM', 'rotationDeg', 'falloff', 'atmosphere', 'keyframes'),
}
const PORTS: Record<string, string[]> = { [PLANT.is]: ['grid-420kv'], 'halden-four-unit-grid': [1, 2, 3, 4].map(n => 'unit-' + n + '-420kv') }
const TOLD: Record<string, string[]> = { [PLANT.is]: ['loss-offsite-power'], ...Object.fromEntries(Object.keys(GRIDS).map(k => [k, ['open-branch', 'close-branch', 'trip-generator']])), einsatz: ['unit.order'] }
/** World's answers about a scene, written by hand until the things above are components. "vehicles": the types of the dispatch library; "checks": a plugin's own check of its words. */
const answers = (vehicles: readonly string[], calls: Record<string, Offered>, checks: (plugin: string, value: Value) => string | undefined) => {
  const known = (is: string) => vehicles.includes(is) || (WANTED as readonly string[]).includes(is)
  return {
    offer: (is: string) => known(is) ? { frames: {}, ports: Object.fromEntries((PORTS[is] ?? []).map(p => [p, { count: 1 }])) } : undefined,
    once: () => true,
    settings: (is: string) => is === CALL ? calls : SETTINGS[is] ?? (known(is) ? VEHICLE : undefined),
    tells: (who: string) => TOLD[who] ?? (known(who) ? ['unit.adjust'] : undefined),
    condition: (name: string, value: Value) => name === 'weather' ? checks('weather', value) : 'no plugin here knows this condition',
    rules: (plugin: string, value: Settings) => checks(plugin, value),
    role: (id: string) => id.startsWith('group:'),
  }
}
const folder = join(import.meta.dir, '../src/scenarios')
const files = readdirSync(folder).filter(f => f.endsWith('.scenario.json')).sort()
const read = (f: string): Raw => JSON.parse(readFileSync(join(folder, f), 'utf8'))
/** Each drawing's release, as the library says it; the scenarios repeat it, a scene does not. */
const drawings: Record<string, Raw> = { [unit.id]: unit, [campus.id]: campus }

/** Without what the form drops on purpose (form.ts DROPPED) and without orders that say nothing. */
const told = (s: ScenarioDefinition): Raw => {
  const x = structuredClone(s) as Raw, byId = (a: Raw, b: Raw) => a.id < b.id ? -1 : 1
  x.world.environment = {}
  x.packs.sort(byId)
  for (const p of x.packs) { p.config?.unitTypes?.sort(byId); for (const i of p.items) { delete i.clusterId; if (i.type === 'site-layout') delete i.group } }
  return x
}
const back = (raw: Raw) => { const { scene, beside } = toScene(raw); return scenarioDefinitionSchema.parse(toScenario(scene, beside, drawings)) }

const routing = createDirectRoutingAdapter(), { packs } = createWorldApplicationAssembly({ routing })
const vehicles = readdirSync(join(import.meta.dir, '../src/packs/einsatz/library'))
/** A plugin's own check of its words. The dispatch plugin checks its rules only together with a scene's types: when it compiles. */
const checks = (plugin: string, value: unknown) => { const p = packs.find(q => q.descriptor.id === plugin); return !p ? 'no plugin here has this name' : plugin === 'einsatz' ? undefined : p.scenarioConfigSchema.safeParse(value).error?.issues[0]?.message }
const app = answers(vehicles, Object.fromEntries(['icon', 'priority', 'requires', 'side', 'loads', 'description', 'onComplete', 'steps'].map(k => [k, {}])), checks)

describe('every scenario as a scene', () => {
  test('there are nineteen', () => expect(files).toHaveLength(19))
  for (const f of files) {
    test(`${f}: a scene without faults, and nothing lost`, () => {
      const raw = read(f), { scene } = toScene(raw)
      expect(faults(JSON.parse(JSON.stringify(scene)), app)).toEqual([])
      // Everything in it is placed on the earth, stands in something that is, or joins such things.
      for (const p of things(scene as Scene).parts.values()) expect(p.ground !== undefined || p.is === 'pwr-campus').toBe(true)
      expect(told(back(raw))).toEqual(told(scenarioDefinitionSchema.parse(raw)))
    })
  }
  test('World reads its prepared scenes through the form, and only so', () => {
    expect(builtinScenarioDefinitions.map(s => s.id)).toEqual(files.map(f => read(f).id))
    for (const f of files) expect(builtinScenario(read(f).id)).toEqual(back(read(f)))
  })
})

test('the check is awake: an unknown thing, port, setting, order or weather is a fault', () => {
  const { scene } = toScene(read('halden-power-complex.scenario.json')), codes = (x: object) => [...new Set(faults({ ...scene, ...x }, app).map(f => f.code))], [id, plant] = Object.entries(scene.parts).find(([, t]) => t.is === 'pwr-4-loop')!
  const other = (t: object) => codes({ parts: { ...scene.parts, [id]: { ...plant, ...t } } })
  expect(other({ is: 'flying-carpet' })).toContain('no-such-component'); expect(other({ set: { start: 'pwr.full-power', wings: 2 } })).toEqual(['not-offered']); expect(other({ set: { start: 'asleep' } })).toEqual(['not-allowed'])
  expect(codes({ conditions: { ...scene.conditions, weather: 'banana' } })).toEqual(['bad-condition'])
  expect(codes({ connections: Object.fromEntries(Object.entries(scene.connections!).map(([k, c]) => [k, { ...c, b: { ...c.b, port: 'cellar' } }])) })).toContain('no-port')
  expect(codes({ events: { e: { at: 1, do: [{ tell: 'fly', to: id }] } } })).toEqual(['cannot-be-told'])
})

describe('the same beginning', () => {
  // As a scenario is published: vehicles are filled in from the library first. A drawing's heading, dropped from the
  // scene, is a word World still asks for.
  const compile = (s: Raw) => {
    const x = structuredClone(s)
    for (const p of x.packs) { p.config = packs.find(q => q.descriptor.id === p.id)?.publishScenarioConfig?.(p.config) ?? p.config; for (const i of p.items) if (i.type === 'site-layout') i.group ??= { id: 'heading', label: 'Heading' } }
    return compileScenarioDefinition(x, packs, { routing })
  }
  for (const f of files) {
    test(f, async () => {
      const raw = read(f), one = await compile(told(scenarioDefinitionSchema.parse(raw))), two = await compile(told(back(raw)))
      expect(two).toEqual(one)
      // And what was dropped or put in another order changes nothing but itself.
      const plain = (c: Raw) => {
        const x = JSON.parse(JSON.stringify(c, (k, v) => k === 'clusterId' || (k === 'group' && v?.label) ? undefined : v)) as Raw, by = (key: string) => (a: Raw, b: Raw) => a[key] < b[key] ? -1 : 1
        delete x.world.environment; x.packs.sort(); x.recording.sort(by('packId')); x.initialObjects.sort(by('id')); x.packConfigs.einsatz?.unitTypes.sort(by('id'))
        // The sections of the list beside the map stand in the order of the plugins in the file: the one thing seen of it.
        x.view.rail.sections.sort(by('categoryId'))
        return x
      }
      expect(plain(two as never)).toEqual(plain(await compile(scenarioDefinitionSchema.parse(raw)) as never))
    }, 120_000)
  }
})
