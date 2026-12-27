import type { Direction, Line, Signal, Track } from './schema.ts'
import { wordOf } from './word.ts'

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
  /** m between a distant signal and its main signal, on a line for up to so many km/h; for a faster one it grows as the square of the speed, as the way a train needs to stop does. */
  distant: 1_300, distantKmh: 130,
  /** m a train may stand behind a signal at stop, its own length and its stopping place together. */
  queue: 150,
  /** Between two stops too close for all that, with no points to guard: m an entry signal stands before the station's track at least, and m between the two of them, so that a train may wait between. */
  closeEntry: 100, closeBetween: 150,
  /** What a train gathers speed by from a stand at most, m/s² and W for each kg; what an ordinary brake slows it by, m/s², and s until it holds. */
  gathers: 1.1, pulls: 20, brakes: 0.9, holdsAfter: 3,
  /** m on each side of a level crossing nobody may be made to stand on. */
  crossingClear: 15,
  /** m from the end of the line as we have it to its last stopping place. */
  endBefore: 60,
} as const

/** m a driver must be warned before a signal at stop, at the speed the line allows there. */
const warned = (kmh: number): number => Math.ceil(RULES.distant * Math.max(1, kmh / RULES.distantKmh) ** 2)
/** The highest speed allowed on a stretch of a track, km/h. */
const fastest = (t: Track, from: number, to: number): number => Math.max(...t.speeds.filter(([at], n) => at < to && (t.speeds[n + 1]?.[0] ?? t.lengthM) > from).map(([, kmh]) => kmh))

/**
 * Where the entry signals of the stations at its two ends stand on an open line, how far before each its distant signal
 * stands, and whether there is room for all of them. An entry signal warns of the exit signal, so on a fast line it stands
 * further out; it goes out further still until no train that waits at it stands on a level crossing.
 */
export const entrySignals = (t: Track, crossings: ReadonlyArray<number>, nearTrackM: number, farTrackM: number): { readonly down: number; readonly up: number; readonly downM: number; readonly upM: number; readonly fits: boolean } => {
  const entry = (direction: Direction): number => {
    const kmh = direction === 'down' ? fastest(t, t.lengthM - 1, t.lengthM) : fastest(t, 0, 1), inside = (direction === 'down' ? farTrackM : nearTrackM) - RULES.exitBefore
    let before = Math.max(RULES.lead + RULES.entryBefore, kmh > RULES.distantKmh ? warned(kmh) - inside : 0)
    for (const c of crossings.map(at => direction === 'down' ? t.lengthM - at : at).sort((a, b) => a - b)) if (c > before - RULES.crossingClear && c < before + RULES.queue + RULES.crossingClear) before = c + RULES.crossingClear
    return direction === 'down' ? t.lengthM - before : before
  }
  /** Far enough for the highest speed between the two signals. */
  const distant = (at: number, direction: Direction): number => {
    let far: number = RULES.distant
    for (;;) { const needs = warned(direction === 'down' ? fastest(t, at - far, at) : fastest(t, at, at + far)); if (needs <= far) return far; far = needs }
  }
  const down = entry('down'), up = entry('up')
  if (down - up < RULES.distant + 500) return { down, up, downM: RULES.distant, upM: RULES.distant, fits: false }
  const downM = distant(down, 'down'), upM = distant(up, 'up')
  return { down, up, downM, upM, fits: down - up >= Math.max(downM, upM) + 500 }
}

/** m/s a train has gathered at most after so many metres from a stand, on a line for up to so many km/h; and m it takes to stop from that. */
const gathered = (metres: number, kmh: number): number => Math.min(kmh / 3.6, Math.sqrt(2 * RULES.gathers * metres), Math.cbrt(3 * RULES.pulls * metres))
const stopsWithin = (speed: number): number => speed * RULES.holdsAfter + speed ** 2 / (2 * RULES.brakes)
/**
 * Where two stops lie too close for distant signals of their own, the lamps that tell of an entry signal stand on the mast of
 * the exit signal before it, as they do on real lines. Only for a trip, whose trains all begin at the first of the two and run
 * down to the other: each passes a mast at the speed it has gathered from a stand, not at the highest allowed, and can stop
 * from that before the next one. Nobody reads the signals for the other way, which stand as near as they may. Undefined where
 * there is no room for that, or where a train that waits would stand on a level crossing.
 */
export const closeSignals = (t: Track, crossings: ReadonlyArray<number>, nearTrackM: number, farTrackM: number): { readonly down: number; readonly up: number } | undefined => {
  const kmh = fastest(t, 0, t.lengthM), up = RULES.closeEntry, runUp = Math.max(0, nearTrackM - RULES.exitBefore - RULES.queue)
  for (const least of [RULES.lead + RULES.entryBefore, RULES.closeEntry]) for (let before = least; before <= t.lengthM - RULES.closeBetween - up; before += 5) {
    const way = RULES.exitBefore + t.lengthM - before, inside = before + farTrackM - RULES.exitBefore
    if (way < stopsWithin(gathered(runUp, kmh)) || inside < stopsWithin(gathered(runUp + way, kmh))) continue
    if (!crossings.some(at => t.lengthM - at > before - RULES.crossingClear && t.lengthM - at < before + RULES.queue + RULES.crossingClear)) return { down: t.lengthM - before, up }
  }
  return undefined
}

export interface LineDraft extends Pick<Line, 'id' | 'label' | 'about' | 'attribution' | 'stations' | 'halts' | 'points' | 'joints' | 'turns' | 'same' | 'crossings'> {
  /** A track with a number is one trains stand on; one of a station without a number joins points; any other is open line. */
  readonly tracks: ReadonlyArray<Track>
}

