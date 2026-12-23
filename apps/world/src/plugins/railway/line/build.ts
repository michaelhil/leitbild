import type { Direction, Line, Signal, Track } from './schema.ts'

/**
 * Signals and sections placed by rule on tracks that come without them. No open source says where they stand on a real
 * line, so ours stand where they would do their work: nobody is told that they are the real ones.
 */
export const RULES = {
  /** m on the blunt side of points that belong to them. */
  lead: 15,
  /** m from the tip of points until two tracks lie clear of each other. */
  clear: 80,
  /** m from an exit signal to where the tracks run together: a train that creeps past it at stop still stands clear. */
  exitBefore: 70,
  /** m from an entry signal to the points it guards: 200 is the published least, 250 our safety stretch. */
  entryBefore: 270,
  /** m between a distant signal and its main signal. */
  distant: 1_300,
  /** m a train may stand behind a signal at stop, its own length and its stopping place together. */
  queue: 150,
  /** m on each side of a level crossing nobody may be made to stand on. */
  crossingClear: 15,
  /** m from the end of the line as we have it to its last stopping place. */
  endBefore: 60,
} as const

export interface LineDraft extends Pick<Line, 'id' | 'label' | 'about' | 'attribution' | 'stations' | 'points' | 'crossings'> {
  /** A track with a number is one trains stand on; one of a station without a number joins points; any other is open line. */
  readonly tracks: ReadonlyArray<Track>
}

export const buildLine = (draft: LineDraft): Line => {
  const track = (id: string): Track => draft.tracks.find(t => t.id === id) ?? (() => { throw new Error(`there is no track ${id}`) })()
  const station = (id: string) => draft.stations.find(s => s.id === id)!
  const pointsAt = (id: string, end: Direction) => draft.points.find(p => p.opens === end ? p.stem === id : p.main === id || p.side === id)
  const stem = (id: string, end: Direction): boolean => draft.points.some(p => p.opens === end && p.stem === id)
  const sections = new Map<string, Line['sections'][number]>(), signals: Signal[] = []
  const put = (id: string, label: string, kind: Line['sections'][number]['kind'], at: string | undefined, part: { track: string; from: number; to: number }): void => {
    const had = sections.get(id)
    sections.set(id, had === undefined ? { id, label, kind, ...(at === undefined ? {} : { station: at }), parts: [part] } : { ...had, parts: [...had.parts, part] })
  }
  /** All the points of one end of a station are one section: one train at a time runs over them. */
  const throat = (points: { readonly station: string; readonly opens: Direction }): { id: string; label: string; side: 'n' | 's' } => {
    const side = points.opens === 'down' ? 'n' : 's'
    return { id: `${points.station}-points-${side}`, label: `the ${side === 'n' ? 'north' : 'south'} points at ${station(points.station).label}`, side }
  }

  for (const t of draft.tracks) {
    const near = pointsAt(t.id, 'up'), far = pointsAt(t.id, 'down')
    if (t.station !== undefined && t.number === undefined) {
      const p = near ?? far
      if (p === undefined) throw new Error(`track ${t.id} joins no points`)
      const s = throat(p); put(s.id, s.label, 'points', p.station, { track: t.id, from: 0, to: t.lengthM })
      continue
    }
    if (t.station !== undefined) {
      const at = station(t.station), name = `track ${t.number} at ${at.label}`
      const from = near === undefined ? 0 : RULES.clear, to = far === undefined ? t.lengthM : t.lengthM - RULES.clear
      if (to - from < 2 * RULES.exitBefore + 100) throw new Error(`track ${t.id} is too short to stand on`)
      if (near !== undefined) { const s = throat(near); put(s.id, s.label, 'points', at.id, { track: t.id, from: 0, to: from }) }
      put(`${at.id}-${t.number}`, name, 'track', at.id, { track: t.id, from, to })
      if (far !== undefined) { const s = throat(far); put(s.id, s.label, 'points', at.id, { track: t.id, from: to, to: t.lengthM }) }
      for (const direction of ['down', 'up'] as const) {
        const met = direction === 'down' ? far : near, ends = met === undefined
        const place = direction === 'down' ? (ends ? t.lengthM - RULES.endBefore : to - RULES.exitBefore) : ends ? RULES.endBefore : from + RULES.exitBefore
        const entryId = `${at.id}-${direction === 'down' ? 'a' : 'b'}`
        const entered = direction === 'down' ? near !== undefined : far !== undefined
        signals.push({
          id: `${at.id}-${direction === 'down' ? 's' : 'n'}${t.number}`, label: `${at.label} ${direction === 'down' ? 'S' : 'N'}${t.number}`, station: at.id,
          kind: ends ? 'end' : 'exit', direction, track: t.id, at: place, ...(entered ? { distant: { mast: entryId } } : {}),
        })
      }
      continue
    }
    if (near === undefined || far === undefined || !stem(t.id, 'up') && !stem(t.id, 'down')) throw new Error(`open line ${t.id} does not lie between two stations`)
    /** An entry signal goes further out until no train that waits at it stands on a level crossing. */
    const entry = (direction: Direction): number => {
      let before = RULES.lead + RULES.entryBefore
      const crossings = draft.crossings.filter(c => c.track === t.id).map(c => direction === 'down' ? t.lengthM - c.at : c.at).sort((a, b) => a - b)
      for (const c of crossings) if (c > before - RULES.crossingClear && c < before + RULES.queue + RULES.crossingClear) before = c + RULES.crossingClear
      return direction === 'down' ? t.lengthM - before : before
    }
    const down = entry('down'), up = entry('up'), nearSection = throat(near), farSection = throat(far)
    if (down - up < RULES.distant + 500) throw new Error(`open line ${t.id} is too short for its signals`)
    put(nearSection.id, nearSection.label, 'points', near.station, { track: t.id, from: 0, to: RULES.lead })
    put(`${near.station}-approach-s`, `the south approach to ${station(near.station).label}`, 'approach', near.station, { track: t.id, from: RULES.lead, to: up })
    put(t.id, `the line ${station(near.station).label} to ${station(far.station).label}`, 'line', undefined, { track: t.id, from: up, to: down })
    put(`${far.station}-approach-n`, `the north approach to ${station(far.station).label}`, 'approach', far.station, { track: t.id, from: down, to: t.lengthM - RULES.lead })
    put(farSection.id, farSection.label, 'points', far.station, { track: t.id, from: t.lengthM - RULES.lead, to: t.lengthM })
    const A = station(far.station), B = station(near.station)
    signals.push(
      { id: `${A.id}-a`, label: `${A.label} A`, station: A.id, kind: 'entry', direction: 'down', track: t.id, at: down, distant: { track: t.id, at: down - RULES.distant } },
      { id: `${B.id}-b`, label: `${B.label} B`, station: B.id, kind: 'entry', direction: 'up', track: t.id, at: up, distant: { track: t.id, at: up + RULES.distant } },
    )
  }
  return { ...draft, tracks: [...draft.tracks], points: [...draft.points], crossings: [...draft.crossings], sections: [...sections.values()], signals }
}
