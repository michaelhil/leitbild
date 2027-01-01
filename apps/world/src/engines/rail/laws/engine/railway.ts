import type { Direction, Leg, Signal } from '../line/schema.ts'
import type { Country, TrainKind } from './country.ts'
import { beginInterlocking, createInterlocking, type Aspect, type DistantAspect, type Interlocking, type InterlockingState, type Occupied, type Refusal, type Seen } from './interlocking.ts'
import type { Network, Place, Stretch } from './network.ts'
import { advance, body, demandOf, keeping, move, NOTCHES, stopsIn, type Motion } from './train.ts'

/**
 * The running railway: trains, signals and points stepped ten times a second. It is plain data and plain functions with no
 * clock of its own, so the same beginning, the same orders at the same moments give the same run, and a saved one goes on.
 */
export const STEP_MS = 100
const DT = STEP_MS / 1_000

/** What a train knows of the main signal ahead of it. Nobody tells a driver more than the lamps did. */
export interface Told { readonly signal: string; readonly aspect: Aspect }
/** The levers that go back by themselves. `go`: 1 full power, -1 full brake; `brake`: 1 full brake, which is stronger than `go`. */
export interface Levers { readonly go: number; readonly brake: number }
export interface Call { readonly station: string; readonly standsMs: number | null }
export interface TrainState {
  readonly id: string
  readonly kind: string
  readonly direction: Direction
  /** `coming`: not on the line yet. `gone`: it has left. */
  stands: 'coming' | 'here'
  /** ms of the run at which it comes, and where its head is then. */
  readonly comesAt: number
  readonly comes: Place
  motion: Motion
  driver: 'automatic' | 'hand'
  notch: number
  /** While somebody holds one of them, in place of the notch. */
  levers?: Levers
  /** m/s: since they were let go, and until the handle or a lever is moved, it keeps this speed; less, once it was braked by force. */
  keeps?: number
  /** The automatic driver stands until its train is ready and nobody has told it to wait. */
  readyAt: number
  held: boolean
  /** Stations its automatic driver still stops at, the next first, and how long it stands there; null: its run ends there. */
  calls?: Call[]
  /** ms at which it may leave the station it stands at. */
  leavesAt?: number
  told?: Told
  /** ms at which an automatic driver standing at a signal saw it clear. */
  goesAt?: number
  /** Slow until its tail is over the points: km/h, and the metres run from which and until which. */
  slow?: { readonly kmh: number; readonly from: number; readonly until: number }
  stop: {
    /** The signal it watches, as the last lamps told the machine. */
    watches?: { readonly signal: string; readonly kmh: number }
    /** Passed this signal at stop. */
    past?: string
    /** `slows`: over the speed allowed, it takes the train down to it and lets go by itself. `brakes`: to a stand, until the driver lets go. */
    state: 'quiet' | 'warns' | 'slows' | 'brakes'
  }
  awake: { lastAt: number; state: 'quiet' | 'warns' | 'brakes' }
  /** Its driver walks to the cab at the other end, and is there at this ms of the run. */
  turnsUntil?: number
  /** It cannot go on: what it ran into. */
  stuck?: string
}
export interface Incident { readonly n: number; readonly t: number; readonly what: IncidentKind; readonly text: string; readonly train?: string; readonly place?: string }
export type IncidentKind = 'passed-stop' | 'signal-taken-back' | 'train-stop-braked' | 'not-awake' | 'points-run-through' | 'collision' | 'crossing-open' | 'end-of-line'

export interface RailwayState {
  /** ms since the run began. */
  t: number
  trains: Record<string, TrainState>
  interlocking: InterlockingState
  incidents: Incident[]
  incidentCount: number
  /** Level crossings that must be shut, looked at once a second. */
  wanted: string[]
}

export interface TrainPlan {
  readonly id: string; readonly kind: string; readonly direction: Direction
  readonly comesAt: number; readonly comes: Place
  readonly driver: 'automatic' | 'hand'
  readonly readyAt?: number; readonly held?: boolean
  readonly calls?: ReadonlyArray<Call>
  /** It runs already when the run begins, at so many km/h at most. */
  readonly moves?: number
}
/** Where the way ahead leads as it lies now: signals, crossings and places, with metres from the head. */
export interface Ahead {
  readonly metres: number
  readonly signals: ReadonlyArray<{ readonly signal: Signal; readonly metres: number }>
  readonly stretches: ReadonlyArray<Stretch>
}

