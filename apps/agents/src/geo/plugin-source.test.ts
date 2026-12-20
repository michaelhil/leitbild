// Plugin-source geodata loader tests. Exercises the on-disk scan + parse,
// plugin tagging, and the room-aware filter in store.listCategoryForRoom.

import { describe, expect, test, afterEach, beforeEach } from 'bun:test'
import { mkdtemp, mkdir, rename, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { refreshPluginGeodata, getPluginFeatures, getAllPluginFeatures, __resetPluginGeodataCache } from './plugin-source.ts'
import { listCategoryForRoom } from './store.ts'
import { createAgentPluginDescriptor } from '../plugins/manifest.ts'

const fc = (features: ReadonlyArray<unknown>): string =>
  JSON.stringify({ type: 'FeatureCollection', features })

// Realistic plugin-author shape: no `verified` or `source` set (the loader
// stamps plugin=<ns>, source='plugin', verified=true defaults). isValidGeoFeature
// requires id/name/category/Point — that's what tests exercise.
const feature = (id: string, name: string, category: string, lat: number, lng: number) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: { id, name, category },
})

const writePluginManifest = async (root: string, directoryId: string, pluginId = directoryId): Promise<void> => {
  await writeFile(join(root, directoryId, 'plugin.json'), JSON.stringify({
    descriptor: createAgentPluginDescriptor({
      id: pluginId,
      version: '1.0.0',
      name: pluginId,
      description: `Test plugin ${pluginId}`,
      contributions: [{ kind: 'geodata' }],
    }),
    wikis: [],
    uiExtensions: [],
  }))
}

