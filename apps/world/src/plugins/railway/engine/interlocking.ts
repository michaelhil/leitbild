import type { Leg } from '../line/schema.ts'
import type { Country } from './country.ts'
import type { Network, Route } from './network.ts'

/**
 * What keeps trains apart. Everything that takes track is one kind of record, a stretch held by somebody: a route, the
 * safety stretch behind it, or a dispatcher who has closed it. A section has one holder at most, and only its holder lets
 * go. A signal clears only while everything its route needs is so, looked at anew each step.
 */
export type HeldBy = 'route' | 'safety' | 'closed'
export interface Hold {
  readonly by: HeldBy
  /** The route it is held for; for a closed section, the section itself. */
  readonly of: string
  readonly who: string
  readonly since: number
  readonly why?: string
}
export interface PointsState { lies: Leg | null; going: Leg | null; doneAt: number }
export interface CrossingState { state: 'open' | 'closing' | 'closed' | 'opening'; doneAt: number }
export interface SetRoute {
  readonly id: string
  readonly who: string
  /** `setting`: points move. `set`: locked. `passed`: its train has gone in. `leaving`: taken back, still locked for a while. */
  state: 'setting' | 'set' | 'passed' | 'leaving'
  until?: number
  train?: string
  /** How many of its sections are given back, and how far its train has come. */
  released: number
  reached: number
  safety: boolean
  safetyUntil?: number
}
export interface InterlockingState {
  holds: Record<string, Hold>
  points: Record<string, PointsState>
  crossings: Record<string, CrossingState>
  routes: Record<string, SetRoute>
}

export type Aspect = 'stop' | 'reduced' | 'proceed'
export type DistantAspect = 'dark' | 'expect-stop' | 'expect-reduced' | 'expect-proceed'
/** Which trains stand on or run over each section. */
export type Occupied = ReadonlyMap<string, ReadonlySet<string>>

export interface Refusal { readonly code: string; readonly reason: string }
const no = (code: string, reason: string): Refusal => ({ code, reason })

export interface Interlocking {
  readonly state: InterlockingState
  readonly ask: (routeId: string, who: string, t: number, seen: Seen) => Refusal | undefined
  readonly takeBack: (routeId: string, t: number, seen: Seen) => Refusal | undefined
  readonly close: (section: string, who: string, why: string, t: number) => Refusal | undefined
  readonly reopen: (section: string) => Refusal | undefined
  readonly aspect: (signal: string, occupied: Occupied) => Aspect
  readonly distant: (signal: string, occupied: Occupied) => DistantAspect
  /** The route a signal is set for, unless its train has gone in. */
  readonly routeFrom: (signal: string) => SetRoute | undefined
  /** A train's first axle goes past a main signal; whether it was allowed to. */
  readonly pass: (signal: string, train: string, occupied: Occupied) => boolean
  /** The crossings so near after a route's first signal that the signal waits for them. */
  readonly guards: (route: string) => ReadonlyArray<string>
  /** One step on; the signals whose route has run out in front of a train that never took it. `rolling`: the trains that move now. */
  readonly step: (t: number, occupied: Occupied, wanted: ReadonlySet<string>, rolling: ReadonlySet<string>) => ReadonlyArray<string>
}

/** What of the trains the interlocking asks about when somebody asks for something. */
export interface Seen {
  readonly occupied: Occupied
  /** Whether a train is so near this signal that its driver may have seen it clear. */
  readonly approaching: (signal: string) => boolean
  /** The train that is past this signal without having been allowed to, if any, and whether it still runs. */
  readonly slippedPast: (signal: string) => { readonly train: string; readonly runs: boolean } | undefined
}

export const beginInterlocking = (net: Network): InterlockingState => ({
  holds: {}, routes: {},
  points: Object.fromEntries(net.line.points.map(p => [p.id, { lies: 'main', going: null, doneAt: 0 }])),
  crossings: Object.fromEntries(net.line.crossings.map(c => [c.id, { state: 'open', doneAt: 0 }])),
})