export const buildLine = (draft: LineDraft): Line => {
  const track = (id: string): Track => draft.tracks.find(t => t.id === id) ?? (() => { throw new Error(`there is no track ${id}`) })()
  const station = (id: string) => draft.stations.find(s => s.id === id)!
  const pointsAt = (id: string, end: Direction) => draft.points.find(p => p.opens === end ? p.stem === id : p.main === id || p.side === id)
  /** The station a track runs straight into or out of at one of its ends, where no points lie between. */
  const straightTo = (id: string, end: Direction): string | undefined => {
    const joint = draft.joints?.find(j => (end === 'down' ? j.from : j.to) === id)
    return joint === undefined ? undefined : track(end === 'down' ? joint.to : joint.from).station
  }
  const joined = (id: string, end: Direction): boolean => draft.joints?.some(j => (end === 'down' ? j.from : j.to) === id) === true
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
      const at = station(t.station), name = `track ${t.number} at ${at.label}`, number = wordOf(t.number!)
      const from = near === undefined ? 0 : RULES.clear, to = far === undefined ? t.lengthM : t.lengthM - RULES.clear
      if (to - from < 2 * RULES.exitBefore + 100) throw new Error(`track ${t.id} is too short to stand on`)
      if (near !== undefined) { const s = throat(near); put(s.id, s.label, 'points', at.id, { track: t.id, from: 0, to: from }) }
      put(`${at.id}-${number}`, name, 'track', at.id, { track: t.id, from, to })
      if (far !== undefined) { const s = throat(far); put(s.id, s.label, 'points', at.id, { track: t.id, from: to, to: t.lengthM }) }
      for (const direction of ['down', 'up'] as const) {
        const ends = (direction === 'down' ? far : near) === undefined && !joined(t.id, direction)
        const place = direction === 'down' ? (ends ? t.lengthM - RULES.endBefore : to - RULES.exitBefore) : ends ? RULES.endBefore : from + RULES.exitBefore
        const entryId = `${at.id}-${direction === 'down' ? 'a' : 'b'}`
        const entered = direction === 'down' ? near !== undefined || joined(t.id, 'up') : far !== undefined || joined(t.id, 'down')
        signals.push({
          id: `${at.id}-${direction === 'down' ? 's' : 'n'}${number}`, label: `${at.label} ${direction === 'down' ? 'S' : 'N'}${t.number}`, station: at.id,
          kind: ends ? 'end' : 'exit', direction, track: t.id, at: place, ...(entered ? { distant: { mast: entryId } } : {}),
        })
      }
      continue
    }
    const nearStation = near?.station ?? straightTo(t.id, 'up'), farStation = far?.station ?? straightTo(t.id, 'down')
    if (nearStation === undefined || farStation === undefined || near !== undefined && far !== undefined && !stem(t.id, 'up') && !stem(t.id, 'down')) throw new Error(`open line ${t.id} does not lie between two stations`)
    const inside = (id: string): number => Math.min(...draft.tracks.filter(o => o.station === id && o.number !== undefined).map(o => o.lengthM))
    const roads = draft.crossings.filter(c => c.track === t.id).map(c => c.at), wide = entrySignals(t, roads, inside(nearStation), inside(farStation)), close = wide.fits || near !== undefined || far !== undefined ? undefined : closeSignals(t, roads, inside(nearStation), inside(farStation))
    if (!wide.fits && close === undefined) throw new Error(`open line ${t.id} is too short for its signals`)
    const { down, up } = close ?? wide
    /** The mast of the exit signal by which trains leave the station at one end of this track. */
    const exitOf = (end: Direction): { mast: string } => { const joint = draft.joints!.find(j => (end === 'up' ? j.to : j.from) === t.id)!, from = track(end === 'up' ? joint.from : joint.to); return { mast: `${from.station}-${end === 'up' ? 's' : 'n'}${wordOf(from.number!)}` } }
    const lead = near === undefined ? 0 : RULES.lead, tail = far === undefined ? 0 : RULES.lead
    if (near !== undefined) { const s = throat(near); put(s.id, s.label, 'points', near.station, { track: t.id, from: 0, to: RULES.lead }) }
    put(`${nearStation}-approach-s`, `the south approach to ${station(nearStation).label}`, 'approach', nearStation, { track: t.id, from: lead, to: up })
    put(t.id, `the line ${station(nearStation).label} to ${station(farStation).label}`, 'line', undefined, { track: t.id, from: up, to: down })
    put(`${farStation}-approach-n`, `the north approach to ${station(farStation).label}`, 'approach', farStation, { track: t.id, from: down, to: t.lengthM - tail })
    if (far !== undefined) { const s = throat(far); put(s.id, s.label, 'points', far.station, { track: t.id, from: t.lengthM - RULES.lead, to: t.lengthM }) }
    const A = station(farStation), B = station(nearStation)
    signals.push(
      { id: `${A.id}-a`, label: `${A.label} A`, station: A.id, kind: 'entry', direction: 'down', track: t.id, at: down, distant: close === undefined ? { track: t.id, at: down - wide.downM } : exitOf('up') },
      { id: `${B.id}-b`, label: `${B.label} B`, station: B.id, kind: 'entry', direction: 'up', track: t.id, at: up, distant: close === undefined ? { track: t.id, at: up + wide.upM } : exitOf('down') },
    )
  }
  return { ...draft, tracks: [...draft.tracks], points: [...draft.points], crossings: [...draft.crossings], sections: [...sections.values()], signals }
}
