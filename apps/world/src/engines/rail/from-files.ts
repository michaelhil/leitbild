// What the railway's engine works out of its two large files: the railway of the whole country, made once for every session, and the
// tracks a train takes between two stations, cut from it. The session server does this in its one worker for all sessions; what comes out
// is plain data. The country stands in two files that the line's definition names: the rails as the map has them, and the heights of the
// ground along them.
import { createHash } from 'node:crypto'
import type { Refusal } from '@leitbild/scenario'
import { z } from 'zod'
import { createCountryNetwork, type CountryNetwork, type Station } from '../../plugins/railway/country/network.ts'
import { countryRailsSchema } from '../../plugins/railway/country/schema.ts'
import { findStation } from '../../plugins/railway/country/stations.ts'
import { findWays } from '../../plugins/railway/country/way.ts'
import { type Line, lineSchema } from '../../plugins/railway/line/schema.ts'
import type { Shape } from '../../plugins/railway/line/shape.ts'
import { cutTrip, type GroundOf } from '../../plugins/railway/line/trip.ts'
import type { Files } from '../ask-files.ts'

/** Two stations by their names on the map. */
export type Trip = { readonly from: string; readonly to: string }
/** The line between them, checked, and how it lies in the country: with heights, bridges, tunnels and platforms. */
export type Cut = { readonly line: Line; readonly shape: Shape }

/** The heights of the ground along the rails. `of`: the file of rails they belong to. */
const heightsSchema = z.object({
  form: z.literal(1), about: z.string(), of: z.object({ date: z.string(), sha256: z.string().length(64) }).strict(), credit: z.string().min(1), every: z.number().positive(),
  /** The piece, and centimetres above the sea at even steps from its start to its end. */
  pieces: z.array(z.array(z.number().int()).min(3)),
}).strict()
type Country = { readonly net: CountryNetwork; readonly ground: GroundOf; readonly credit: string }

/** The two files by the last part of their names, whatever folder the definition says they lie in. */
const RAILS = 'rails.json', HEIGHTS = 'rail-heights.json'
const named = (files: readonly string[], last: string): string => {
  const file = files.find(name => name === last || name.endsWith(`/${last}`))
  if (file === undefined) throw new Error(`the definition of the line names no file ${last}, and a trip is cut from the railway of the country`)
  return file
}
const countryOf = (rails: Uint8Array, heights: Uint8Array): Country => {
  const text = new TextDecoder(), high = heightsSchema.parse(JSON.parse(text.decode(heights)))
  if (high.of.sha256 !== createHash('sha256').update(rails).digest('hex')) throw new Error('the heights belong to another file of the railway than the one beside them')
  const rows = new Map(high.pieces.map(row => [row[0]!, Float64Array.from(row.slice(1), cm => cm / 100)]))
  return { net: createCountryNetwork(countryRailsSchema.parse(JSON.parse(text.decode(rails)))), ground: piece => rows.get(piece), credit: high.credit }
}

const no = (why: string, instead: string): Refusal => ({ done: false, why, instead })
const stationOf = ({ net }: Country, name: string): Station | Refusal => {
  const found = findStation(net, name)
  if (found.is === 'one') return found.station
  const where = ({ name: is, code, lon, lat }: Station): string => `${is}${code === undefined ? '' : `, code ${code}`} at ${(lat / 1e7).toFixed(3)} north, ${(lon / 1e7).toFixed(3)} east`
  if (found.is === 'several') return no(`several places on the railway are called ${name}, and the map cannot tell which is meant`,
    `It could be ${found.stations.map(where).join('; or ')}. Say the one that is meant by its code or by another of its names.`)
  return no(`the railway has no station ${name}`, found.like.length === 0 ? 'Say a station by its name on the map, as Oslo S.' : `Perhaps ${found.like.join(', ')}.`)
}

/** Trips kept at hand; an older one is cut again when it is asked for. */
const TRIPS = 12

/** The country, made once of the two files; then the line from one station to another, or in words why there is none: no such station,
 *  several of the name, or no way between them. A file that is missing, or heights of another file of rails, fail here. */
export const fromFiles = async ({ files, file }: Files): Promise<(asked: Trip) => Cut | Refusal> => {
  const [rails, heights] = await Promise.all([file(named(files, RAILS)), file(named(files, HEIGHTS))]), country = countryOf(rails, heights)
  const trips = new Map<string, Cut>()
  return ({ from, to }) => {
    const name = JSON.stringify([from, to]), had = trips.get(name)
    if (had !== undefined) return had
    const starts = stationOf(country, from), ends = 'done' in starts ? starts : stationOf(country, to)
    if ('done' in starts) return starts
    if ('done' in ends) return ends
    const answer = findWays(country.net, starts, ends)
    if (answer.is === 'none') return no(answer.why, 'Say two stations that the railway joins.')
    const { line, shape } = cutTrip(country.net, answer.ways[0]!, country.ground)
    const cut = { line: lineSchema.parse({ ...line, attribution: `${line.attribution} ${country.credit}.` }), shape }
    trips.set(name, cut)
    if (trips.size > TRIPS) trips.delete(trips.keys().next().value!)
    return cut
  }
}
