// The railway of Norway as World reads it: the published files beside the map squares the roads come from (made by Synergon's
// apps/synergon/worlds/norway/bake/rails.ts and rail-heights.ts), read whole on first use and kept.
import { z } from 'zod'
import { COMPONENT_SITE } from '../../../core/external-screens.ts'
import type { GroundOf } from '../line/trip.ts'
import { createCountryNetwork, type CountryNetwork } from './network.ts'
import { countryRailsSchema } from './schema.ts'

/** The edition of the files. An edition is never changed once published, so a trip cut from it is the same line for ever. */
export const RAILWAY_EDITION = 'norway-railway-20261008'
/** Between which stations this edition holds the ground's heights, both ways; a trip that leaves that stretch is refused. */
export const RAILWAY_REACH = 'Oslo S and Halden, by Ski, Moss and Fredrikstad'
export const railHeightsSchema = z.object({
  form: z.literal(1), about: z.string(), of: z.object({ date: z.string(), sha256: z.string().length(64) }).strict(), credit: z.string().min(1), every: z.number().positive(),
  /** The piece, and centimetres above the sea at even steps from its start to its end. */
  pieces: z.array(z.array(z.number().int()).min(3)),
}).strict()
export interface Railway { readonly edition: string; readonly net: CountryNetwork; readonly ground: GroundOf; readonly heightsCredit: string }

const TRIES = 4, PATIENCE_MS = 60_000
/** Reads a file of the edition, over the net, or from a folder on this machine where files that are not published yet are tried. */
export const readFile = (folder = process.env.WORLD_RAILWAY_FOLDER, get: (url: string, init: RequestInit) => Promise<Response> = fetch) => async (name: string): Promise<string> => {
  if (folder !== undefined) return await Bun.file(`${folder}/${name}`).text()
  let why = ''
  for (let n = 0; n < TRIES; n++) {
    if (n > 0) await Bun.sleep(500 * 2 ** n)
    try {
      const answer = await get(`${COMPONENT_SITE}/maps/${RAILWAY_EDITION}/${name}`, { signal: AbortSignal.timeout(PATIENCE_MS) })
      if (answer.ok) return await answer.text()
      why = `answer ${answer.status}`; await answer.body?.cancel()
      if (answer.status === 404) break
    } catch (error) { why = error instanceof Error ? error.message : String(error) }
  }
  throw new Error(`the railway of the country could not be read (${name}: ${why})`)
}
export const railwayOf = async (read: (name: string) => Promise<string>, edition = RAILWAY_EDITION): Promise<Railway> => {
  const [rails, heights] = await Promise.all([read('rails.json'), read('rail-heights.json')]), h = railHeightsSchema.parse(JSON.parse(heights))
  if (new Bun.CryptoHasher('sha256').update(rails).digest('hex') !== h.of.sha256) throw new Error('the heights belong to another file of the railway than the one beside them')
  const rows = new Map(h.pieces.map(row => [row[0]!, Float64Array.from(row.slice(1), cm => cm / 100)]))
  return { edition, net: createCountryNetwork(countryRailsSchema.parse(JSON.parse(rails))), ground: piece => rows.get(piece), heightsCredit: h.credit }
}
