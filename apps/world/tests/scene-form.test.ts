// The proof of the one form of a scene (packages/components/src/scene.ts): every prepared scene of Leitbild is a scene
// without faults, the form keeps it as it is, and World reads it only through the form. That the 19 scenarios became
// these scenes without loss, and compile to the same beginning, was proved when they were written (place 3, step 2).
import { answers, faults, things, writtenFaults, type Offered, type Plugin, type Scene, type Settings, type Value } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compileScenarioDefinition } from '../src/core/scenarios/compiler.ts'
import { scenarioDefinitionSchema, type ScenarioDefinition } from '../src/core/scenarios/definition.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { arrangementOf, isSceneFormRefusal, sceneDigest, storedSceneOf, storedSceneSchema, textsOf, type StoredScene } from '../src/core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { AREA, CALL, GRIDS, PLANT, sceneFileText, toScenario, toScene } from '../src/core/scenes/form.ts'
import { builtinScenario, builtinScenarioDefinitions, worldForm } from '../src/scenarios/definitions.ts'
import { testPacks } from './fixtures/test-packs.ts'
import { roleRunDefinition } from './fixtures/role-runs.ts'
import { testScenarioDefinitions } from './fixtures/scenarios.ts'
import { formGiven } from '../src/core/scenes/components.ts'
import { engineWords } from '../src/packs/einsatz/library.ts'
import { z } from 'zod'

/** What the plugins that do not yet answer for themselves (WorldPack.answers) say of their things, written down:
 *  "vehicles" are the types of the dispatch library, whose values a scene sets in the library's words (the base's
 *  offers), with the dispatch plugin's own words beside them. The process-plant plugin answers for its plants. */
const words = (...w: string[]): Record<string, Offered> => Object.fromEntries(w.map(x => [x, {}]))
const VEHICLE = { ...words('side', 'group', 'base', ...engineWords.map(word => word.name)), payloadKg: { allowed: [0, 20_000] as const }, waterL: { allowed: [0, 20_000] as const } }
const CALLS = words('icon', 'priority', 'requires', 'side', 'loads', 'description', 'onComplete', 'steps')
const vehicles = readdirSync(join(import.meta.dir, '../src/packs/einsatz/library')).filter(is => is !== CALL)
const WRITTEN: Readonly<Record<string, Omit<Plugin, 'id'>>> = {
  einsatz: { words: is => is === CALL ? CALLS : vehicles.includes(is) ? VEHICLE : undefined, tells: is => vehicles.includes(is) ? ['unit.adjust'] : undefined, pluginTells: ['unit.order'] },
  'electric-grid': { words: is => GRIDS[is] ? words('start', 'start-overrides', 'automation') : undefined, tells: is => GRIDS[is] ? ['open-branch', 'close-branch', 'trip-generator'] : undefined },
  weather: { words: is => is === AREA ? words('semiMajorAxisM', 'semiMinorAxisM', 'rotationDeg', 'falloff', 'atmosphere', 'keyframes') : undefined },
}

const folder = join(import.meta.dir, '../src/scenes')
const files = readdirSync(folder).filter(f => f.endsWith('.scene.json')).sort()
const text = (f: string): string => readFileSync(join(folder, f), 'utf8')
/** A scene file as World reads it: through the one reader (storedSceneSchema). */
const read = (f: string): StoredScene => storedSceneSchema.parse(JSON.parse(text(f)))
/** As JSON holds it: what is undefined is not there. */
const plain = (x: unknown) => JSON.parse(JSON.stringify(x))

const routing = createDirectRoutingAdapter(), { packs } = createWorldApplicationAssembly({ routing })
/** A plugin's own check of its words. The dispatch plugin checks its rules only together with a scene's types: when it compiles. */
const checks = (plugin: string, value: unknown) => { const p = packs.find(q => q.descriptor.id === plugin); return !p ? 'no plugin here has this name' : plugin === 'einsatz' ? undefined : p.scenarioConfigSchema.safeParse(value).error?.issues[0]?.message }
/** World's answers about a scene: answers() of its library and its plugins (worldForm), with the words written above. A
 *  plugin's rules and the weather are checked by the plugin's own schema, a socket takes one connection, and a role
 *  played is a group, until the form has them as components and conditions. */
const app = {
  ...answers(worldForm.library, worldForm.plugins.map(plugin => ({ ...WRITTEN[plugin.id], ...plugin }))),
  once: () => true,
  condition: (name: string, value: Value) => name === 'weather' ? checks('weather', value) : 'no plugin here knows this condition',
  rules: (plugin: string, value: Settings) => checks(plugin, value),
  role: (id: string) => id.startsWith('group:'),
}

