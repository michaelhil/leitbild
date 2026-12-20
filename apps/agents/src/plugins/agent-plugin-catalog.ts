import type { ToolRegistry } from '../core/types/tool.ts'
import type { SkillStore } from '../skills/loader.ts'
import { getAvailablePlugins } from './registry.ts'
import { BUNDLED_PLUGINS } from './bundled.ts'
import { scanPlugins } from './scanner.ts'
import type { Plugin, PluginManifest } from './types.ts'

export interface AgentPluginCatalogEntry {
  readonly id: string
  readonly deployment: 'bundled' | 'installed'
  readonly descriptor: PluginManifest['descriptor']
  readonly wikis: PluginManifest['wikis']
  readonly uiExtensions: PluginManifest['uiExtensions']
  readonly tools: ReadonlyArray<string>
  readonly skills: ReadonlyArray<string>
}

export interface AvailableAgentPlugin {
  readonly name: string
  readonly repoName: string
  readonly source: string
  readonly repoUrl: string
  readonly description: string
  readonly installed: boolean
}

/** Deployment-scoped, authoritative inventory of Agent plugins and contributions. */
export interface AgentPluginCatalog {
  readonly list: () => ReadonlyArray<AgentPluginCatalogEntry>
  readonly has: (pluginId: string) => boolean
  readonly installed: () => ReadonlyArray<Plugin>
  readonly replaceInstalled: (plugins: ReadonlyArray<Plugin>) => void
  readonly reload: () => Promise<ReadonlyArray<Plugin>>
  readonly listAvailable: () => Promise<ReadonlyArray<AvailableAgentPlugin>>
}

export const createAgentPluginCatalog = (deps: {
  readonly pluginsDir: string
  readonly toolRegistry: ToolRegistry
  readonly skillStore: SkillStore
}): AgentPluginCatalog => {
  let installedPlugins: ReadonlyArray<Plugin> = []

  const replaceInstalled = (plugins: ReadonlyArray<Plugin>): void => {
    const bundledIds = new Set(BUNDLED_PLUGINS.map(plugin => plugin.manifest.descriptor.id))
    const override = plugins.find(plugin => bundledIds.has(plugin.id))
    if (override) throw new Error(`Installed plugin ${override.id} conflicts with a bundled plugin`)
    installedPlugins = [...plugins]
  }

  const list = (): ReadonlyArray<AgentPluginCatalogEntry> => {
    const tools = deps.toolRegistry.listEntries()
    const skills = deps.skillStore.list()
    const entryFor = (
      manifest: PluginManifest,
      deployment: AgentPluginCatalogEntry['deployment'],
    ): AgentPluginCatalogEntry => {
      const id = manifest.descriptor.id
      return {
        id,
        deployment,
        descriptor: manifest.descriptor,
        wikis: manifest.wikis,
        uiExtensions: manifest.uiExtensions,
        tools: tools.filter(entry => entry.source.plugin === id).map(entry => entry.tool.name).sort(),
        skills: skills.filter(skill => skill.plugin === id).map(skill => skill.name).sort(),
      }
    }
    return [
      ...BUNDLED_PLUGINS.map(plugin => entryFor(plugin.manifest, 'bundled')),
      ...installedPlugins
        .map(plugin => entryFor(plugin.manifest, 'installed'))
        .sort((left, right) => left.id.localeCompare(right.id)),
    ]
  }

  return {
    list,
    has: pluginId => BUNDLED_PLUGINS.some(plugin => plugin.manifest.descriptor.id === pluginId)
      || installedPlugins.some(plugin => plugin.id === pluginId),
    installed: () => installedPlugins,
    replaceInstalled,
    reload: async () => {
      const plugins = await scanPlugins(deps.pluginsDir)
      replaceInstalled(plugins)
      return plugins
    },
    listAvailable: async () => {
      const available = await getAvailablePlugins()
      const installedIds = new Set(installedPlugins.map(plugin => plugin.id))
      return available.map(plugin => ({ ...plugin, installed: installedIds.has(plugin.name) }))
    },
  }
}
