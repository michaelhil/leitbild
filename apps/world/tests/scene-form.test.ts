// The proof of the one form of a scene (packages/components/src/scene.ts): every prepared scene of Leitbild is a scene
// without faults, World reads it only through the form, and the one writer writes it as its file holds it. That the 19
// scenes became these scenes without loss, and compile to the same beginning, was proved when they were written
// (place 3, step 2).
import { faults, things, writtenFaults, type Scene } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sceneCast } from '../src/core/scenes/compile.ts'
import { formGiven } from '../src/core/scenes/components.ts'
import { sceneFileText } from '../src/core/scenes/form.ts'
import { sceneDigest, storedSceneSchema, type StoredScene } from '../src/core/scenes/stored.ts'
import { pwrReferenceParametersSchema } from '../src/plugins/process-plant/assembly/pwr-reference-assembly.ts'
import { builtinScene, builtinScenes, worldForm } from '../src/scenes/definitions.ts'
import { testPlugins } from './fixtures/test-plugins.ts'
import { sceneOf } from './fixtures/scene.ts'

const folder = join(import.meta.dir, '../src/scenes')
const files = readdirSync(folder).filter(f => f.endsWith('.scene.json')).sort()
const text = (f: string): string => readFileSync(join(folder, f), 'utf8')
/** A scene file as World reads it: through the one reader (storedSceneSchema). */
const read = (f: string): StoredScene => storedSceneSchema.parse(JSON.parse(text(f)))

/** World's answers about a scene, as compile checks a scene with them (compile.ts): its library's and its plugins'. */
const app = worldForm.answers
/** The library's plant component, which the plant plugin plays. */
const PLANT = 'pwr'

describe('every prepared scene', () => {
  test('there are seventeen', () => expect(files).toHaveLength(17))
  for (const f of files) {
    test(`${f}: a scene without faults`, () => {
      const file = read(f), { arranged: scene } = file
      expect(f).toBe(`${scene.id}.scene.json`)
      expect(writtenFaults(file)).toEqual([])
      expect(file.told.version).toBe(0)
      expect(faults(scene, app)).toEqual([])
      // Everything placed in it is placed on the earth.
      for (const p of things(scene as Scene).parts.values()) if (p.at !== undefined) expect(p.ground).toBeDefined()
    })
  }
  test('World reads its prepared scenes through the one reader, and only so', () => {
    expect(builtinScenes.map(s => s.arranged.id)).toEqual(files.map(f => read(f).arranged.id))
    for (const f of files) { const file = read(f); expect(builtinScene(file.arranged.id)).toEqual(file) }
  })
})

test("a plant's loops are the library's: the reference model builds exactly the loop counts the plant component allows", () => {
  // The library states the range (pwr's loops, allowed); the model's own schema is held to it, so the two never disagree.
  const allowed = worldForm.library.comps.get(PLANT)?.props.loops?.decl.allowed, { minValue, maxValue } = pwrReferenceParametersSchema.shape.loopCount
  expect(allowed).toBeDefined()
  expect([minValue, maxValue]).toEqual([...allowed!])
})

test('the check is awake: an unknown thing, port, setting, order or weather is a fault, and so is a plant\'s word its loops do not have', () => {
  const { arranged: scene } = read('halden-normal-operation.scene.json'), codes = (x: object) => [...new Set(faults({ ...scene, ...x }, app).map(f => f.code))], [id, plant] = Object.entries(scene.parts!).find(([, p]) => p.is === PLANT)!
  const other = (t: object) => codes({ parts: { ...scene.parts, [id]: { ...plant, ...t } } })
  expect(other({ is: 'flying-carpet' })).toContain('no-such-component'); expect(other({ set: { start: 'pwr.full-power', wings: 2 } })).toEqual(['not-offered']); expect(other({ set: { start: 'asleep' } })).toEqual(['not-allowed'])
  expect(other({ set: { loops: 7 } })).toEqual(['not-allowed']); expect(other({ set: { loops: 3, 'rcp-c-to-core.leak.areaFraction': 0.1 } })).toEqual([])
  expect(faults({ ...scene, parts: { ...scene.parts, [id]: { ...plant, set: { loops: 2, 'rcp-c-to-core.leak.areaFraction': 0.1 } } } }, app).map(f => f.text)).toEqual([`parts.${id}: a plant of 2 loops has no rcp-c-to-core.leak.areaFraction`])
  expect(codes({ conditions: { ...scene.conditions, atmosphere: 'banana' } })).toEqual(['bad-condition']); expect(codes({ conditions: { ...scene.conditions, weather: {} } })).toEqual(['bad-condition'])
  expect(codes({ connections: Object.fromEntries(Object.entries(scene.connections!).map(([k, c]) => [k, { ...c, b: { ...c.b, port: 'cellar' } }])) })).toContain('no-port')
  expect(codes({ events: { e: { at: 1, do: [{ tell: 'fly', to: id }] } } })).toEqual(['cannot-be-told'])
  // A unit type is set in the library's words, each number in the unit the library declares: another word, or a value
  // with a unit, is a fault by its name.
  const { arranged: halden } = read('halden-emergency.scene.json'), [kept, ambulance] = Object.entries(halden.types!).find(([, k]) => k.is === 'ambulance')!
  const typed = (set: object) => faults({ ...halden, types: { ...halden.types, [kept]: { ...ambulance, set: { ...ambulance.set, ...set } } } }, app).map(f => [f.code, f.text])
  expect(typed({ 'mobilize-time': 30, lexicon: { 'on-task': 'Busy' } })).toEqual([])
  expect(typed({ turnout: 30 })).toEqual([['not-offered', expect.stringContaining('turnout')]])
  expect(typed({ 'mobilize-time': '2 min' })).toEqual([['not-allowed', expect.stringContaining('mobilize-time')]])
})

// The stored scene is the form and nothing else (core/scenes/stored.ts): what a Workspace keeps of a scene is the record
// { arranged, told }, and World compiles it (compile.ts). Every prepared scene is read back without a fault.
describe('the stored scene', () => {
  test('one writer and one reader: each file is as sceneFileText writes its record, and written and read again it has the same digest', () => {
    for (const f of files) {
      const record = read(f)
      expect(sceneFileText(record)).toBe(text(f))
      expect(sceneDigest(storedSceneSchema.parse(JSON.parse(sceneFileText(record))))).toBe(sceneDigest(record))
    }
  })
})

describe('a thing has one player', () => {
  test('two plugins that would play one thing are refused with a sentence naming both', () => {
    const fixture = formGiven(testPlugins), other = { id: 'other', plays: { 'fixture-unit': { as: 'unit' } } }
    const given = { ...fixture, formPlugins: [...fixture.formPlugins, other] }
    const { arranged } = sceneOf({ id: 'players', parts: { 'unit-a': { is: 'fixture-unit', label: 'A', at: { lon: 11, lat: 59 }, set: { speedMps: 5 } } } })
    // The package's sentence (player), said where the scene names the thing.
    expect(() => sceneCast(arranged, given)).toThrow('parts.unit-a: fixture-unit: fixture plays fixture-unit, other plays fixture-unit; a thing has one player')
  })
})
