import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { CommandOrigin } from '../../../simulation/protocol.ts'
import { AT_THE_CONTROLS, railwayInputs, type RailwayOrder } from '../capabilities.ts'
import type { Country, TrainKind } from '../../../engines/rail/laws/engine/country.ts'
import type { Refusal } from '../../../engines/rail/laws/engine/interlocking.ts'
import type { Network } from '../../../engines/rail/laws/engine/network.ts'
import { beginRailway, createRailway, type Call, type Railway, type RailwayState, type TrainState } from '../../../engines/rail/laws/engine/railway.ts'
import { DISPATCHER, kindOf, seatSchema, type LogEntry, type Seat, type TrainSettings } from '../../../engines/rail/laws/model.ts'
import { direct } from '../../../engines/rail/laws/run/automatic.ts'
import { beginsAt } from '../../../engines/rail/laws/run/begins.ts'
import { forecast } from '../../../engines/rail/laws/run/forecast.ts'
import { dispatcherView, driverView, type DispatcherView, type DriverView, type Known } from '../../../engines/rail/laws/run/views.ts'

/** One run: the railway with the people at it. Who sits where, what was said and done, and when trains are ready. */
const VERSION = 2
/** Entries kept with the run; World's own history keeps every order as well. */
const KEEPS = 4_000

const runStateSchema = z.object({
  version: z.literal(VERSION),
  /** Which line it ran on, to the metre: places, routes and points of a run mean nothing on another. */
  line: z.string(),
  railway: z.custom<RailwayState>(value => typeof value === 'object' && value !== null && 'trains' in value && 'interlocking' in value),
  seats: z.record(z.string(), seatSchema),
  log: z.array(z.object({ n: z.number(), t: z.number(), who: z.string(), what: z.string(), text: z.string(), from: z.string().optional(), to: z.string().optional() })), logged: z.number(), heard: z.number(),
  entered: z.record(z.string(), z.object({ section: z.string(), at: z.number() })), estimates: z.record(z.string(), z.number()),
  /** What a station will say about when a train is ready: at which moment, and which. */
  says: z.array(z.object({ at: z.number(), train: z.string(), readyAt: z.number() })),
  /** Trains that let a clear signal go by while others waited. */
  missed: z.array(z.string()),
}).strict()
export type RunState = z.infer<typeof runStateSchema>
/** What a saved run hangs on: the tracks with their signals and sections. Halts are left out, for nothing saved refers to them but a train's calls, which are its own. */
export const markOfLine = ({ line }: Pick<Network, 'line'>): string => createHash('sha256').update(JSON.stringify({ ...line, halts: undefined })).digest('hex')
/** A saved run, if it fits this line and these trains; otherwise says why not. */
export const savedRun = (net: Network, trains: ReadonlyArray<string>, saved: unknown): RunState => {
  if (saved === undefined || saved === null) throw new Error('The railway\'s saved run is missing')
  const run = runStateSchema.parse(saved)
  if (run.line !== markOfLine(net)) throw new Error('The railway line has changed since this run was saved')
  if (Object.keys(run.railway.trains).sort().join() !== [...trains].sort().join()) throw new Error('The saved run has other trains than the scene')
  return run
}
export interface RunTrain { readonly id: string; readonly label: string; readonly settings: TrainSettings }

export interface Run {
  readonly railway: Railway
  readonly step: () => void
  /** Carries an order out, or says why not. */
  readonly order: (order: RailwayOrder, input: unknown, origin: CommandOrigin | undefined) => Refusal | undefined
  /** `holder`: the mark of who asks, which says whether a seat is theirs. */
  readonly dispatcher: (paused: boolean, holder?: string) => DispatcherView
  readonly driver: (train: string, paused: boolean, holder?: string) => DriverView
  readonly record: (after: number) => ReadonlyArray<LogEntry>
  readonly trains: ReadonlyMap<string, RunTrain>
  /** Numbers that change whenever something other than a train's place or speed does. */
  readonly changes: () => number
  readonly handDriven: () => boolean
  readonly save: () => RunState
}

const no = (code: string, reason: string): Refusal => ({ code, reason })
/** Where an automatic driver stops: at the last station of its timetable it stays. */
const callsOf = ({ timetable }: TrainSettings): Call[] => timetable.flatMap(({ station, stands }, k) => stands === undefined ? [] : [{ station, standsMs: k === timetable.length - 1 ? null : stands * 1_000 }])
/** How the automatic dispatcher signs what it orders. */
const AUTOMATIC = 'automatic'
/** ms from one look of the automatic dispatcher to the next. */
const LOOKS_MS = 1_000
/** m/s above which a train that stood at a station has left it: one that only moves up along the platform has not. */
const LEFT_MPS = 3
/** m past a halt's platform at which the front of a train that stands is still at it. */
const BESIDE_M = 20
const minutes = (ms: number): number => Math.max(1, Math.round(ms / 60_000))

