import { describe, it, expect, beforeEach, afterEach } from 'bun:test'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadAllPlugins, loadPlugin } from './loader.ts'
import { createToolRegistry } from '../core/tool-registry.ts'
import { createSkillStore } from '../skills/loader.ts'
import { createAgentPluginDescriptor, parsePluginManifest } from './manifest.ts'
import type { Plugin, PluginManifest } from './types.ts'

const TOOL_SRC = (name: string, body = `return { success: true, data: '${name}' }`) => `
export default {
  name: '${name}',
  description: 'test tool ${name}',
  parameters: { type: 'object', properties: {} },
  execute: async () => { ${body} },
}
`

const SKILL_MD = (name: string, desc: string) => `---
name: ${name}
description: ${desc}
---

Body for ${name}.
`

const manifestFor = (id: string, kinds: ReadonlyArray<string>): PluginManifest => parsePluginManifest({
  descriptor: createAgentPluginDescriptor({
    id,
    version: '1.0.0',
    name: id,
    description: `Test plugin ${id}`,
    contributions: kinds.map(kind => ({ kind })),
  }),
  wikis: [],
  uiExtensions: [],
})

const pluginFor = (dirPath: string, id: string, kinds: ReadonlyArray<string>): Plugin => ({
  id,
  dirPath,
  manifest: manifestFor(id, kinds),
})

const writeManifest = async (dirPath: string, id: string, kinds: ReadonlyArray<string>): Promise<void> => {
  await writeFile(join(dirPath, 'plugin.json'), JSON.stringify(manifestFor(id, kinds)))
}

describe('loadPlugin', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'plugins-loader-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('loads a plugin with namespaced tools and skills', async () => {
    const pluginDir = join(root, 'atc')
    await mkdir(join(pluginDir, 'tools'), { recursive: true })
    await mkdir(join(pluginDir, 'skills', 'chart-reader'), { recursive: true })
    await writeFile(join(pluginDir, 'tools', 'station_status.ts'), TOOL_SRC('station_status'))
    await writeFile(
      join(pluginDir, 'skills', 'chart-reader', 'SKILL.md'),
      SKILL_MD('chart-reader', 'Read site-survey charts'),
    )

    const registry = createToolRegistry()
    const store = createSkillStore()
    const result = await loadPlugin(
      pluginFor(pluginDir, 'atc', ['tool', 'skill']),
      registry,
      store,
    )

    expect(result.tools).toEqual(['atc_station_status'])
    expect(result.skills).toEqual(['atc/chart-reader'])
    expect(registry.has('atc_station_status')).toBe(true)
    expect(registry.has('station_status')).toBe(false)
    expect(store.get('atc/chart-reader')).toBeDefined()
    expect(store.get('atc/chart-reader')?.plugin).toBe('atc')
    expect(store.get('atc/chart-reader')?.displayName).toBe('chart-reader')
  })

  it('two plugins can ship tools with the same raw name', async () => {
    for (const ns of ['atc', 'driving']) {
      const pluginDir = join(root, ns)
      await mkdir(join(pluginDir, 'tools'), { recursive: true })
      await writeFile(join(pluginDir, 'tools', 'plan.ts'), TOOL_SRC('plan'))
      await writeManifest(pluginDir, ns, ['tool'])
    }

    const registry = createToolRegistry()
    const store = createSkillStore()
    await loadAllPlugins(root, registry, store)

    expect(registry.has('atc_plan')).toBe(true)
    expect(registry.has('driving_plan')).toBe(true)
    expect(registry.has('plan')).toBe(false) // unprefixed slot stays free for built-ins
  })

  it('registered tool name matches registry key (LLM-facing)', async () => {
    const pluginDir = join(root, 'atc')
    await mkdir(join(pluginDir, 'tools'), { recursive: true })
    await writeFile(join(pluginDir, 'tools', 'plan.ts'), TOOL_SRC('plan'))

    const registry = createToolRegistry()
    const store = createSkillStore()
    await loadPlugin(pluginFor(pluginDir, 'atc', ['tool']), registry, store)

    const tool = registry.get('atc_plan')
    expect(tool?.name).toBe('atc_plan')
  })

  it('source metadata carries plugin + displayName', async () => {
    const pluginDir = join(root, 'atc')
    await mkdir(join(pluginDir, 'tools'), { recursive: true })
    await writeFile(join(pluginDir, 'tools', 'plan.ts'), TOOL_SRC('plan'))

    const registry = createToolRegistry()
    const store = createSkillStore()
    await loadPlugin(pluginFor(pluginDir, 'atc', ['tool']), registry, store)

    const entry = registry.getEntry('atc_plan')
    expect(entry?.source.kind).toBe('plugin-owned')
    expect(entry?.source.plugin).toBe('atc')
    expect(entry?.source.displayName).toBe('plan')
  })

  it('unregisterByPlugin removes every plugin-owned tool in one go', async () => {
    const pluginDir = join(root, 'atc')
    await mkdir(join(pluginDir, 'tools'), { recursive: true })
    await writeFile(join(pluginDir, 'tools', 'a.ts'), TOOL_SRC('a'))
    await writeFile(join(pluginDir, 'tools', 'b.ts'), TOOL_SRC('b'))

    const registry = createToolRegistry()
    const store = createSkillStore()
    await loadPlugin(pluginFor(pluginDir, 'atc', ['tool']), registry, store)

    expect(registry.has('atc_a')).toBe(true)
    expect(registry.has('atc_b')).toBe(true)

    const removed = registry.unregisterByPlugin('atc')
    expect([...removed].sort()).toEqual(['atc_a', 'atc_b'])
    expect(registry.has('atc_a')).toBe(false)
    expect(registry.has('atc_b')).toBe(false)
  })

  it('removeByPlugin sweeps plugin-scoped skills', async () => {
    const pluginDir = join(root, 'atc')
    await mkdir(join(pluginDir, 'skills', 's1'), { recursive: true })
    await mkdir(join(pluginDir, 'skills', 's2'), { recursive: true })
    await writeFile(join(pluginDir, 'skills', 's1', 'SKILL.md'), SKILL_MD('s1', 'one'))
    await writeFile(join(pluginDir, 'skills', 's2', 'SKILL.md'), SKILL_MD('s2', 'two'))

    const registry = createToolRegistry()
    const store = createSkillStore()
    await loadPlugin(pluginFor(pluginDir, 'atc', ['skill']), registry, store)

    const removed = store.removeByPlugin('atc')
    expect([...removed].sort()).toEqual(['atc/s1', 'atc/s2'])
    expect(store.get('atc/s1')).toBeUndefined()
  })

  it('rejects undeclared contribution directories before mutating registries', async () => {
    const pluginDir = join(root, 'atc')
    await mkdir(join(pluginDir, 'tools'), { recursive: true })
    await writeFile(join(pluginDir, 'tools', 'plan.ts'), TOOL_SRC('plan'))

    const registry = createToolRegistry()
    const store = createSkillStore()
    const result = await loadPlugin(pluginFor(pluginDir, 'atc', ['skill']), registry, store)

    expect(result.errors.join(' ')).toContain('contains tool contributions but does not declare them')
    expect(registry.has('atc_plan')).toBe(false)
  })
})
