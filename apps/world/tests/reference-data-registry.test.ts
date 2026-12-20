import { describe, expect, test } from 'bun:test'
import { electricGridPlugin } from '../src/plugins/electric-grid/plugin.ts'
import { gridNorwayDatasetId } from '../src/plugins/electric-grid/datasets/grid-norway.ts'
import { electricGridReferenceDatasetBuilders } from '../src/plugins/electric-grid/reference-datasets.ts'
import {
  collectRegisteredDatasets,
  findRegisteredDataset,
  type RegistryEnvironment,
} from '../src/reference-data/registry.ts'
import type { WorldPlugin } from '../src/core/plugins/protocol.ts'
import { createWorldPluginDescriptor } from '../src/core/plugins/protocol.ts'

const emptyEnv: RegistryEnvironment = {}

const electricGridPluginWithReferenceDatasets: WorldPlugin = {
  ...electricGridPlugin,
  referenceData: {
    builders: electricGridReferenceDatasetBuilders,
    datasetIds: electricGridPlugin.referenceData?.datasetIds ?? [],
  },
}
const plugins: ReadonlyArray<WorldPlugin> = [
  electricGridPluginWithReferenceDatasets,
]

describe('reference-data registry (collector)', () => {
  test('lists plugin-owned reference dataset contributions', () => {
    const datasets = collectRegisteredDatasets(plugins)
    expect(datasets.map(d => String(d.id))).toContain(String(gridNorwayDatasetId))
  })

  test('grid-norway build() returns an OSM PBF dataset config for a pinned extract', () => {
    const descriptor = findRegisteredDataset(String(gridNorwayDatasetId), plugins)!
    const config = descriptor.build({
      GRID_NORWAY_OSM_PBF_PATH: '/opt/leitbild/maps/sources/norway-latest.osm.pbf',
      GRID_NORWAY_OSM_PBF_MAX_AGE_DAYS: '14',
    })
    expect(String(config.id)).toBe(String(gridNorwayDatasetId))
    expect(config.sources.map(source => String(source.id))).toEqual(['osm:pbf-power:NO'])
    expect(config.licences.map(licence => String(licence.id))).toEqual(['osm-odbl-1.0'])
  })

  test('grid-norway build() refuses an unpinned or ambiguously pinned extract', () => {
    const descriptor = findRegisteredDataset(String(gridNorwayDatasetId), plugins)!
    expect(() => descriptor.build(emptyEnv)).toThrow('GRID_NORWAY_OSM_PBF_PATH is required')
    expect(() => descriptor.build({ GRID_NORWAY_OSM_PBF_PATH: '/x.osm.pbf' })).toThrow('exactly one of')
    expect(() => descriptor.build({
      GRID_NORWAY_OSM_PBF_PATH: '/x.osm.pbf',
      GRID_NORWAY_OSM_PBF_SHA256: 'a'.repeat(64),
      GRID_NORWAY_OSM_PBF_MAX_AGE_DAYS: '14',
    })).toThrow('exactly one of')
    expect(() => descriptor.build({ GRID_NORWAY_OSM_PBF_PATH: '/x.osm.pbf', GRID_NORWAY_OSM_PBF_SHA256: 'abc' })).toThrow('64 lowercase hex')
    expect(() => descriptor.build({ GRID_NORWAY_OSM_PBF_PATH: '/x.osm.pbf', GRID_NORWAY_OSM_PBF_MAX_AGE_DAYS: 'soon' })).toThrow('positive number of days')
  })

  test('findRegisteredDataset returns null for unknown id', () => {
    expect(findRegisteredDataset('does-not-exist', plugins)).toBeNull()
  })

  test('empty plugin list yields zero datasets without throwing', () => {
    expect(collectRegisteredDatasets([])).toEqual([])
  })

  test('duplicate dataset id across plugins throws', () => {
    const dup: WorldPlugin = {
      ...electricGridPluginWithReferenceDatasets,
      descriptor: createWorldPluginDescriptor({
        id: 'grid-clone',
        version: electricGridPlugin.descriptor.version,
        name: 'Grid Clone',
        description: 'Test plugin.',
        contributions: electricGridPlugin.descriptor.contributions.map(contribution => contribution.kind),
      }),
    }
    expect(() => collectRegisteredDatasets([electricGridPluginWithReferenceDatasets, dup])).toThrow(/duplicate dataset id/)
  })
})
