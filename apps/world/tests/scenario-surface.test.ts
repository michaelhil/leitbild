import { expect,test } from 'bun:test'
import { worldPacks } from '../src/app-assembly.ts'
import { compiledScenarioSchema } from '../src/core/model/index.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { responseScenario } from './fixtures/scenarios.ts'
import { builtinScene } from '../src/scenarios/definitions.ts'
import { refusalOf, testScene } from './fixtures/scene.ts'
import { testPacks } from './fixtures/test-packs.ts'

test('compiled Starting View contains no persisted screen composition', () => {
  const parsed = compiledScenarioSchema.parse(responseScenario)
  expect(Number(parsed.view.map.center.coordinates[0])).toBe(10.7522)
  expect(parsed.view.map.zoom).toBe(12)
  expect(parsed.view.map.layers).toContain('weather')
  expect('surface' in parsed).toBe(false)
  expect('width' in parsed.view.rail).toBe(false)
  expect(() => compiledScenarioSchema.parse({ ...parsed, view: { map: {}, rail: { sections: [] } } })).toThrow()
})

test('adding Weather discovers its layers and categories: every layer shows and every list section opens at the start', async () => {
  const compiled = await compileScene(builtinScene('halden-normal-operation'), worldPacks, { routing: createDirectRoutingAdapter() })
  expect(compiled.view.map.layers).toContain('weather')
  expect(compiled.view.map.layers).toContain('routes')
  expect(compiled.view.rail.sections.find(section => section.categoryId === 'weather')?.visible).toBe(true)
  expect(compiled.view.rail.sections.length).toBeGreaterThan(1)
})

test('a scene has no place for hidden layers or a list layout at the start: refused, naming them', async () => {
  const scene = testScene('test-response'), opens = scene.arranged.opens!
  const said = (arranged: object) => refusalOf({ ...scene, arranged: { ...scene.arranged, ...arranged } }, testPacks)
  // Where the map opens is a place and a zoom, and nothing else; a list layout is no word of a scene.
  expect(await said({ opens: { ...opens, hiddenLayers: ['routes'] } })).toBe('opens: is { lon, lat, zoom }')
  expect(await said({ rail: { sections: [{ categoryId: 'weather' }] } })).toStartWith('scene: "rail" is not a word here; the words are ')
})
