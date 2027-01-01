import { z } from 'zod'

/**
 * The railway of a whole country as one file, as the map has it. Synergon makes it beside the squares of its own map
 * (apps/synergon/worlds/norway/bake/rails.ts, which describes the form); this is World's own description of it, and the
 * file is refused where it says something else. What the map does not say of a thing is absent, never filled in.
 */
const kmh = z.number().positive().max(500)
/** Longitude or latitude in ten-millionths of a degree. */
const degree = z.number().int().min(-1_800_000_000).max(1_800_000_000)
const index = z.number().int().min(0)
const word = z.string().min(1)

export const wayRowSchema = z.object({
  id: index, kind: word, use: word.optional(),
  /** siding, yard, spur or crossover; absent on a main track. */
  service: word.optional(),
  name: word.optional(), track: word.optional(),
  /** `forward` is the way the rail is drawn; `plus` and `tilting` are for trains that may go faster. */
  speed: kmh.optional(), speedForward: kmh.optional(), speedBackward: kmh.optional(),
  plus: kmh.optional(), plusForward: kmh.optional(), plusBackward: kmh.optional(),
  tilting: kmh.optional(), tiltingForward: kmh.optional(), tiltingBackward: kmh.optional(),
  tunnel: word.optional(), bridge: word.optional(), layer: z.number().optional(),
  wire: word.optional(), volts: z.number().optional(), hertz: z.number().optional(), gauge: z.number().optional(),
  prefers: word.optional(), traffic: word.optional(), passenger: z.literal(true).optional(),
}).strict()
export const jointRowSchema = z.object({
  kind: z.array(z.enum(['switch', 'crossing', 'level', 'foot', 'stop', 'buffer', 'post'])).optional(),
  points: word.optional(), name: word.optional(), track: word.optional(),
  barrier: word.optional(), light: word.optional(), bell: word.optional(), km: word.optional(),
}).strict()
export const countryRailsSchema = z.object({
  form: z.literal(1), about: word,
  source: z.object({ name: word, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), licence: word, credit: word }).strict(),
  builder: word,
  says: z.object({ main: z.record(z.string(), z.number()), leftOut: z.record(z.string(), z.number()), notRead: z.array(z.tuple([z.string(), z.string(), z.number()])) }).strict(),
  ways: z.array(wayRowSchema),
  joints: z.array(z.union([z.tuple([index, degree, degree]), z.tuple([index, degree, degree, jointRowSchema])])),
  /** Its way, its two joints, and between them each point as the step from the one before. */
  pieces: z.array(z.array(z.number().int()).min(3).refine(row => row.length % 2 === 1, 'a piece is three numbers and then pairs')),
  stations: z.array(z.object({ id: index, kind: word, name: word.optional(), names: z.array(word).optional(), code: word.optional(), at: z.tuple([degree, degree]) }).strict()),
  platforms: z.array(z.object({
    id: index, kind: z.enum(['area', 'line', 'edge']), name: word.optional(), ref: word.optional(), height: word.optional(), long: z.number().min(0), shape: z.array(degree),
    tracks: z.array(z.tuple([index, z.enum(['left', 'right']), z.number().min(0), z.number().min(0)])),
  }).strict()),
}).strict().superRefine((file, context) => {
  const wrong = (message: string): void => { context.addIssue({ code: 'custom', message }) }
  file.pieces.forEach((row, k) => { if (row[0]! < 0 || row[0]! >= file.ways.length || row[1]! < 0 || row[2]! < 0 || Math.max(row[1]!, row[2]!) >= file.joints.length) wrong(`piece ${k} names a way or a joint that is not there`) })
  for (const platform of file.platforms) if (platform.tracks.some(track => track[0] >= file.pieces.length)) wrong(`platform ${platform.id} lies at a piece that is not there`)
})
export type CountryRails = z.infer<typeof countryRailsSchema>
export type WayRow = z.infer<typeof wayRowSchema>
export type JointRow = z.infer<typeof jointRowSchema>
