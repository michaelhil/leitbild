// What a railway line and its trains say of themselves, read into the words of the railway's law.
import type { Data, Read } from '@leitbild/scenario'
import type { Network } from '../../plugins/railway/engine/network.ts'
import { networkOf } from '../../plugins/railway/line/lines.ts'
import { shapeOf } from '../../plugins/railway/line/shape.ts'
import { faceEachOther } from '../../plugins/railway/run/automatic.ts'
import { beginsAt } from '../../plugins/railway/run/begins.ts'
import { LINES, trainSettingsSchema, type TrainSettings } from '../../plugins/railway/model.ts'
import { type LineInUse, tripOf } from './country.ts'
import type { RunTrain } from './run.ts'

/** A train: the name of its component, the id the law calls it by, the roles in it, from which it is driven, and what it says of itself. */
export type Train = RunTrain & { readonly name: string; readonly cabs: readonly string[]; readonly said: string }

/** Which line it is, as the line says it: one that is ready, or a trip from one station to another. */
type Said = { readonly line: string } | { readonly from: string; readonly to: string }
const saidOf = (read: Read): Said => {
  const { line, from, to } = read.component(read.engine)!.parameters, is = (x: Data | undefined): x is string => typeof x === 'string' && x.trim() !== ''
  if (is(line) && !is(from) && !is(to)) return { line }
  if (!is(line) && is(from) && is(to)) return { from: from.trim(), to: to.trim() }
  throw new Error(`say which line it is: either "line", one that is ready (${LINES.join(', ')}), or "from" and "to", two stations by their names on the map`)
}
/** What the line says of which it is, as one text: a run belongs to the line it began on. */
export const lineSaid = (read: Read): string => JSON.stringify(saidOf(read))
/** The line, ready for running. A trip is cut from the country's files, which are read only for one. */
export const lineOf = async (read: Read): Promise<LineInUse & { readonly trip?: { readonly from: string; readonly to: string } }> => {
  const said = saidOf(read)
  if ('from' in said) return { ...await tripOf(read, said.from, said.to), trip: said }
  const line = LINES.find(one => one === said.line)
  if (line === undefined) throw new Error(`there is no line "${said.line}" that is ready; there is ${LINES.join(', ')}`)
  return { net: networkOf(line), shape: shapeOf(line) }
}

export const rolesIn = (read: Read, name: string): readonly string[] =>
  read.component(name)!.contains.filter(inner => read.component(inner)?.taken !== undefined)
/** The roles a train is driven from: its cabs, and not its seats. */
export const cabsIn = (read: Read, name: string): readonly string[] => rolesIn(read, name).filter(role => read.component(role)!.ofs.includes('rail/cab'))
/** The component in a train that tells how the track lies ahead of it. */
export const trackOf = ({ name }: Pick<Train, 'name'>): string => `${name}/track`
/** The roles that direct the trains: those in the line. */
export const desksOf = (read: Read): readonly string[] => rolesIn(read, read.engine)
export const isTaken = (read: Read, roles: readonly string[]): boolean => roles.some(role => read.component(role)?.taken === true)

const NOT_OF_THE_LAW = new Set(['label', 'timetable'])
/** What a train says, checked; every fault is told in words with the train's name. */
const settingsOf = (name: string, parameters: { readonly [name: string]: Data }, net: Network): TrainSettings => {
  const wrong = (why: string): never => { throw new Error(`${name}: ${why}`) }
  const own = Object.fromEntries(Object.entries(parameters).filter(([one, is]) => !NOT_OF_THE_LAW.has(one) && is !== null))
  const list = (parameters.timetable as { readonly list?: Data } | null | undefined)?.list
  // The law knows the body that shows a train by its name within the library's railway.
  const shows = typeof own['described-by'] === 'string' ? { 'described-by': own['described-by'].split('/').at(-1)! } : {}
  const read = trainSettingsSchema.safeParse({ ...own, ...shows, ...(list === undefined ? {} : { timetable: list }) })
  if (!read.success) return wrong(read.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`).join('; '))
  const { timetable, ready, comes, driver, 'on-the-way': way } = read.data, stops = net.stops.map(stop => stop.id)
  for (const { station } of timetable) if (!stops.includes(station)) wrong(`the line has no station ${station}; it has ${stops.join(', ')}`)
  for (const { from, to } of net.line.turns ?? []) if (timetable.some(stop => stop.station === net.track(to).station))
    wrong(`${net.track(to).station} is where a train goes on from after it has changed ends; its stop there is called ${net.track(from).station}`)
  if (ready[1] < ready[0]) wrong('"ready" says the earliest time first')
  if (way !== undefined && (comes > 0 || ready[1] > 0 || driver === 'hand'))
    wrong('a train on its way runs from the beginning and drives itself: leave "comes", "ready" and "driver" out')
  return read.data
}
/** Two trains that are there from the beginning do not begin on one track, nor face to face where there is room for one. */
const apart = (trains: readonly Train[], net: Network): readonly Train[] => {
  const stand: (readonly [track: string, name: string])[] = []
  for (const { name, settings } of trains.filter(train => train.settings.comes === 0)) {
    const { track } = beginsAt(net, name, settings), other = stand.find(([there]) => there === track || faceEachOther(net, track, there))
    if (other !== undefined) throw new Error(`${name} and ${other[1]} begin where there is room for one train`)
    stand.push([track, name])
  }
  return trains
}
/** The trains beside the line and in it, in the order of their names. `from`: the time of the session at which the run began.
 *  `trip`: the line is a trip between these two stations, on which every train runs down. */
export const trainsOf = (read: Read, net: Network, from: number, trip?: { readonly from: string; readonly to: string }): readonly Train[] =>
  apart(read.moves.filter(name => read.component(name)!.ofs.includes('rail/train')).sort().map((name, n) => {
    const { parameters } = read.component(name)!, said = settingsOf(name, parameters, net)
    if (trip !== undefined && said.direction === 'up')
      throw new Error(`${name}: on a trip every train runs down, from ${trip.from} towards ${trip.to}; for one that runs the other way, turn the trip round`)
    // The law counts from when its run began; what a train says counts from the beginning of the session.
    const later = (time: number): number => Math.max(0, time - from)
    const settings: TrainSettings = {
      ...said, comes: later(said.comes), ready: [later(said.ready[0]), later(said.ready[1])],
      timetable: said.timetable.map(stop => (stop.at === undefined ? stop : { ...stop, at: stop.at - from })),
    }
    return { name, id: `train-${n + 1}`, label: String(parameters.label), settings, cabs: cabsIn(read, name), said: JSON.stringify(said) }
  }), net)
