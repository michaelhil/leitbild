import { expect, test } from 'bun:test'
import { createWorldApplicationAssembly, worldPacks } from '../src/app-assembly.ts'
import { operationalObjectSchema, type OperationalObject } from '../src/core/model/index.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { createQueryReadPolicy, unrestrictedQueryReadPolicy } from '../src/simulation/query-read-policy.ts'
import { validateWorldAssembly } from '../src/core/packs/assembly.ts'
import { rawObjectReadPolicy } from '../src/core/packs/inspection.ts'

test('a context reference to a denied object hides every object that reaches it, around a cycle too, and nothing else', () => {
  const at = '2026-01-01T00:00:00.000Z'
  const gridObject = (id: string, references: ReadonlyArray<string>): OperationalObject => operationalObjectSchema.parse({
    id, kind: 'facility', packId: 'electric-grid', label: id, lifecycle: 'active', revision: 0,
    spatial: { frame: { kind: 'wgs84' }, position: { point: { type: 'Point', coordinates: [11.4, 59.1] }, observedAt: at } },
    operational: { status: 'normal', mode: 'simulated' }, alerts: [], provenance: { source: 'simulator' }, timestamps: { createdAt: at, updatedAt: at },
    ...(references.length === 0 ? {} : { context: { schemaVersion: 1, facts: [], activity: [], summaries: [], references: references.map(ref => ({ kind: 'object', id: ref })) } }),
  }) as OperationalObject
  const free = gridObject('free', []), one = gridObject('one', ['two']), two = gridObject('two', ['one', 'secret']), secret = gridObject('secret', [])
  const policy = rawObjectReadPolicy(createQueryReadPolicy('cycle', ['secret']), [free, one, two, secret], worldPacks)
  expect(policy.canInspect('one')).toBe(false)
  expect(policy.canInspect('two')).toBe(false)
  expect(policy.canInspect('free')).toBe(true)
})

test('every assembled runtime query explicitly declares read scope; an omitted classification is rejected before use', () => {
  const assembly = createWorldApplicationAssembly({ routing: createDirectRoutingAdapter() })
  for (const capability of assembly.runtimeAdapters.flatMap(adapter => adapter.capabilities).filter(capability => capability.kind === 'query')) {
    expect(['catalog', 'object', 'collection']).toContain(capability.readScope!)
  }
  const adapter = assembly.runtimeAdapters.find(adapter => adapter.packId === 'einsatz')!
  const query = adapter.capabilities.find(capability => capability.kind === 'query')!
  const { readScope: _readScope, ...unclassified } = query
  expect(() => validateWorldAssembly({ packs: assembly.packs, runtimeAdapters: assembly.runtimeAdapters.map(candidate => candidate === adapter ? { ...adapter, capabilities: adapter.capabilities.map(capability => capability === query ? unclassified : capability) } : candidate) })).toThrow('must declare its read scope')
  expect(unrestrictedQueryReadPolicy.canInspect('not-denied')).toBe(true)
})
