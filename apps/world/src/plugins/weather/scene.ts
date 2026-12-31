import { geoPointFromLonLat,type IsoTimestamp,type OperationalObject } from '../../core/model/index.ts'
import type { PluginSceneThing, PluginSceneSupport } from '../../core/plugins/protocol.ts'
import { createWeatherField,sampleWeather,setWeatherObjects } from '../../engines/weather/laws/cell-field.ts'
import {
  weatherItemSchema,
  weatherPluginConfigSchema,
  type WeatherConfig,
  type WeatherItem,
} from '../../engines/weather/laws/model.ts'
import { weatherSimAdapterId,weatherSimPluginId } from './sim/constants.ts'
export { weatherPluginConfigSchema } from '../../engines/weather/laws/model.ts'

export const createWeatherObject = (item: WeatherItem, at: IsoTimestamp, config: WeatherConfig, observedAt: IsoTimestamp): OperationalObject => {
  const definition = weatherItemSchema.parse(item)
  const coordinates = definition.type === 'weather_area' ? definition.center : definition.point
  const point = geoPointFromLonLat(...coordinates)
  const field = createWeatherField(config, at)
  return {
    id: definition.id,
    kind: definition.type === 'weather_area' ? 'zone' : 'observation',
    pluginId: weatherSimPluginId,
    label: definition.label,
    lifecycle: 'active',
    revision: 0,
    spatial: { position: { point, observedAt, staleAfterMs: 600000 }, frame: { kind: 'wgs84' } },
    operational: { status: 'active', priority: 'low', mode: 'simulated' },
    alerts: [],
    provenance: { source: 'simulator', adapterId: weatherSimAdapterId, externalId: definition.id },
    timestamps: { createdAt: observedAt, updatedAt: observedAt },
    pluginData: { definition, startsAt: at, sample: sampleWeather(field, point) },
  }
}
/** A weather thing as an item: an area is where its weather is centred, a probe where it samples. */
const weatherItem = (thing: PluginSceneThing): Record<string, unknown> =>
  ({ type: thing.as, ...(thing.as === 'weather_area' ? { center: thing.at } : { point: thing.at }), ...thing.inForce, id: thing.id, label: thing.label })

export const weatherSceneSupport: PluginSceneSupport = {
  validateInitialObjects: (objects, config, at) =>
    setWeatherObjects(createWeatherField(weatherPluginConfigSchema.parse(config), at), objects),
  make: (thing, context) => ({
    objects: [
      createWeatherObject(
        weatherItemSchema.parse({ ...weatherItem(thing), plugin: weatherSimPluginId }),
        context.at,
        weatherPluginConfigSchema.parse(context.pluginConfigs[weatherSimPluginId]),
        context.at,
      ),
    ],
  }),
}
