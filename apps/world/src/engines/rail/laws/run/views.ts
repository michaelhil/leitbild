import type { Country } from '../engine/country.ts'
import type { Aspect, DistantAspect } from '../engine/interlocking.ts'
import type { Railway, TrainState } from '../engine/railway.ts'
import { DISPATCHER, type LogEntry, type Seat, type TrainSettings } from '../model.ts'
import { forecast, type Forecast } from './forecast.ts'

/** What each seat sees, worked out from the running railway: what a view must not tell is left out here, not hidden on the page. */
export interface Known {
  readonly railway: Railway
  readonly country: Country
  readonly seats: Readonly<Record<string, Seat>>
  readonly log: ReadonlyArray<LogEntry>
  readonly trains: ReadonlyMap<string, { readonly label: string; readonly settings: TrainSettings }>
  /** When each train was first seen in the section its head is in, ms of the run. */
  readonly entered: Readonly<Record<string, { readonly section: string; readonly at: number }>>
  /** What was last said about when a train is ready, ms of the run. */
  readonly estimates: Readonly<Record<string, number>>
  readonly paused: boolean
}
const MESSAGES = 30
const messagesFor = (known: Known, seat: string): LogEntry[] => known.log.filter(entry => entry.to === seat || entry.from === seat).slice(-MESSAGES)

export interface LineView {
  readonly id: string; readonly label: string; readonly about: string; readonly attribution: string
  readonly stations: ReadonlyArray<{ id: string; label: string; km: number }>
  /** Where trains stop too, at a platform without signals of its own. */
  readonly halts: ReadonlyArray<{ id: string; label: string; km: number }>
  readonly tracks: ReadonlyArray<{ id: string; km: number; lengthM: number; station?: string | undefined; number?: string | undefined }>
  readonly points: ReadonlyArray<{ id: string; label: string; station: string; opens: 'down' | 'up'; stem: string; main: string; side: string }>
  readonly sections: ReadonlyArray<{ id: string; label: string; kind: string; parts: ReadonlyArray<{ track: string; from: number; to: number }> }>
  readonly signals: ReadonlyArray<{ id: string; label: string; station: string; kind: 'entry' | 'exit' | 'end'; direction: 'down' | 'up'; track: string; at: number }>
  readonly crossings: ReadonlyArray<{ id: string; label: string; track: string; at: number }>
  readonly routes: ReadonlyArray<{ id: string; from: string; to: string; label: string }>
}
export const lineView = ({ net }: Railway): LineView => ({
  id: net.line.id, label: net.line.label, about: net.line.about, attribution: net.line.attribution, stations: net.line.stations, halts: net.halts.map(({ id, label, km }) => ({ id, label, km })), points: net.line.points, sections: net.line.sections, crossings: net.line.crossings,
  tracks: net.line.tracks.map(({ id, km, lengthM, station, number }) => ({ id, km, lengthM, ...(station === undefined ? {} : { station }), ...(number === undefined ? {} : { number }) })),
  signals: net.line.signals.map(({ id, label, station, kind, direction, track, at }) => ({ id, label, station, kind, direction, track, at })),
  routes: net.routes.map(r => ({ id: r.id, from: r.from.id, to: r.to.id, label: `${r.from.label} to ${r.to.label}` })),
})

/** Who sits there. The mark itself is not among the answers; like the name, it is a claim and no secret. */
export interface SeatView { readonly name: string; readonly mine: boolean }
const seatView = (seat: Seat | undefined, holder: string | undefined): SeatView | null => seat === undefined ? null : { name: seat.name, mine: seat.holder === holder }