describe('every prepared scene', () => {
  test('there are nineteen', () => expect(files).toHaveLength(19))
  for (const f of files) {
    test(`${f}: a scene without faults, and the form keeps it as it is`, () => {
      const file = read(f), { arranged: scene } = file, texts = textsOf(file)
      expect(f).toBe(`${scene.id}.scene.json`)
      expect(writtenFaults(file)).toEqual([])
      expect(file.told.version).toBe(0)
      expect(faults(scene, app)).toEqual([])
      // Everything in it is placed on the earth, stands in something that is, or joins such things.
      for (const p of things(scene as Scene).parts.values()) expect(p.ground !== undefined || p.is === 'pwr-campus').toBe(true)
      expect(plain(toScene(scenarioDefinitionSchema.parse(toScenario(scene, texts, worldForm)), worldForm))).toEqual({ arranged: scene, texts })
    })
  }
  test('World reads its prepared scenes through the form, and only so', () => {
    expect(builtinScenarioDefinitions.map(s => s.id)).toEqual(files.map(f => read(f).arranged.id))
    for (const f of files) { const file = read(f); expect(builtinScenario(file.arranged.id)).toEqual(scenarioDefinitionSchema.parse(toScenario(file.arranged, textsOf(file), worldForm))) }
  })
})

test('the check is awake: an unknown thing, port, setting, order or weather is a fault, and so is a plant\'s word its loops do not have', () => {
  expect(app.findings).toEqual([])
  const { arranged: scene } = read('halden-power-complex.scene.json'), codes = (x: object) => [...new Set(faults({ ...scene, ...x }, app).map(f => f.code))], [id, plant] = Object.entries(scene.parts!).find(([, p]) => p.is === PLANT.is)!
  const other = (t: object) => codes({ parts: { ...scene.parts, [id]: { ...plant, ...t } } })
  expect(other({ is: 'flying-carpet' })).toContain('no-such-component'); expect(other({ set: { start: 'pwr.full-power', wings: 2 } })).toEqual(['not-offered']); expect(other({ set: { start: 'asleep' } })).toEqual(['not-allowed'])
  expect(other({ set: { loops: 7 } })).toEqual(['not-allowed']); expect(other({ set: { loops: 3, 'rcp-c-to-core.leak.areaFraction': 0.1 } })).toEqual([])
  expect(faults({ ...scene, parts: { ...scene.parts, [id]: { ...plant, set: { loops: 2, 'rcp-c-to-core.leak.areaFraction': 0.1 } } } }, app).map(f => f.text)).toEqual([`parts.${id}: a plant of 2 loops has no rcp-c-to-core.leak.areaFraction`])
  expect(codes({ conditions: { ...scene.conditions, weather: 'banana' } })).toEqual(['bad-condition'])
  expect(codes({ connections: Object.fromEntries(Object.entries(scene.connections!).map(([k, c]) => [k, { ...c, b: { ...c.b, port: 'cellar' } }])) })).toContain('no-port')
  expect(codes({ events: { e: { at: 1, do: [{ tell: 'fly', to: id }] } } })).toEqual(['cannot-be-told'])
  // A unit type is set in the library's words, each number in the unit the library declares: another word, or a value
  // with a unit, is a fault by its name.
  const { arranged: halden } = read('halden-emergency.scene.json'), [kept, ambulance] = Object.entries(halden.types!).find(([, k]) => k.is === 'ambulance')!
  const typed = (set: object) => faults({ ...halden, types: { ...halden.types, [kept]: { ...ambulance, set } } }, app).map(f => [f.code, f.text])
  expect(typed({ 'mobilize-time': 30, lexicon: { 'on-task': 'Busy' } })).toEqual([])
  expect(typed({ mobilizeS: 30 })).toEqual([['not-offered', expect.stringContaining('mobilizeS')]])
  expect(typed({ 'mobilize-time': '2 min' })).toEqual([['not-allowed', expect.stringContaining('mobilize-time')]])
})

