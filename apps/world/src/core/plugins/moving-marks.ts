import { z } from 'zod'

/**
 * Marks that move on the map and are no objects of the scene: background
 * traffic. A plugin runtime tells where they are about once a second as a
 * realtime message, which is neither committed nor logged; the map glides
 * between two of them (ui/map-runtime/moving-marks-layer.ts). One left out is
 * gone. Nobody commands a mark, and no list or count has it.
 */
export const MARKS_MOVED = 'plugin.marks.moved'
/** The most marks one message carries. */
export const MARKS_MAX = 500

/** Id, longitude, latitude, heading (degrees clockwise from north), speed (m/s): short, for a message a second carries hundreds. */
export const movingMarkSchema = z.tuple([
  z.string().min(1).max(100),
  z.number().min(-180).max(180), z.number().min(-90).max(90),
  z.number().min(0).max(360), z.number().min(0).max(200),
])
export type MovingMark = z.infer<typeof movingMarkSchema>

export const marksMovedSchema = z.object({
  pluginId: z.string().min(1),
  /** When they were there, by the clock of whoever tells it (not the scene's). */
  at: z.iso.datetime(),
  marks: z.array(movingMarkSchema).max(MARKS_MAX),
  /** People on foot, who are about only where somebody looks (`marksWatchSchema`). */
  people: z.array(movingMarkSchema).max(MARKS_MAX),
  /** What some are called: the ones a scene names. */
  labels: z.record(z.string(), z.string()),
}).strict()
export type MarksMoved = z.infer<typeof marksMovedSchema>

/** What a page says about every WATCH_MS while somebody looks at the marks near a place, by a query of the plugin's: there none comes or goes meanwhile. */
export const marksWatchSchema = z.object({
  /** The page that looks: any name, the same each time. */
  watcher: z.string().min(1).max(100),
  at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  /** The mark it goes along with, if it is one: that one stays. */
  mark: z.string().min(1).max(100).optional(),
  /** Said by a map that is close in: how far from `at` its edge is, m. It wants the people there, and minds no mark that comes or goes. */
  map: z.number().min(50).max(500).optional(),
}).strict()
export type MarksWatch = z.infer<typeof marksWatchSchema>
export const WATCH_MS = 5_000

/** m between two places (longitude, latitude) a few kilometres apart at most. */
export const metresApart = (a: readonly [number, number], b: readonly [number, number]): number =>
  Math.hypot((b[0] - a[0]) * 111_320 * Math.cos(a[1] * Math.PI / 180), (b[1] - a[1]) * 111_200)
