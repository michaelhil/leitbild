// What a look tells of the line, of what stands on it and of its trains, worked out from the railway's own views of a run: what a
// dispatcher does not know, and what a driver could not see, those views leave out.
import type { Data, Named, Read, Variables } from '@leitbild/scenario'
import type { LogEntry } from '../../plugins/railway/model.ts'
import { lineView } from '../../plugins/railway/run/views.ts'
import { atTheDesk, headingOf, placed, rounded } from './built.ts'
import { devicesSay } from './cab.ts'
import type { Shape } from '../../plugins/railway/line/shape.ts'
import { sightView } from '../../plugins/railway/run/sight.ts'
import { toldTracks } from '../../plugins/railway/run/told-tracks.ts'
import { DISPATCHER, type Run } from './run.ts'
import { tracksOn } from './tracks.ts'
import type { Train } from './trains.ts'

/** How many messages a desk still has. */
const MESSAGES = 30
type Alarm = { readonly text: string; readonly since: number }

/** Every variable of the line and of all it moves. `from`: the time of the session at which the run began. Null: not set. */
export const variablesOf = (run: Run, trains: readonly Train[], read: Read, from: number, shape: Shape): Variables => {
  const { engine } = read, { railway } = run, { net, state } = railway, view = run.dispatcher(), has = read.component(engine)!.variables
  const time = (ms: number): number => Math.round(ms / 1_000 + from), metres = (km: number): number => Math.round(km * 1_000)
  const called = (at: string | undefined, other: string): string =>
    (at === DISPATCHER ? 'the dispatcher' : trains.find(train => train.id === at)?.label ?? other)
  const messages = (all: readonly LogEntry[]): Data =>
    ({ list: all.map(({ t, from: by, to, who, text }) => {
      const from = called(by, who)
      // A station that speaks for a train begins with its name, which stands under "from" already.
      return { time: time(t), from, to: called(to, ''), text: by === undefined && text.startsWith(`${from}: `) ? text.slice(from.length + 2) : text }
    }) })
  const said = run.messages()
  const signalNow = (id: string): Named<Data> => {
    const set = railway.interlocking.routeFrom(id), to = set === undefined ? null : `${engine}/signals/${net.route(set.id).to.id}`
    return { shows: railway.aspect(id), 'distant shows': railway.distant(id), route: set?.state ?? null, 'route to': to }
  }
  const lineNow = (): Named<Data> => {
    const before = (has.alarms as { readonly list?: readonly Alarm[] } | null | undefined)?.list ?? []
    const since = (text: string): number => before.find(alarm => alarm.text === text)?.since ?? time(state.t)
    return {
      // What the run began from is not told on: it is given again when the session keeps or rests.
      ...(has.run === null ? {} : { run: null }),
      // Neither ever changes, so each is told once.
      ...(has.layout ? {} : { layout: lineView(railway) as unknown as Data }), ...(has.tracks ? {} : { tracks: tracksOn(net) }),
      routes: { list: view.routes.map(({ id, state: is, untilMs }) => {
        const { from: first, to } = net.route(id)
        return { from: first.id, to: to.id, is, ...(untilMs === undefined ? {} : { until: time(untilMs) }) }
      }) },
      alarms: { list: view.alarms.map(({ text, severity }) => ({ text, severity, since: since(text) })) },
      incidents: state.incidentCount, 'last incident': state.incidents.at(-1)?.text ?? null,
    }
  }
  const knownNow = ({ id, label }: Train, known: (typeof view.trains)[number]): Named<Data> => ({
    section: known.section === null ? null : `${engine}/sections/${known.section}`, waits: known.held, trouble: known.stands,
    driven: state.trains[id]!.driver === 'automatic' ? 'by itself' : known.driver === 'nobody yet' ? 'waits for a driver' : 'by hand',
    expected: { list: known.forecast.map(({ station, dueMs, expectedMs }) =>
      ({ station: net.stop(station).label, expected: time(expectedMs), due: dueMs === null ? null : time(dueMs) })) },
    messages: messages(said.filter(({ from: by, to, who }) => by === id || to === id || (by === undefined && who === label)).slice(-MESSAGES)),
  })
  const trainNow = ({ id, name }: Train): Named<Data> => {
    const x = state.trains[id]!, is = run.driver(id), { here, stuck, stop, lamps, next, board } = is
    const { track, at } = x.motion.head, back = x.direction === 'up', { station } = net.track(track), lies = toldTracks(net).place(track, at)
    return {
      ...(here ? { at: placed(net, track, at, back) } : {}), heading: here ? rounded(headingOf(net, track, at, back), 1) : null,
      does: !here ? 'not here yet' : stuck !== null ? 'stuck' : x.motion.speed > 0 ? 'runs' : 'stands', 'ran into': stuck,
      speed: is.speedKmh, 'speed allowed': is.limitKmh, handle: is.notch, brake: Math.min(1, is.brake), 'by hand': is.driver === 'hand',
      kilometre: is.km, station: !here || station === undefined ? null : net.stop(station).label,
      // The moment it is of goes by the run's own clock, which stands still with the session: whoever looks knows from the look whether it runs.
      sight: here ? { ...sightView(railway, shape, id, false), own: id } as unknown as Data : null, on: here ? lies.track : null, along: here ? rounded(lies.m, 1) : null,
      'train stop': stop.state, 'held to': stop.shows, 'creeps at': stop.creepKmh, 'past a stop': stop.past, vigilance: is.awake,
      'may turn': is.turn !== null && is.turn.leftS === null, 'turned at': x.turnsUntil === undefined ? null : time(x.turnsUntil),
      'main signal': lamps.main, 'distant signal': lamps.distant,
      'next speed': board === null ? null : { speed: board.kmh, 'to go': metres(board.km) },
      'next station': next === null ? null : {
        station: net.stop(next.station).label, 'to go': metres(next.km), stops: next.stops,
        last: next.station === is.timetable.at(-1)?.station, due: next.at === null ? null : Math.round(next.at + from),
      },
      ...(read.component(name)!.variables.stations ? {} : { stations: { list: is.timetable.map(({ station: stop, at: due, stops }) =>
        ({ station: net.stop(stop).label, due: due === null ? null : Math.round(due + from), stops })) } }),
      messages: messages(is.messages),
      'devices say': here ? devicesSay(is) : null,
    }
  }
  const all = <T>(name: string, of: Readonly<Record<string, T>>, tell: (is: T) => Named<Data>): [string, Named<Data>][] =>
    Object.entries(of).map(([id, is]) => [`${engine}/${name}/${id}`, tell(is)])
  return {
    [engine]: lineNow(),
    ...Object.fromEntries([
      ...net.line.signals.map(({ id }): [string, Named<Data>] => [`${engine}/signals/${id}`, signalNow(id)]),
      ...all('sections', view.sections, ({ state: use, trains: there, who, why }) => ({ use, trains: there, 'held by': who ?? null, why: why ?? null })),
      ...all('points', view.points, lies => ({ lies })),
      ...all('crossings', view.crossings, barriers => ({ barriers })),
      ...trains.flatMap((train, n): [string, Named<Data>][] =>
        [[atTheDesk(engine, train), knownNow(train, view.trains[n]!)], [train.name, trainNow(train)]]),
    ]),
  }
}
