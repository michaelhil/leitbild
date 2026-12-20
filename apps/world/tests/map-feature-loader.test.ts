import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SceneId, IsoTimestamp, OperationalObject } from '../src/core/model/index.ts'
import { geoPointFromLonLat } from '../src/core/model/index.ts'
import {
  createWorldPluginDescriptor,
  emptyPluginSceneConfigSchema,
  type WorldPlugin,
  type PluginMapFeature,
  type PluginMapFeatureQuery,
} from '../src/core/plugins/protocol.ts'
import { createMapFeatureLoader } from '../src/ui/app/map-feature-loader.ts'
import type { SceneRequestOptions } from '../src/ui/scene-client.ts'
import { createActivePluginViews } from '../src/core/plugins/active-views.ts'

const generatedAt = '2026-05-30T00:00:00.000Z' as IsoTimestamp

const viewport = {
  type: 'Polygon',
  coordinates: [[
    geoPointFromLonLat(10, 59).coordinates,
    geoPointFromLonLat(11, 59).coordinates,
    geoPointFromLonLat(11, 60).coordinates,
    geoPointFromLonLat(10, 60).coordinates,
    geoPointFromLonLat(10, 59).coordinates,
  ]],
} as const

const featureFor = (id: string): PluginMapFeature => ({
  id,
  categoryId: 'weather',
  geometry: viewport,
  color: '#2563eb',
  summary: id,
})

const delay = async (ms: number): Promise<void> => {
  await new Promise<void>(resolve => {
    setTimeout(resolve, ms)
  })
}

const createPlugin = (requests: ReadonlyArray<PluginMapFeatureQuery>): WorldPlugin => ({ inspectionReferences: () => [],
  descriptor: createWorldPluginDescriptor({
    id: 'weather-test',
    version: '1.0.0',
    name: 'Weather Test',
    description: 'Test plugin.',
    contributions: ['presentation'],
  }),
  sceneConfigSchema: emptyPluginSceneConfigSchema,
  presentation: {
    categories: [],
    mapFeatures: () => [featureFor('sync-feature')],
    mapFeatureQueries: () => requests,
    presentObject: () => ({
      categoryId: 'weather',
      icon: 'weather',
      color: '#2563eb',
      summary: '',
      fields: [],
      status: { tone: 'ready', label: 'Ready', indicator: { shape: 'dot' } },
    }),
  },
})