// The stored scene is the form and nothing else (core/scenes/stored.ts): what a Workspace keeps of a scene is the record
// { arranged, told }, and the compiler reads it through toScenario. Every prepared scene goes that way without a fault.
describe('the stored scene', () => {
  const resolver = createScenarioRuntimeResolver({ packs })
  const compile = (source: unknown) => compileScenarioDefinition(resolver.publish(scenarioDefinitionSchema.parse(source)), packs, { routing })
  for (const f of files) {
    test(`${f}: stored as its file holds it, read back through toScenario, and it compiles the same`, async () => {
      const prepared = builtinScenario(read(f).arranged.id)
      const stored = storedSceneOf(prepared, worldForm)
      expect(plain(stored)).toEqual(read(f))
      expect(faults(stored.arranged, app)).toEqual([])
      expect(arrangementOf(stored, worldForm)).toEqual(prepared)
      expect(await compile(arrangementOf(stored, worldForm))).toEqual(await compile(prepared))
    })
  }
  test('one writer and one reader: each file is as sceneFileText writes its record, and written and read again it has the same digest', () => {
    for (const f of files) {
      const record = read(f)
      expect(sceneFileText(record)).toBe(text(f))
      expect(sceneDigest(storedSceneSchema.parse(JSON.parse(sceneFileText(record))))).toBe(sceneDigest(record))
    }
  })
  test('a word the form has no place for is refused by the schema, naming it: never dropped, never a bare "unrecognized key"', () => {
    const prepared = builtinScenario('halden-power-complex')
    const said = (change: (s: ScenarioDefinition) => unknown) => {
      const parsed = scenarioDefinitionSchema.safeParse(change(structuredClone(prepared)))
      return parsed.success ? undefined : parsed.error.issues.map(issue => issue.message).join('; ')
    }
    expect(said(s => ({ ...s, view: { ...s.view, rail: { sections: [] } } }))).toBe('view.rail: the form has no place for it')
    expect(said(s => ({ ...s, view: { ...s.view, map: { ...s.view.map, hiddenLayers: ['weather'] } } }))).toBe('view.map.hiddenLayers: the form has no place for it')
    expect(said(s => ({ ...s, agentRestrictions: { operationIds: [], objects: [] } }))).toBe('agentRestrictions: the form has no place for it')
    expect(said(s => ({ ...s, world: { ...s.world, environment: { note: 'a remark' } } }))).toBe('world.environment: the form has no place for it')
    const cue = (action: object) => (s: ScenarioDefinition) => ({ ...s, timeline: { cues: [{ id: 'cue', at: { kind: 'after_scenario_start', seconds: 0 }, actions: [action] }] } })
    for (const type of ['highlight_objects', 'clear_highlights', 'hide_guidance', 'emit_signal'])
      expect(said(cue({ type }))).toBe(`timeline.cues.0.actions.0.type "${type}": the form has no place for it`)
  })
  test('an item field its plugin does not know is refused when the scene compiles, naming it: an item\'s context too', async () => {
    const prepared = builtinScenario('halden-power-complex'), at = prepared.packs.findIndex(p => p.id === 'process-plant')
    const withContext = { ...prepared, packs: prepared.packs.map((p, i) => i !== at ? p : { ...p, items: p.items.map((item, j) => j !== 0 ? item : { ...item, context: { schemaVersion: 1 } }) }) }
    const refused = await compile(withContext).then(() => undefined, (error: unknown) => error)
    expect(refused).toBeInstanceOf(z.ZodError)
    expect((refused as z.ZodError).issues.map(issue => issue.message)).toEqual([`packs.${at}.items.0.context: the form has no place for it`])
  })
  test('what the form would change or lose is refused, naming it, never dropped', () => {
    const prepared = builtinScenario('halden-power-complex')
    const refused = (change: (s: ScenarioDefinition) => unknown) => {
      try { storedSceneOf(change(structuredClone(prepared)) as ScenarioDefinition, worldForm); return undefined }
      catch (error) { expect(isSceneFormRefusal(error)).toBe(true); return (error as Error).message }
    }
    expect(refused(s => s)).toBeUndefined()
    // A plant of another model than the form's plant component has no place.
    const otherModel = (s: ScenarioDefinition) => ({ ...s, packs: s.packs.map(p => p.id !== 'process-plant' ? p : { ...p, items: p.items.map(item => ({ ...item, model: { ref: 'process-plant.ld01', parameters: {} } })) }) })
    expect(refused(otherModel)).toContain('another plant')
    // World's Drone Pack plays no role yet: a drone has no place.
    expect(refused(s => ({ ...s, packs: [...s.packs, { id: 'drone', config: {}, items: [{ id: 'drone:1', type: 'drone', label: 'D', position: [11, 59] }] }] }))).toContain('no place for drone')
    // A field of a unit that would come back as one of its properties.
    const supply = builtinScenario('supply-run'), einsatz = supply.packs.findIndex(p => p.id === 'einsatz'), unit = supply.packs[einsatz]!.items.findIndex(item => item.type === 'unit')
    const odd = { ...supply, packs: supply.packs.map((p, i) => i !== einsatz ? p : { ...p, items: p.items.map((item, j) => j !== unit ? item : { ...item, crewNote: 'two' }) }) }
    expect(() => storedSceneOf(odd as ScenarioDefinition, worldForm)).toThrow(`packs.einsatz.items.${supply.packs[einsatz]!.items[unit]!.id}.crewNote: the form has no place for it`)
  })
})