export interface Railway {
  readonly net: Network
  readonly state: RailwayState
  readonly interlocking: Interlocking
  readonly step: () => void
  readonly occupied: () => Occupied
  readonly aspect: (signal: string) => Aspect
  readonly distant: (signal: string) => DistantAspect
  readonly ask: (route: string, who: string) => Refusal | undefined
  readonly takeBack: (route: string) => Refusal | undefined
  readonly close: (section: string, who: string, why: string) => Refusal | undefined
  readonly reopen: (section: string) => Refusal | undefined
  readonly setNotch: (train: string, notch: number) => Refusal | undefined
  /** Moves the levers that go back by themselves; one that is left out stays. Let go, the train keeps the speed it has. `back`: they went back since nobody holds
   *  them any more, which is never refused; with `gone` whoever held them is gone: then no speed is kept, and a train that was braked goes on braking. */
  readonly drive: (train: string, levers: Partial<Levers>, back?: 'let go' | 'gone') => Refusal | undefined
  readonly pressAwake: (train: string) => void
  /** The driver goes to the cab at the other end. `canTurn`: why not, or nothing. */
  readonly turn: (train: string) => Refusal | undefined
  readonly canTurn: (train: string) => Refusal | undefined
  /** ms it takes a train's driver to change ends. */
  readonly turnsMs: (train: string) => number
  readonly releaseStop: (train: string) => Refusal | undefined
  readonly setDriver: (train: string, driver: 'automatic' | 'hand') => void
  readonly setHeld: (train: string, held: boolean) => void
  readonly setReadyAt: (train: string, at: number) => void
  /** km/h the train may run at now, for the whole of its length. */
  readonly limit: (train: string) => number
  readonly kind: (train: string) => TrainKind
  readonly body: (train: string) => ReadonlyArray<Stretch>
  /** The way ahead of a train along the points as they lie, to the first main signal at stop or so many metres. */
  readonly ahead: (train: string, metres: number) => Ahead
  /** A train whose time has come stands on the line at once, if its place is free. */
  readonly add: (plan: TrainPlan) => void
  /** Before the run begins: the way of the trains that run already is set by these orders and their crossings are shut, as if they had come from further off, and then they run as fast as they may. */
  readonly prepare: (orders: () => void) => void
  /** Trains that can never go on: every way ahead of each is taken by a train that cannot go on either. */
  readonly blocked: () => ReadonlyArray<string>
}

export const beginRailway = (net: Network): RailwayState => ({ t: 0, trains: {}, interlocking: beginInterlocking(net), incidents: [], incidentCount: 0, wanted: [] })

/** m/s: slower than this it does not keep a speed but stands. */
const STANDS = 0.3
/** m from its place at a platform within which a train has arrived, and so many past it a running train leaves the stop out. */
const THERE_M = 3, MISSED_M = 10
/** m past its place at which a train that stands on the open line still counts as standing at a halt. */
const STANDS_BY_M = 400

