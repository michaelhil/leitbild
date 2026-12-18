import { expect,test } from 'bun:test'
import { worldPacks } from '../src/app-assembly.ts'
import { compiledScenarioSchema } from '../src/core/model/index.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { scenarioDefinitionSchema } from '../src/core/scenarios/definition.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { responseScenario } from './fixtures/scenarios.ts'
import { builtinScene } from '../src/scenarios/definitions.ts'
import { sourceOf, testScene } from './fixtures/scene.ts'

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

test('a scene has no place for hidden layers or a list layout at the start: refused, naming them', () => {
  const source = sourceOf(testScene('test-response'))
  const said = (view: unknown) => scenarioDefinitionSchema.safeParse({ ...source, view }).error?.issues.map(issue => issue.message)
  expect(said({ ...source.view, rail: { sections: [{ categoryId: 'weather' }] } })).toEqual(['view.rail: the form has no place for it'])
  expect(said({ ...source.view, map: { ...source.view.map, hiddenLayers: ['routes'] } })).toEqual(['view.map.hiddenLayers: the form has no place for it'])
})
