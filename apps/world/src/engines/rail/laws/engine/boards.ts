import type { Direction } from '../line/schema.ts'
import type { Country } from './country.ts'
import type { Network } from './network.ts'

/**
 * The speed boards beside the line, from the speeds of its tracks and nothing else. After Norway's traffic rules, chapter 8:
 * a board that warns of a lower speed (68 A) stands so far before it that a train can come down to it; the lower speed holds
 * from a marker (68 D). A higher speed (68 B) stands where it begins, and holds once the whole train has passed. Over points
 * set to the side the signal says how fast. Where the boards of the real line stand no source says.
 */
export interface SpeedBoard { readonly track: string; readonly at: number; readonly direction: Direction; readonly kind: 'lower' | 'begins' | 'higher'; readonly kmh: number }

/** km/h a distant signal's distance is published for; a lower speed is warned of at the same braking. */
const FROM_KMH = 130
/** m between two boards that would stand in one place, and from a higher speed to the warning that it does not last. */
const APART = 40
interface Piece { readonly track: string; readonly kmh: number; /** m along the way. */ readonly from: number; readonly to: number }

export const speedBoards = (net: Network, { distantM }: Country): ReadonlyArray<SpeedBoard> => {
  const brakes = (from: number, to: number): number => Math.max(0, distantM * (from * from - to * to) / (FROM_KMH * FROM_KMH))
  /** The track a train comes to at the end of this one without being set to the side. */
  const on = (id: string, direction: Direction): string | undefined => {
    const join = net.joinAt(id, direction)
    return join === undefined || !('points' in join) ? join?.on : join.as === 'stem' ? join.points.main : join.as === 'main' ? join.points.stem : undefined
  }
  return (['down', 'up'] as const).flatMap(direction => {
    const back: Direction = direction === 'down' ? 'up' : 'down'
    return net.line.tracks.filter(t => { const before = on(t.id, back); return before === undefined || on(before, direction) !== t.id }).flatMap(first => {
      const tracks: { readonly id: string; readonly begins: number; readonly long: number }[] = [], pieces: Piece[] = [], boards: SpeedBoard[] = []
      let far = 0
      for (let id: string | undefined = first.id; id !== undefined; id = on(id, direction)) {
        const { speeds, lengthM } = net.track(id), here = speeds.map(([from, kmh], n) => ({ kmh, from, to: speeds[n + 1]?.[0] ?? lengthM }))
        for (const p of direction === 'down' ? here : here.reverse()) {
          const from = far + (direction === 'down' ? p.from : lengthM - p.to), to = far + (direction === 'down' ? p.to : lengthM - p.from), last = pieces.at(-1)
          if (last?.kmh === p.kmh) pieces[pieces.length - 1] = { ...last, to }
          else pieces.push({ track: id, kmh: p.kmh, from, to })
        }
        tracks.push({ id, begins: far, long: lengthM })
        far += lengthM
      }
      const put = (m: number, kind: SpeedBoard['kind'], kmh: number): void => {
        const t = tracks.filter(o => o.begins <= m + 1e-6).at(-1)!, along = Math.max(0, Math.min(t.long, m - t.begins))
        boards.push({ track: t.id, at: Math.round((direction === 'down' ? along : t.long - along) * 100) / 100, direction, kind, kmh })
      }
      // From the far end back, so that of two warnings in a row the nearer speed's is read first.
      let next = Infinity
      for (let n = pieces.length - 1; n > 0; n--) {
        const { kmh, from } = pieces[n]!, before = pieces[n - 1]!
        if (kmh > before.kmh) { put(from, 'higher', kmh); continue }
        put(from, 'begins', kmh)
        let k = n - 1, m = from - brakes(before.kmh, kmh)
        for (; m < pieces[k]!.from && k > 0; k--) {
          const { from: starts } = pieces[k]!, slower = pieces[k - 1]!
          m = from - brakes(slower.kmh, kmh)
          // A train that comes slowly enough reads it where the higher speed begins, for it does not last.
          if (slower.kmh < pieces[k]!.kmh && m >= starts) { m = starts + Math.min(APART, (from - starts) / 2); break }
          m = Math.min(m, starts)
        }
        m = Math.max(0, Math.min(m, next - APART))
        put(m, 'lower', kmh); next = m
      }
      // From a track at the side back onto the line: the speed out of the station.
      const end = net.joinAt(tracks.at(-1)!.id, direction)
      if (end !== undefined && 'points' in end && end.as === 'side') {
        const stem = net.track(end.points.stem), at = direction === 'down' ? 0 : stem.lengthM, kmh = net.speedAt({ track: stem.id, at }, direction)
        if (kmh > pieces.at(-1)!.kmh && net.speedAt({ track: end.points.main, at: direction === 'down' ? net.track(end.points.main).lengthM : 0 }, direction) === kmh) boards.push({ track: stem.id, at, direction, kind: 'higher', kmh })
      }
      return boards
    })
  })
}
