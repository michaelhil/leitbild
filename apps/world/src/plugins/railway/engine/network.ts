import type { Direction, Halt, Leg, Line, Points, Section, Signal, Track } from '../line/schema.ts'

/**
 * A line made ready for running trains: who meets whom, which section a place lies in, and every route from one main
 * signal to the next, worked out once from the line itself. Nothing is written by hand here, so a line that is wrong is
 * refused with the reason instead of running badly.
 */

/** m a train may slip past the signal its route ends at without meeting anything (the safety stretch). */
export const SAFETY_STRETCH = 250

/** m before the signal at its end in which a train stands in a station. */
export const STANDS_BEFORE = 20
export interface Place { readonly track: string; readonly at: number }
/** A stretch of one track, `from` < `to` in the track's own metres whichever way a train runs. */
export interface Stretch { readonly track: string; readonly from: number; readonly to: number }

/** What lies past a track's end: nothing, or points and the leg this track is of them, or the track it runs straight on into. */
export type Join = { readonly points: Points; readonly as: 'stem' | Leg } | { readonly on: string }

export interface Route {
  /** `<signal>><signal>`: there is one way at most between two signals next to each other. */
  readonly id: string
  readonly from: Signal
  readonly to: Signal
  readonly direction: Direction
  /** In the order a train meets them. */
  readonly stretches: ReadonlyArray<Stretch>
  /** In the order a train meets them; the section the first signal stands in is the first only where the signal stands at its beginning. */
  readonly sections: ReadonlyArray<string>
  /** The section its first signal stands in, where its train waits. */
  readonly own: string
  /** Sections of the same rails where they lie in the line a second time: held as long as the route is. */
  readonly also: ReadonlyArray<string>
  readonly points: Readonly<Record<string, Leg>>
  readonly lengthM: number
  /** It leaves the straight way somewhere: its signal then says reduced speed. */
  readonly diverging: boolean
  /** Held as well until the train has had time to stop: what lies within the safety stretch after its last signal. */
  readonly safety: { readonly sections: ReadonlyArray<string>; readonly points: Readonly<Record<string, Leg>> }
}

export interface Network {
  readonly line: Line
  readonly track: (id: string) => Track
  readonly signal: (id: string) => Signal
  readonly section: (id: string) => Section
  readonly points: (id: string) => Points
  readonly route: (id: string) => Route
  readonly routes: ReadonlyArray<Route>
  /** Whether a place lies in a section; at a boundary, the section the train is entering. */
  readonly sectionAt: (place: Place, direction: Direction) => string
  /** The same rails where they lie in the line a second time, on the way back from where trains change ends. */
  readonly same: (stretches: ReadonlyArray<Stretch>) => ReadonlyArray<Stretch>
  /** Sections any part of these stretches touches, on the same rails a second time too. */
  readonly sectionsOf: (stretches: ReadonlyArray<Stretch>) => ReadonlySet<string>
  /** Sections each set of points lies in. */
  readonly sectionsOfPoints: (id: string) => ReadonlyArray<string>
  readonly joinAt: (track: string, direction: Direction) => Join | undefined
  /** Where trains change ends at the end of this track: the track they go on over. */
  readonly turnAt: (track: string) => Track | undefined
  /** Where the head of a train that stands on such a track is once the other end is its head: m along the track it goes on over. None where not all of it stands between that track's two signals. */
  readonly turned: (place: Place, lengthM: number) => Place | undefined
  /** The same level crossing where it lies in the line a second time. */
  readonly sameCrossing: (id: string) => ReadonlyArray<string>
  /** m from a signal back to its distant signal; undefined where it has none of its own beside the track. */
  readonly warnsAt: (signal: string) => number | undefined
  /** m, the farthest any distant signal of the line stands from its signal. */
  readonly farthestWarning: number
  /** Kilometre of the line at a place. */
  readonly km: (place: Place) => number
  /** Main signals on a track for one direction, in the order a train meets them. */
  readonly signalsOn: (track: string, direction: Direction) => ReadonlyArray<Signal>
  /** Where a train can stop, by its id: a station or a halt. */
  readonly stop: (id: string) => { readonly id: string; readonly label: string; readonly km: number }
  readonly stops: ReadonlyArray<{ readonly id: string; readonly label: string; readonly km: number }>
  readonly halts: ReadonlyArray<Halt>
  /** The tracks trains stop on there. */
  readonly tracksAt: (stop: string) => ReadonlyArray<Track>
  /** m along a track where the head of a train of this length stands when it stops there: its middle at the platform's middle, or, at a station without one, before the signal. None on a track that does not belong to the stop. */
  readonly standsAt: (stop: string, track: string, direction: Direction, lengthM: number) => number | undefined
  readonly speedAt: (place: Place, direction: Direction) => number
}

