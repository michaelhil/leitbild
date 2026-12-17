import type { OperationalObject } from '../../core/model/index.ts'
import { packField,packStatus } from '../../core/packs/presentation.ts'
import type { WorldPackView } from '../../core/packs/protocol.ts'
import { createWorldPackDescriptor } from '../../core/packs/protocol.ts'
import { weatherPresentationSeverityForState } from './conditions.ts'
import { backgroundAtmosphere, weatherItemSchema, weatherPackDataSchema, weatherSampleSchema } from './model.ts'
import { formatWeatherQuantity,weatherQuantities } from './quantities.ts'
import { weatherSimRuntimeId } from './sim/constants.ts'

/** The weather data of an object of this plugin, or null. */
export const weatherDataOf = (object: OperationalObject) => {
  const parsed = weatherPackDataSchema.safeParse(object.packData)
  return object.packId === 'weather' && parsed.success ? parsed.data : null
}
export const areaDefault = {
  semiMajorAxisM: 4000,
  semiMinorAxisM: 2000,
  rotationDeg: 0,
  enabled: true,
  priority: 0,
  falloff: 'linear',
  atmosphere: backgroundAtmosphere,
  keyframes: [],
}
/** The weather plugin as the page loads it: what it shows and creates. The server's pack (pack.ts) adds its scene
 *  support, authoring, recording and observation, and the components it brings. */
export const weatherPackView = {
  descriptor: createWorldPackDescriptor({
    id: 'weather',
    version: '1.0.0',
    name: 'Weather',
    description:
      'Prescribed atmosphere and persistent heuristic ground conditions. Editable areas, timed changes and probes; no forecast feed or terrain hydrology.',
    contributions: ['runtime', 'scenario', 'presentation', 'creation', 'recording', 'observation'],
  }),
  runtime: {
    runtimes: [
      { id: weatherSimRuntimeId, version: '1.0.0', label: 'Local weather', kind: 'local', clock: 'simulation' },
    ],
    defaultRuntimeId: weatherSimRuntimeId,
  },
  presentation: {
    contextualFieldQueries: (object) =>
      object.packId !== 'weather' && object.spatial.position
        ? [
            {
              capabilityId: 'world.weather.sample-at-point',
              input: { point: object.spatial.position.point },
              toFields: (result) => {
                const sample = weatherSampleSchema.parse(result)
                return [
                  ...weatherQuantities.map((q) =>
                    packField('weather:' + q.id, 'Weather · ' + q.title, formatWeatherQuantity(q.value(sample.state), q.unit)),
                  ),
                  packField('weather:time', 'Weather sample time', sample.quality.validAt),
                ]
              },
            },
          ]
        : [],
    categories: [
      {
        id: 'weather',
        label: 'Weather',
        emptyLabel: 'No weather areas or probes',
        matches: (object) => weatherDataOf(object) !== null,
      },
    ],
    mapFeatureLayers: ['weather'],
    mapFeatureSourcePackIds: ['weather'],
    presentObject: (object) => {
      const data = weatherDataOf(object)
      const severity = data ? weatherPresentationSeverityForState(data.sample.state) : 'hazard'
      const tone = severity === 'hazard' ? 'error' : severity === 'normal' ? 'ready' : 'working'
      return {
        categoryId: 'weather',
        icon: 'cloud-rain',
        color: '#4669ff',
        summary: data
          ? `${data.definition.type === 'weather_probe' ? 'Probe' : data.definition.enabled ? 'Area' : 'Disabled area'} · ${severity}`
          : 'Invalid Weather data',
        status: packStatus(tone, severity),
        fields: data
          ? [
              ...weatherQuantities.map((q) =>
                packField(q.id, q.title, formatWeatherQuantity(q.value(data.sample.state), q.unit)),
              ),
              packField('sample-at', 'Simulation time', data.sample.quality.validAt),
              packField('model', 'Model', data.sample.quality.model),
              packField('resolution', 'Ground H3 resolution', String(data.sample.resolution)),
              packField('influences', 'Influences', data.sample.activeInfluenceIds.join(', ') || 'Background'),
            ]
          : [packField('error', 'Error', 'Invalid Weather definition')],
        mapIconVisible: data?.definition.type === 'weather_probe',
        noteworthyUpdates: false,
      }
    },
    mapFeatureQueries: (context) =>
      context.map
        ? [
            {
              capabilityId: 'world.weather.map-features',
              input: {
                viewport: context.map.viewport,
                zoom: context.map.zoom,
                layers:
                  context.map.zoom < 7
                    ? ['affectedCells', 'influenceShapes']
                    : ['baseGrid', 'affectedCells', 'influenceShapes'],
              },
            },
          ]
        : [],
  },
  creation: {
    createObjectTypes: [
      {
        id: 'weather_probe',
        label: 'Weather probe',
        categoryId: 'weather',
        icon: 'cloud-rain',
        color: '#4669ff',
        placementKind: 'point',
      },
      {
        id: 'weather_area',
        label: 'Weather area',
        categoryId: 'weather',
        icon: 'cloud-rain',
        color: '#4669ff',
        placementKind: 'point',
      },
    ],
    defaultObjectLabel: (typeId, context) =>
      `${typeId === 'weather_probe' ? 'Weather probe' : 'Weather area'} ${context.objects.filter((o) => o.packId === 'weather').length + 1}`,
    buildCreateObjectCommand: (typeId, label, geometry, parameters) => {
      if (geometry.kind !== 'point') throw new Error('Weather creation requires a point')
      const item = weatherItemSchema.parse({
        ...(typeId === 'weather_area'
          ? { ...areaDefault, center: geometry.point.coordinates }
          : { point: geometry.point.coordinates }),
        ...(parameters && typeof parameters === 'object' ? parameters : {}),
        pack: 'weather',
        type: typeId,
        id: 'weather:' + crypto.randomUUID(),
        label,
      })
      return { kind: 'world.weather.create', targetObjectIds: [], payload: item }
    },
  },
} satisfies WorldPackView
