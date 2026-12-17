import { expect,test } from 'bun:test'
import { worldPacks } from '../src/app-assembly.ts'
import { compiledScenarioSchema } from '../src/core/model/index.ts'
import { compileScenarioDefinition } from '../src/core/scenarios/compiler.ts'
import { scenarioDefinitionSchema } from '../src/core/scenarios/definition.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { responseScenario,testScenarioDefinitions } from './fixtures/scenarios.ts'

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
  const source = testScenarioDefinitions.find(source => source.id === 'halden-normal-operation')!
  const compiled = await compileScenarioDefinition(source, worldPacks, { routing: createDirectRoutingAdapter() })
  expect(compiled.view.map.layers).toContain('weather')
  expect(compiled.view.map.layers).toContain('routes')
  expect(compiled.view.rail.sections.find(section => section.categoryId === 'weather')?.visible).toBe(true)
  expect(compiled.view.rail.sections.length).toBeGreaterThan(1)
})

test('a scene has no place for hidden layers or a list layout at the start: refused, naming them', () => {
  const source = testScenarioDefinitions[0]!
  const said = (view: unknown) => scenarioDefinitionSchema.safeParse({ ...source, view }).error?.issues.map(issue => issue.message)
  expect(said({ ...source.view, rail: { sections: [{ categoryId: 'weather' }] } })).toEqual(['view.rail: the form has no place for it'])
  expect(said({ ...source.view, map: { ...source.view.map, hiddenLayers: ['routes'] } })).toEqual(['view.map.hiddenLayers: the form has no place for it'])
})
