import { z } from 'zod'
import { objectIdSchema } from '../../../core/model/index.ts'

export const weatherPluginId = 'weather' as const
export const precipitationTypeSchema = z.enum(['none', 'rain', 'snow', 'sleet', 'freezing_rain', 'hail'])
const fraction = z.number().finite().min(0).max(1)
export const weatherAtmosphereSchema = z
  .object({
    airTemperatureC: z.number().finite().min(-100).max(70).describe('Air temperature in degrees Celsius.'),
    humidity: fraction.describe('Relative humidity as a fraction from 0 to 1.'),
    windSpeedMps: z.number().finite().min(0).max(150).describe('Wind speed in metres per second.'),
    windDirectionDeg: z.number().finite().min(0).max(360).describe('Meteorological direction wind comes FROM, degrees clockwise from north; 0 and 360 both mean north.'),
    visibilityM: z.number().finite().min(0).max(100_000).describe('Visibility in metres.'),
    cloudCover: fraction.describe('Cloud cover fraction from 0 to 1.'),
    precipitation: z
      .object({ type: precipitationTypeSchema, intensityMmPerHour: z.number().finite().min(0).max(500).describe('Precipitation rate in millimetres per hour; type none requires zero.') })
      .strict()
      .refine(value => value.type !== 'none' || value.intensityMmPerHour === 0, 'No precipitation requires a zero rate'),
  })
  .strict()
export const weatherAtmospherePatchSchema = weatherAtmosphereSchema.partial()
export type WeatherAtmosphere = z.infer<typeof weatherAtmosphereSchema>
export type WeatherAtmospherePatch = z.infer<typeof weatherAtmospherePatchSchema>
export const weatherSurfaceSchema = z
  .object({
    groundTemperatureC: z.number().finite().min(-100).max(100).describe('Ground temperature in degrees Celsius.'),
    wetness: fraction.describe('How wet the ground is, as a fraction from 0 to 1.'),
    standingWater: fraction.describe('Standing water on the ground, as a fraction from 0 to 1.'),
    snow: fraction.describe('Snow on the ground, as a fraction from 0 to 1.'),
    ice: fraction.describe('Ice on the ground, as a fraction from 0 to 1.'),
    frost: fraction.describe('Frost on the ground, as a fraction from 0 to 1.'),
  })
  .strict()
export const weatherSurfacePatchSchema = weatherSurfaceSchema.partial()
export type WeatherSurface = z.infer<typeof weatherSurfaceSchema>
export const weatherStateSchema = z
  .object({ atmosphere: weatherAtmosphereSchema, surface: weatherSurfaceSchema })
  .strict()
export type WeatherState = z.infer<typeof weatherStateSchema>
export const backgroundAtmosphere: WeatherAtmosphere = {
  airTemperatureC: 8,
  humidity: 0.65,
  windSpeedMps: 3,
  windDirectionDeg: 240,
  visibilityM: 12000,
  cloudCover: 0.45,
  precipitation: { type: 'none', intensityMmPerHour: 0 },
}
export const initialGround: WeatherSurface = {
  groundTemperatureC: 8,
  wetness: 0,
  standingWater: 0,
  snow: 0,
  ice: 0,
  frost: 0,
}
export const weatherPluginConfigSchema = z
  .object({
    gridResolution: z.number().int().min(0).max(11).default(8).describe('H3 ground-cell resolution (dimensionless index). Higher resolution increases cell work. Fixed while a scene plays; change it in the scene\'s arrangement, which takes effect when the scene begins again.'),
    atmosphere: weatherAtmosphereSchema.default(backgroundAtmosphere).describe('The air wherever no weather area is: air temperature (C), humidity (0 to 1), wind speed (m/s) and the direction it comes from (degrees from north), visibility (m), cloud cover (0 to 1) and precipitation (type, mm per hour).'),
    surface: weatherSurfaceSchema.default(initialGround).describe('The ground where the scene begins, wherever no weather area is: ground temperature (C), and wetness, standing water, snow, ice and frost, each a fraction from 0 to 1.'),
  })
  .strict()
  .default({ gridResolution: 8, atmosphere: backgroundAtmosphere, surface: initialGround })
