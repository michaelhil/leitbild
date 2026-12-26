import { createActivePluginViews, type ActivePluginViews } from '../core/plugins/active-views.ts'
import type { WorldPluginView } from '../core/plugins/protocol.ts'

type PluginLoader = () => Promise<WorldPluginView>

const pluginLoaders = {
  fieldwork: async () => (await import('../plugins/fieldwork/ui-plugin.ts')).fieldworkPluginView,
  weather: async () => (await import('../plugins/weather/ui-plugin.ts')).weatherPluginView,
  'situation-monitor': async () => (await import('../plugins/situation-monitor/ui-plugin.ts')).situationMonitorPluginView,
  'shared-place': async () => (await import('../plugins/shared-place/ui-plugin.ts')).sharedPlacePluginView,
  'process-plant': async () => (await import('../plugins/process-plant/ui-plugin.ts')).processPlantPluginView,
  'lfr-1': async () => (await import('../plugins/lfr-1/ui-plugin.ts')).lfrPluginView,
  'physical-layout': async () => (await import('../plugins/physical-layout/ui-plugin.ts')).physicalLayoutPluginView,
  'electric-grid': async () => (await import('../plugins/electric-grid/ui-plugin.ts')).electricGridPluginView,
  traffic: async () => (await import('../plugins/traffic/ui-plugin.ts')).trafficPluginView,
  railway: async () => (await import('../plugins/railway/ui-plugin.ts')).railwayPluginView,
  fire: async () => (await import('../plugins/fire/ui-plugin.ts')).firePluginView,
  maritime: async () => (await import('../plugins/maritime/ui-plugin.ts')).maritimePluginView,
} satisfies Record<string, PluginLoader>

type KnownUiPluginId = keyof typeof pluginLoaders

/** Reviewed browser entry points. A parity test keeps this boundary aligned with the server assembly. */
export const knownUiPluginIds: ReadonlyArray<string> = Object.keys(pluginLoaders).sort()

const loadedPlugins = new Map<string, WorldPluginView>()

const isKnownUiPluginId = (pluginId: string): pluginId is KnownUiPluginId =>
  Object.hasOwn(pluginLoaders, pluginId)

export const loadUiPlugin = async (pluginId: string): Promise<WorldPluginView> => {
  const loaded = loadedPlugins.get(pluginId)
  if (loaded) return loaded
  if (!isKnownUiPluginId(pluginId)) throw new Error(`scene references unknown UI plugin: ${pluginId}`)
  const plugin = await pluginLoaders[pluginId]()
  if (plugin.descriptor.id !== pluginId) throw new Error(`UI plugin loader for ${pluginId} returned ${plugin.descriptor.id}`)
  loadedPlugins.set(pluginId, plugin)
  return plugin
}

export const loadActivePluginViews = async (
  pluginIds: ReadonlyArray<string>,
): Promise<ActivePluginViews> => {
  if (pluginIds.length === 0) throw new Error('scene declares no active plugins')
  const uniquePluginIds = new Set(pluginIds)
  if (uniquePluginIds.size !== pluginIds.length) {
    const duplicates = pluginIds.filter((pluginId, index) => pluginIds.indexOf(pluginId) !== index)
    throw new Error(`scene declares duplicate plugins: ${[...new Set(duplicates)].join(', ')}`)
  }
  const plugins = await Promise.all(pluginIds.map(loadUiPlugin))
  return createActivePluginViews(plugins)
}
