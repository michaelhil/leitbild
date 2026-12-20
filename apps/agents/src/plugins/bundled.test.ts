// Sanity tests on the bundled-plugin registry.

import { describe, expect, test } from 'bun:test'
import { BUNDLED_PLUGINS, getBundledPlugin } from './bundled.ts'

describe('BUNDLED_PLUGINS', () => {
  test('contains only real compiled Agent plugins', () => {
    expect(BUNDLED_PLUGINS.map(plugin => plugin.manifest.descriptor.id)).toEqual(['demos'])
  })

  test('every entry has the expected shape', () => {
    for (const plugin of BUNDLED_PLUGINS) {
      expect(String(plugin.manifest.descriptor.moduleId)).toBe('agents')
      expect(plugin.manifest.descriptor.id.length).toBeGreaterThan(0)
      expect(plugin.manifest.descriptor.name.length).toBeGreaterThan(0)
      expect(plugin.manifest.descriptor.description?.length).toBeGreaterThan(0)
    }
  })

  test('getBundledPlugin lookup', () => {
    expect(getBundledPlugin('demos')?.manifest.descriptor.id).toBe('demos')
    expect(getBundledPlugin('pwr-ops')).toBeUndefined()
    expect(getBundledPlugin('nope')).toBeUndefined()
  })
})
