// One run of a line: the railway's law with what lies round it and is law too. When each train is ready, and what its station says
// of that before; which section the desk knows a train to be in, and since when; the messages; and the routes that set themselves
// while nobody has the desk. Of people it is told two things only: that the desk is taken, and that a cab is. Who that is, and who
// may ask for what, the session has said already.
import { createHash } from 'node:crypto'
import type { Country, TrainKind } from '../../plugins/railway/engine/country.ts'
import type { Network } from '../../plugins/railway/engine/network.ts'
import { beginRailway, createRailway, type Call, type Railway, type RailwayState } from '../../plugins/railway/engine/railway.ts'
import { DISPATCHER, kindOf, type LogEntry, type Seat, type TrainSettings } from '../../plugins/railway/model.ts'
import { direct } from '../../plugins/railway/run/automatic.ts'
import { beginsAt } from '../../plugins/railway/run/begins.ts'
import { forecast } from '../../plugins/railway/run/forecast.ts'
import { dispatcherView, driverView, type DispatcherView, type DriverView, type Known } from '../../plugins/railway/run/views.ts'

export { DISPATCHER }
export interface RunTrain { readonly id: string; readonly label: string; readonly settings: TrainSettings }
/** A run as it is kept. `sits`: the desk and the cabs that were taken when the law was last told, by the names the law has for them. */
export type RunState = {
  /** Which line it ran on, to the metre: places, routes and points of a run mean nothing on another. */
  readonly line: string
  readonly railway: RailwayState
  readonly sits: readonly string[]
  readonly messages: readonly LogEntry[]; readonly said: number
  readonly entered: Readonly<Record<string, { readonly section: string; readonly at: number }>>
  readonly estimates: Readonly<Record<string, number>>
  /** What a station will say about when a train is ready: at which moment, and which. */
  readonly says: readonly { readonly at: number; readonly train: string; readonly readyAt: number }[]
  /** Trains that let a clear signal go by while others waited. */
  readonly missed: readonly string[]
}
export interface Run {
  readonly railway: Railway
  readonly step: () => void
  /** The desk, by `DISPATCHER`, or the cab of a train, by the train's id, is taken now, or is left. A train whose cab is taken is driven
   *  by hand; left, it drives itself. While the desk is left, routes are set by themselves. */
  readonly taken: (seat: string, is: boolean) => void
  /** A message from the desk or a cab to the other. */
  readonly say: (from: string, to: string, text: string) => void
  readonly dispatcher: () => DispatcherView
  readonly driver: (train: string) => DriverView
  /** Every message it still has, the oldest first: what was said, and what stations said of when a train is ready. */
  readonly messages: () => readonly LogEntry[]
  readonly save: () => RunState
}

/** What a kept run hangs on: the tracks with their signals and sections. Halts are left out, for nothing kept refers to them but a train's calls, which are its own. */
export const markOfLine = ({ line }: Pick<Network, 'line'>): string => createHash('sha256').update(JSON.stringify({ ...line, halts: undefined })).digest('hex')
/** Where a train that drives itself stops: at the last station of its timetable it stays. */
const callsOf = ({ timetable }: TrainSettings): Call[] => timetable.flatMap(({ station, stands }, k) => stands === undefined ? [] : [{ station, standsMs: k === timetable.length - 1 ? null : stands * 1_000 }])
/** In whose name the routes are set that set themselves. */
const AUTOMATIC = 'automatic'
/** ms from one look of the automatic dispatcher to the next. */
const LOOKS_MS = 1_000
/** Messages a run holds; a desk shows the last 30 of each train. */
const KEEPS = 400
const minutes = (ms: number): number => Math.max(1, Math.round(ms / 60_000))

/** Two numbers from 0 to 1 that hang on the run's name alone, so that a run begun again as another differs and one that goes on does not. */
const drawn = (name: string): [number, number] => {
  let h = 0x811c9dc5
  for (const c of name) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0
  const next = (): number => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4_294_967_296 }
  return [next(), next()]
}