describe('what the form holds is what World reads', () => {
  test('the order of plugins and an empty timeline are not held: such a save comes back as World reads it', () => {
    const complex = builtinScenario('halden-power-complex')
    expect(complex.packs.length).toBeGreaterThan(2)
    const turned = storedSceneOf({ ...complex, packs: [...complex.packs].reverse() }, worldForm)
    expect(arrangementOf(turned, worldForm).packs.map(p => p.id).sort()).toEqual(complex.packs.map(p => p.id).sort())
    const { timeline: _, ...untimed } = builtinScenario('engineering-grid')
    expect(() => storedSceneOf({ ...untimed, timeline: { cues: [] } }, worldForm)).not.toThrow()
  })
  test('without sides a role sees everything: the form says so, and World\'s words say nothing of it', () => {
    const given = formGiven(testPacks), source = scenarioDefinitionSchema.parse(roleRunDefinition)
    const stored = storedSceneOf(source, given)
    expect(Object.values(stored.arranged.roles ?? {}).filter(role => role.plays === undefined).map(role => role.sees)).toEqual(['all', 'all', 'all'])
    expect(arrangementOf(stored, given)).toEqual(source)
  })
  test('a plant\'s or grid\'s start keeps the overrides of its operating point', () => {
    const plant = scenarioDefinitionSchema.parse(testScenarioDefinitions.find(definition => definition.id === 'test-plant'))
    const stored = storedSceneOf(plant, worldForm)
    expect(stored.arranged.parts['plant:halden-a1']?.set).toMatchObject({ start: 'pwr.full-power', 'start-overrides': { parameterOverrides: { core: { initialPowerFraction: 0.992 } } } })
    // The fixture's timeline has no cues, which World reads as none.
    const { timeline, ...placed } = plant
    expect(timeline?.cues).toEqual([])
    expect(arrangementOf(stored, worldForm)).toEqual(placed)
  })
  test('a template named as the call component is a kept setting of its own, and keeps its name', () => {
    const supply = builtinScenario('supply-run'), einsatz = supply.packs.find(p => p.id === 'einsatz')!
    const config = einsatz.config as { readonly taskTemplates: ReadonlyArray<{ readonly id: string }> }, named = config.taskTemplates[0]!.id
    const renamed = JSON.parse(JSON.stringify(supply).replaceAll(`"template":"${named}"`, `"template":"${CALL}"`).replace(`{"id":"${named}",`, `{"id":"${CALL}",`)) as ScenarioDefinition
    expect((renamed.packs.find(p => p.id === 'einsatz')!.config as typeof config).taskTemplates[0]!.id).toBe(CALL)
    const stored = storedSceneOf(renamed, worldForm)
    expect(stored.arranged.types?.[`${CALL}-here`]).toMatchObject({ is: CALL })
    expect(arrangementOf(stored, worldForm)).toEqual(scenarioDefinitionSchema.parse(renamed))
  })
})

describe('a thing has one player', () => {
  const unitScene = scenarioDefinitionSchema.parse({
    id: 'players', title: 'Players', world: { startsAt: '2026-01-01T00:00:00.000Z' }, view: { map: { center: [11, 59], zoom: 10 } },
    packs: [{ id: 'fixture', config: {}, items: [{ type: 'unit', id: 'unit:a', label: 'A', position: [11, 59], speedMps: 5 }] }],
  })
  test('the plugin that plays a part\'s role holds it, as the component of that role, and gives it back as it was', () => {
    const given = formGiven(testPacks)
    const stored = storedSceneOf(unitScene, given)
    expect(stored.arranged.parts['unit:a']).toMatchObject({ is: 'fixture-unit', at: { lon: 11, lat: 59 }, set: { speedMps: 5 } })
    expect(arrangementOf(stored, given)).toEqual(unitScene)
  })
  test('two plugins that would play one thing are refused with a sentence naming both', () => {
    const fixture = formGiven(testPacks), other = { id: 'other', plays: { 'fixture-unit': { as: 'unit' } } }
    const given = { library: fixture.library, plugins: [...fixture.plugins, other] }
    expect(() => storedSceneOf(unitScene, given)).toThrow('fixture-unit: fixture plays fixture-unit, other plays fixture-unit; a thing has one player')
  })
})
