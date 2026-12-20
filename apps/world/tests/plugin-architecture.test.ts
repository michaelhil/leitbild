import { describe,expect,test } from 'bun:test'
import { geoPointFromLonLat,nowIso,type AdapterId,type ObjectId,type OperationalObject,type PluginId } from '../src/core/model/index.ts'
import { createActivePluginViews } from '../src/core/plugins/active-views.ts'
import { createPluginPresentationComposer } from '../src/core/plugins/presentation-composer.ts'
import { pluginField,pluginStatus } from '../src/core/plugins/presentation.ts'
import { createWorldPluginDescriptor,emptyPluginSceneConfigSchema,type PluginObjectPresentation,type WorldPlugin } from '../src/core/plugins/protocol.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { weatherPlugin } from '../src/plugins/weather/plugin.ts'
import { weatherSimRuntimeId } from '../src/plugins/weather/sim/constants.ts'
import { fixturePlugin,fixturePluginId,fixtureRuntimeId } from './fixtures/fixture-plugin.ts'
import { responseScene } from './fixtures/scenes.ts'

describe('plugin architecture', () => {
  test('active plugin views reject ambiguous surfaces without inventing a composite plugin', () => {
    expect(() => createActivePluginViews([fixturePlugin, fixturePlugin])).toThrow('duplicate plugin ids')

    const activeViews = createActivePluginViews([fixturePlugin, weatherPlugin])

    expect(activeViews.creation?.createObjectTypes.map(type => type.id).sort()).toEqual([
      'weather_area',
      'weather_probe',
    ].sort())
    expect(() => activeViews.creation?.defaultObjectLabel('missing', { objects: [] })).toThrow('unknown create object type')
  })

  test('active plugin contextual fields are detail-tier only so map and rail summaries stay cheap', () => {
    const at = nowIso()
    const object: OperationalObject = {
      id: 'object:contextual-field-target' as ObjectId,
      kind: 'facility',
      pluginId: 'base-plugin' as PluginId,
      label: 'Contextual field target',
      lifecycle: 'active',
      revision: 0,
      spatial: {
        position: {
          point: geoPointFromLonLat(10, 59),
          observedAt: at,
        },
        frame: { kind: 'wgs84' },
      },
      operational: {
        status: 'nominal',
        priority: 'normal',
        mode: 'simulated',
      },
      alerts: [],
      provenance: {
        source: 'simulator',
        adapterId: 'adapter:test' as AdapterId,
        externalId: 'object:contextual-field-target',
      },
      timestamps: {
        createdAt: at,
        updatedAt: at,
      },
      pluginData: {},
    }
    let contextualFieldCalls = 0
    const basePlugin: WorldPlugin = { inspectionReferences: () => [],
      descriptor: createWorldPluginDescriptor({
        id: 'base-plugin', version: '1.0.0', name: 'Base plugin', description: 'Test plugin.', contributions: ['presentation'],
      }),
      sceneConfigSchema: emptyPluginSceneConfigSchema,
      presentation: {
        categories: [{ id: 'base', label: 'Base', emptyLabel: 'No base objects', matches: candidate => candidate.pluginId === 'base-plugin' }],
        presentObject: (): PluginObjectPresentation => ({
          categoryId: 'base',
          icon: 'grid',
          color: '#64748b',
          summary: 'base',
          status: pluginStatus('ready', 'Ready'),
          fields: [pluginField('base', 'Base', 'yes')],
        }),
      },
    }
    const enrichmentPlugin: WorldPlugin = {
      ...basePlugin,
      descriptor: createWorldPluginDescriptor({
        id: 'enrichment-plugin', version: '1.0.0', name: 'Enrichment plugin', description: 'Test plugin.', contributions: ['presentation'],
      }),
      presentation: {
        ...basePlugin.presentation,
        categories: [],
        contextualFields: () => {
          contextualFieldCalls += 1
          return [pluginField('contextual', 'Contextual', 'yes')]
        },
      },
    }
    const activeViews = createActivePluginViews([basePlugin, enrichmentPlugin])

    const summaryPresentation = activeViews.presentation.presentObject(object, { objects: [object] })
    expect(contextualFieldCalls).toBe(0)
    expect(summaryPresentation.fields.map(field => field.key)).toEqual(['base'])

    const mapPresentation = activeViews.presentation.presentObject(object, {
      objects: [object],
      tier: 'map',
    })
    expect(contextualFieldCalls).toBe(0)
    expect(mapPresentation.fields.map(field => field.key)).toEqual(['base'])

    const detailPresentation = activeViews.presentation.presentObject(object, {
      objects: [object],
      tier: 'detail',
    })
    expect(contextualFieldCalls).toBe(1)
    expect(detailPresentation.fields.map(field => field.key)).toEqual(['base', 'contextual'])
  })

  test('active plugin views aggregate map-area feature activation layers once', () => {
    const pluginWithWeatherLayer: WorldPlugin = {
      ...fixturePlugin,
      descriptor: createWorldPluginDescriptor({
        id: 'weather-layer-one', version: '1.0.0', name: 'Weather Layer One', description: 'Test plugin.', contributions: ['presentation'],
      }),
      presentation: { ...fixturePlugin.presentation, categories: [], mapFeatureLayers: ['weather'] },
    }
    const secondPluginWithWeatherLayer: WorldPlugin = {
      ...weatherPlugin,
      descriptor: createWorldPluginDescriptor({
        id: 'weather-layer-two', version: '1.0.0', name: 'Weather Layer Two', description: 'Test plugin.', contributions: ['presentation'],
      }),
      presentation: { ...weatherPlugin.presentation, categories: [], mapFeatureLayers: ['weather'] },
    }

    const activeViews = createActivePluginViews([pluginWithWeatherLayer, secondPluginWithWeatherLayer])

    expect(activeViews.presentation.mapFeatureLayers).toEqual(['weather'])
  })

  test('presentation composer caches by tier and exposes plugin object indexes', () => {
    let presentCalls = 0
    let indexedWeatherObjectCount = -1
    const object = responseScene.initialObjects.find(candidate => candidate.pluginId === fixturePluginId)
    if (!object) throw new Error('scene missing fixture object')
    const weatherObject = {
      ...object,
      id: 'indexed-presenter' as ObjectId,
      pluginId: 'weather' as PluginId,
    }
    const objects = [object, weatherObject]
    const currentTime = nowIso()
    const plugin: WorldPlugin = { inspectionReferences: () => [],
      descriptor: createWorldPluginDescriptor({
        id: fixturePluginId, version: '1.0.0', name: 'Indexed Presenter', description: 'Test plugin.', contributions: ['presentation'],
      }),
      sceneConfigSchema: emptyPluginSceneConfigSchema,
      presentation: {
        categories: [{
          id: 'units',
          label: 'Units',
          emptyLabel: 'No units',
          matches: candidate => candidate.id === object.id,
        }],
        presentObject: (_candidate, context): PluginObjectPresentation => {
          presentCalls += 1
          indexedWeatherObjectCount = context.objectsForPlugin?.('weather').length ?? -1
          return {
            categoryId: 'units',
            icon: 'square',
            color: '#16834f',
            summary: context.tier ?? 'summary',
            fields: [pluginField('tier', 'Tier', context.tier ?? 'summary')],
          }
        },
      },
    }
    const activeViews = createActivePluginViews([plugin])
    const composer = createPluginPresentationComposer({
      getContext: () => ({
        plugin: activeViews,
        objects,
        currentTime,
      }),
      nowMs: () => 0,
    })

    expect(composer.present(object).summary).toBe('summary')
    expect(composer.present(object).summary).toBe('summary')
    expect(composer.present(object, { tier: 'map' }).summary).toBe('map')
    expect(presentCalls).toBe(2)
    expect(indexedWeatherObjectCount).toBe(1)
    expect(composer.diagnostics().tiers.summary.cacheHits).toBe(1)
    expect(composer.diagnostics().tiers.map.cacheMisses).toBe(1)
    composer.reset()
    expect(composer.diagnostics().cacheSize).toBe(0)
    expect(composer.diagnostics().tiers.summary.calls).toBe(0)
  })

  test('weather inspection reads the authoritative runtime instead of reconstructing conditions in the browser', () => {
    const object = responseScene.initialObjects.find((candidate) => candidate.pluginId === fixturePluginId)!
    const requests = weatherPlugin.presentation.contextualFieldQueries?.(object) ?? []
    expect(requests.map((request) => request.capabilityId)).toEqual(['world.weather.sample-at-point'])
    expect(requests[0]?.input).toEqual({ point: object.spatial.position?.point })
    expect(weatherPlugin.presentation.contextualFields).toBeUndefined()
  })

  test('scene catalog resolves scene plugins to internal plugin runtimes', () => {
    const catalog = createSceneRuntimeResolver({
      plugins: [fixturePlugin, weatherPlugin],
    })
    const runtime = catalog.resolve(responseScene)

    expect(runtime.scene.plugins).toEqual(['fixture', 'weather'])
    expect(runtime?.runtimes.map(runtime => runtime.runtimeId).sort()).toEqual([
      fixtureRuntimeId,
      weatherSimRuntimeId,
    ].sort())
    expect(runtime?.runtimeConfigByRuntimeId).toEqual({
      [fixtureRuntimeId]: fixturePlugin.sceneConfigSchema.parse({}),
      [weatherSimRuntimeId]: weatherPlugin.sceneConfigSchema.parse({ gridResolution: 8 }),
    })
  })

  test('keeps runtime-free plugins active without inventing no-op runtimes', () => {
    const passivePlugin: WorldPlugin = { inspectionReferences: () => [],
      descriptor: createWorldPluginDescriptor({
        id: 'passive', version: '1.0.0', name: 'Passive', description: 'Test plugin.', contributions: ['presentation'],
      }),
      sceneConfigSchema: emptyPluginSceneConfigSchema,
      presentation: {
        categories: [],
        presentObject: () => { throw new Error('passive plugin does not own objects') },
      },
    }
    const scene = {
      ...responseScene,
      id: 'passive-only',
      title: 'Passive only',
      plugins: ['passive'],
      pluginRuntimes: {},
      pluginConfigs: {},
      recording: [],
      initialObjects: [],
      view: { ...responseScene.view, rail: { sections: [] } },
    }
    const runtime = createSceneRuntimeResolver({ plugins: [passivePlugin] }).resolve(scene)

    expect(runtime?.plugins).toEqual([passivePlugin])
    expect(runtime?.runtimes).toEqual([])
  })

  test('scene catalog rejects runtime selections outside the owning plugin', () => {
    expect(() => createSceneRuntimeResolver({
      plugins: [fixturePlugin, weatherPlugin],
    }).resolve({
        ...responseScene,
        id: 'bad-runtime-override',
        pluginRuntimes: {
          fixture: weatherSimRuntimeId,
        },
    })).toThrow('runtime weather.local is not registered by plugin fixture')
  })
})
