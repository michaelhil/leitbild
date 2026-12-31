// The line as a dispatcher sees it, drawn from the line's own data: stations and the line between them in the order of
// their kilometres, a row for each track of a station. Stations are drawn wide and the line between them short, so no
// length on it means anything; which section is which does. Pure: numbers in, numbers out.
import type { LineView } from '../laws/run/views.ts'

export const LOOKS = { stationW: 170, lineW: 72, edge: 24, rowH: 46, top: 58, slant: 26 } as const
export type Point = readonly [number, number]
export interface Diagram {
  readonly width: number
  readonly height: number
  readonly sections: ReadonlyArray<{ readonly id: string; readonly label: string; readonly lines: ReadonlyArray<{ readonly way: ReadonlyArray<Point>; /** The leg of points this piece is, if it is one: it is on the way only while they lie to it. */ readonly leg?: { readonly points: string; readonly lies: 'main' | 'side' } }>; /** Where its train's number stands. */ readonly middle: Point }>
  readonly points: ReadonlyArray<{ readonly id: string; readonly label: string; readonly at: Point; readonly main: Point; readonly side: Point }>
  readonly signals: ReadonlyArray<{ readonly id: string; readonly label: string; readonly kind: 'entry' | 'exit' | 'end'; readonly at: Point; readonly direction: 'down' | 'up' }>
  readonly crossings: ReadonlyArray<{ readonly id: string; readonly label: string; readonly at: Point }>
  readonly stations: ReadonlyArray<{ readonly id: string; readonly label: string; readonly x: number }>
}

export const layOut = (line: LineView): Diagram => {
  const stations = [...line.stations].sort((a, b) => a.km - b.km), inside = (id: string) => line.tracks.filter(t => t.station === id)
  const reach = stations.map(({ id }) => { const all = inside(id); return { from: Math.min(...all.map(t => t.km)), to: Math.max(...all.map(t => t.km + t.lengthM / 1_000)) } })
  const left = (n: number): number => LOOKS.edge + n * (LOOKS.stationW + LOOKS.lineW)
  const track = new Map(line.tracks.map(t => [t.id, t]))
  const share = (value: number, from: number, to: number): number => to === from ? 0 : Math.max(0, Math.min(1, (value - from) / (to - from)))
  const x = (id: string, at: number): number => {
    const t = track.get(id)!
    if (t.station !== undefined) { const n = stations.findIndex(s => s.id === t.station), { from, to } = reach[n]!; return left(n) + LOOKS.stationW * share(t.km + at / 1_000, from, to) }
    const n = reach.filter(r => r.from < t.km).length - 1
    return left(n) + LOOKS.stationW + LOOKS.lineW * at / t.lengthM
  }
  // The straight way through a station lies in the first row; its other tracks follow by number.
  const straightOn = (id: string): string => { const next = line.points.find(p => p.stem === id && track.get(p.main)!.station !== undefined); return next === undefined ? id : straightOn(next.main) }
  const straight = new Set(line.points.filter(p => track.get(p.stem)!.station === undefined).map(p => straightOn(p.main)))
  const row = new Map<string, number>()
  for (const s of stations) inside(s.id).filter(t => t.number !== undefined).sort((a, b) => Number(straight.has(b.id)) - Number(straight.has(a.id)) || a.number!.localeCompare(b.number!, 'en', { numeric: true })).forEach((t, n) => row.set(t.id, n))
  const y = (n: number): number => LOOKS.top + n * LOOKS.rowH
  /** Points lie in the row of the way that is straight on there. */
  const pointsRow = (id: string): number => { const p = line.points.find(o => o.id === id)!; return row.get(p.main) ?? pointsRow(line.points.find(o => o.stem === p.main)!.id) }
  const joined = (id: string, end: 'near' | 'far') => line.points.find(p => (end === 'far') === (p.opens === 'down') ? p.stem === id : p.main === id || p.side === id)
  const path = (id: string): Point[] => {
    const t = track.get(id)!, own = row.get(id) ?? (t.station === undefined ? 0 : undefined), near = joined(id, 'near'), far = joined(id, 'far'), a = x(id, 0), b = x(id, t.lengthM)
    const ya = near === undefined ? y(own ?? 0) : y(pointsRow(near.id)), yb = far === undefined ? y(own ?? 0) : y(pointsRow(far.id))
    if (own === undefined) return [[a, ya], [b, yb]]
    const bend = Math.min(LOOKS.slant, (b - a) / 3), out: Point[] = [[a, ya]]
    if (ya !== y(own)) out.push([a + bend, y(own)])
    if (yb !== y(own)) out.push([b - bend, y(own)])
    return [...out, [b, yb]]
  }
  const paths = new Map(line.tracks.map(t => [t.id, path(t.id)]))
  const yAt = (id: string, at: number): number => {
    const way = paths.get(id)!, k = Math.max(1, way.findIndex(([px]) => px >= at)), [x0, y0] = way[k - 1]!, [x1, y1] = way[k]!
    return y0 + (y1 - y0) * share(at, x0, x1)
  }
  const place = (id: string, at: number): Point => { const px = x(id, at); return [px, yAt(id, px)] }
  const cut = (id: string, from: number, to: number): Point[] => { const a = place(id, from), b = place(id, to); return [a, ...paths.get(id)!.filter(([px]) => px > a[0] + 0.01 && px < b[0] - 0.01), b] }
  /** Which leg of points a piece is, when the points lie in the same section. */
  const legOf = (parts: ReadonlyArray<{ readonly track: string }>, id: string): { leg?: { points: string; lies: 'main' | 'side' } } => {
    const p = line.points.find(o => (o.main === id || o.side === id) && parts.some(part => part.track === o.stem))
    return p === undefined ? {} : { leg: { points: p.id, lies: p.main === id ? 'main' : 'side' } }
  }
  const rows = Math.max(...row.values()) + 1
  return {
    width: left(stations.length - 1) + LOOKS.stationW + LOOKS.edge, height: y(rows - 1) + 44,
    sections: line.sections.map(s => {
      const longest = [...s.parts].sort((a, b) => x(b.track, b.to) - x(b.track, b.from) - x(a.track, a.to) + x(a.track, a.from))[0]!
      const a = place(longest.track, longest.from), b = place(longest.track, longest.to)
      return { id: s.id, label: s.label, lines: s.parts.map(p => ({ way: cut(p.track, p.from, p.to), ...legOf(s.parts, p.track) })), middle: [(a[0] + b[0]) / 2, yAt(longest.track, (a[0] + b[0]) / 2)] }
    }),
    points: line.points.map(p => {
      const s = p.opens === 'down' ? 1 : -1, tip = place(p.stem, p.opens === 'down' ? track.get(p.stem)!.lengthM : 0)
      const leg = (id: string): Point => { const at = tip[0] + s * 16; return [at, yAt(id, at)] }
      return { id: p.id, label: p.label, at: tip, main: leg(p.main), side: leg(p.side) }
    }),
    signals: line.signals.map(s => ({ id: s.id, label: s.label, kind: s.kind, direction: s.direction, at: place(s.track, s.at) })),
    crossings: line.crossings.map(c => ({ id: c.id, label: c.label, at: place(c.track, c.at) })),
    stations: stations.map((s, n) => ({ id: s.id, label: s.label, x: left(n) + LOOKS.stationW / 2 })),
  }
}
export const pathText = (points: ReadonlyArray<Point>): string => points.map(([px, py], n) => `${n === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`).join('')