export interface DispatcherView {
  readonly t: number; readonly paused: boolean
  readonly seat: SeatView | null
  readonly sections: Readonly<Record<string, { readonly state: 'free' | 'set' | 'safety' | 'taken' | 'closed'; readonly trains: ReadonlyArray<string>; readonly who?: string; readonly why?: string }>>
  readonly points: Readonly<Record<string, 'main' | 'side' | 'moving'>>
  readonly signals: Readonly<Record<string, Aspect>>
  readonly crossings: Readonly<Record<string, string>>
  readonly routes: ReadonlyArray<{ readonly id: string; readonly state: string; readonly by: string; readonly untilMs?: number }>
  readonly trains: ReadonlyArray<{ readonly id: string; readonly label: string; readonly direction: 'down' | 'up'; readonly here: boolean; readonly section: string | null; readonly driver: string; readonly held: boolean; readonly stands: string | null; readonly forecast: ReadonlyArray<Forecast> }>
  readonly messages: ReadonlyArray<LogEntry>
  readonly alarms: ReadonlyArray<{ readonly id: string; readonly text: string; readonly severity: 'warning' | 'critical' }>
}
const blockedAlarm = (trains: ReadonlyArray<string>): DispatcherView['alarms'] => trains.length === 0 ? [] : [{ id: 'blocked', severity: 'critical', text: `${trains.join(', ')} cannot go on: trains that cannot move either stand on every way ahead. Begin the scene again` }]
export const alarmsOf = (railway: Railway, label: (train: string) => string): DispatcherView['alarms'] => [...blockedAlarm(railway.blocked().map(label)), ...Object.values(railway.state.trains).flatMap((x): DispatcherView['alarms'][number][] => [
  ...(x.stands === 'coming' && railway.state.t >= x.comesAt ? [{ id: `${x.id}:waits`, text: `${label(x.id)} cannot come onto the line: its track is taken or set for another train`, severity: 'warning' as const }] : []),
  ...(x.stuck === undefined ? [] : [{ id: `${x.id}:stuck`, text: `${label(x.id)} cannot go on: it has run into ${x.stuck}. Begin the scene again`, severity: 'critical' as const }]),
  ...(x.stop.past === undefined ? [] : [railway.net.signal(x.stop.past).kind === 'end'
    ? { id: `${x.id}:past`, text: `${label(x.id)} has passed the last signal of the line; its run ends here`, severity: 'warning' as const }
    : { id: `${x.id}:past`, text: `${label(x.id)} stands past ${railway.net.signal(x.stop.past).label} without leave`, severity: 'critical' as const }]),
  ...(x.awake.state === 'brakes' ? [{ id: `${x.id}:awake`, text: `${label(x.id)} has braked by itself: nobody touched its controls`, severity: 'warning' as const }] : []),
])]
export const dispatcherView = (known: Known, holder?: string): DispatcherView => {
  const { railway: r, trains } = known, { net, state } = r, occupied = r.occupied(), label = (id: string): string => trains.get(id)?.label ?? id
  const seat = known.seats[DISPATCHER]
  return {
    t: state.t, paused: known.paused, seat: seatView(seat, holder),
    sections: Object.fromEntries(net.line.sections.map(({ id }) => {
      const there = [...occupied.get(id) ?? []].map(label), hold = state.interlocking.holds[id]
      return [id, { state: there.length > 0 ? 'taken' : hold === undefined ? 'free' : hold.by === 'route' ? 'set' : hold.by, trains: there, ...(hold === undefined ? {} : { who: hold.who }), ...(hold?.why === undefined ? {} : { why: hold.why }) }]
    })),
    points: Object.fromEntries(Object.entries(state.interlocking.points).map(([id, p]) => [id, p.lies ?? 'moving'])),
    signals: Object.fromEntries(net.line.signals.map(s => [s.id, r.aspect(s.id)])),
    crossings: Object.fromEntries(Object.entries(state.interlocking.crossings).map(([id, c]) => [id, c.state])),
    routes: Object.values(state.interlocking.routes).map(route => ({ id: route.id, state: route.state, by: route.who, ...(route.until === undefined ? {} : { untilMs: route.until }) })),
    trains: [...trains].map(([id, train]) => {
      const x = state.trains[id]!, at = known.entered[id], inside = at === undefined || x.stands !== 'here' ? undefined : net.section(at.section)
      // A station on whose track the train is known to be is not expected any more: it is there.
      const there = inside?.kind === 'track' ? inside.station : undefined
      // Its run ends at the last station or halt of its timetable: it is expected no farther.
      const ends = train.settings.timetable.at(-1)?.station, endKm = ends === undefined ? undefined : net.stop(ends).km, sign = x.direction === 'down' ? 1 : -1
      return {
        id, label: train.label, direction: x.direction, here: x.stands === 'here', section: x.stands === 'here' ? at?.section ?? null : null,
        driver: known.seats[id]?.name ?? (x.driver === 'automatic' ? 'automatic' : 'nobody yet'), held: x.held,
        stands: x.stuck !== undefined ? 'stuck' : x.stop.past !== undefined ? 'past a signal at stop' : null,
        forecast: forecast(known, x, train.settings).filter(f => f.station !== there && (endKm === undefined || (net.stop(f.station).km - endKm) * sign <= 0)),
      }
    }),
    messages: messagesFor(known, DISPATCHER), alarms: alarmsOf(r, label),
  }
}

