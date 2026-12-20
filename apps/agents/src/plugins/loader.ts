// Plugin loader — orchestrates loading one or many plugins under ~/.leitbild/plugins.
//
// A plugin is a directory that may contain:
//   - plugin.json              (required strict descriptor + metadata)
//   - tools/*.ts             (tools, namespaced as `<plugin>_<name>`)
//   - skills/<name>/SKILL.md (skills, namespaced as `<plugin>/<name>`)
//   - scripts/*.md           (declarative Agent Scripts)
//   - geodata/*.geojson      (curated map context)
//
// Tool conflicts across plugins are physically impossible thanks to the
// namespace prefix. A plugin tool cannot shadow a built-in (built-ins stay
// unprefixed).

import type { Plugin } from './types.ts'
import type { ToolRegistry } from '../core/types/tool.ts'
import type { SkillStore } from '../skills/loader.ts'
import { loadToolDirectory } from '../tools/loader.ts'
import { loadSkills } from '../skills/loader.ts'
import { scanPlugins } from './scanner.ts'
import { resolvePluginLoadOrder } from './catalog.ts'
import { join } from 'node:path'
import { stat } from 'node:fs/promises'

export interface PluginLoadResult {
  readonly plugin: Plugin
  readonly tools: ReadonlyArray<string>   // registry keys (prefixed)
  readonly skills: ReadonlyArray<string>  // registry keys (prefixed)
  readonly errors: ReadonlyArray<string>
}

const directoryContributions = {
  tool: 'tools',
  skill: 'skills',
  script: 'scripts',
  geodata: 'geodata',
} as const

const isDirectory = async (path: string): Promise<boolean> => {
  try { return (await stat(path)).isDirectory() } catch { return false }
}

/** Rejects undeclared contribution directories and declarations with no implementation. */
export const validatePluginLayout = async (plugin: Plugin): Promise<void> => {
  const declaredKinds = new Set(plugin.manifest.descriptor.contributions.map(contribution => contribution.kind))
  for (const [kind, directory] of Object.entries(directoryContributions)) {
    const present = await isDirectory(join(plugin.dirPath, directory))
    const declared = declaredKinds.has(kind)
    if (present !== declared) {
      throw new Error(
        `Plugin ${plugin.id} ${present ? 'contains' : 'declares'} ${kind} contributions but `
        + `${present ? 'does not declare them' : `has no ${directory}/ directory`}`,
      )
    }
  }
}

export const loadPlugin = async (
  plugin: Plugin,
  toolRegistry: ToolRegistry,
  skillStore: SkillStore,
): Promise<PluginLoadResult> => {
  const errors: string[] = []

  try {
    await validatePluginLayout(plugin)
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error))
    return { plugin, tools: [], skills: [], errors }
  }

  const toolResult = await loadToolDirectory(join(plugin.dirPath, 'tools'), toolRegistry, {
    kind: 'plugin-owned',
    plugin: plugin.id,
    namespacePrefix: plugin.id,
  })
  for (const e of toolResult.errors) errors.push(`${plugin.id}/tools: ${e}`)

  const skillResult = await loadSkills(join(plugin.dirPath, 'skills'), skillStore, toolRegistry, {
    namespacePrefix: plugin.id,
    plugin: plugin.id,
  })
  for (const e of skillResult.errors) errors.push(`${plugin.id}/skills: ${e}`)

  if (errors.length > 0) {
    toolRegistry.unregisterByPlugin(plugin.id)
    skillStore.removeByPlugin(plugin.id)
  }

  return {
    plugin,
    tools: toolResult.loaded,
    skills: skillResult.loaded,
    errors,
  }
}

export const loadAllPlugins = async (
  pluginsRoot: string,
  toolRegistry: ToolRegistry,
  skillStore: SkillStore,
): Promise<ReadonlyArray<PluginLoadResult>> => {
  const plugins = resolvePluginLoadOrder(await scanPlugins(pluginsRoot))
  await Promise.all(plugins.map(validatePluginLayout))
  const results: PluginLoadResult[] = []
  for (const plugin of plugins) {
    const result = await loadPlugin(plugin, toolRegistry, skillStore)
    results.push(result)
    if (result.errors.length > 0) {
      for (const loaded of results) {
        toolRegistry.unregisterByPlugin(loaded.plugin.id)
        skillStore.removeByPlugin(loaded.plugin.id)
      }
      throw new Error(`Plugin ${plugin.id} failed to load: ${result.errors.join('; ')}`)
    }
  }
  if (results.length > 0) {
    const totals = results.reduce(
      (acc, r) => ({
        plugins: acc.plugins + 1,
        tools: acc.tools + r.tools.length,
        skills: acc.skills + r.skills.length,
      }),
      { plugins: 0, tools: 0, skills: 0 },
    )
    console.log(`[plugins] ${totals.plugins} plugins loaded (${totals.tools} tools, ${totals.skills} skills)`)
  }
  return results
}