describe('plugin-source geodata loader', () => {
  let pluginsDir: string

  beforeEach(async () => {
    __resetPluginGeodataCache()
    pluginsDir = await mkdtemp(join(tmpdir(), 'leitbild-plugin-geo-'))
  })

  afterEach(async () => {
    await rm(pluginsDir, { recursive: true, force: true })
    __resetPluginGeodataCache()
  })

  test('loads features from <plugin>/geodata/*.geojson and tags them', async () => {
    await mkdir(join(pluginsDir, 'site-survey', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, 'site-survey')
    await writeFile(
      join(pluginsDir, 'site-survey', 'geodata', 'airports.geojson'),
      fc([feature('osl', 'Oslo Airport', 'airports', 60.19, 11.10)]),
      'utf-8',
    )
    const state = await refreshPluginGeodata(pluginsDir)
    expect(state.errors).toEqual([])
    expect(state.perPluginFeatureCounts.get('site-survey')).toBe(1)

    const airports = getPluginFeatures('airports')
    expect(airports).toHaveLength(1)
    expect(airports[0]?.properties.source).toBe('plugin')
    expect(airports[0]?.properties.plugin).toBe('site-survey')
    expect(airports[0]?.properties.verified).toBe(true)   // plugin default
  })

  test('multiple files per plugin merge into the category map', async () => {
    await mkdir(join(pluginsDir, 'site-survey', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, 'site-survey')
    await writeFile(
      join(pluginsDir, 'site-survey', 'geodata', 'airports.geojson'),
      fc([feature('osl', 'Oslo', 'airports', 60.19, 11.10)]),
    )
    await writeFile(
      join(pluginsDir, 'site-survey', 'geodata', 'navaids.geojson'),
      fc([feature('osd-vor', 'OSD VOR', 'navaids', 60.0, 11.0)]),
    )

    await refreshPluginGeodata(pluginsDir)
    expect(getPluginFeatures('airports')).toHaveLength(1)
    expect(getPluginFeatures('navaids')).toHaveLength(1)
    expect(getAllPluginFeatures()).toHaveLength(2)
  })

  test('two plugins contribute to the same category, both visible', async () => {
    await mkdir(join(pluginsDir, 'site-survey', 'geodata'), { recursive: true })
    await mkdir(join(pluginsDir, 'cafes', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, 'site-survey')
    await writePluginManifest(pluginsDir, 'cafes')
    await writeFile(
      join(pluginsDir, 'site-survey', 'geodata', 'airports.geojson'),
      fc([feature('osl', 'Oslo', 'airports', 60.19, 11.10)]),
    )
    await writeFile(
      join(pluginsDir, 'cafes', 'geodata', 'cafes.geojson'),
      fc([feature('java', 'Java RoomDirectory', 'cafes', 59.91, 10.74)]),
    )

    const state = await refreshPluginGeodata(pluginsDir)
    expect(state.perPluginFeatureCounts.get('site-survey')).toBe(1)
    expect(state.perPluginFeatureCounts.get('cafes')).toBe(1)
  })

  test('malformed files are skipped with a structured error; siblings still load', async () => {
    await mkdir(join(pluginsDir, 'site-survey', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, 'site-survey')
    await writeFile(join(pluginsDir, 'site-survey', 'geodata', 'broken.geojson'), '{ not json')
    await writeFile(
      join(pluginsDir, 'site-survey', 'geodata', 'good.geojson'),
      fc([feature('osl', 'Oslo', 'airports', 60.19, 11.10)]),
    )

    const state = await refreshPluginGeodata(pluginsDir)
    expect(state.errors.some(e => e.file === 'broken.geojson')).toBe(true)
    expect(getPluginFeatures('airports')).toHaveLength(1)
  })

  test('non-Feature entries dropped silently, kept in error log when id missing', async () => {
    await mkdir(join(pluginsDir, 'site-survey', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, 'site-survey')
    await writeFile(
      join(pluginsDir, 'site-survey', 'geodata', 'airports.geojson'),
      fc([
        feature('osl', 'Oslo', 'airports', 60.19, 11.10),
        // missing id — should be skipped + counted in errors
        { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { name: 'X', category: 'airports' } },
      ]),
    )
    const state = await refreshPluginGeodata(pluginsDir)
    expect(state.errors.some(e => /missing properties.id/.test(e.reason))).toBe(true)
    expect(getPluginFeatures('airports')).toHaveLength(1)
  })

  test('listCategoryForRoom filters plugin features by activePlugins', async () => {
    await mkdir(join(pluginsDir, 'site-survey', 'geodata'), { recursive: true })
    await mkdir(join(pluginsDir, 'cafes', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, 'site-survey')
    await writePluginManifest(pluginsDir, 'cafes')
    await writeFile(
      join(pluginsDir, 'site-survey', 'geodata', 'airports.geojson'),
      fc([feature('osl', 'Oslo Airport', 'airports', 60.19, 11.10)]),
    )
    // 'cafes' contributes to a DIFFERENT category — useful for asserting
    // that activation gates per-namespace, not per-category.
    await writeFile(
      join(pluginsDir, 'cafes', 'geodata', 'cafes.geojson'),
      fc([feature('java', 'Java RoomDirectory', 'cafes', 59.91, 10.74)]),
    )
    await refreshPluginGeodata(pluginsDir)

    // Active set with 'site-survey' only: cafes should be hidden.
    const surveyOnly = await listCategoryForRoom('cafes', new Set(['core', 'local', 'site-survey']))
    expect(surveyOnly.filter(f => f.properties.source === 'plugin')).toHaveLength(0)

    const surveyOnlyAirports = await listCategoryForRoom('airports', new Set(['core', 'local', 'site-survey']))
    expect(surveyOnlyAirports.find(f => f.properties.plugin === 'site-survey')).toBeDefined()

    // Both active: both visible.
    const both = await listCategoryForRoom('cafes', new Set(['core', 'local', 'site-survey', 'cafes']))
    expect(both.find(f => f.properties.plugin === 'cafes')).toBeDefined()

    // Neither active: plugin features hidden.
    const neither = await listCategoryForRoom('airports', new Set(['core', 'local']))
    expect(neither.filter(f => f.properties.source === 'plugin')).toHaveLength(0)
  })

  test('concurrent refreshes serialise — final state matches the last filesystem snapshot', async () => {
    // Burst of 3 refreshes against an evolving disk. Each refresh awaits
    // the previous and re-scans, so the third call returns the state with
    // all three plugins. Asserts no in-flight dedupe race drops a plugin.
    await mkdir(join(pluginsDir, 'p1', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, 'p1')
    await writeFile(
      join(pluginsDir, 'p1', 'geodata', 'a.geojson'),
      fc([feature('p1-a', 'A', 'cat', 0, 0)]),
      'utf-8',
    )

    const r1 = refreshPluginGeodata(pluginsDir)

    await mkdir(join(pluginsDir, '_p2', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, '_p2', 'p2')
    await writeFile(
      join(pluginsDir, '_p2', 'geodata', 'a.geojson'),
      fc([feature('p2-a', 'A', 'cat', 0, 0)]),
      'utf-8',
    )
    await rename(join(pluginsDir, '_p2'), join(pluginsDir, 'p2'))
    const r2 = refreshPluginGeodata(pluginsDir)

    await mkdir(join(pluginsDir, '_p3', 'geodata'), { recursive: true })
    await writePluginManifest(pluginsDir, '_p3', 'p3')
    await writeFile(
      join(pluginsDir, '_p3', 'geodata', 'a.geojson'),
      fc([feature('p3-a', 'A', 'cat', 0, 0)]),
      'utf-8',
    )
    await rename(join(pluginsDir, '_p3'), join(pluginsDir, 'p3'))
    const r3 = refreshPluginGeodata(pluginsDir)

    const [s1, s2, s3] = await Promise.all([r1, r2, r3])
    // Per-call snapshot sizes are timing-dependent (a fast scan may see
    // plugins that were written between the refreshPluginGeodata call and the
    // chain dequeueing this scan). What we GUARANTEE is monotonic
    // non-decrease and that the LAST call captures every plugin on disk.
    expect(s1.perPluginFeatureCounts.size).toBeGreaterThanOrEqual(1)
    expect(s2.perPluginFeatureCounts.size).toBeGreaterThanOrEqual(s1.perPluginFeatureCounts.size)
    expect(s3.perPluginFeatureCounts.size).toBeGreaterThanOrEqual(s2.perPluginFeatureCounts.size)
    expect(s3.perPluginFeatureCounts.get('p1')).toBe(1)
    expect(s3.perPluginFeatureCounts.get('p2')).toBe(1)
    expect(s3.perPluginFeatureCounts.get('p3')).toBe(1)
  })
})