/** km a train's front may be past the middle of a station while the train still stands there. */
const THERE_KM = 0.4
/** m ahead that a driver looks up the next speed: enough to brake gently from the line's highest to its lowest. */
const BOOK_M = 2_000
/** m at which a signal looks half as large as beside it. */
const LOOKS_HALF_M = 60
export interface TimetableRow { readonly station: string; readonly at: number | null; readonly stops: boolean }
export interface DriverView {
  readonly t: number; readonly paused: boolean; readonly train: string; readonly label: string
  readonly seat: SeatView | null
  /** Who directs the trains, by name; nobody: the automatic dispatcher does. */
  readonly dispatcher: string | null
  readonly here: boolean; readonly speedKmh: number; readonly limitKmh: number; readonly notch: number; /** How far its levers that go back by themselves are moved, 1 full power to -1 full brake, while somebody holds one. */ readonly pushed?: number; /** km/h it keeps since they were let go. */ readonly keepsKmh?: number; readonly brake: number; readonly driver: 'hand' | 'automatic'
  /** To the tenth, as the posts beside the line say. */
  readonly km: number | null
  /** What the train stop holds the train to at the next signal, km/h, as the last lamps told it; `creepKmh`: what it lets a train do up to a signal it takes for red. */
  readonly stop: { readonly state: TrainState['stop']['state']; readonly shows: number | null; readonly creepKmh: number; readonly past: boolean }
  readonly awake: TrainState['awake']['state']
  /** Where the train stands to change ends: s until the driver is at the other end, or null before setting off. Null: it does not stand there. */
  readonly turn: { readonly leftS: number | null } | null
  readonly stuck: string | null
  /** The nearest lamps in sight. No figure says how far off they are: `size` is how large the main signal looks, 1 beside it, as an eye would see it grow. */
  readonly lamps: { readonly main: { readonly label: string; readonly kind: 'entry' | 'exit'; readonly aspect: Aspect; readonly size: number } | null; readonly distant: { readonly label: string; readonly aspect: DistantAspect } | null }
  /** The next change of the speed allowed: a driver has it from the line's book, with its place. */
  readonly board: { readonly kmh: number; readonly km: number } | null
  /** `at`: seconds of the run at which it is due there, if anybody said; `stops`: it stops there. */
  readonly timetable: ReadonlyArray<TimetableRow>
  /** The next station of the timetable, and how far it is by the posts beside the line. */
  readonly next: TimetableRow & { readonly km: number } | null
  readonly messages: ReadonlyArray<LogEntry>
}
export const driverView = (known: Known, id: string, holder?: string): DriverView => {
  const { railway: r, country } = known, x = r.state.trains[id], own = known.trains.get(id)
  if (x === undefined || own === undefined) throw new Error(`there is no train ${id}`)
  const seat = known.seats[id], here = x.stands === 'here', sight = here ? r.ahead(id, country.sightM) : undefined, sign = x.direction === 'down' ? 1 : -1
  // The end of the line as we have it looks to a driver like any exit signal: it never clears.
  const main = sight?.signals[0]
  let distant: DriverView['lamps']['distant'] = null, board: DriverView['board'] = null
  for (const s of sight?.stretches ?? []) {
    const ahead = (at: number): boolean => at >= s.from && at <= s.to && (at - x.motion.head.at) * sign > 0 || s.track !== x.motion.head.track && at >= s.from && at <= s.to
    for (const signal of r.net.line.signals) {
      if (distant !== null || signal.direction !== x.direction || signal.distant === undefined) continue
      const at = 'mast' in signal.distant ? r.net.signal(signal.distant.mast) : signal.distant
      if (at.track !== s.track || !ahead(at.at)) continue
      const aspect = r.distant(signal.id)
      // The mast of a main signal carries lamps for where its route leads to.
      if ('mast' in signal.distant) { const set = r.interlocking.routeFrom(signal.distant.mast); if (set === undefined || r.net.route(set.id).to.id !== signal.id) continue }
      distant = { label: signal.label, aspect }
    }
  }
  let far = 0
  for (const s of here ? r.ahead(id, BOOK_M).stretches : []) {
    const { speeds, lengthM } = r.net.track(s.track), down = x.direction === 'down', places = speeds.map(([from, kmh], n) => ({ kmh, at: down ? from : speeds[n + 1]?.[0] ?? lengthM })).filter(o => o.at >= s.from && o.at <= s.to)
    for (const { kmh, at } of down ? places : places.reverse()) {
      const metres = far + (down ? at - s.from : s.to - at)
      if (board === null && metres > 0 && kmh !== r.limit(id)) board = { kmh, km: Math.round(metres / 100) / 10 }
    }
    far += s.to - s.from
  }
  const km = here ? r.net.km(x.motion.head) : null
  const timetable = own.settings.timetable.map(({ station, at, stands }, k, all): TimetableRow => ({ station, at: at ?? null, stops: stands !== undefined || k === all.length - 1 }))
  /** The train has changed ends there: it stands in the same station still, and has done with it. */
  const leftBehind = (stop: string): boolean => r.net.tracksAt(stop).some(t => r.net.turnAt(t.id) !== undefined && km! > t.km + t.lengthM / 1_000)
  const next = km === null ? undefined : timetable.map(stop => ({ ...stop, km: (r.net.stop(stop.station).km - km) * sign })).find(stop => stop.km > -THERE_KM && !leftBehind(stop.station))
  return {
    t: r.state.t, paused: known.paused, train: id, label: own.label, seat: seatView(seat, holder), dispatcher: known.seats[DISPATCHER]?.name ?? null, here, driver: x.driver,
    speedKmh: Math.round(x.motion.speed * 36) / 10, limitKmh: here ? r.limit(id) : 0, notch: x.notch, ...(x.levers === undefined ? {} : { pushed: x.levers.brake > 0 ? -x.levers.brake : x.levers.go }), ...(x.keeps === undefined ? {} : { keepsKmh: Math.round(x.keeps * 36) / 10 }), brake: Math.round(x.motion.brake * 100) / 100,
    km: km === null ? null : Math.round(km * 10) / 10,
    stop: { state: x.stop.state, shows: x.stop.watches?.kmh ?? null, creepKmh: country.trainStop.creepKmh, past: x.stop.past !== undefined }, awake: x.awake.state, stuck: x.stuck ?? null,
    turn: x.turnsUntil !== undefined ? { leftS: Math.ceil((x.turnsUntil - r.state.t) / 1_000) } : here && r.canTurn(id) === undefined ? { leftS: null } : null,
    lamps: { main: main === undefined ? null : { label: main.signal.label, kind: main.signal.kind === 'entry' ? 'entry' : 'exit', aspect: r.aspect(main.signal.id), size: Math.round(100 / (1 + main.metres / LOOKS_HALF_M)) / 100 }, distant }, board,
    timetable, next: next === undefined ? null : { ...next, km: Math.max(0, Math.round(next.km * 10) / 10) }, messages: messagesFor(known, id),
  }
}
