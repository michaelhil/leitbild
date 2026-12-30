// What a vessel's parameters say, as the law of the sea package holds it: its figures, and its route on a flat sheet.
// Where they do not make a vessel that sails, this fails with the reason in words.
import { figures, type Figures, type LonLat, type Route, routeFaults, routeOf, type Work } from '@leitbild/sea'
import type { Data, Named } from '@leitbild/scenario'
import { z } from 'zod'

const point = z.object({
  at: z.object({ lon: z.number().min(-180).max(180), lat: z.number().min(-90).max(90) }).strict(),
  knots: z.number().positive().max(60).optional(),
  berth: z.object({ name: z.string().trim().min(1).max(60), out: z.number().min(0).lt(360), lies: z.number().min(0).max(86_400) }).strict().optional(),
}).strict()
const written = z.object({ points: z.array(point).min(2).max(100) }).strict()

export type Sailing = {
  readonly f: Figures; readonly origin: LonLat; readonly route: Route
  /** The name of the berth at each point of the route that has one. */
  readonly berths: readonly (string | undefined)[]
  /** The same for the same route and no other: a voyage says which route it is of. */
  readonly mark: string
}

/** `work`: what is left for this route, where several are tried together. */
export const sailingOf = (parameters: Named<Data>, work?: Work): Sailing => {
  const read = written.safeParse(parameters.route)
  if (!read.success) throw new Error(`its route is not written as a route: ${z.prettifyError(read.error)}`)
  const { points } = read.data, berths = points.map(({ berth }) => berth?.name), names = berths.filter(name => name !== undefined)
  if (new Set(names).size < names.length) throw new Error('each berth of its route needs a name of its own')
  const said = (name: string, by = 1): number | undefined => { const n = parameters[name]; return typeof n === 'number' ? n * by : undefined }
  // Not a number where a needed one is not set: the law then says which it is.
  const needed = (name: string, by = 1): number => said(name, by) ?? NaN
  const f = figures({
    length: needed('length'), width: needed('width'), displacement: needed('displacement'), 'top-speed': needed('top-speed', 1 / 3.6), power: needed('power', 1_000),
    'service-speed': said('service-speed', 1 / 3.6), 'reversal-time': said('reversal-time'),
    draught: said('draught'), 'thruster-pull': said('thruster-pull', 1_000), 'thruster-place': said('thruster-place'),
  })
  const origin = points[0]!.at
  const places = points.map(({ at, knots, berth }) => ({ at: [at.lon, at.lat] as const, knots, berth: berth && { out: berth.out, stands: berth.lies } }))
  const route = routeOf(origin, places, said('service-speed', 1 / 3.6) ?? f.top)
  const faults = routeFaults(f, route, work)
  if (faults.length > 0) throw new Error(`its route cannot be sailed: ${faults.join('; ')}`)
  return { f, origin, route, berths, mark: Bun.hash(JSON.stringify([origin, route])).toString(36) }
}
