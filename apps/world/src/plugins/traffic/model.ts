// The traffic plugin's words: the condition `traffic` of a scene. Other cars drive the roads of an area, each choosing its own way at
// every junction; trips are cars a scene sends from one place to another at a moment it names, the same each time.
import { z } from 'zod'

export const trafficPluginId = 'traffic'
export const trafficRuntimeId = 'traffic-local'

/** How much traffic: cars a km of lane on the smallest road at 30 km/h (bigger roads carry more), and never more than so many. */
export const LEVELS = { light: { perKm: 1, most: 60 }, normal: { perKm: 2, most: 120 }, busy: { perKm: 4, most: 200 } } as const

const place = z.tuple([z.number().min(4).max(32), z.number().min(57).max(72)])

const tripSchema = z.object({
  label: z.string().trim().min(1).max(80).optional().describe('What the car is called on the map. Left out: Car.'),
  leave: z.number().min(0).max(86_400).describe('Seconds after the scene begins at which it drives off.'),
  from: place.describe('Where it begins: longitude, then latitude; it is put on the nearest road.'),
  via: z.array(z.object({
    at: place.describe('Longitude, then latitude.'),
    waitS: z.number().min(0).max(3_600).default(0).describe('Seconds it stands there; 0: it drives past.'),
  }).strict()).max(20).default([]).describe('Places on its way, in this order.'),
  to: place.describe('Where it drives to: longitude, then latitude; it is gone soon after it arrives.'),
}).strict()

export const trafficSchema = z.object({
  level: z.enum(['light', 'normal', 'busy']).default('normal').describe('How much traffic there is.'),
  area: z.object({
    at: place.describe('The middle of the area: longitude, then latitude. In Norway.'),
    radiusM: z.number().min(300).max(3_000).describe('How far from the middle cars drive, in metres.'),
  }).strict(),
  trips: z.record(z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}$/), tripSchema).default({})
    .refine(trips => Object.keys(trips).length <= 50, 'at most 50 trips')
    .describe('Cars the scene sends itself, each by its name: the same drive each time the scene is played.'),
}).strict()
export type TrafficSettings = z.infer<typeof trafficSchema>

export const trafficConditionsSchema = z.object({ traffic: trafficSchema.optional() }).strict()

/** What a saved scene keeps: when it began, and how far its trips have come. The background traffic is spread anew: no two of its cars are known to anybody. */
export const trafficStateSchema = z.object({
  beganAtMs: z.number(), atMs: z.number(),
  trips: z.record(z.string(), z.union([z.literal('done'), z.object({
    east: z.number(), north: z.number(), yaw: z.number(),
    /** Which of its places it is on the way to or stands at, and how long it still stands there. */
    leg: z.number().int().min(0), waitMs: z.number().min(0).optional(),
  }).strict()])),
}).strict()
export type TrafficState = z.infer<typeof trafficStateSchema>

export const tripMarkId = (trip: string): string => `trip:${trip}`
