import { z } from 'zod'
import type { AdapterId, OperationalObject } from '../../../core/model/index.ts'
import type { TrainKind } from './engine/country.ts'
import { directionSchema } from './line/schema.ts'

export const railwayPluginId = 'railway', railwayRuntimeId = 'leitbild-railway'
export const railwayAdapterId = railwayRuntimeId as AdapterId
/** The roles it plays, and its words for them. */
export const LINE = 'railway-line', TRAIN = 'train'

/** The lines it knows, by the name of their file in line/. */
export const LINES = ['sarpsborg-halden'] as const
const placeWords = z.string().trim().min(1).max(60)
export const lineSettingsSchema = z.object({
  line: z.enum(LINES).optional().describe('One of the lines that are ready, with passing tracks, for trains that meet. Say either this or trip'),
  trip: z.object({
    from: placeWords.describe('The station where the trip begins, by its name on the map, such as Oslo S'),
    to: placeWords.describe('The station where it ends, such as Halden'),
  }).strict().optional().describe('Instead of line: the tracks a train takes between any two stations of Norway, found in the map of the railway. Its trains all run down, from the first station towards the last. Its stations go by their names in small letters without spaces and accents: oslo-s, ski, as, moss'),
}).strict().refine(s => (s.line === undefined) !== (s.trip === undefined), { path: ['line'], message: 'say which line it is: either line, one that is ready, or trip, from one station to another' })

const seconds = z.number().min(0).max(86_400)
const placeName = z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}$/)
const numbers = {
  length: z.number().positive(), mass: z.number().positive(), 'turning-parts': z.number().min(1).max(1.5), power: z.number().positive(), pull: z.number().positive(), 'top-speed': z.number().positive(),
  'standing-drag': z.number().min(0), 'rolling-drag': z.number().min(0), 'air-drag': z.number().min(0), 'service-brake': z.number().positive(), 'emergency-brake': z.number().positive(), 'brake-build-up': z.number().positive(), 'emergency-build-up': z.number().positive(),
}
export const timetableStopSchema = z.object({
  station: placeName,
  at: seconds.optional().describe('Seconds after the beginning at which it is due there'),
  stands: z.number().min(10).max(3_600).optional().describe('It stops there, at the platform where the map has one, and stands so many seconds, 60 for an ordinary stop; left out: it runs through. At the last station of the timetable it stays'),
}).strict().refine(s => s.at !== undefined || s.stands !== undefined, 'say when it is due at the station, with at, or how long it stands there, with stands')
/** A train that is out on the open line already when the scene begins. */
export const onTheWaySchema = z.object({
  past: placeName.describe('The station it has passed last, by its id'),
  km: z.number().positive().max(100).optional().describe('How far past that station its front is, by the kilometre posts; left out: just past it, with the whole train out on the line'),
  speed: z.number().positive().max(400).optional().describe('km/h it runs at most when the scene begins; left out: as fast as the line and the signals allow. It is never faster than they allow'),
}).strict()
export const trainSettingsSchema = z.object({
  ...numbers,
  'described-by': placeName.optional().describe('The shared component that shows it'),
  direction: directionSchema.describe('down: away from the capital; up: towards it'),
  from: placeName.optional().describe('The station track it begins on, standing in front of the signal at its end, such as skjeberg-1: the station and the number of the track. Say either this or on-the-way'),
  'on-the-way': onTheWaySchema.optional().describe('Instead of from: it is on its way when the scene begins, running between two stations, with its signals set. Leave driver automatic: whoever takes its seat drives it by hand from then on'),
  comes: seconds.default(0).describe('Seconds after the beginning at which it comes onto the line'),
  driver: z.enum(['hand', 'automatic']).default('automatic').describe('automatic: it drives itself until a person takes its seat. hand: it stands and waits for a person to take its seat. To put somebody straight into the train, add &surface=ride:<part> (rides along) or &surface=drive:<part> (sits down to drive) to the scene link'),
  ready: z.tuple([seconds, seconds]).default([0, 0]).describe('Earliest and latest second at which it is ready to leave; when exactly is drawn anew for each run'),
  timetable: z.array(timetableStopSchema).max(200).default([]).describe('The stations on its way, in order: when it is due there, and where it stops. The last one is where its run ends; without a timetable it runs to the end of the line'),
}).strict()
export type TrainSettings = z.infer<typeof trainSettingsSchema>

/** The component's numbers as the engine takes them: metres, kilograms, watts and newtons. */
export const kindOf = (id: string, label: string, s: TrainSettings): TrainKind => ({
  id, label, ...(s['described-by'] === undefined ? {} : { shows: s['described-by'] }), lengthM: s.length, massKg: s.mass * 1_000, turning: s['turning-parts'], powerW: s.power * 1_000, pullN: s.pull * 1_000, topKmh: s['top-speed'],
  resistance: [s['standing-drag'], s['rolling-drag'], s['air-drag']], service: s['service-brake'], emergency: s['emergency-brake'], buildUpS: s['brake-build-up'], emergencyBuildUpS: s['emergency-build-up'],
})

const lineRefFields = {
  line: z.enum(LINES).optional(),
  /** `map`: the edition of the country's railway it is cut from. */
  trip: z.object({ from: z.string(), to: z.string(), map: z.string() }).strict().optional(),
}
/** Which line a scene has: one that is ready, or a trip. */
export type LineRef = { readonly [K in keyof typeof lineRefFields]?: z.infer<typeof lineRefFields[K]> }
export const lineDataSchema = z.object({ type: z.literal('railway-line'), ...lineRefFields, trains: z.number().int(), routes: z.number().int(), incidents: z.number().int() }).strict()
export const trainDataSchema = z.object({
  type: z.literal('train'), settings: trainSettingsSchema,
  now: z.object({ here: z.boolean(), section: z.string().nullable().describe('Where its head is, as the dispatcher knows it'), driver: z.enum(['hand', 'automatic']), state: z.string() }).strict(),
}).strict()
export type LineData = z.infer<typeof lineDataSchema>
export type TrainData = z.infer<typeof trainDataSchema>
export const lineDataOf = (object: OperationalObject): LineData | undefined => object.pluginId === railwayPluginId ? lineDataSchema.safeParse(object.pluginData).data : undefined
export const trainDataOf = (object: OperationalObject): TrainData | undefined => object.pluginId === railwayPluginId ? trainDataSchema.safeParse(object.pluginData).data : undefined

/** Who sits where. A name is what somebody typed, and `holder` a mark their page made: claimed, not proven. */
export const seatSchema = z.object({ holder: z.string(), name: z.string(), since: z.number() }).strict()
export type Seat = z.infer<typeof seatSchema>
export const DISPATCHER = 'dispatcher'

export interface LogEntry {
  readonly n: number
  /** ms of the run */
  readonly t: number
  readonly who: string
  readonly what: string
  readonly text: string
  /** The seats a message goes from and to; a station's word has no seat. */
  readonly from?: string
  readonly to?: string
}