describe('MapFeatureLoader', () => {
  test('one failed plugin does not erase healthy layers and truncation stays visible', async () => {
    let warnings: ReadonlyArray<string> = []
    let recovered = false
    const loader = createMapFeatureLoader({
      plugin: () => createActivePluginViews([createPlugin([{ capabilityId: 'world.weather-test.good', input: {} }, { capabilityId: 'world.weather-test.broken', input: {} }])]),
      objects: () => [], sceneId: () => 'scene-test' as SceneId, currentTime: () => generatedAt, seenRoleIds: () => null, selectedObjectId: () => null, dataRevision: () => 'r1',
      queryCapability: async (_id, request) => { if (!recovered && request.capabilityId === 'world.weather-test.broken') throw new Error('Test provider failed'); return { features: [featureFor('good')], truncated: !recovered } },
      onWarnings: messages => { warnings = messages },
    })
    expect((await loader({ viewport, zoom: 8 })).map(feature => feature.id)).toEqual(['sync-feature','good'])
    expect(warnings).toHaveLength(2); expect(warnings.join(' ')).toContain('coverage limited'); expect(warnings.join(' ')).toContain('Test provider failed')
    recovered = true
    await loader({ viewport, zoom: 12 })
    expect(warnings).toEqual([])
  })
  test('runs plugin map-area queries concurrently and preserves sync features', async () => {
    const requests: ReadonlyArray<PluginMapFeatureQuery> = [
      { capabilityId: 'world.weather-test.first', input: {} },
      { capabilityId: 'world.weather-test.second', input: {} },
    ]
    let activeQueries = 0
    let maxActiveQueries = 0
    const queryCapability = async (
      _sceneId: SceneId,
      request: PluginMapFeatureQuery,
      options?: SceneRequestOptions,
    ): Promise<unknown> => {
      expect(options?.signal).toBeInstanceOf(AbortSignal)
      activeQueries += 1
      maxActiveQueries = Math.max(maxActiveQueries, activeQueries)
      await delay(10)
      activeQueries -= 1
      return { features: [featureFor(`query-feature:${request.capabilityId}`)] }
    }
    const loader = createMapFeatureLoader({
      plugin: () => createActivePluginViews([createPlugin(requests)]),
      objects: () => [],
      sceneId: () => 'scene-test' as SceneId,
      currentTime: () => generatedAt,
      seenRoleIds: () => null,
      selectedObjectId: () => null, dataRevision: () => 'r1',
      queryCapability,
      queryTimeoutMs: 500,
    })

    const features = await loader({ viewport, zoom: 8 })

    expect(maxActiveQueries).toBe(2)
    expect(features.map(feature => feature.id)).toEqual([
      'sync-feature',
      'query-feature:world.weather-test.first',
      'query-feature:world.weather-test.second',
    ])
  })
  test('hands a plugin\'s map features and map-area queries the roles a role scene\'s screen sees, and none in open mode', async () => {
    const asked: Array<readonly [string, ReadonlyArray<string> | undefined]> = []
    const seeing: WorldPlugin = {
      ...createPlugin([]),
      presentation: {
        ...createPlugin([]).presentation,
        mapFeatures: context => { asked.push(['features', context.seenRoleIds]); return context.seenRoleIds?.includes('group:a') === false ? [] : [featureFor('group-a-path')] },
        mapFeatureQueries: context => { asked.push(['queries', context.seenRoleIds]); return [{ capabilityId: 'world.weather-test.area', input: {} }] },
      },
    }
    let seen: ReadonlyArray<string> | null = null
    const loader = createMapFeatureLoader({
      plugin: () => createActivePluginViews([seeing]),
      objects: () => [],
      sceneId: () => 'scene-test' as SceneId,
      currentTime: () => generatedAt,
      seenRoleIds: () => seen,
      selectedObjectId: () => null, dataRevision: () => 'r1',
      queryCapability: async () => ({ features: [] }),
    })
    expect((await loader({ viewport, zoom: 8 })).map(feature => feature.id)).toEqual(['group-a-path'])
    seen = ['group:a', 'group:b']
    expect((await loader({ viewport, zoom: 8 })).map(feature => feature.id)).toEqual(['group-a-path'])
    seen = ['group:b']
    expect(await loader({ viewport, zoom: 8 })).toEqual([])
    expect(asked).toEqual([
      ['features', undefined], ['queries', undefined],
      ['features', ['group:a', 'group:b']], ['queries', ['group:a', 'group:b']],
      ['features', ['group:b']], ['queries', ['group:b']],
    ])
  })

  test('hands the selected object only to map feature hooks of a plugin that follows the selection', async () => {
    const asked: Array<readonly [string, string | undefined]> = []
    const following: WorldPlugin = {
      ...createPlugin([]),
      presentation: {
        ...createPlugin([]).presentation,
        mapFeaturesFollowSelection: true,
        mapFeatures: context => { asked.push(['following', context.selectedObjectId]); return [] },
        mapFeatureQueries: context => { asked.push(['following-queries', context.selectedObjectId]); return [] },
      },
    }
    const notFollowing: WorldPlugin = {
      ...createPlugin([]),
      descriptor: createWorldPluginDescriptor({ id: 'other-test', version: '1.0.0', name: 'Other Test', description: 'Test plugin.', contributions: ['presentation'] }),
      presentation: {
        ...createPlugin([]).presentation,
        mapFeatures: context => { asked.push(['other', context.selectedObjectId]); return [] },
        mapFeatureQueries: context => { asked.push(['queries', context.selectedObjectId]); return [] },
      },
    }
    const views = createActivePluginViews([following, notFollowing])
    expect(views.presentation.mapFeaturesFollowSelection).toBe(true)
    expect(createActivePluginViews([notFollowing]).presentation.mapFeaturesFollowSelection).toBeUndefined()
    let selected: string | null = null
    const loader = createMapFeatureLoader({
      plugin: () => views,
      objects: () => [],
      sceneId: () => 'scene-test' as SceneId,
      currentTime: () => generatedAt,
      seenRoleIds: () => null,
      selectedObjectId: () => selected,
      dataRevision: () => 'r1',
    })
    await loader({ viewport, zoom: 8 })
    selected = 'unit-1'
    await loader({ viewport, zoom: 8 })
    expect(asked).toEqual([
      ['following', undefined], ['other', undefined], ['following-queries', undefined], ['queries', undefined],
      ['following', 'unit-1'], ['other', undefined], ['following-queries', 'unit-1'], ['queries', undefined],
    ])
  })

  test('a selection change asks the scene nothing: the synchronous features redraw and the last query results stay; new objects or data ask again', async () => {
    let queries = 0
    let selected: string | null = null
    let objects: ReadonlyArray<OperationalObject> = []
    let revision = 'r1'
    const loader = createMapFeatureLoader({
      plugin: () => createActivePluginViews([createPlugin([{ capabilityId: 'world.weather-test.area', input: { layers: ['wind'] } }])]),
      objects: () => objects,
      sceneId: () => 'scene-test' as SceneId,
      currentTime: () => generatedAt,
      seenRoleIds: () => null,
      selectedObjectId: () => selected,
      dataRevision: () => revision,
      queryCapability: async () => { queries += 1; return { features: [featureFor(`area-${queries}`)] } },
    })
    expect((await loader({ viewport, zoom: 8 })).map(feature => feature.id)).toEqual(['sync-feature', 'area-1'])
    selected = 'unit-1'
    expect((await loader({ viewport, zoom: 8 })).map(feature => feature.id)).toEqual(['sync-feature', 'area-1'])
    selected = null
    expect((await loader({ viewport, zoom: 8 })).map(feature => feature.id)).toEqual(['sync-feature', 'area-1'])
    expect(queries).toBe(1)
    // The same selection again is a refresh for something else, such as the time: it asks.
    await loader({ viewport, zoom: 8 })
    expect(queries).toBe(2)
    selected = 'unit-1'
    objects = [...objects]
    await loader({ viewport, zoom: 8 })
    selected = null
    revision = 'r2'
    await loader({ viewport, zoom: 8 })
    expect(queries).toBe(4)
  })

  test('changing the selected route reuses the other plugin’s results', async () => {
    const weather = createPlugin([{ capabilityId: 'world.weather-test.area', input: { layers: ['wind'] } }])
    const routing: WorldPlugin = {
      ...createPlugin([]),
      descriptor: createWorldPluginDescriptor({ id: 'routing-test', version: '1.0.0', name: 'Routing Test', description: 'Test plugin.', contributions: ['presentation'] }),
      presentation: {
        ...createPlugin([]).presentation,
        mapFeaturesFollowSelection: true,
        mapFeatureQueries: ({ selectedObjectId }) => selectedObjectId === undefined ? [] : [
          { capabilityId: 'world.routing-test.plan', input: { unitId: selectedObjectId } },
        ],
      },
    }
    const views = createActivePluginViews([weather, routing])
    const objects: ReadonlyArray<OperationalObject> = []
    const requests: string[] = []
    let selected: string | null = null
    const loader = createMapFeatureLoader({
      plugin: () => views,
      objects: () => objects,
      sceneId: () => 'scene-test' as SceneId,
      currentTime: () => generatedAt,
      seenRoleIds: () => null,
      selectedObjectId: () => selected,
      dataRevision: () => 'r1',
      queryCapability: async (_run, request) => {
        requests.push(request.capabilityId)
        return { features: [featureFor(request.capabilityId)] }
      },
    })
    const load = async () => (await loader({ viewport, zoom: 8 })).map(feature => feature.id)
    expect(await load()).toContain('world.weather-test.area')
    selected = 'unit-1'
    expect(await load()).toContain('world.routing-test.plan')
    selected = null
    expect(await load()).not.toContain('world.routing-test.plan')
    expect(requests).toEqual(['world.weather-test.area', 'world.routing-test.plan'])
  })

  test('the World view passes the roles it sees, the object it selects and its data revision to the loader, and reloads plugin map features on a selection change only while a plugin follows it', () => {
    const route = readFileSync(join(import.meta.dir, '..', 'src', 'ui', 'routes', 'ControlSurfaceRoute.svelte'), 'utf8')
    expect(route).toMatch(/createMapFeatureLoader\(\{[^}]*seenRoleIds:\s*\(\)\s*=>\s*seenRoleIds,\s*selectedObjectId:\s*\(\)\s*=>\s*selectedControllerId,\s*dataRevision:\s*\(\)\s*=>\s*mapFeatureDataKey,/)
    expect(route).toMatch(/const\s+mapFeatureDataKey\s*=\s*\$derived\(JSON\.stringify\(\[perspectiveEpoch,\s*pluginDataRevisions,\s*seenRoleIds\]\)\)/)
    expect(route).toMatch(/const\s+mapFeaturesFollowSelection\s*=\s*\$derived\(activePlugin\?\.presentation\.mapFeaturesFollowSelection\s*===\s*true\)/)
    expect(route).toMatch(/const\s+mapFeatureRevisionKey\s*=\s*\$derived\(mapFeaturesFollowSelection\s*\?\s*JSON\.stringify\(\[mapFeatureDataKey,\s*selectedControllerId\]\)\s*:\s*mapFeatureDataKey\)/)
  })
})