export type WeatherConfig = z.infer<typeof weatherPluginConfigSchema>
const position = z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-80).max(80)])
const radius = z.number().finite().min(1).max(100_000)
/** An area is an ellipse about its centre. */
const semiMajor = radius.describe('Half the length of the area along its long axis, in metres.')
const semiMinor = radius.describe('Half the width of the area across its long axis, in metres.')
const rotation = z.number().finite().min(0).max(360).describe('Which way the long axis points, in degrees anticlockwise from east (90 is north).')
const geometry = {
  center: position,
  semiMajorAxisM: semiMajor.default(4000),
  semiMinorAxisM: semiMinor.default(2000),
  rotationDeg: rotation.default(0),
}
const weatherKeyframeSchema = z
  .object({
    atSeconds: z.number().finite().min(0).max(31_536_000).describe(
      'Endpoint time in simulation seconds after area creation, not when the change starts. Values interpolate from the preceding endpoint (the initial area at 0 seconds). To start worsening after 120 seconds, add an unchanged frame {atSeconds:120}, then a changed endpoint at a later time. Updating an existing area preserves its creation-time origin.',
    ),
    center: position.optional(),
    semiMajorAxisM: semiMajor.optional(),
    semiMinorAxisM: semiMinor.optional(),
    rotationDeg: rotation.optional(),
    atmosphere: weatherAtmospherePatchSchema.default({}).describe(
      'Atmospheric values at this endpoint. Omitted quantities retain their preceding endpoint values. Every animated quantity needs an explicit initial value in the area atmosphere. Numeric values interpolate; wind direction uses the shortest arc. Precipitation intensity interpolates, with precipitation type switching halfway when both endpoints have different non-none types.',
    ),
  })
  .strict()
const identity = { plugin: z.literal('weather'), id: objectIdSchema, label: z.string().trim().min(1).max(160) }
export const weatherAreaSchema = z
  .object({
    ...identity,
    type: z.literal('weather_area'),
    ...geometry,
    enabled: z.boolean().default(true).describe('Whether the area acts on the weather.'),
    priority: z.number().int().min(-1000).max(1000).default(0).describe('Where areas overlap, those of a higher priority are laid over those of a lower one.'),
    falloff: z.enum(['linear', 'uniform']).default('linear').describe('How its weather fades towards its edge: linear, from full at the centre to none at the edge; uniform, full everywhere inside it.'),
    atmosphere: weatherAtmospherePatchSchema.default({}).describe('The air inside the area, the quantities it sets: those it leaves out are the air outside it.'),
    keyframes: z.array(weatherKeyframeSchema).max(128).default([]).describe(
      'Ordered endpoint states, not timed step changes. Geometry and atmosphere interpolate from the initial area at 0 seconds to the first endpoint, then between endpoints; the final state holds afterwards. Omitted fields inherit the preceding endpoint. An empty frame {atSeconds:120} holds the initial state until 120 seconds before interpolation to a later changed frame.',
    ),
  })
  .strict()
  .superRefine((area, ctx) => {
    let previous = -1
    area.keyframes.forEach((frame, index) => {
      if (frame.atSeconds <= previous)
        ctx.addIssue({
          code: 'custom',
          path: ['keyframes', index, 'atSeconds'],
          message: 'Keyframe times must be strictly increasing',
        })
      for (const key of Object.keys(frame.atmosphere)) {
        if (!(key in area.atmosphere))
          ctx.addIssue({
            code: 'custom',
            path: ['keyframes', index, 'atmosphere', key],
            message: 'Animated quantities require an explicit starting value in the area atmosphere',
          })
      }
      previous = frame.atSeconds
    })
  })
const weatherProbeSchema = z.object({ ...identity, type: z.literal('weather_probe'), point: position }).strict()
export const weatherItemSchema = z.discriminatedUnion('type', [weatherAreaSchema, weatherProbeSchema])
export type WeatherArea = z.infer<typeof weatherAreaSchema>
export type WeatherItem = z.infer<typeof weatherItemSchema>
export const weatherSampleSchema = z
  .object({
    state: weatherStateSchema,
    quality: z
      .object({
        provenance: z.literal('scene'),
        validAt: z.string().datetime(),
        model: z.literal('prescribed-atmosphere/heuristic-ground'),
      })
      .strict(),
    activeInfluenceIds: z.array(z.string()),
    resolution: z.number().int().min(0).max(11),
    fieldRevision: z.number().int().nonnegative(),
  })
  .strict()
export type WeatherSample = z.infer<typeof weatherSampleSchema>
export const weatherPluginDataSchema = z
  .object({
    definition: weatherItemSchema,
    startsAt: z.string().datetime(),
    sample: weatherSampleSchema,
  })
  .strict()
export type WeatherPluginData = z.infer<typeof weatherPluginDataSchema>
