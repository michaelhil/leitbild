// The proof of the one form of a scene (packages/components/src/scene.ts): every prepared scene of Leitbild is a scene
// without faults, the form keeps it as it is, and World reads it only through the form. That the 19 scenarios became
// these scenes without loss, and compile to the same beginning, was proved when they were written (place 3, step 2).
import { faults, things, type Offered, type Scene, type Settings, type Value } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { scenarioDefinitionSchema } from '../src/core/scenarios/definition.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { AREA, BUILDING, CALL, CAMPUS, GRIDS, PLANT, PROBE, STANDARD, toScenario, toScene, WANTED } from '../src/core/scenes/form.ts'
import { builtinScenario, builtinScenarioDefinitions, type SceneFile } from '../src/scenarios/definitions.ts'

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

const folder = join(import.meta.dir, '../src/scenes')
const files = readdirSync(folder).filter(f => f.endsWith('.scene.json')).sort()
const read = (f: string): SceneFile => JSON.parse(readFileSync(join(folder, f), 'utf8'))
/** As JSON holds it: what is undefined is not there. */
const plain = (x: unknown) => JSON.parse(JSON.stringify(x))

const routing = createDirectRoutingAdapter(), { packs } = createWorldApplicationAssembly({ routing })
const vehicles = readdirSync(join(import.meta.dir, '../src/packs/einsatz/library'))
/** A plugin's own check of its words. The dispatch plugin checks its rules only together with a scene's types: when it compiles. */
const checks = (plugin: string, value: unknown) => { const p = packs.find(q => q.descriptor.id === plugin); return !p ? 'no plugin here has this name' : plugin === 'einsatz' ? undefined : p.scenarioConfigSchema.safeParse(value).error?.issues[0]?.message }
const app = answers(vehicles, Object.fromEntries(['icon', 'priority', 'requires', 'side', 'loads', 'description', 'onComplete', 'steps'].map(k => [k, {}])), checks)

describe('every prepared scene', () => {
  test('there are nineteen', () => expect(files).toHaveLength(19))
  for (const f of files) {
    test(`${f}: a scene without faults, and the form keeps it as it is`, () => {
      const { scene, beside } = read(f)
      expect(f).toBe(`${scene.id}.scene.json`)
      expect(faults(scene, app)).toEqual([])
      // Everything in it is placed on the earth, stands in something that is, or joins such things.
      for (const p of things(scene as Scene).parts.values()) expect(p.ground !== undefined || p.is === 'pwr-campus').toBe(true)
      expect(plain(toScene(scenarioDefinitionSchema.parse(toScenario(scene, beside))))).toEqual({ scene, beside })
    })
  }
  test('World reads its prepared scenes through the form, and only so', () => {
    expect(builtinScenarioDefinitions.map(s => s.id)).toEqual(files.map(f => read(f).scene.id))
    for (const f of files) { const { scene, beside } = read(f); expect(builtinScenario(scene.id)).toEqual(scenarioDefinitionSchema.parse(toScenario(scene, beside))) }
  })
})

test('the check is awake: an unknown thing, port, setting, order or weather is a fault', () => {
  const { scene } = read('halden-power-complex.scene.json'), codes = (x: object) => [...new Set(faults({ ...scene, ...x }, app).map(f => f.code))], [id, plant] = Object.entries(scene.parts!).find(([, p]) => p.is === PLANT.is)!
  const other = (t: object) => codes({ parts: { ...scene.parts, [id]: { ...plant, ...t } } })
  expect(other({ is: 'flying-carpet' })).toContain('no-such-component'); expect(other({ set: { start: 'pwr.full-power', wings: 2 } })).toEqual(['not-offered']); expect(other({ set: { start: 'asleep' } })).toEqual(['not-allowed'])
  expect(codes({ conditions: { ...scene.conditions, weather: 'banana' } })).toEqual(['bad-condition'])
  expect(codes({ connections: Object.fromEntries(Object.entries(scene.connections!).map(([k, c]) => [k, { ...c, b: { ...c.b, port: 'cellar' } }])) })).toContain('no-port')
  expect(codes({ events: { e: { at: 1, do: [{ tell: 'fly', to: id }] } } })).toEqual(['cannot-be-told'])
})
