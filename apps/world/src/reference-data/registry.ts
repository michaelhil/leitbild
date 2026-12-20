import type { WorldPlugin } from '../core/plugins/protocol.ts'
import type { DatasetConfig, DatasetId } from './types.ts'

// Reference-data dataset registry.
// Datasets are plugin-owned (ADR 0019). The CLI and pipeline collect dataset
// contributions from all active Leitbild plugins at runtime via
// `collectRegisteredDatasets`. Plugins that need external API keys read them
// from the supplied environment when the CLI calls `build()` — missing env
// throws at that point, not at module load.

export type RegistryEnvironment = {
  readonly [key: string]: string | undefined
}

export interface RegisteredDataset {
  readonly id: DatasetId
  /**
   * Construct the DatasetConfig from the supplied environment. Throws if a
   * required env var (a source-specific access key) is missing.
   */
  readonly build: (env: RegistryEnvironment) => DatasetConfig
}

const buildPluginBuilders = (plugin: WorldPlugin): ReadonlyArray<RegisteredDataset> => {
  if (!plugin.referenceData || plugin.referenceData.builders.length === 0) return []
  return plugin.referenceData.builders.map((builder): RegisteredDataset => ({
    id: builder.id,
    build: (env) => {
      const cfg = builder.build(env)
      if (cfg.id !== builder.id) {
        throw new Error(
          `reference-data registry: plugin "${plugin.descriptor.id}" declared builder id "${String(builder.id)}" but build() returned dataset id "${String(cfg.id)}"`,
        )
      }
      return cfg
    },
  }))
}

/**
 * Walk the supplied plugin list and collect every reference-dataset contribution.
 * Plugin builders declare their id upfront so the CLI can list / filter without
 * triggering env reads.
 */
export const collectRegisteredDatasets = (
  plugins: ReadonlyArray<WorldPlugin>,
): ReadonlyArray<RegisteredDataset> => {
  const seen = new Set<string>()
  const out: RegisteredDataset[] = []
  for (const plugin of plugins) {
    for (const descriptor of buildPluginBuilders(plugin)) {
      const id = String(descriptor.id)
      if (seen.has(id)) {
        throw new Error(`reference-data registry: duplicate dataset id "${id}" contributed by multiple plugins`)
      }
      seen.add(id)
      out.push(descriptor)
    }
  }
  return out
}

export const findRegisteredDataset = (
  datasetId: string,
  plugins: ReadonlyArray<WorldPlugin>,
): RegisteredDataset | null => {
  for (const d of collectRegisteredDatasets(plugins)) {
    if (String(d.id) === datasetId) return d
  }
  return null
}
