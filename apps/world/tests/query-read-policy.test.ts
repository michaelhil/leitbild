import { expect, test } from 'bun:test'
import { worldPlugins } from '../src/app-assembly.ts'
import { operationalObjectSchema, type OperationalObject } from '../src/core/model/index.ts'
import { createQueryReadPolicy } from '../src/simulation/query-read-policy.ts'
import { rawObjectReadPolicy } from '../src/core/plugins/inspection.ts'

test('a context reference to a denied object hides every object that reaches it, around a cycle too, and nothing else', () => {
  const at = '2026-01-01T00:00:00.000Z'
  const gridObject = (id: string, references: ReadonlyArray<string>): OperationalObject => operationalObjectSchema.parse({
    id, kind: 'facility', pluginId: 'electric-grid', label: id, lifecycle: 'active', revision: 0,
    spatial: { frame: { kind: 'wgs84' }, position: { point: { type: 'Point', coordinates: [11.4, 59.1] }, observedAt: at } },
    operational: { status: 'normal', mode: 'simulated' }, alerts: [], provenance: { source: 'simulator' }, timestamps: { createdAt: at, updatedAt: at },
    ...(references.length === 0 ? {} : { context: { schemaVersion: 1, facts: [], activity: [], summaries: [], references: references.map(ref => ({ kind: 'object', id: ref })) } }),
  }) as OperationalObject
  const free = gridObject('free', []), one = gridObject('one', ['two']), two = gridObject('two', ['one', 'secret']), secret = gridObject('secret', [])
  const policy = rawObjectReadPolicy(createQueryReadPolicy('cycle', ['secret']), [free, one, two, secret], worldPlugins)
  expect(policy.canInspect('one')).toBe(false)
  expect(policy.canInspect('two')).toBe(false)
  expect(policy.canInspect('free')).toBe(true)
})
