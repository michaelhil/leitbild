import { z } from 'zod'

/**
 * A railway line as data. Everything on it is found by track, metres and direction: metres rise from a track's `a` end to
 * its `b` end, and every track is laid so that they rise the same way along the line (`down`, away from the capital).
 * Tracks meet at points, or one runs straight on into the next at a joint: between a station's track and the open line.
 */
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}$/)
const metres = z.number().finite().min(0)
export const directionSchema = z.enum(['down', 'up'])
export type Direction = z.infer<typeof directionSchema>

export const trackSchema = z.object({
  id,
  /** Kilometre of the line at the track's `a` end. */
  km: z.number().finite(),
  lengthM: z.number().finite().positive(),
  station: id.optional(),
  /** Its number at its station, as people there call it. */
  number: z.string().min(1).max(8).optional(),
  /** From where to where a platform lies along it, m, where the map has one. */
  platform: z.tuple([metres, metres]).optional(),
  /** Longitude, latitude and metres along the track, rising; the first at 0 and the last at its length. */
  shape: z.array(z.tuple([z.number(), z.number(), metres])).min(2),
  /** Speed of the line, km/h, from each place to the next; the first at 0. */
  speeds: z.array(z.tuple([metres, z.number().int().min(5).max(250)])).min(1),
}).strict()

export const pointsSchema = z.object({
  id, label: z.string().min(1), station: id,
  /** The way a train runs that finds a choice here. */
  opens: directionSchema,
  /** One track on the blunt side, two on the other. `main` is the way that is straight on. */
  stem: id, main: id, side: id,
}).strict()

/** The far end of one track is the near end of another, without points. */
export const jointSchema = z.object({ from: id, to: id }).strict()

export const sectionSchema = z.object({
  id, label: z.string().min(1), kind: z.enum(['line', 'approach', 'points', 'track']), station: id.optional(),
  parts: z.array(z.object({ track: id, from: metres, to: metres }).strict()).min(1),
}).strict()

export const signalSchema = z.object({
  id, label: z.string().min(1), station: id,
  /** `end`: not a signal that ever clears but the end of the line as we have it. */
  kind: z.enum(['entry', 'exit', 'end']),
  direction: directionSchema, track: id, at: metres,
  /** Where its distant signal stands: at a place of its own, or on the mast of the entry signal before it. */
  distant: z.union([z.object({ track: id, at: metres }).strict(), z.object({ mast: id }).strict()]).optional(),
}).strict()

export const crossingSchema = z.object({ id, label: z.string().min(1), track: id, at: metres }).strict()

/** Where trains stop and nothing else: a platform beside a track, without signals or a section of its own. */
export const haltSchema = z.object({ id, label: z.string().min(1), km: z.number().finite(), track: id, platform: z.tuple([metres, metres]) }).strict()

export const stationSchema = z.object({ id, label: z.string().min(1), km: z.number().finite() }).strict()

/** Where trains change ends: at the end of one track, to go on over the other, which begins there and leads back. The driver walks to the cab at the other end. */
export const turnSchema = z.object({ from: id, to: id }).strict()
/** The same rails a second time: what lies from `from` to `to` on `track` is what lies from `begins` to `ends` on `other`, the other way round where it falls. */
export const sameSchema = z.object({ track: id, from: metres, to: metres, other: id, begins: metres, ends: metres }).strict()

export const lineSchema = z.object({
  id, label: z.string().min(1),
  about: z.string().min(1),
  attribution: z.string().min(1),
  stations: z.array(stationSchema).min(2),
  halts: z.array(haltSchema).optional(),
  tracks: z.array(trackSchema).min(1),
  points: z.array(pointsSchema),
  joints: z.array(jointSchema).optional(),
  turns: z.array(turnSchema).optional(),
  same: z.array(sameSchema).optional(),
  sections: z.array(sectionSchema).min(1),
  signals: z.array(signalSchema).min(1),
  crossings: z.array(crossingSchema),
}).strict()
export type Line = z.infer<typeof lineSchema>
export type Same = z.infer<typeof sameSchema>
export type Halt = z.infer<typeof haltSchema>
export type Track = z.infer<typeof trackSchema>
export type Points = z.infer<typeof pointsSchema>
export type Section = z.infer<typeof sectionSchema>
export type Signal = z.infer<typeof signalSchema>
export type Crossing = z.infer<typeof crossingSchema>
export type Leg = 'main' | 'side'