export const createRailway = (net: Network, country: Country, kinds: ReadonlyMap<string, TrainKind>, state: RailwayState, called: (train: string) => string = id => id): Railway => {
  const locks = createInterlocking(net, country, state.interlocking, called)
  const train = (id: string): TrainState => state.trains[id] ?? (() => { throw new Error(`there is no train ${id}`) })()
  const kind = (id: string): TrainKind => kinds.get(train(id).kind) ?? (() => { throw new Error(`there is no kind of train ${train(id).kind}`) })()
  const here = (): TrainState[] => Object.values(state.trains).filter(x => x.stands === 'here')
  const bodyOf = (x: TrainState): Stretch[] => body(net, x.motion, kind(x.id).lengthM)
  let occupied: Map<string, Set<string>> = new Map()
  /** Trains that run already when the run begins, and how fast at most, km/h. */
  const moving = new Map<string, number>()
  const look = (): void => {
    occupied = new Map()
    for (const x of here()) for (const s of net.sectionsOf(bodyOf(x))) { if (!occupied.has(s)) occupied.set(s, new Set()); occupied.get(s)!.add(x.id) }
  }
  look()
  const incident = (what: IncidentKind, text: string, more: { train?: string; place?: string } = {}): void => {
    state.incidents = [...state.incidents, { n: ++state.incidentCount, t: state.t, what, text, ...more }].slice(-200)
  }

  const farthest = Math.max(net.farthestWarning, country.distantM)
  const rises = (d: Direction): 1 | -1 => d === 'down' ? 1 : -1
  /** The track after this one for a train, as the points lie; undefined where there is no way on. */
  const onwards = (track: string, direction: Direction): { track?: string; wrong?: string } => {
    const met = net.joinAt(track, direction)
    if (met === undefined) return { wrong: 'end' }
    if ('on' in met) return { track: met.on }
    const lies = state.interlocking.points[met.points.id]!.lies
    if (met.as === 'stem') return lies === null ? { wrong: met.points.id } : { track: met.points[lies] }
    return lies === met.as ? { track: met.points.stem } : { track: met.points.stem, wrong: met.points.id }
  }
  const ahead = (x: TrainState, metres: number, past: 'all' | 'set' | 'first'): Ahead => {
    const signals: { signal: Signal; metres: number }[] = [], stretches: Stretch[] = []
    let at = x.motion.head, far = 0
    for (let guard = 0; guard < 80 && far < metres; guard++) {
      const t = net.track(at.track), sign = rises(x.direction)
      let end = x.direction === 'down' ? t.lengthM : 0, stopped = false
      for (const signal of net.signalsOn(t.id, x.direction)) {
        if ((signal.at - at.at) * sign <= 1e-6) continue
        const m = far + Math.abs(signal.at - at.at)
        if (m > metres) break
        signals.push({ signal, metres: m })
        const set = locks.routeFrom(signal.id)
        if (signal.kind === 'end' || past === 'set' && set === undefined || past === 'first') { end = signal.at; stopped = true; break }
      }
      const long = Math.min(metres - far, Math.abs(end - at.at)), last = at.at + sign * long
      if (long > 0) stretches.push({ track: t.id, from: Math.min(at.at, last), to: Math.max(at.at, last) })
      far += long
      if (stopped || far >= metres) break
      const next = onwards(t.id, x.direction)
      if (next.track === undefined || next.wrong !== undefined) break
      at = { track: next.track, at: x.direction === 'down' ? 0 : net.track(next.track).lengthM }
    }
    return { metres: far, signals, stretches }
  }
  /** m from a train's head to its next main signal, whichever way the points lie: signals stand before points, never after. */
  const nextSignal = (x: TrainState): { signal: Signal; metres: number } | undefined => ahead(x, 60_000, 'first').signals[0]

  const seen = (): Seen => ({
    occupied,
    approaching: id => here().some(x => {
      const next = nextSignal(x)
      return next?.signal.id === id && next.metres <= (net.warnsAt(id) ?? country.distantM) + country.sightM + stopsIn(x.motion.speed, 0.5, 2)
    }) || here().some(x => ahead(x, farthest * 2 + country.sightM, 'set').signals.some(s => s.signal.id === id)),
    slippedPast: id => { const x = here().find(x => x.stop.past === id); return x === undefined ? undefined : { train: x.id, runs: x.motion.speed > 0 } },
  })

  /** Which level crossings must be shut now: a train is on them or so near, on its set way, that they need their time. */
  const crossingsWanted = (): Set<string> => {
    const wanted = new Set<string>()
    for (const x of here()) {
      const on = bodyOf(x)
      for (const c of net.line.crossings) if (on.some(s => s.track === c.track && c.at >= s.from - 10 && c.at <= s.to + 10)) wanted.add(c.id)
      const fast = Math.max(40, ...x.motion.way.slice(0, 1).map(id => Math.max(...net.track(id).speeds.map(([, kmh]) => kmh)))) / 3.6
      const shuts = country.crossingClosesS + 11, sees = (signal: string): number => (net.warnsAt(signal) ?? country.distantM) + country.sightM + fast * shuts
      const way = ahead(x, farthest + country.sightM + fast * shuts + country.distantM + 200, 'set')
      // Shut for the signal the train has passed, they stay shut until it is over them.
      const guards = Object.values(state.interlocking.routes).flatMap(r => r.state === 'passed' && r.train === x.id ? locks.guards(r.id) : [])
      let far = 0
      for (const s of way.stretches) {
        for (const c of net.line.crossings) {
          if (c.track !== s.track || c.at < s.from || c.at > s.to) continue
          const m = far + (x.direction === 'down' ? c.at - s.from : s.to - c.at)
          // Near after a signal, the signal waits for it: then it must be shut before the driver sees the distant signal.
          const before = way.signals.filter(({ signal, metres }) => metres < m && m - metres <= country.distantM && locks.routeFrom(signal.id) !== undefined)
          if (m <= fast * shuts || guards.includes(c.id) || before.some(({ signal, metres }) => metres <= sees(signal.id))) wanted.add(c.id)
        }
        far += s.to - s.from
      }
    }
    // One road is shut at once, however often the line leads over it.
    for (const id of [...wanted]) for (const other of net.sameCrossing(id)) wanted.add(other)
    return wanted
  }

  const tell = (x: TrainState, signal: string, aspect: Aspect): void => { x.told = { signal, aspect } }
  /** What the train stop hears where the lamps tell of the signal ahead. */
  const hear = (x: TrainState, signal: string, aspect: DistantAspect): void => {
    if (aspect === 'expect-proceed' || aspect === 'dark') delete x.stop.watches
    else x.stop.watches = { signal, kmh: aspect === 'expect-stop' ? 0 : country.divergingKmh }
  }
  const passSignals = (x: TrainState, track: string, from: number, to: number): void => {
    const sign = rises(x.direction), within = (at: number): boolean => (at - from) * sign > 1e-9 && (to - at) * sign >= -1e-9
    for (const s of net.signalsOn(track, x.direction)) {
      if (!within(s.at)) continue
      const aspect = locks.aspect(s.id, occupied), set = locks.routeFrom(s.id), fell = set?.state === 'leaving', allowed = locks.pass(s.id, x.id, occupied)
      delete x.stop.watches; delete x.told; delete x.goesAt
      if (!allowed) {
        x.stop.past = s.id; x.stop.state = 'brakes'
        if (fell) incident('signal-taken-back', `${s.label} went to stop in front of train ${called(x.id)}, too late for it to stop`, { train: x.id, place: s.id })
        else incident('passed-stop', `Train ${called(x.id)} has passed ${s.label} at stop`, { train: x.id, place: s.id })
      } else if (aspect === 'reduced' && set !== undefined) {
        const route = net.route(set.id); let far = 0, first: number | undefined, last = 0
        for (const st of route.stretches) {
          const met = net.joinAt(st.track, x.direction)
          far += st.to - st.from
          if (met !== undefined && 'points' in met && route.points[met.points.id] === 'side') { first ??= far; last = far }
        }
        // Slow from the clear of the other track on, whichever way the points are taken, until the tail is over them.
        x.slow = { kmh: country.divergingKmh, from: x.motion.run - Math.abs(to - s.at) + Math.max(0, first! - 80), until: x.motion.run - Math.abs(to - s.at) + last + 80 + kind(x.id).lengthM }
      }
    }
    for (const s of net.line.signals) {
      if (s.direction !== x.direction || s.distant === undefined) continue
      const d = 'mast' in s.distant ? net.signal(s.distant.mast) : s.distant
      if (d.track !== track || !within(d.at)) continue
      // A distant signal on the mast of the main one before it speaks of where the train is let to.
      if ('mast' in s.distant) { const set = Object.values(state.interlocking.routes).find(r => r.train === x.id && r.state === 'passed' && net.route(r.id).from.id === (s.distant as { mast: string }).mast); if (set === undefined || net.route(set.id).to.id !== s.id) continue }
      const shows = 'mast' in s.distant ? ({ stop: 'expect-stop', reduced: 'expect-reduced', proceed: 'expect-proceed' } as const)[locks.aspect(s.id, occupied)] : locks.distant(s.id, occupied)
      hear(x, s.id, shows)
      if (shows !== 'dark') tell(x, s.id, shows === 'expect-stop' ? 'stop' : shows === 'expect-reduced' ? 'reduced' : 'proceed')
    }
  }
  const moveOn = (x: TrainState): void => {
    move(net, x.motion, kind(x.id).lengthM, x.motion.speed * DT, {
      next: track => {
        const on = onwards(track, x.direction)
        if (on.wrong === 'end') { x.stuck = 'the end of the line'; incident('end-of-line', `Train ${called(x.id)} has run to the end of the line`, { train: x.id }); return undefined }
        if (on.wrong !== undefined) {
          const label = net.points(on.wrong).label
          x.stuck = label; incident('points-run-through', `Train ${called(x.id)} has run into ${label}, which do not lie for it`, { train: x.id, place: on.wrong })
          return undefined
        }
        return on.track
      },
      from: (track, from, to) => {
        for (const c of net.line.crossings) if (c.track === track && (c.at - from) * (to - c.at) >= 0 && c.at !== from && state.interlocking.crossings[c.id]!.state !== 'closed') incident('crossing-open', `Train ${called(x.id)} has run over ${c.label} with its barriers up`, { train: x.id, place: c.id })
        passSignals(x, track, from, to)
      },
    })
  }

  /** km/h the train may run at now, for the whole of its length. */
  const limit = (x: TrainState): number => {
    const all = bodyOf(x).flatMap(s => net.track(s.track).speeds.filter(([from], k, list) => from < s.to && (list[k + 1]?.[0] ?? Infinity) > s.from).map(([, kmh]) => kmh))
    const slow = x.slow !== undefined && x.motion.run >= x.slow.from && x.motion.run <= x.slow.until ? x.slow.kmh : Infinity
    return Math.min(slow, kind(x.id).topKmh, ...(all.length === 0 ? [net.speedAt(x.motion.head, x.direction)] : all))
  }

  /** The platform ahead or beside it at which it calls next, and metres from the head to where it stands there: past that place they are less than nothing. */
  const nextCall = (x: TrainState): { readonly metres: number } | undefined => {
    const down = x.direction === 'down'
    for (let call = x.calls?.[0]; call !== undefined; call = x.calls![0]) {
      const at = call.station, head = x.motion.head, long = kind(x.id).lengthM, tracks = net.tracksAt(at), here = tracks.some(t => t.id === head.track), place = net.standsAt(at, head.track, x.direction, long)
      if (place !== undefined) {
        const metres = (place - head.at) * rises(x.direction)
        if (metres > -MISSED_M || x.motion.speed === 0 && (net.track(head.track).station === at || metres > -STANDS_BY_M)) return { metres }
      }
      const passed = tracks.every(t => (net.km(x.motion.head) - t.km - (down ? t.lengthM / 1_000 : 0)) * rises(x.direction) > 0)
      if (!here && !passed) {
        let far = 0
        for (const s of ahead(x, stopsIn(x.motion.speed, kind(x.id).service * 0.75, kind(x.id).buildUpS) + 1_000, 'all').stretches) {
          const there = net.standsAt(at, s.track, x.direction, long)
          if (there !== undefined) return { metres: far + (down ? there - s.from : s.to - there) }
          far += s.to - s.from
        }
        return undefined
      }
      // A person has driven it past, or it got this driver too late to stop.
      x.calls = x.calls!.slice(1); delete x.leavesAt
    }
    return undefined
  }

  const changesMs = (x: TrainState): number => (country.changesEnds.readyS + kind(x.id).lengthM / country.changesEnds.walksMps) * 1_000
  const cannotTurn = (x: TrainState): Refusal | undefined => {
    const refuse = (code: string, reason: string): Refusal => ({ code, reason }), places = (net.line.turns ?? []).map(({ from }) => net.stop(net.track(from).station!).label)
    if (x.stands !== 'here') return refuse('not_here', `Train ${called(x.id)} is not on the line yet`)
    if (x.turnsUntil !== undefined) return refuse('changing_ends', 'The driver is on the way to the other end')
    if (net.turnAt(x.motion.head.track) === undefined) return refuse('no_turn', places.length === 0 ? 'On this line no train changes ends' : `Trains change ends only at ${[...new Set(places)].join(' and ')}`)
    if (x.motion.speed > 0) return refuse('moving', 'The driver can change ends when the train stands')
    if (x.stuck !== undefined || x.stop.past !== undefined) return refuse('stuck', `Train ${called(x.id)} has run past the end of its track and cannot go on`)
    if (x.motion.head.at < kind(x.id).lengthM) return refuse('not_in', 'The whole train must stand in the station first: draw forward')
    return net.turned(x.motion.head, kind(x.id).lengthM) === undefined ? refuse('not_in', 'The tail stands past the signal the train must leave by: draw forward') : undefined
  }
  /** From now on the handle alone says what it does. */
  const byNotch = (x: TrainState, notch: number): void => { x.notch = notch; delete x.levers; delete x.keeps }
  const turn = (x: TrainState): Refusal | undefined => {
    const refused = cannotTurn(x)
    if (refused === undefined) { x.turnsUntil = state.t + changesMs(x); byNotch(x, -3) }
    return refused
  }
  /** The other end is the head now. The train has not moved: it lies on the same rails, on the track that leads back. */
  const turnDone = (x: TrainState): void => {
    const on = net.track(x.motion.head.track), head = net.turned(x.motion.head, kind(x.id).lengthM)!
    x.motion.head = head; x.motion.way = [head.track]; x.stop = { state: 'quiet' }; x.awake = { lastAt: state.t, state: 'quiet' }
    delete x.turnsUntil; delete x.told; delete x.goesAt; delete x.slow
    // Those who get on have had their time meanwhile, or have the rest of it.
    if (x.calls?.[0]?.station === on.station) { x.readyAt = Math.max(x.readyAt, x.leavesAt ?? 0); x.calls = x.calls!.slice(1); delete x.leavesAt }
    look()
  }
  /** m to where an automatic driver stops to change ends, if that is near. */
  const nextTurn = (x: TrainState): number | undefined => {
    if (net.line.turns === undefined) return undefined
    let far = 0
    for (const s of ahead(x, stopsIn(x.motion.speed, kind(x.id).service * 0.75, kind(x.id).buildUpS) + 1_000, 'all').stretches) {
      if (net.turnAt(s.track) !== undefined) return far + net.standsAt(net.track(s.track).station!, s.track, x.direction, kind(x.id).lengthM)! - s.from
      far += s.to - s.from
    }
    return undefined
  }

  /** m/s a train may run at now, so that it can still do what the lamps and the boards ahead ask of it. */
  const mayRun = (x: TrainState, next: { signal: Signal; metres: number } | undefined, call?: { readonly metres: number }): number => {
    const k = kind(x.id), v = x.motion.speed, brake = k.service * 0.75
    /** m/s it may have now if it must have `to` m/s in so many metres. */
    const allowed = (metres: number, to: number): number => {
      const room = metres - v * 0.4
      return room <= 0 ? to : Math.sqrt(to * to + 2 * brake * room + (brake * k.buildUpS) ** 2) - brake * k.buildUpS
    }
    let may = limit(x) / 3.6 - 0.3
    if (x.held && v > 0) may = 0
    if (call !== undefined) may = Math.min(may, call.metres <= 0.5 ? 0 : Math.max(allowed(call.metres, 0), 0.8))
    if (next !== undefined) {
      const known = x.told?.signal === next.signal.id ? x.told.aspect : undefined
      if (next.signal.kind === 'end' || known === 'stop') {
        const left = next.metres - country.stopsBeforeM
        may = Math.min(may, left <= 0.5 ? 0 : Math.max(allowed(left, 0), 0.8))
      } else if (known === 'reduced') may = Math.min(may, allowed(next.metres, country.divergingKmh / 3.6 - 0.3))
    }
    // The machine has not heard that the signal has cleared since: it lets the train creep up to it, no more.
    if (next !== undefined && x.stop.watches?.signal === next.signal.id && x.stop.watches.kmh === 0) may = Math.min(may, allowed(next.metres - 60, country.trainStop.creepKmh / 3.6 - 0.5))
    if (x.slow !== undefined && x.motion.run < x.slow.from) may = Math.min(may, allowed(x.slow.from - x.motion.run, x.slow.kmh / 3.6 - 0.3))
    let far = 0
    for (const s of ahead(x, stopsIn(v, brake, k.buildUpS) + 300, 'all').stretches) {
      const speeds = net.track(s.track).speeds
      speeds.forEach(([from, kmh], n) => {
        const begins = x.direction === 'down' ? from : speeds[n + 1]?.[0] ?? net.track(s.track).lengthM
        if (begins >= s.from && begins <= s.to) may = Math.min(may, allowed(far + (x.direction === 'down' ? begins - s.from : s.to - begins), kmh / 3.6 - 0.3))
      })
      far += s.to - s.from
    }
    return may
  }
  /** The automatic driver: does what the lamps and the boards say, and brakes in good time for the nearest thing that asks it to. */
  const drive = (x: TrainState): number => {
    const v = x.motion.speed, next = nextSignal(x), turns = nextTurn(x); let call = nextCall(x)
    if (next !== undefined && next.signal.kind !== 'end' && next.metres <= country.sightM) tell(x, next.signal.id, locks.aspect(next.signal.id, occupied))
    if (v === 0) {
      if (call !== undefined && call.metres <= THERE_M) {
        const { standsMs } = x.calls![0]!
        if (standsMs === null) return -1
        x.leavesAt ??= state.t + standsMs
        if (turns !== undefined && turns <= THERE_M) { turn(x); return -1 }
        if (state.t < x.leavesAt) return -1
        x.calls = x.calls!.slice(1); delete x.leavesAt; call = nextCall(x)
      }
      if (turns !== undefined && turns <= THERE_M) { turn(x); return -1 }
      if (x.held || state.t < x.readyAt) return -1
      const clear = next === undefined || next.metres > country.sightM || next.signal.kind !== 'end' && x.told?.aspect !== 'stop'
      if (!clear && next!.metres <= country.stopsBeforeM + 3) { delete x.goesAt; return -1 }
      if (clear) { x.goesAt ??= state.t + 4_000; if (state.t < x.goesAt) return -1 }
    } else delete x.goesAt
    const may = mayRun(x, next, turns !== undefined && turns < (call?.metres ?? Infinity) ? { metres: turns } : call)
    if (may <= 0) return -1
    const over = v - may
    return over > 0 ? Math.max(-1, -0.35 - over * 0.8) : over > -0.6 ? 0 : Math.min(1, -over * 0.5)
  }

  /** Let go after a signal at stop: the machine has heard nothing of the next signal and takes it to be at stop. */
  const goOnBlind = (x: TrainState): void => {
    delete x.stop.past; x.stop.state = 'quiet'
    const next = nextSignal(x)
    if (next === undefined) delete x.stop.watches
    else x.stop.watches = { signal: next.signal.id, kmh: 0 }
  }
  /** The train stop: it knows what the last lamps said, holds the train to a curve, and lets it creep to a red signal. Nor does it let the train run faster than the line allows, for its curve would then be too short. */
  const watch = (x: TrainState): void => {
    if (x.stop.state === 'brakes') return
    const may = limit(x) + (x.stop.state === 'slows' ? 0 : country.trainStop.overKmh)
    x.stop.state = x.motion.speed * 3.6 > may ? 'slows' : 'quiet'
    const w = x.stop.watches
    if (w === undefined) return
    const next = nextSignal(x)
    if (next === undefined || next.signal.id !== w.signal) { delete x.stop.watches; return }
    const v = x.motion.speed, to = Math.max(w.kmh, w.kmh === 0 ? country.trainStop.creepKmh : w.kmh) / 3.6
    const goal = w.kmh === 0 ? Math.max(0, next.metres) : next.metres + 60, needs = stopsIn(v, country.trainStop.curve, kind(x.id).emergencyBuildUpS * 2, to)
    if (v > to + 0.5 && needs >= goal) {
      x.stop.state = 'brakes'
      incident('train-stop-braked', `The train stop has braked train ${called(x.id)} before ${next.signal.label}`, { train: x.id, place: next.signal.id })
    } else if (v > to + 0.5 && needs + v * country.trainStop.warnS >= goal && x.stop.state === 'quiet') x.stop.state = 'warns'
  }
  const stayAwake = (x: TrainState): void => {
    if (x.driver !== 'hand' || x.motion.speed === 0) { if (x.awake.state !== 'brakes') { x.awake = { lastAt: state.t, state: 'quiet' } } return }
    const quiet = (state.t - x.awake.lastAt) / 1_000
    if (x.awake.state === 'quiet' && quiet >= country.awake.quietS) x.awake.state = 'warns'
    else if (x.awake.state === 'warns' && quiet >= country.awake.quietS + country.awake.warnS) { x.awake.state = 'brakes'; incident('not-awake', `Nobody has touched the controls of train ${called(x.id)}; it brakes by itself`, { train: x.id }) }
  }

  /** What its driver asks for: by the levers, or the speed it keeps since they were let go, or by the handle. */
  const byHand = ({ levers, keeps, notch, motion, id }: TrainState): number =>
    levers !== undefined ? (levers.brake > 0 ? -levers.brake : levers.go) : keeps !== undefined ? keeping(motion.speed, kind(id), keeps) : demandOf(notch)
  const stepTrain = (x: TrainState): void => {
    stayAwake(x); watch(x)
    if (x.stop.past !== undefined && x.motion.speed === 0 && Object.values(state.interlocking.routes).some(r => r.train === x.id && r.state === 'passed' && net.route(r.id).from.id === x.stop.past)) {
      // The dispatcher has set the way for it after all: its driver lets the brake go, the automatic one by itself.
      if (x.driver === 'automatic') goOnBlind(x)
    } else if (x.driver === 'automatic' && x.stop.past === undefined && x.stop.state === 'brakes' && x.motion.speed === 0) x.stop.state = 'quiet'
    if (x.turnsUntil !== undefined && state.t >= x.turnsUntil) turnDone(x)
    const forced = x.stuck !== undefined || x.turnsUntil !== undefined || x.stop.state === 'brakes' || x.awake.state === 'brakes'
    const asked = forced ? -2 : x.driver === 'hand' ? byHand(x) : drive(x), slows = x.stop.state === 'slows', demand = slows ? Math.min(-1, asked) : asked
    advance(x.motion, kind(x.id), demand, DT)
    // What forced it slower stays so: it does not go faster again by itself. Nor does one that came to a stand on the brake that was still letting go.
    if (x.keeps !== undefined && (forced || slows || x.motion.speed === 0)) x.keeps = Math.min(x.keeps, x.motion.speed)
    if (x.motion.speed > 0) moveOn(x)
    if (x.slow !== undefined && x.motion.run > x.slow.until) delete x.slow
    if (x.driver === 'hand') { const next = nextSignal(x); if (next !== undefined && next.metres <= country.sightM && next.signal.kind !== 'end') tell(x, next.signal.id, locks.aspect(next.signal.id, occupied)) }
  }
  const meet = (): void => {
    const all = here().map(x => ({ x, on: bodyOf(x) }))
    all.forEach(({ x, on }, n) => { for (const other of all.slice(n + 1)) {
      if (x.stuck !== undefined && other.x.stuck !== undefined) continue
      const there = [...on, ...net.same(on)]
      if (!there.some(a => other.on.some(b => a.track === b.track && a.from < b.to && b.from < a.to))) continue
      for (const t of [x, other.x]) { t.stuck = 'another train'; t.motion.speed = 0 }
      incident('collision', `Trains ${called(x.id)} and ${called(other.x.id)} have run into each other`, { train: x.id })
    } })
  }

  const arrive = (): void => {
    for (const x of Object.values(state.trains)) {
      if (x.stands !== 'coming' || state.t < x.comesAt) continue
      // It waits outside until the place is free; nobody is put on top of another train.
      const on = body(net, x.motion, kind(x.id).lengthM)
      if ([...net.sectionsOf(on)].some(s => occupied.has(s) || state.interlocking.holds[s] !== undefined)) continue
      x.stands = 'here'; x.awake = { lastAt: state.t, state: 'quiet' }
      look()
    }
  }
  const step = (): void => {
    state.t += STEP_MS
    arrive()
    for (const x of here()) { stepTrain(x); if (x.motion.speed > 0) look() }
    meet()
    if (state.t % 1_000 === 0) state.wanted = [...crossingsWanted()]
    const ranOut = locks.step(state.t, occupied, new Set(state.wanted), new Set(here().filter(x => x.motion.speed > 0).map(x => x.id)))
    // The lamps had told this train that it may go on. The machine learns that it may not, or nothing would hold it before the points.
    if (ranOut.length > 0) for (const x of here()) {
      const next = nextSignal(x)
      if (next !== undefined && ranOut.includes(next.signal.id)) { x.stop.watches = { signal: next.signal.id, kmh: 0 }; tell(x, next.signal.id, 'stop') }
    }
  }

  const blocked = (): string[] => {
    /** Each train as it will stand at its next signal; one that ends there or cannot move stays for good. */
    const all = here().map(x => {
      // One that changes ends goes on from the signal at the other end.
      const next = x.stuck !== undefined ? undefined : net.signalsOn(net.turnAt(x.motion.head.track)?.id ?? '', x.direction).at(-1) ?? nextSignal(x)?.signal
      const on = next === undefined ? net.sectionsOf(bodyOf(x)) : new Set([net.sectionAt(next, x.direction === 'down' ? 'up' : 'down')])
      return { id: x.id, on, ways: next === undefined || next.kind === 'end' ? undefined : net.routes.filter(r => r.from.id === next.id) }
    })
    let cannot = all
    for (;;) {
      const still = cannot.filter(x => x.ways === undefined || x.ways.every(r => cannot.some(o => o !== x && r.sections.some(s => o.on.has(s)))))
      if (still.length === cannot.length) return still.flatMap(x => x.ways === undefined ? [] : [x.id])
      cannot = still
    }
  }

  const refuse = (code: string, reason: string): Refusal => ({ code, reason })
  /** Why nobody's hand is on its handle and its levers now. */
  const handIsOff = (x: TrainState): Refusal | undefined =>
    x.turnsUntil !== undefined ? refuse('changing_ends', 'The driver is on the way to the other end; the handle there can be moved in a moment')
      : x.stands !== 'here' ? refuse('not_here', `Train ${called(x.id)} is not on the line yet`)
        : x.driver !== 'hand' ? refuse('automatic', `Train ${called(x.id)} is driven by the automatic driver; take the driver's seat first`) : undefined
  const touched = (x: TrainState): void => { x.awake.lastAt = state.t; if (x.awake.state === 'warns') x.awake.state = 'quiet' }
  return {
    net, state, interlocking: locks, step, kind, limit: id => limit(train(id)),
    occupied: () => occupied,
    aspect: signal => locks.aspect(signal, occupied),
    distant: signal => locks.distant(signal, occupied),
    ask: (route, who) => locks.ask(route, who, state.t, seen()),
    takeBack: route => locks.takeBack(route, state.t, seen()),
    close: (section, who, why) => locks.close(section, who, why, state.t),
    reopen: section => locks.reopen(section),
    turn: id => turn(train(id)), canTurn: id => cannotTurn(train(id)), turnsMs: id => changesMs(train(id)),
    setNotch: (id, notch) => {
      const x = train(id)
      const refused = handIsOff(x)
      if (refused !== undefined) return refused
      byNotch(x, notch); touched(x)
      return undefined
    },
    drive: (id, sent, back) => {
      const x = train(id), was = x.levers ?? { go: 0, brake: 0 }, now = { ...was, ...sent }, v = x.motion.speed
      if (back === undefined) {
        const refused = handIsOff(x)
        if (refused !== undefined) return refused
        // A lever that is still held must not let the emergency brake go by a small move.
        if (x.notch <= NOTCHES.least && v > 0) return refuse('emergency', 'The emergency brake is on, and holds until the train stands')
      // The handle was moved since, or the train is driven otherwise: there is nothing to let go of.
      } else if (x.levers === undefined) return undefined
      if (back !== 'gone' && (x.levers === undefined || now.go !== was.go || now.brake !== was.brake)) touched(x)
      const wasAsked = was.brake > 0 ? -was.brake : was.go
      byNotch(x, 0)
      if (now.go !== 0 || now.brake !== 0) x.levers = now
      else if (back !== 'gone') x.keeps = v < STANDS ? 0 : Math.min(v, kind(id).topKmh / 3.6)
      // Never less brake than the hand had on.
      else if (wasAsked < 0) x.notch = Math.floor(wasAsked * NOTCHES.most)
      return undefined
    },
    pressAwake: id => { touched(train(id)) },
    releaseStop: id => {
      const x = train(id)
      if (x.stuck !== undefined) return refuse('stuck', `Train ${called(id)} cannot go on: it has run into ${x.stuck}`)
      if (x.motion.speed > 0) return refuse('moving', 'The brake can be let go when the train stands')
      if (x.notch > 0) return refuse('handle', 'Take the handle out of power first')
      if ((x.levers?.go ?? 0) > 0) return refuse('handle', 'Let go of the lever for power first')
      if (x.stop.past !== undefined) {
        if (net.signal(x.stop.past).kind === 'end') return refuse('line_ends', 'The train has passed the last signal of the line; there is no way on, and its run ends here')
        if (!Object.values(state.interlocking.routes).some(r => r.train === id && r.state === 'passed' && net.route(r.id).from.id === x.stop.past)) return refuse('past_stop', `The train stands past ${net.signal(x.stop.past).label} without leave. Call the dispatcher; the brake holds until a route is set for the train`)
        goOnBlind(x)
      }
      x.stop.state = 'quiet'; x.awake = { lastAt: state.t, state: 'quiet' }
      return undefined
    },
    setDriver: (id, driver) => { const x = train(id); x.driver = driver; byNotch(x, driver === 'hand' && x.motion.speed === 0 ? -3 : 0); x.awake = { lastAt: state.t, state: 'quiet' } },
    setHeld: (id, held) => { train(id).held = held },
    setReadyAt: (id, at) => { train(id).readyAt = at },
    body: id => bodyOf(train(id)),
    ahead: (id, metres) => ahead(train(id), metres, 'all'), blocked,
    add: plan => {
      if (state.trains[plan.id] !== undefined) throw new Error(`there are two trains ${plan.id}`)
      const t = kinds.get(plan.kind)
      if (t === undefined) throw new Error(`there is no kind of train ${plan.kind}`)
      // Behind its head it stands on the straight way.
      const way = [plan.comes.track], back: Direction = plan.direction === 'down' ? 'up' : 'down'
      let covered = plan.direction === 'down' ? plan.comes.at : net.track(plan.comes.track).lengthM - plan.comes.at
      while (covered < t.lengthM) {
        const met = net.joinAt(way.at(-1)!, back)
        if (met === undefined) throw new Error(`train ${plan.id} does not fit where it comes onto the line`)
        way.push('on' in met ? met.on : met.points[met.as === 'stem' ? 'main' : 'stem']); covered += net.track(way.at(-1)!).lengthM
      }
      state.trains[plan.id] = {
        id: plan.id, kind: plan.kind, direction: plan.direction, stands: 'coming', comesAt: plan.comesAt, comes: plan.comes,
        motion: { head: plan.comes, direction: plan.direction, way, speed: 0, acceleration: 0, demand: -1, brake: 1, run: 0 },
        driver: plan.driver, notch: plan.driver === 'hand' ? -3 : 0, readyAt: plan.readyAt ?? 0, held: plan.held ?? false,
        ...(plan.calls === undefined || plan.calls.length === 0 ? {} : { calls: [...plan.calls] }),
        stop: { state: 'quiet' }, awake: { lastAt: 0, state: 'quiet' },
      }
      if (plan.moves !== undefined) moving.set(plan.id, plan.moves)
      arrive()
    },
    prepare: orders => {
      for (let s = -(country.pointsS + country.crossingClosesS + 15); s < 0; s++) {
        state.t = s * 1_000; orders(); state.wanted = [...crossingsWanted()]
        locks.step(state.t, occupied, new Set(state.wanted), new Set())
      }
      state.t = 0
      for (const [id, kmh] of moving) {
        const x = train(id), next = nextSignal(x), d = next?.signal.distant
        if (x.stands !== 'here') throw new Error(`train ${called(id)} cannot begin on its way: its place is taken`)
        // It has read the distant signal it is past already.
        if (next !== undefined && d !== undefined && 'at' in d && d.track === x.motion.head.track && (x.motion.head.at - d.at) * rises(x.direction) > 0) {
          const shows = locks.distant(next.signal.id, occupied)
          hear(x, next.signal.id, shows); tell(x, next.signal.id, shows === 'expect-stop' ? 'stop' : shows === 'expect-reduced' ? 'reduced' : 'proceed')
        }
        x.motion.speed = limit(x) / 3.6
        x.motion.speed = Math.max(0, Math.min(kmh / 3.6, mayRun(x, next, nextCall(x)))); x.motion.demand = 0; x.motion.brake = 0
      }
      moving.clear()
    },
  }
}