/** A run of these trains on this line: a new one, by a name that decides when each train is ready, or one that goes on from what was kept. */
export const createRun = (net: Network, country: Country, given: ReadonlyArray<RunTrain>, name: string, kept?: RunState): Run => {
  const trains = new Map(given.map(train => [train.id, train])), label = (id: string): string => trains.get(id)?.label ?? id
  if (kept !== undefined && kept.line !== markOfLine(net)) throw new Error('its run is of another line than the one there is now')
  if (kept !== undefined && Object.keys(kept.railway.trains).sort().join() !== [...trains.keys()].sort().join()) throw new Error('its run is of other trains than there are now')
  const kinds: ReadonlyMap<string, TrainKind> = new Map(given.map(train => [train.id, kindOf(train.id, train.label, train.settings)]))
  const railway = createRailway(net, country, kinds, kept?.railway ?? beginRailway(net), label), { state } = railway
  const sits = new Set(kept?.sits), entered: Record<string, { section: string; at: number }> = { ...kept?.entered }, estimates: Record<string, number> = { ...kept?.estimates }, missed = new Set(kept?.missed)
  let messages: LogEntry[] = [...kept?.messages ?? []], said = kept?.said ?? 0, says = [...kept?.says ?? []]

  const note = (who: string, text: string, to: string, from?: string): void => {
    messages.push({ n: ++said, t: Math.max(0, state.t), who, what: 'message', text, ...(from === undefined ? {} : { from }), to })
    if (messages.length > KEEPS) messages = messages.slice(-KEEPS)
  }
  if (kept === undefined) for (const { id, label, settings } of given) {
    const [when, off] = drawn(`${name} ${id}`), [first, latest] = settings.ready, readyAt = Math.round((first + (latest - first) * when) * 1_000)
    railway.add({ id, kind: id, direction: settings.direction, comesAt: settings.comes * 1_000, comes: beginsAt(net, id, settings), driver: 'automatic', readyAt, calls: callsOf(settings), ...(settings['on-the-way'] === undefined ? {} : { moves: settings['on-the-way'].speed ?? Infinity }) })
    if (settings.driver === 'hand') railway.setDriver(id, 'hand')
    if (latest === first) continue
    // The first word is a guess, up to two minutes wrong; the second, half way there, is right.
    const guess = Math.max(60_000, readyAt + (off - 0.5) * 240_000)
    estimates[id] = guess
    note(label, `${label}: ready to leave in about ${minutes(guess)} min`, DISPATCHER)
    says.push({ at: Math.round(readyAt / 2), train: id, readyAt }, { at: readyAt, train: id, readyAt })
  }
  /** What stations say when its time has come, and which section each train has entered. */
  const listen = (): void => {
    for (const { at, train, readyAt } of says) if (at <= state.t) {
      estimates[train] = readyAt
      note(label(train), readyAt <= state.t ? `${label(train)}: ready to leave` : `${label(train)}: new estimate, ready in about ${minutes(readyAt - state.t)} min`, DISPATCHER)
    }
    if (says.some(({ at }) => at <= state.t)) says = says.filter(({ at }) => at > state.t)
    for (const x of Object.values(state.trains)) if (x.stands === 'here') {
      const section = net.sectionAt(x.motion.head, x.direction)
      if (entered[x.id]?.section !== section) entered[x.id] = { section, at: state.t }
    }
  }
  /** What the railway's own views are told of who sits where: that somebody does. */
  const seats = (): Record<string, Seat> => Object.fromEntries([...sits].map(seat =>
    [seat, { holder: '', name: seat === DISPATCHER ? 'the dispatcher' : `the driver of ${label(seat)}`, since: 0 }]))
  const known = (): Known => ({ railway, country, seats: seats(), log: messages, trains, entered, estimates, paused: false })
  const dues = new Map(given.map(({ id, settings }) => [id, new Map(settings.timetable.map(stop => [stop.station, stop.at === undefined ? undefined : stop.at * 1_000]))]))
  /** The routes that set themselves: only such as a dispatcher could set, and by the same law. */
  const automatic = (): void => {
    const all = known()
    direct({
      railway, country, missed, due: train => dues.get(train)!, readyAt: train => estimates[train] ?? state.trains[train]!.readyAt,
      expected: train => forecast(all, state.trains[train]!, trains.get(train)!.settings),
      driven: train => state.trains[train]!.driver === 'automatic' || sits.has(train),
      set: route => railway.ask(route, AUTOMATIC) === undefined, takeBack: route => { railway.takeBack(route) },
    })
  }
  if (kept === undefined && given.some(({ settings }) => settings['on-the-way'] !== undefined)) railway.prepare(automatic)
  listen()
  return {
    railway,
    step: () => { railway.step(); listen(); if (!sits.has(DISPATCHER) && state.t % LOOKS_MS === 0) automatic() },
    taken: (seat, is) => {
      if (is === sits.has(seat)) return
      if (is) sits.add(seat); else sits.delete(seat)
      if (seat === DISPATCHER) return
      if (!is) railway.setDriver(seat, 'automatic')
      else if (state.trains[seat]!.driver !== 'hand') railway.setDriver(seat, 'hand')
    },
    say: (from, to, text) => { note(from === DISPATCHER ? 'the dispatcher' : label(from), text, to, from) },
    dispatcher: () => dispatcherView(known()),
    driver: train => driverView(known(), train),
    messages: () => messages,
    save: () => ({ line: markOfLine(net), railway: state, sits: [...sits], messages, said, entered, estimates, says, missed: [...missed] }),
  }
}