/** Two numbers from 0 to 1 that hang on the run's name alone, so that a run begun again as another differs and a restored one does not. */
const drawn = (name: string): [number, number] => {
  let h = 0x811c9dc5
  for (const c of name) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0
  const next = (): number => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4_294_967_296 }
  return [next(), next()]
}

export const createRun = (net: Network, country: Country, given: ReadonlyArray<RunTrain>, name: string, saved?: unknown): Run => {
  const trains = new Map(given.map(train => [train.id, train])), label = (id: string): string => trains.get(id)?.label ?? id
  const kinds: ReadonlyMap<string, TrainKind> = new Map(given.map(train => [train.id, kindOf(train.id, train.label, train.settings)]))
  const old = saved === undefined || saved === null ? undefined : savedRun(net, [...trains.keys()], saved)
  const railway = createRailway(net, country, kinds, old?.railway ?? beginRailway(net), label), { state } = railway
  const seats: Record<string, Seat> = { ...old?.seats }, entered: Record<string, { section: string; at: number }> = { ...old?.entered }, estimates: Record<string, number> = { ...old?.estimates }
  let log: LogEntry[] = (old?.log ?? []).map(({ from, to, ...entry }) => ({ ...entry, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) })), logged = old?.logged ?? 0, heard = old?.heard ?? 0, says = old?.says ?? [], changed = 0

  const note = (who: string, what: string, text: string, to?: string, from?: string): void => {
    log.push({ n: ++logged, t: Math.max(0, state.t), who, what, text, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }); changed++
    if (log.length > KEEPS) log = log.slice(-KEEPS)
  }
  const missed = new Set(old?.missed)
  if (old === undefined) note(AUTOMATIC, 'dispatcher', 'Dispatcher: automatic, until somebody takes the seat')
  if (old === undefined) for (const { id, label, settings } of given) {
    const [when, off] = drawn(`${name} ${id}`), [first, latest] = settings.ready, readyAt = Math.round((first + (latest - first) * when) * 1_000)
    railway.add({ id, kind: id, direction: settings.direction, comesAt: settings.comes * 1_000, comes: beginsAt(net, id, settings), driver: 'automatic', readyAt, calls: callsOf(settings), ...(settings['on-the-way'] === undefined ? {} : { moves: settings['on-the-way'].speed ?? Infinity }) })
    if (settings.driver === 'hand') railway.setDriver(id, 'hand')
    if (latest === first) continue
    // The first word is a guess, up to two minutes wrong; the second, half way there, is right.
    const guess = Math.max(60_000, readyAt + (off - 0.5) * 240_000)
    estimates[id] = guess
    note(label, 'message', `${label}: ready to leave in about ${minutes(guess)} min`, DISPATCHER)
    says.push({ at: Math.round(readyAt / 2), train: id, readyAt }, { at: readyAt, train: id, readyAt })
  }

  /** The station each train stands at, by its name. One that begins there, or whose run goes on after a pause of the server, is not said to have stopped again. */
  const standing = new Map<string, string | undefined>()
  /** Those whose driver is on the way to the other end. */
  const turning = new Set(Object.values(state.trains).filter(x => x.turnsUntil !== undefined).map(x => x.id))
  const stationOf = (x: TrainState): string | undefined => { const { track, at } = x.motion.head, station = net.track(track).station; return station !== undefined ? net.stop(station).label : net.halts.find(h => h.track === track && at > h.platform[0] - BESIDE_M && at < h.platform[1] + BESIDE_M)?.label }
  const calls = (x: TrainState): void => {
    const was = standing.get(x.id), here = stationOf(x)
    if (!standing.has(x.id)) {
      const last = log.filter(({ who, what }) => who === label(x.id) && (what === 'stopped' || what === 'left')).at(-1)
      standing.set(x.id, (last === undefined ? x.motion.speed === 0 : last.what === 'stopped') ? here : undefined)
    } else if (was === undefined && here !== undefined && x.motion.speed === 0) { standing.set(x.id, here); note(label(x.id), 'stopped', `${label(x.id)} has stopped at ${here}`) }
    else if (was !== undefined && (here !== was || x.motion.speed > LEFT_MPS)) { standing.set(x.id, undefined); note(label(x.id), 'left', `${label(x.id)} has left ${was}`) }
  }
  const listen = (): void => {
    for (const { at, train, readyAt } of says) if (at <= state.t) {
      estimates[train] = readyAt
      note(label(train), 'message', readyAt <= state.t ? `${label(train)}: ready to leave` : `${label(train)}: new estimate, ready in about ${minutes(readyAt - state.t)} min`, DISPATCHER)
    }
    if (says.some(({ at }) => at <= state.t)) says = says.filter(({ at }) => at > state.t)
    if (state.incidentCount > heard) {
      for (const i of state.incidents) if (i.n > heard) note(i.train === undefined ? 'railway' : label(i.train), i.what, i.text)
      heard = state.incidentCount
    }
    for (const x of Object.values(state.trains)) if (x.stands === 'here') {
      calls(x)
      if (x.turnsUntil !== undefined && !turning.has(x.id)) { turning.add(x.id); note(label(x.id), 'turning', `${label(x.id)}: the driver goes to the other end`) }
      if (x.turnsUntil === undefined && turning.delete(x.id)) note(label(x.id), 'turned', `${label(x.id)} has changed ends at ${stationOf(x)} and goes on the other way`)
      const section = net.sectionAt(x.motion.head, x.direction)
      if (entered[x.id]?.section !== section) { entered[x.id] = { section, at: state.t }; changed++ }
    }
  }

  /** Who gives this order, by name, or why they may not. */
  const giver = (seat: string, holder: string | undefined, origin: CommandOrigin | undefined, atTheControls: boolean): string | Refusal => {
    const sits = seats[seat]
    if (origin === 'person') {
      if (sits === undefined) return no('no_seat', seat === DISPATCHER ? 'Take the dispatcher\'s seat first' : `Take the driver's seat of ${label(seat)} first`)
      return sits.holder === holder ? sits.name : no('taken', `${sits.name} sits there`)
    }
    if (atTheControls) return no('person_only', 'Only a person drives a train by hand; give orders to its automatic driver instead')
    if (origin === 'ai') return sits === undefined ? 'an agent' : no('taken', `${sits.name} sits there; an agent directs only while the seat is empty`)
    return origin === 'system' ? 'the scene' : no('unknown', 'Nobody is known to give this order')
  }

  type Input<K extends RailwayOrder> = z.output<typeof railwayInputs[K]>
  const isRoute = (id: string): Refusal | undefined => net.routes.some(route => route.id === id) ? undefined : no('no_route', `There is no route ${id}`)
  const isSection = (id: string): Refusal | undefined => net.line.sections.some(section => section.id === id) ? undefined : no('no_section', `There is no section ${id}`)
  const routeName = (id: string): string => { const route = net.route(id); return `${route.from.label} to ${route.to.label}` }
  const act: { readonly [K in RailwayOrder]: (input: Input<K>, who: string) => { readonly done?: string; readonly refused?: Refusal | undefined; readonly to?: string } } = {
    'seat.take': ({ seat, name, holder, over }) => {
      if (seat !== DISPATCHER && !trains.has(seat)) return { refused: no('no_seat', `There is no seat ${seat}`) }
      const sits = seats[seat]
      const from = sits !== undefined && sits.holder !== holder ? sits.name : undefined
      if (from !== undefined && !over) return { refused: no('taken', `${from} sits there`) }
      const until = seat === DISPATCHER && sits === undefined ? '; the automatic dispatcher stops, and the routes it has set stay' : ''
      seats[seat] = { holder, name, since: state.t }
      if (seat !== DISPATCHER && state.trains[seat]!.driver !== 'hand') railway.setDriver(seat, 'hand')
      return { done: `${seat === DISPATCHER ? `${name} directs the trains` : `${name} drives ${label(seat)}`}${from === undefined ? '' : `, taken over from ${from}`}${until}` }
    },
    'seat.leave': ({ seat, holder }) => {
      const sits = seats[seat]
      if (sits?.holder !== holder) return { refused: no('not_yours', 'You do not sit there') }
      delete seats[seat]
      if (seat !== DISPATCHER) railway.setDriver(seat, 'automatic')
      return { done: seat === DISPATCHER ? `${sits.name} has left the dispatcher's desk. Dispatcher: automatic` : `${sits.name} has left ${label(seat)}; the automatic driver has it` }
    },
    'route.set': ({ route }, who) => { const refused = isRoute(route) ?? railway.ask(route, who); return refused === undefined ? { done: `Route set: ${routeName(route)}` } : { refused } },
    'route.cancel': ({ route }) => { const refused = isRoute(route) ?? railway.takeBack(route); return refused === undefined ? { done: `Route taken back: ${routeName(route)}` } : { refused } },
    'section.close': ({ section, why }, who) => { const refused = isSection(section) ?? railway.close(section, who, why); return refused === undefined ? { done: `Closed: ${net.section(section).label}${why === '' ? '' : ` (${why})`}` } : { refused } },
    'section.reopen': ({ section }) => { const refused = isSection(section) ?? railway.reopen(section); return refused === undefined ? { done: `Reopened: ${net.section(section).label}` } : { refused } },
    'train.order': ({ train, order }) => {
      if (state.trains[train]!.driver !== 'automatic') return { refused: seats[train] === undefined ? no('no_driver', `${label(train)} waits for a person to take its driver's seat`) : no('by_hand', `${label(train)} is driven by hand; send its driver a message`) }
      railway.setHeld(train, order === 'hold')
      return { done: order === 'hold' ? `${label(train)} is told to wait` : `${label(train)} is told to leave when its signal clears` }
    },
    'message.send': ({ to, text }) => to !== DISPATCHER && !trains.has(to) ? { refused: no('no_seat', `There is no seat ${to}`) } : { done: text, to },
    'handle.set': ({ train, notch }) => { const refused = railway.setNotch(train, notch); return refused === undefined ? { done: `Handle of ${label(train)} to ${notch}` } : { refused } },
    'train.turn': ({ train }) => { const refused = railway.turn(train); return refused === undefined ? { done: `${label(train)} changes ends` } : { refused } },
    'awake.press': ({ train }) => { railway.pressAwake(train); return { done: `Awake button of ${label(train)}` } },
    'brake.release': ({ train }) => { const refused = railway.releaseStop(train); return refused === undefined ? { done: `Forced brake of ${label(train)} let go` } : { refused } },
  }
  const order: Run['order'] = (kind, raw, origin) => {
    const input = railwayInputs[kind].parse(raw) as Input<RailwayOrder> & { readonly holder?: string; readonly train?: string; readonly from?: string }
    if (input.train !== undefined && !trains.has(input.train)) return no('no_train', `There is no train ${input.train}`)
    const controls = AT_THE_CONTROLS.has(kind)
    let who: string
    if (kind === 'seat.take' || kind === 'seat.leave') {
      if (origin !== 'person') return no('person_only', 'Seats are for people')
      who = kind === 'seat.take' ? (input as Input<'seat.take'>).name : seats[(input as Input<'seat.leave'>).seat]?.name ?? 'somebody'
    } else {
      const seat = kind === 'message.send' ? input.from! : controls ? input.train! : DISPATCHER, given = giver(seat, input.holder, origin, controls)
      if (typeof given !== 'string') return given
      who = given
    }
    const { done, refused, to } = (act[kind] as (input: unknown, who: string) => { done?: string; refused?: Refusal; to?: string })(input, who)
    if (refused !== undefined) { note(who, 'refused', refused.reason); return refused }
    note(who, kind === 'message.send' ? 'message' : kind, done!, to, kind === 'message.send' ? input.from : undefined)
    return undefined
  }

  const known = (paused: boolean): Known => ({ railway, country, seats, log, trains, entered, estimates, paused })
  const dues = new Map(given.map(({ id, settings }) => [id, new Map(settings.timetable.map(stop => [stop.station, stop.at === undefined ? undefined : stop.at * 1_000]))]))
  /** The automatic dispatcher gives its orders as a person's go: through the same acts, and into the same record. */
  const automatic = (): void => {
    const gives = (kind: 'route.set' | 'route.cancel', route: string): boolean => {
      const { done } = kind === 'route.set' ? act['route.set']({ route }, AUTOMATIC) : act['route.cancel']({ route }, AUTOMATIC)
      if (done !== undefined) note(AUTOMATIC, kind, done)
      return done !== undefined
    }
    direct({
      railway, country, missed, due: train => dues.get(train)!, readyAt: train => estimates[train] ?? state.trains[train]!.readyAt,
      expected: train => forecast(known(false), state.trains[train]!, trains.get(train)!.settings),
      driven: train => state.trains[train]!.driver === 'automatic' || seats[train] !== undefined,
      set: route => gives('route.set', route), takeBack: route => { gives('route.cancel', route) },
    })
  }
  let seen = ''
  if (old === undefined && given.some(({ settings }) => settings['on-the-way'] !== undefined)) railway.prepare(automatic)
  listen()
  return {
    railway, trains, order,
    step: () => { railway.step(); listen(); if (seats[DISPATCHER] === undefined && state.t % LOOKS_MS === 0) automatic() },
    dispatcher: (paused, holder) => dispatcherView(known(paused), holder),
    driver: (train, paused, holder) => driverView(known(paused), train, holder),
    record: after => log.filter(entry => entry.n > after),
    changes: () => {
      const { interlocking } = state
      const now = JSON.stringify([interlocking.routes, interlocking.points, interlocking.crossings, Object.keys(interlocking.holds)])
      if (now !== seen) { seen = now; changed++ }
      return changed
    },
    handDriven: () => Object.values(state.trains).some(x => x.stands === 'here' && x.driver === 'hand'),
    save: () => ({ version: VERSION, line: markOfLine(net), railway: state, seats, log, logged, heard, entered, estimates, says, missed: [...missed] }),
  }
}
