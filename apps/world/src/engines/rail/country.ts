// A trip: the tracks a train takes between two stations, cut from the railway of the whole country. The country stands in two files
// that the line's definition names: the rails as the map has them, and the heights of the ground along them. Both are read through
// the session, never from a path. What is read and what is cut follows from the files and the two names alone, so it is held here by
// the files' checksums and the names, for every session that asks again.
import { createHash } from 'node:crypto'
import type { Read } from '@leitbild/scenario'
import { z } from 'zod'
import { createCountryNetwork, type CountryNetwork, type Station } from '../../plugins/railway/country/network.ts'
import { countryRailsSchema } from '../../plugins/railway/country/schema.ts'
import { findStation } from '../../plugins/railway/country/stations.ts'
import { findWays } from '../../plugins/railway/country/way.ts'
import { createNetwork, type Network } from '../../plugins/railway/engine/network.ts'
import { lineSchema } from '../../plugins/railway/line/schema.ts'
import type { Shape } from '../../plugins/railway/line/shape.ts'
import { cutTrip, type GroundOf } from '../../plugins/railway/line/trip.ts'

/** What is wrong with what a line says, and what to say instead. */
export class Wrong extends Error { constructor(why: string, readonly instead: string) { super(why) } }

/** A line ready for running, and how it lies in the country: with heights, bridges, tunnels and platforms. */
export type LineInUse = { readonly net: Network; readonly shape: Shape }

/** The heights of the ground along the rails. `of`: the file of rails they belong to. */
const heightsSchema = z.object({
  form: z.literal(1), about: z.string(), of: z.object({ date: z.string(), sha256: z.string().length(64) }).strict(), credit: z.string().min(1), every: z.number().positive(),
  /** The piece, and centimetres above the sea at even steps from its start to its end. */
  pieces: z.array(z.array(z.number().int()).min(3)),
}).strict()
type Country = { readonly net: CountryNetwork; readonly ground: GroundOf; readonly credit: string }

/** The two files by the last part of their names, whatever folder the definition says they lie in. */
const RAILS = 'rails.json', HEIGHTS = 'rail-heights.json'
const named = (read: Read, last: string): string => {
  const file = read.files.find(name => name === last || name.endsWith(`/${last}`))
  if (file === undefined) throw new Error(`the definition of the line names no file ${last}, and a trip is cut from the railway of the country`)
  return file
}
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const countryOf = (rails: Uint8Array, heights: Uint8Array, mark: string): Country => {
  const text = new TextDecoder(), high = heightsSchema.parse(JSON.parse(text.decode(heights)))
  if (high.of.sha256 !== mark) throw new Error('the heights belong to another file of the railway than the one beside them')
  const rows = new Map(high.pieces.map(row => [row[0]!, Float64Array.from(row.slice(1), cm => cm / 100)]))
  return { net: createCountryNetwork(countryRailsSchema.parse(JSON.parse(text.decode(rails)))), ground: piece => rows.get(piece), credit: high.credit }
}
const stationOf = ({ net }: Country, name: string): Station => {
  const found = findStation(net, name)
  if (found.is === 'one') return found.station
  const where = ({ name: is, code, lon, lat }: Station): string => `${is}${code === undefined ? '' : `, code ${code}`} at ${(lat / 1e7).toFixed(3)} north, ${(lon / 1e7).toFixed(3)} east`
  if (found.is === 'several') throw new Wrong(`several places on the railway are called ${name}, and the map cannot tell which is meant`,
    `It could be ${found.stations.map(where).join('; or ')}. Say the one that is meant by its code or by another of its names.`)
  throw new Wrong(`the railway has no station ${name}`, found.like.length === 0 ? 'Say a station by its name on the map, as Oslo S.' : `Perhaps ${found.like.join(', ')}.`)
}

/** Countries and trips kept at hand; an older one is read or cut again when it is asked for. */
const COUNTRIES = 2, TRIPS = 12
const countries = new Map<string, Country>(), trips = new Map<string, LineInUse>()
const kept = <T>(all: Map<string, T>, name: string, most: number, makes: () => T): T => {
  const had = all.get(name)
  if (had !== undefined) return had
  const made = makes()
  all.set(name, made)
  if (all.size > most) all.delete(all.keys().next().value!)
  return made
}

/** The line from one station to another, by their names on the map. A fault is told in words: no such station, several, or no way. */
export const tripOf = async (read: Read, from: string, to: string): Promise<LineInUse> => {
  const [rails, heights] = await Promise.all([read.file(named(read, RAILS)), read.file(named(read, HEIGHTS))]), mark = sha256(rails), edition = `${mark} ${sha256(heights)}`
  return kept(trips, JSON.stringify([edition, from, to]), TRIPS, () => {
    const country = kept(countries, edition, COUNTRIES, () => countryOf(rails, heights, mark))
    const answer = findWays(country.net, stationOf(country, from), stationOf(country, to))
    if (answer.is === 'none') throw new Error(answer.why)
    const { line, shape } = cutTrip(country.net, answer.ways[0]!, country.ground)
    return { net: createNetwork(lineSchema.parse({ ...line, attribution: `${line.attribution} ${country.credit}.` })), shape }
  })
}
