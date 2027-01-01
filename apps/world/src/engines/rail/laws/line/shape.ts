import { z } from 'zod'
import type { LINES } from '../model.ts'
import sarpsborgHalden from './sarpsborg-halden.shape.json'

/**
 * How a line lies in the country: one smooth curve through every set of points, near the map's own bends, with heights. A
 * tool of Synergon's makes it from the line's file (apps/synergon/worlds/norway/lab/line.ts), which knows the ground.
 * Places lie evenly along each track, from its `a` end to its `b` end: longitude, latitude and metres above the sea in turn.
 */
export const shapeSchema = z.object({
  step: z.number().positive(),
  tracks: z.record(z.string(), z.array(z.number().finite()).min(6).refine(all => all.length % 3 === 0, 'three numbers a place')),
  /** Where it is carried over a bridge or through a tunnel: track, from and to in metres. */
  spans: z.array(z.tuple([z.string(), z.number().min(0), z.number(), z.enum(['bridge', 'tunnel'])])),
  /** The platforms near the tracks, where the map has them: the border of each, longitude and latitude in turn. */
  platforms: z.array(z.object({ id: z.string(), at: z.array(z.number().finite()).min(6) }).strict()).optional(),
  /** Where other rails of the map meet these, at points or crossing them: track and metres. */
  meets: z.array(z.tuple([z.string(), z.number().min(0)])).optional(),
}).strict()
export type Shape = z.infer<typeof shapeSchema>

const files: Readonly<Record<typeof LINES[number], unknown>> = { 'sarpsborg-halden': sarpsborgHalden }
const read = new Map<string, Shape>()
export const shapeOf = (line: typeof LINES[number]): Shape => {
  const had = read.get(line)
  if (had !== undefined) return had
  const shape = shapeSchema.parse(files[line])
  read.set(line, shape); return shape
}
/** Longitude and latitude of a place of a track. */
export const placeOn = (shape: Shape, track: string, lengthM: number, at: number): readonly [number, number] => {
  const all = shape.tracks[track]
  if (all === undefined) throw new Error(`track ${track} has no shape`)
  const k = Math.max(0, Math.min(all.length / 3 - 1, Math.round(at / lengthM * (all.length / 3 - 1)))) * 3
  return [all[k]!, all[k + 1]!]
}
