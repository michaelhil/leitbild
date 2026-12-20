import { describe, expect, test } from 'bun:test'
import { createAgentPluginDescriptor, parsePluginManifest } from './manifest.ts'
import { resolvePluginLoadOrder, satisfiesPluginVersion } from './catalog.ts'
import type { Plugin } from './types.ts'

const plugin = (
  id: string,
  version = '1.0.0',
  dependencies: ReadonlyArray<{ id: string; versionRange: string }> = [],
): Plugin => ({
  id,
  dirPath: `/plugins/${id}`,
  manifest: parsePluginManifest({
    descriptor: createAgentPluginDescriptor({
      id,
      version,
      name: id,
      description: `Test plugin ${id}`,
      contributions: [{ kind: 'tool' }],
      dependencies,
    }),
    wikis: [],
    uiExtensions: [],
  }),
})

describe('Plugin catalog', () => {
  test('supports exact and caret compatibility without accepting unrelated majors', () => {
    expect(satisfiesPluginVersion('1.3.0', '^1.2.0')).toBe(true)
    expect(satisfiesPluginVersion('2.0.0', '^1.2.0')).toBe(false)
    expect(satisfiesPluginVersion('0.2.4', '^0.2.1')).toBe(true)
    expect(satisfiesPluginVersion('0.3.0', '^0.2.1')).toBe(false)
    expect(satisfiesPluginVersion('1.2.3', '1.2.3')).toBe(true)
  })

  test('orders dependencies before dependents', () => {
    const base = plugin('base', '1.2.0')
    const feature = plugin('feature', '1.0.0', [{ id: 'base', versionRange: '^1.0.0' }])
    expect(resolvePluginLoadOrder([feature, base]).map(candidate => candidate.id)).toEqual(['base', 'feature'])
  })

  test('rejects missing, incompatible, duplicate, and cyclic plugins', () => {
    expect(() => resolvePluginLoadOrder([
      plugin('feature', '1.0.0', [{ id: 'missing', versionRange: '^1.0.0' }]),
    ])).toThrow('requires missing plugin')
    expect(() => resolvePluginLoadOrder([
      plugin('base', '2.0.0'),
      plugin('feature', '1.0.0', [{ id: 'base', versionRange: '^1.0.0' }]),
    ])).toThrow('installed version is 2.0.0')
    expect(() => resolvePluginLoadOrder([plugin('duplicate'), plugin('duplicate')])).toThrow('duplicate plugin id')
    expect(() => resolvePluginLoadOrder([
      plugin('first', '1.0.0', [{ id: 'second', versionRange: '^1.0.0' }]),
      plugin('second', '1.0.0', [{ id: 'first', versionRange: '^1.0.0' }]),
    ])).toThrow('dependency cycle')
  })
})