const EPS = 1e-6

export const createNetwork = (line: Line): Network => {
  const wrong = (reason: string): never => { throw new Error(`railway line ${line.id}: ${reason}`) }
  const index = <T extends { readonly id: string }>(what: string, items: ReadonlyArray<T>): ((id: string) => T) => {
    const map = new Map<string, T>()
    for (const item of items) { if (map.has(item.id)) wrong(`two ${what} are called ${item.id}`); map.set(item.id, item) }
    return id => map.get(id) ?? wrong(`there is no ${what} ${id}`)
  }
  const track = index('track', line.tracks), points = index('points', line.points), section = index('section', line.sections)
  const signal = index('signal', line.signals), station = index('station', line.stations)
  index('crossing', line.crossings)
  const halts = line.halts ?? [], stops = [...line.stations, ...halts], stop = index('station or halt', stops)
  for (const { id: name, track: on, platform: [from, to] } of halts) if (from >= to || to > track(on).lengthM) wrong(`the platform of ${name} does not lie on track ${on}`)
  const tracksAt = (id: string): ReadonlyArray<Track> => { const halt = halts.find(h => h.id === id); return halt === undefined ? line.tracks.filter(t => t.station === id) : [track(halt.track)] }

  const joins = new Map<string, Join>()
  const join = (id: string, end: Direction, value: Join): void => {
    track(id)
    if (joins.has(`${id} ${end}`)) wrong(`the ${end === 'down' ? 'far' : 'near'} end of track ${id} is joined twice`)
    joins.set(`${id} ${end}`, value)
  }
  for (const p of line.points) {
    station(p.station)
    const back: Direction = p.opens === 'down' ? 'up' : 'down'
    join(p.stem, p.opens, { points: p, as: 'stem' })
    join(p.main, back, { points: p, as: 'main' })
    join(p.side, back, { points: p, as: 'side' })
  }
  for (const { from, to } of line.joints ?? []) { join(from, 'down', { on: track(to).id }); join(to, 'up', { on: from }) }
  const joinAt = (id: string, direction: Direction): Join | undefined => joins.get(`${id} ${direction}`)
  const turns = new Map<string, Track>()
  for (const { from, to } of line.turns ?? []) {
    if (joinAt(from, 'down') !== undefined || joinAt(to, 'up') !== undefined || track(from).station === undefined || track(to).station === undefined) wrong(`trains cannot change ends from ${from} to ${to}: both are tracks of a station, and no way leads on past the end of either`)
    turns.set(from, track(to))
  }
  for (const s of line.same ?? []) {
    if (s.to <= s.from || s.to > track(s.track).lengthM + 0.02 || Math.max(s.begins, s.ends) > track(s.other).lengthM + 0.02) wrong(`the rails that ${s.track} and ${s.other} share do not lie on them`)
  }
  const twins = (line.same ?? []).flatMap(s => {
    const back = s.ends < s.begins, lo = Math.min(s.begins, s.ends), hi = Math.max(s.begins, s.ends)
    return [s, { track: s.other, from: lo, to: hi, other: s.track, begins: back ? s.to : s.from, ends: back ? s.from : s.to }]
  })
  const same = (stretches: ReadonlyArray<Stretch>): ReadonlyArray<Stretch> => twins.length === 0 ? [] : stretches.flatMap(({ track: id, from, to }) => twins.flatMap(t => {
    if (t.track !== id || from >= t.to - EPS || to <= t.from + EPS) return []
    const at = (m: number): number => t.begins + (Math.max(t.from, Math.min(t.to, m)) - t.from) / (t.to - t.from) * (t.ends - t.begins), a = at(from), b = at(to)
    return [{ track: t.other, from: Math.min(a, b), to: Math.max(a, b) }]
  }))

  // Every metre of every track lies in exactly one section: a train is always seen, and never by two.
  const cuts = new Map<string, { from: number; to: number; section: string }[]>()
  for (const s of line.sections) for (const part of s.parts) {
    if (part.to <= part.from) wrong(`section ${s.id} has an empty part on ${part.track}`)
    if (!cuts.has(track(part.track).id)) cuts.set(part.track, [])
    cuts.get(part.track)!.push({ from: part.from, to: part.to, section: s.id })
  }
  for (const t of line.tracks) {
    const parts = (cuts.get(t.id) ?? wrong(`track ${t.id} lies in no section`)).sort((a, b) => a.from - b.from)
    let at = 0
    for (const part of parts) { if (Math.abs(part.from - at) > EPS) wrong(`the sections of track ${t.id} do not meet at ${at.toFixed(1)} m`); at = part.to }
    if (Math.abs(at - t.lengthM) > EPS) wrong(`the sections of track ${t.id} end at ${at.toFixed(1)} m of ${t.lengthM.toFixed(1)}`)
    if (t.shape[0]![2] !== 0 || Math.abs(t.shape.at(-1)![2] - t.lengthM) > 0.05) wrong(`the shape of track ${t.id} is not as long as the track`)
    if (t.speeds[0]![0] !== 0) wrong(`the speed of track ${t.id} is not known from its beginning`)
    for (let k = 1; k < t.shape.length; k++) if (t.shape[k]![2] <= t.shape[k - 1]![2]) wrong(`the shape of track ${t.id} runs backwards at point ${k}`)
  }

  const sectionAt = ({ track: id, at }: Place, direction: Direction): string => {
    const parts = cuts.get(track(id).id)!
    for (const part of parts) if (direction === 'down' ? at < part.to - EPS : at <= part.to + EPS) return part.section
    return parts.at(-1)!.section
  }
  const sectionsOf = (stretches: ReadonlyArray<Stretch>): ReadonlySet<string> => {
    const found = new Set<string>()
    for (const s of [...stretches, ...same(stretches)]) for (const part of cuts.get(s.track)!) if (s.from < part.to - EPS && s.to > part.from + EPS) found.add(part.section)
    return found
  }
  const pointsSections = new Map(line.points.map(p => {
    const back: Direction = p.opens === 'down' ? 'up' : 'down'
    const end = (id: string, towards: Direction): string => sectionAt({ track: id, at: towards === 'down' ? track(id).lengthM : 0 }, towards === 'down' ? 'up' : 'down')
    return [p.id, [...new Set([end(p.stem, p.opens), end(p.main, back), end(p.side, back)])]] as const
  }))

  const signals = new Map<string, Signal[]>()
  for (const s of line.signals) {
    station(s.station)
    if (s.at > track(s.track).lengthM) wrong(`signal ${s.id} stands past the end of track ${s.track}`)
    const key = `${s.track} ${s.direction}`
    if (!signals.has(key)) signals.set(key, [])
    signals.get(key)!.push(s)
  }
  for (const [key, list] of signals) list.sort((a, b) => key.endsWith('down') ? a.at - b.at : b.at - a.at)
  const warns = new Map(line.signals.flatMap(s => s.distant === undefined || 'mast' in s.distant ? [] : [[s.id, Math.round(Math.abs(s.at - s.distant.at) * 1_000) / 1_000] as const]))
  const signalsOn = (id: string, direction: Direction): ReadonlyArray<Signal> => signals.get(`${id} ${direction}`) ?? []
  const standsAt = (at: string, id: string, direction: Direction, lengthM: number): number | undefined => {
    const sign = direction === 'down' ? 1 : -1, along = ([from, to]: readonly [number, number]): number => (from + to) / 2 + sign * Math.min(lengthM, to - from) / 2, halt = halts.find(h => h.id === at)
    if (halt !== undefined) return halt.track === id ? along(halt.platform) : undefined
    const { station, number, platform } = track(id), signal = signalsOn(id, direction).at(-1)
    if (station !== at || number === undefined || signal === undefined) return undefined
    const last = signal.at - sign * STANDS_BEFORE
    if (platform === undefined) return last
    const head = along(platform)
    return sign > 0 ? Math.min(head, last) : Math.max(head, last)
  }

  const turned = ({ track: id, at }: Place, lengthM: number): Place | undefined => {
    const on = turns.get(id), t = track(id)
    if (on === undefined || at < lengthM - EPS) return undefined
    const head = t.lengthM - (at - lengthM), signal = signalsOn(on.id, 'down').at(-1)
    return signal === undefined || head > signal.at - 1 ? undefined : { track: on.id, at: head }
  }
  const crossed = (id: string): ReadonlyArray<string> => { const c = line.crossings.find(o => o.id === id)!, there = same([{ track: c.track, from: c.at - 1, to: c.at + 1 }]); return line.crossings.filter(o => o !== c && there.some(s => s.track === o.track && o.at >= s.from - 1 && o.at <= s.to + 1)).map(o => o.id) }
  const crossings = new Map(line.crossings.map(c => [c.id, crossed(c.id)]))

  interface Way { stretches: Stretch[]; points: Record<string, Leg>; diverging: boolean; lengthM: number; at: Place }
  /** Every way on from a place in a direction, until `stop` says so on a track or the line ends. */
  const ways = (from: Place, direction: Direction, stop: (id: string, from: number, lengthM: number) => number | undefined): Way[] => {
    const out: Way[] = []
    const go = (at: Place, way: Way): void => {
      if (way.stretches.some(s => s.track === at.track)) wrong(`a way on from ${from.track} at ${from.at} m comes back to track ${at.track} and never ends`)
      const t = track(at.track), end = direction === 'down' ? t.lengthM : 0
      const until = stop(at.track, at.at, way.lengthM), last = until ?? end
      const stretch = { track: t.id, from: Math.min(at.at, last), to: Math.max(at.at, last) }
      const next: Way = { ...way, stretches: stretch.to > stretch.from ? [...way.stretches, stretch] : way.stretches, lengthM: way.lengthM + Math.abs(last - at.at), at: { track: t.id, at: last } }
      const met = joinAt(t.id, direction)
      if (until !== undefined || met === undefined) { out.push(next); return }
      const start = (id: string): Place => ({ track: id, at: direction === 'down' ? 0 : track(id).lengthM })
      if ('on' in met) { go(start(met.on), next); return }
      const on = (id: string, leg: Leg): void => go(start(id), { ...next, points: { ...next.points, [met.points.id]: leg }, diverging: next.diverging || leg === 'side' })
      if (met.as === 'stem') { on(met.points.main, 'main'); on(met.points.side, 'side') } else on(met.points.stem, met.as)
    }
    go(from, { stretches: [], points: {}, diverging: false, lengthM: 0, at: from })
    return out
  }
  /** Ends a way after so many metres. */
  const after = (metres: number, direction: Direction) => (id: string, at: number, lengthM: number): number | undefined => {
    const left = metres - lengthM, there = direction === 'down' ? at + left : at - left
    return there >= 0 && there <= track(id).lengthM ? there : undefined
  }
  const ordered = (stretches: ReadonlyArray<Stretch>, direction: Direction): string[] => {
    const found: string[] = []
    for (const s of stretches) {
      const here = cuts.get(s.track)!.filter(part => s.from < part.to - EPS && s.to > part.from + EPS)
      for (const part of direction === 'down' ? here : [...here].reverse()) if (found.at(-1) !== part.section) found.push(part.section)
    }
    return found
  }

  const routes: Route[] = []
  for (const from of line.signals) {
    if (from.kind === 'end') continue
    const { direction } = from
    const nextSignal = (id: string, at: number): Signal | undefined => signalsOn(id, direction).find(s => s.id !== from.id && (direction === 'down' ? s.at > at - EPS : s.at < at + EPS))
    const found = ways({ track: from.track, at: from.at }, direction, (id, at) => nextSignal(id, at)?.at)
    for (const way of found) {
      const to = signalsOn(way.at.track, direction).find(s => s.id !== from.id && Math.abs(s.at - way.at.at) < EPS) ?? wrong(`the way on from signal ${from.id} runs out on track ${way.at.track} with no signal at its end`)
      const own = sectionAt({ track: from.track, at: from.at }, direction === 'down' ? 'up' : 'down')
      // The train itself stands in the section its signal is in.
      const sections = ordered(way.stretches, direction).filter(id => id !== own)
      if (sections.length === 0) wrong(`signals ${from.id} and ${to.id} stand in one section`)
      const safety = ((): Route['safety'] => {
        // An entry signal stands further than the safety stretch from its points, which is checked below; past the end there is nothing.
        if (to.kind !== 'exit') return { sections: [], points: {} }
        const on = ways({ track: to.track, at: to.at }, direction, after(SAFETY_STRETCH, direction))
        // Facing points past an exit signal are left as they lie on the straight way.
        const one = on.find(w => !w.diverging) ?? on[0]!
        const inside = sectionAt({ track: to.track, at: to.at }, direction)
        return { sections: ordered(one.stretches, direction).filter(id => id !== inside), points: one.points }
      })()
      routes.push({
        id: `${from.id}>${to.id}`, from, to, direction, stretches: way.stretches, sections, own, also: [...sectionsOf(same(way.stretches))].filter(id => id !== own && !sections.includes(id)), points: way.points, lengthM: way.lengthM, diverging: way.diverging, safety,
      })
    }
    if (from.kind === 'entry') {
      const [first] = ways({ track: from.track, at: from.at }, direction, after(SAFETY_STRETCH, direction))
      let far = 0
      for (const s of first!.stretches) {
        const at = cuts.get(s.track)!.find(part => section(part.section).kind === 'points' && part.to > s.from + EPS && part.from < s.to - EPS)
        if (at !== undefined) { far += direction === 'down' ? Math.max(0, at.from - s.from) : Math.max(0, s.to - at.to); break }
        far += s.to - s.from
      }
      if (far < SAFETY_STRETCH - EPS) wrong(`entry signal ${from.id} stands ${far.toFixed(0)} m from its points; the safety stretch needs ${SAFETY_STRETCH}`)
    }
  }
  const seen = new Set<string>()
  for (const r of routes) { if (seen.has(r.id)) wrong(`two ways lead from ${r.from.id} to ${r.to.id}`); seen.add(r.id) }
  const route = index('route', routes)

  return {
    line, track, signal, section, points, route, routes, sectionAt, same, sectionsOf, joinAt, turnAt: id => turns.get(id), turned, sameCrossing: id => crossings.get(id) ?? [], warnsAt: id => warns.get(id), farthestWarning: Math.max(0, ...warns.values()), signalsOn, stop, stops, halts, tracksAt, standsAt,
    sectionsOfPoints: id => pointsSections.get(id) ?? wrong(`there are no points ${id}`),
    km: ({ track: id, at }) => track(id).km + at / 1_000,
    speedAt: ({ track: id, at }, direction) => {
      const { speeds } = track(id)
      let speed = speeds[0]![1]
      for (const [from, kmh] of speeds) if (direction === 'down' ? from <= at + EPS : from < at - EPS) speed = kmh
      return speed
    },
  }
}
