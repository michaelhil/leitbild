import { z } from 'zod'
import { geoJsonPolygonSchema,objectIdSchema } from '../../core/model/index.ts'
import { weatherItemSchema,weatherSurfacePatchSchema } from '../../engines/weather/laws/model.ts'

export const weatherCommandSchemas = {
  'world.weather.create': weatherItemSchema,
  'world.weather.update': z
    .object({ item: weatherItemSchema, expectedRevision: z.number().int().nonnegative() })
    .strict(),
  'world.weather.set-enabled': z
    .object({ objectId: objectIdSchema, enabled: z.boolean() })
    .strict(),
  'world.weather.intervene-ground': z
    .object({
      area: geoJsonPolygonSchema,
      surface: weatherSurfacePatchSchema.refine(
        (value) => Object.keys(value).length > 0,
        'Supply at least one ground quantity',
      ),
    })
    .strict(),
} as const

/** The commands an event of a scene can give: not update, which needs the revision it replaces, and no one knows that when
 *  the scene is written. */
export const weatherEventCommands: readonly string[] = Object.keys(weatherCommandSchemas).filter(id => id !== 'world.weather.update')
