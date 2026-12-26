// The plugins' embed-only contributions (ruling Q19): panels drawn with
// OpenBridge, which no chunk the World application loads may reach, so only
// the embed bundle imports this file. It is the one embed file that names
// plugins: each one's plugins/<plugin>/ui/embed.ts, whose default export is its
// PluginEmbedContribution. The vignette itself names none.
import type { PluginEmbedContribution } from '../../core/plugins/protocol.ts'

const embedLoaders: Readonly<Record<string, () => Promise<{ readonly default: PluginEmbedContribution }>>> = {
  'lfr-1': () => import('../../plugins/lfr-1/ui/embed.ts'),
  'process-plant': () => import('../../plugins/process-plant/ui/embed.ts'),
}

/** A plugin's embed contribution; null for a plugin that contributes none. */
export const loadEmbedPlugin = async (pluginId: string): Promise<PluginEmbedContribution | null> =>
  Object.hasOwn(embedLoaders, pluginId) ? (await embedLoaders[pluginId]!()).default : null
