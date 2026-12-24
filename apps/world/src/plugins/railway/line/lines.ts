import type { Station } from '../country/network.ts'
import type { Railway } from '../country/source.ts'
import { findStation } from '../country/stations.ts'
import { findWays } from '../country/way.ts'
import { createNetwork, type Network } from '../engine/network.ts'
import type { LINES, LineRef } from '../model.ts'
import { lineSchema } from './schema.ts'
import { shapeOf, type Shape } from './shape.ts'
import { cutTrip } from './trip.ts'
import sarpsborgHalden from './sarpsborg-halden.json'

/** The lines that come with the plugin, each made ready for running on first use. */
const files: Readonly<Record<typeof LINES[number], unknown>> = { 'sarpsborg-halden': sarpsborgHalden }
const ready = new Map<string, Network>()
export const networkOf = (line: typeof LINES[number]): Network => {
  const had = ready.get(line)
  if (had !== undefined) return had
  const net = createNetwork(lineSchema.parse(files[line]))
  ready.set(line, net); return net
}

/** A line of a scene, ready for running and for showing. */
export interface LineInUse { readonly net: Network; readonly shape: Shape }
export interface Lines {
  /** Which edition of the country's railway a trip is cut from now. */
  readonly edition: string
  readonly open: (ref: LineRef) => Promise<LineInUse>
  /** One that has been opened already, for whoever cannot wait. */
  readonly opened: (ref: LineRef) => LineInUse
}
/** Trips kept at hand; an older one is cut again when it is asked for. */
const KEPT = 12

const stationOf = ({ net }: Railway, name: string): Station => {
  const found = findStation(net, name)
  if (found.is === 'one') return found.station
  if (found.is === 'several') throw new Error(`several places on the railway are called ${name}; the map cannot tell which is meant`)
  throw new Error(`the railway has no station ${name}${found.like.length === 0 ? '' : `; perhaps ${found.like.join(', ')}`}`)
}
export const createLines = (edition: string, read: () => Promise<Railway>): Lines => {
  let country: Promise<Railway> | undefined
  const trips = new Map<string, LineInUse>(), nameOf = (ref: LineRef): string => JSON.stringify([ref.trip?.map, ref.trip?.from, ref.trip?.to])
  const kept = (ref: LineRef): LineInUse | undefined => ref.line !== undefined ? { net: networkOf(ref.line), shape: shapeOf(ref.line) } : trips.get(nameOf(ref))
  return {
    edition,
    open: async ref => {
      const had = kept(ref)
      if (had !== undefined) return had
      const { from, to, map } = ref.trip!
      if (map !== edition) throw new Error(`the trip was cut from another edition of the railway (${map}) than there is now (${edition})`)
      // What could not be read is asked for again by the next who needs it.
      country ??= read().catch((error: unknown) => { country = undefined; throw error })
      const railway = await country, answer = findWays(railway.net, stationOf(railway, from), stationOf(railway, to))
      if (answer.is === 'none') throw new Error(answer.why)
      // The first is the passengers'; where a train must turn round on it, another one that is offered beside it, which says what it does not pass.
      const { line, shape } = cutTrip(railway.net, answer.ways.find(way => way.turns.length === 0) ?? answer.ways[0]!, railway.ground), use = { net: createNetwork(lineSchema.parse({ ...line, attribution: `${line.attribution} ${railway.heightsCredit}.` })), shape }
      trips.set(nameOf(ref), use)
      if (trips.size > KEPT) trips.delete(trips.keys().next().value!)
      return use
    },
    opened: ref => kept(ref) ?? (() => { throw new Error('the line of the scene has not been opened') })(),
  }
}
