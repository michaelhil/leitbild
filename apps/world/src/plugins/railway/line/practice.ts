import { buildLine, type LineDraft } from '../../../engines/rail/laws/line/build.ts'
import type { Line, Track } from '../../../engines/rail/laws/line/schema.ts'

/** A straight line of stations with passing tracks, or with one track that has no points, for tests: lengths in metres, crossings by their distance from the start of a stretch. */
export interface PracticeLine {
  readonly loops: ReadonlyArray<{ readonly tracks: number; readonly lengthM: number; /** On its first track; 100 if not said. */ readonly kmh?: number }>
  readonly between: ReadonlyArray<{ readonly lengthM: number; readonly kmh: number; readonly crossings: ReadonlyArray<number> }>
}
export const practiceLine = ({ loops, between }: PracticeLine): Line => {
  const tracks: Track[] = [], points: LineDraft['points'] = [], crossings: LineDraft['crossings'] = [], stations: LineDraft['stations'] = [], joints: { from: string; to: string }[] = []
  let km = 0
  /** Lays a track that begins so many metres on from where the line has come to. */
  const lay = (id: string, onM: number, lengthM: number, kmh: number, more: Partial<Track> = {}): void => {
    const at = km + onM / 1_000, lat = 59 + at / 111; tracks.push({ id, km: at, lengthM, shape: [[11, lat, 0], [11, lat + lengthM / 111_000, lengthM]], speeds: [[0, kmh]], ...more })
  }
  loops.forEach((loop, n) => {
    const id = `st${n}`, first = n === 0, last = n === loops.length - 1
    stations.push({ id, label: `Station ${n}`, km })
    // Three tracks need two sets of points at each end, with a short piece between them.
    const joint = loop.tracks === 3 ? 60 : 0
    for (let k = 1; k <= loop.tracks; k++) lay(`${id}-t${k}`, k > 1 && !first ? joint : 0, loop.lengthM - (k > 1 && joint > 0 ? ((first ? 0 : joint) + (last ? 0 : joint)) : 0), k === 1 ? loop.kmh ?? 100 : 40, { station: id, number: String(k) })
    const throat = (opens: 'down' | 'up'): void => {
      if (loop.tracks === 1) { joints.push(opens === 'down' ? { from: `l${n - 1}`, to: `${id}-t1` } : { from: `${id}-t1`, to: `l${n}` }); return }
      const line = opens === 'down' ? `l${n - 1}` : `l${n}`, side = opens === 'down' ? 'n' : 's'
      if (joint > 0) lay(`${id}-j${side}`, opens === 'down' ? 0 : loop.lengthM - joint, joint, 40, { station: id })
      points.push({ id: `${id}-p1${side}`, label: `Points 1${side} at Station ${n}`, station: id, opens, stem: line, main: `${id}-t1`, side: joint > 0 ? `${id}-j${side}` : `${id}-t2` })
      if (joint > 0) points.push({ id: `${id}-p2${side}`, label: `Points 2${side} at Station ${n}`, station: id, opens, stem: `${id}-j${side}`, main: `${id}-t2`, side: `${id}-t3` })
    }
    if (!first) throat('down')
    if (!last) throat('up')
    km += loop.lengthM / 1_000
    const on = between[n]
    if (last || on === undefined) return
    lay(`l${n}`, 0, on.lengthM, on.kmh)
    on.crossings.forEach((at, k) => crossings.push({ id: `x${n}-${k}`, label: `Crossing ${n}.${k}`, track: `l${n}`, at }))
    km += on.lengthM / 1_000
  })
  return buildLine({ id: 'practice', label: 'Practice line', about: 'A line for tests.', attribution: 'None', stations, tracks, points, joints, crossings })
}
