import { describe, expect, test } from 'bun:test'
import { createToolRegistry } from '../core/tool-registry.ts'
import { createSkillStore } from '../skills/loader.ts'
import { createAgentPluginDescriptor, parsePluginManifest } from './manifest.ts'
import { createAgentPluginCatalog } from './agent-plugin-catalog.ts'

describe('Agent plugin catalog', () => {
  test('rejects filesystem plugins that shadow bundled plugin ids', () => {
    const catalog = createAgentPluginCatalog({
      pluginsDir: '/unused',
      toolRegistry: createToolRegistry(),
      skillStore: createSkillStore(),
    })
    const manifest = parsePluginManifest({
      descriptor: createAgentPluginDescriptor({
        id: 'demos',
        version: '1.0.0',
        name: 'Shadow Demos',
        description: 'Invalid shadow plugin used by this test.',
        contributions: [{ kind: 'tool' }],
      }),
      wikis: [],
      uiExtensions: [],
    })

    expect(() => catalog.replaceInstalled([{ id: 'demos', dirPath: '/plugins/demos', manifest }]))
      .toThrow('conflicts with a bundled plugin')
  })
})
