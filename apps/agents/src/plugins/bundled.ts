import type { Tool } from '../core/types/tool.ts'
import { createAgentPluginDescriptor } from './manifest.ts'
import type { PluginManifest } from './types.ts'

export interface BundledPlugin {
  readonly manifest: PluginManifest
  readonly loadTools: () => Promise<ReadonlyArray<Tool>>
}

const descriptor = (
  id: string,
  name: string,
  description: string,
  contributionKinds: ReadonlyArray<string>,
): PluginManifest['descriptor'] => createAgentPluginDescriptor({
  id,
  version: '1.0.0',
  name,
  description,
  contributions: contributionKinds.map(kind => ({ kind })),
})

export const BUNDLED_PLUGINS: ReadonlyArray<BundledPlugin> = [
  {
    manifest: {
      descriptor: descriptor('demos', 'Demos', 'Capability showcase tools.', ['tool']),
      wikis: [],
      uiExtensions: [],
    },
    loadTools: async () => (await import('./synthetic-demos/tools/index.ts')).BUNDLED_DEMO_TOOLS,
  },
]

export const getBundledPlugin = (pluginId: string): BundledPlugin | undefined =>
  BUNDLED_PLUGINS.find(plugin => plugin.manifest.descriptor.id === pluginId)
