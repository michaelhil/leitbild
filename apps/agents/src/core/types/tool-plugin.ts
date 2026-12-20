import type { ToolRegistryEntry } from './tool.ts'

/** The plugin that owns this tool, or undefined for built-in/authored sources. */
export const owningPluginFor = (entry: ToolRegistryEntry): string | undefined =>
  entry.source.plugin

/** Human-readable provenance without pretending every tool belongs to a plugin. */
export const contributionSourceFor = (entry: ToolRegistryEntry): string =>
  owningPluginFor(entry) ?? (entry.source.kind === 'built-in' ? 'built-in' : 'authored')