export const createInterlocking = (net: Network, country: Country, state: InterlockingState, called: (train: string) => string = id => id): Interlocking => {
  const name = (section: string): string => net.section(section).label
  const trains = (occupied: Occupied, section: string): ReadonlySet<string> => occupied.get(section) ?? new Set()
  const heldText = (section: string, hold: Hold): string => {
    if (hold.by === 'closed') return `${name(section)} is closed by ${hold.who}${hold.why ? `: ${hold.why}` : ''}`
    const route = net.route(hold.of), way = `the route from ${route.from.label} to ${route.to.label}`
    return hold.by === 'route' ? `${name(section)} is held for ${way}` : `${name(section)} is the safety stretch of ${way}, until its train has had time to stop`
  }
  const guarded = new Map(net.routes.map(route => {
    const near: string[] = []; let far = 0
    for (const s of route.stretches) {
      for (const c of net.line.crossings) if (c.track === s.track && c.at >= s.from && c.at <= s.to && far + (route.direction === 'down' ? c.at - s.from : s.to - c.at) <= country.distantM) near.push(c.id)
      far += s.to - s.from
    }
    return [route.id, near] as const
  }))
  const give = (sections: ReadonlyArray<string>, by: HeldBy, of: string): void => {
    for (const s of sections) { const hold = state.holds[s]; if (hold?.by === by && hold.of === of) delete state.holds[s] }
  }
  const hold = (sections: ReadonlyArray<string>, by: HeldBy, of: string, who: string, t: number): void => { for (const s of sections) state.holds[s] = { by, of, who, since: t } }
  const throwPoints = (wanted: Readonly<Record<string, Leg>>, t: number): void => {
    for (const [id, leg] of Object.entries(wanted)) {
      const now = state.points[id]!
      if (now.lies !== leg && now.going !== leg) state.points[id] = { lies: null, going: leg, doneAt: t + country.pointsS * 1_000 }
    }
  }
  const lie = (wanted: Readonly<Record<string, Leg>>): boolean => Object.entries(wanted).every(([id, leg]) => state.points[id]!.lies === leg)
  const routeFrom = (signal: string): SetRoute | undefined => Object.values(state.routes).find(r => r.state !== 'passed' && net.route(r.id).from.id === signal)

  /** Another train than the one that waits at its signal stands on its rails where they lie in the line a second time. */
  const metThere = (route: Route, section: string, occupied: Occupied): string | undefined => [...trains(occupied, section)].find(train => !trains(occupied, route.own).has(train))
  /** Why these sections and points cannot be had for a route, or nothing. `mine` are holds the route may take over. */
  const hindered = (sections: ReadonlyArray<string>, points: Readonly<Record<string, Leg>>, occupied: Occupied, mine: (section: string, hold: Hold) => boolean, but?: string): Refusal | undefined => {
    for (const s of sections) {
      const held = state.holds[s]
      if (held !== undefined && !mine(s, held)) return no(held.by === 'closed' ? 'closed' : held.by === 'route' ? 'held' : 'safety', heldText(s, held))
      const there = [...trains(occupied, s)].find(train => train !== but)
      if (there !== undefined) return no('occupied', `${name(s)} is taken by train ${called(there)}`)
    }
    for (const [id, leg] of Object.entries(points)) {
      const now = state.points[id]!, label = net.points(id).label
      if (now.lies === leg || now.going === leg) continue
      if (now.going !== null) return no('moving', `${label} are moving; ask again in a few seconds`)
      for (const s of net.sectionsOfPoints(id)) {
        if (net.section(s).kind !== 'points') continue
        const there = [...trains(occupied, s)][0]
        if (there !== undefined) return no('occupied', `${label} cannot move under train ${called(there)}`)
        const held = state.holds[s]
        // Held for a train that may still run on to them: they stay as they lie.
        if (held !== undefined && (!sections.includes(s) || held.by === 'safety')) return no('locked', `${label} are locked: ${heldText(s, held)}`)
      }
    }
    return undefined
  }

  const ask: Interlocking['ask'] = (routeId, who, t, seen) => {
    const route = net.routes.find(r => r.id === routeId)
    if (route === undefined) return no('no_route', 'There is no route between these two signals')
    const other = routeFrom(route.from.id)
    if (other !== undefined) return other.state === 'leaving'
      ? no('leaving', `A route from ${route.from.label} is being taken back; it stays locked until its time is out`)
      : no('already', other.id === routeId ? 'This route is set already' : `${route.from.label} is set towards ${net.route(other.id).to.label}; take that back first`)
    if (state.routes[routeId] !== undefined) return no('held', `The train before has not left the route from ${route.from.label} to ${route.to.label}`)
    // While it still runs nobody knows where it will stand: points must not begin to move in front of it.
    const past = seen.slippedPast(route.from.id), slipped = past?.train
    if (past?.runs === true) return no('runs_past', `Train ${called(past.train)} has passed ${route.from.label} at stop and is still running; ask again when it stands`)
    const before = (s: string, held: Hold): boolean => held.by === 'safety' && net.route(held.of).to.id === route.from.id && s !== undefined
    const refused = hindered(route.sections, route.points, seen.occupied, before, slipped)
    if (refused !== undefined) return refused
    for (const s of route.also) {
      const held = state.holds[s], there = metThere(route, s, seen.occupied)
      // What its own train came in by is still held for it, and is its own.
      if (held !== undefined && !(held.by !== 'closed' && [...trains(seen.occupied, route.own)].includes(state.routes[held.of]?.train ?? ''))) return no(held.by === 'closed' ? 'closed' : 'held', heldText(s, held))
      if (there !== undefined) return no('occupied', `${name(s)} is taken by train ${called(there)}`)
    }
    // Where the way on after its last signal is set already, the train runs through and needs no safety stretch.
    const on = routeFrom(route.to.id), onwards = on !== undefined && on.state !== 'leaving'
    if (!onwards) {
      const hindrance = hindered(route.safety.sections, route.safety.points, seen.occupied, () => false)
      if (hindrance !== undefined) return no(hindrance.code, `The safety stretch after ${route.to.label} is not free: ${hindrance.reason}`)
    }
    for (const r of Object.values(state.routes)) if (r.safety && net.route(r.id).to.id === route.from.id) { r.safety = false; give(net.route(r.id).safety.sections, 'safety', r.id) }
    hold(route.sections, 'route', routeId, who, t); hold(route.also.filter(s => state.holds[s] === undefined), 'route', routeId, who, t)
    if (!onwards) hold(route.safety.sections, 'safety', routeId, who, t)
    throwPoints({ ...route.points, ...(onwards ? {} : route.safety.points) }, t)
    state.routes[routeId] = { id: routeId, who, state: 'setting', released: 0, reached: -1, safety: !onwards && route.safety.sections.length > 0, ...(slipped === undefined ? {} : { train: slipped }) }
    return undefined
  }

  const drop = (route: Route, t: number): void => {
    const set = state.routes[route.id]!
    give([...route.sections, ...route.also], 'route', route.id); give(route.safety.sections, 'safety', route.id)
    delete state.routes[route.id]
    // A train on its way to this route's signal was to run through; now it needs room to stop past it.
    for (const r of Object.values(state.routes)) {
      const its = net.route(r.id)
      if (its.to.id !== route.from.id || r.safety || its.safety.sections.length === 0 || (r.safetyUntil !== undefined && r.safetyUntil <= t)) continue
      if (its.safety.sections.every(s => state.holds[s] === undefined)) { hold(its.safety.sections, 'safety', r.id, set.who, t); r.safety = true }
    }
  }

  const aspect: Interlocking['aspect'] = (signal, occupied) => {
    const set = routeFrom(signal)
    if (set?.state !== 'set') return 'stop'
    const route = net.route(set.id)
    if (!lie(route.points) || route.sections.some(s => trains(occupied, s).size > 0) || route.also.some(s => metThere(route, s, occupied) !== undefined) || guarded.get(route.id)!.some(c => state.crossings[c]!.state !== 'closed')) return 'stop'
    return route.diverging ? 'reduced' : 'proceed'
  }

  return {
    state, ask, aspect, routeFrom, guards: route => guarded.get(route) ?? [],
    takeBack: (routeId, t, seen) => {
      const set = state.routes[routeId]
      if (set === undefined) return no('not_set', 'This route is not set')
      const route = net.route(routeId)
      if (set.state === 'passed') return no('passed', `Train ${called(set.train!)} has passed ${route.from.label}; the route is given back behind it`)
      if (set.state === 'leaving') return no('leaving', 'This route is being taken back already')
      if (set.state === 'setting' && set.train === undefined || !seen.approaching(route.from.id)) { drop(route, t); return undefined }
      set.state = 'leaving'; set.until = t + country.cancelS * 1_000
      return undefined
    },
    close: (section, who, why, t) => {
      const held = state.holds[net.section(section).id]
      if (held !== undefined) return no(held.by === 'closed' ? 'closed' : 'held', heldText(section, held))
      state.holds[section] = { by: 'closed', of: section, who, since: t, ...(why === '' ? {} : { why }) }
      return undefined
    },
    reopen: section => {
      if (state.holds[section]?.by !== 'closed') return no('not_closed', `${name(section)} is not closed`)
      delete state.holds[section]
      return undefined
    },
    distant: (signal, occupied) => {
      const main = net.signal(signal)
      if (main.distant !== undefined && 'mast' in main.distant && aspect(main.distant.mast, occupied) === 'stop') return 'dark'
      return ({ stop: 'expect-stop', reduced: 'expect-reduced', proceed: 'expect-proceed' } as const)[aspect(signal, occupied)]
    },
    pass: (signal, train, occupied) => {
      const allowed = aspect(signal, occupied) !== 'stop', set = routeFrom(signal)
      if (set !== undefined) {
        // Whatever the signal showed, what lay locked in front of the train stays locked for it.
        set.state = 'passed'; set.train = train; delete set.until
      }
      return allowed
    },
    step: (t, occupied, wanted, rolling) => {
      const ranOut: string[] = []
      for (const p of Object.values(state.points)) if (p.going !== null && t >= p.doneAt) { p.lies = p.going; p.going = null }
      for (const [id, c] of Object.entries(state.crossings)) {
        if (wanted.has(id)) {
          if (c.state === 'open' || c.state === 'opening') { c.state = 'closing'; c.doneAt = t + country.crossingClosesS * 1_000 }
          else if (c.state === 'closing' && t >= c.doneAt) c.state = 'closed'
        } else if (c.state === 'closed' || c.state === 'closing') { c.state = 'opening'; c.doneAt = t + country.crossingOpensS * 1_000 }
        else if (c.state === 'opening' && t >= c.doneAt) c.state = 'open'
      }
      for (const set of Object.values(state.routes)) {
        const route = net.route(set.id)
        if (set.state === 'setting' && lie(route.points) && (!set.safety || lie(route.safety.points))) set.state = set.train === undefined ? 'set' : 'passed'
        if (set.state === 'leaving' && t >= set.until!) { drop(route, t); ranOut.push(route.from.id); continue }
        if (set.state !== 'passed') continue
        route.sections.forEach((s, k) => { if (trains(occupied, s).has(set.train!)) set.reached = Math.max(set.reached, k) })
        const last = route.sections.length - 1
        while (set.released < Math.min(set.reached, last) && trains(occupied, route.sections[set.released]!).size === 0) { give([route.sections[set.released]!], 'route', route.id); set.released++ }
        if (set.reached < last) continue
        const berth = net.section(route.sections[last]!).parts.reduce((sum, part) => sum + part.to - part.from, 0)
        set.safetyUntil ??= t + country.safetyS(berth) * 1_000
        // The time is what a train usually needs; one that still rolls has not had it.
        if (rolling.has(set.train!)) set.safetyUntil = Math.max(set.safetyUntil, t + 1)
        if (set.safety && t >= set.safetyUntil) { set.safety = false; give(route.safety.sections, 'safety', route.id) }
        if (set.released === last && !set.safety && (t >= set.safetyUntil || route.safety.sections.length === 0 || !trains(occupied, route.sections[last]!).has(set.train!))) {
          give([route.sections[last]!, ...route.also], 'route', route.id); delete state.routes[route.id]
        }
      }
      return ranOut
    },
  }
}
