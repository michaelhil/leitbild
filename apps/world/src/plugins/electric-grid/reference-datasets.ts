import type { PluginReferenceDatasetBuilder } from '../../core/plugins/protocol.ts'
import { createGridNorwayDataset, gridNorwayDatasetId } from '../../grid-workshop/datasets/grid-norway.ts'
import type { OsmPbfPin } from '../../grid-workshop/sources/osm-pbf-power.ts'

type Env = Readonly<Record<string, string | undefined>>

const requiredEnv = (env: Env, key: string): string => {
  const value = env[key]
  if (value === undefined || value.trim() === '') throw new Error(`electric-grid plugin: ${key} is required`)
  return value.trim()
}

// The OSM extract is a pinned input: either its exact sha256 or a maximum age of its replication timestamp.
const osmPbfPinFromEnv = (env: Env): OsmPbfPin => {
  const sha256 = env.GRID_NORWAY_OSM_PBF_SHA256
  const maxAgeDays = env.GRID_NORWAY_OSM_PBF_MAX_AGE_DAYS
  if ((sha256 === undefined) === (maxAgeDays === undefined)) {
    throw new Error('electric-grid plugin: set exactly one of GRID_NORWAY_OSM_PBF_SHA256 or GRID_NORWAY_OSM_PBF_MAX_AGE_DAYS')
  }
  if (sha256 !== undefined) return { kind: 'sha256', sha256: sha256.trim().toLowerCase() }
  return { kind: 'max-age', maxAgeDays: Number(maxAgeDays), now: () => new Date() }
}

export const electricGridReferenceDatasetBuilders: ReadonlyArray<PluginReferenceDatasetBuilder> = [{
  id: gridNorwayDatasetId,
  build: (env) => createGridNorwayDataset({
    osmPbf: {
      path: requiredEnv(env, 'GRID_NORWAY_OSM_PBF_PATH'),
      pin: osmPbfPinFromEnv(env),
    },
  }),
}]
