import { begins, figures, fromLocal, KNOT, routeFaults, toLocal, type Figures, type LonLat, type Route, type Voyage } from '@leitbild/sea'
import { z } from 'zod'
import type { AdapterId, OperationalObject } from '../../core/model/index.ts'

export const maritimePluginId = 'maritime', maritimeRuntimeId = 'leitbild-maritime'
export const maritimeAdapterId = maritimeRuntimeId as AdapterId
/** The role it plays, and its word for it. */
export const VESSEL = 'vessel'

export const routePointSchema = z.object({
  at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).describe('Longitude, then latitude'),
  knots: z.number().positive().max(60).optional().describe('How fast it sails to this point at most, in knots; between two points the slower of the two holds. Left out: its service speed'),
  berth: z.object({
    name: z.string().trim().min(1).max(60).describe('What the place is called, such as Moss'),
    out: z.number().min(0).lt(360).describe('The way out to sea along the berth, degrees from true north. The vessel lies along it and comes and goes along it'),
    stands: z.number().min(0).max(86_400).describe('Seconds it lies there before it leaves'),
  }).strict().optional().describe('A place to lie at; at is then where the middle of the vessel lies. Without it the vessel sails by'),
}).strict()
export const vesselSettingsSchema = z.object({
  'described-by': z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}$/).optional().describe('The shared component that shows it'),
  length: z.number().positive(), width: z.number().positive(), displacement: z.number().positive(), 'top-speed': z.number().positive(), 'service-speed': z.number().positive(), power: z.number().positive(),
  route: z.array(routePointSchema).min(2).max(100).describe('Its way over the water, from the berth where it lies when the scene begins, with its bow pointing out, to a berth at the end. The first point after a berth, and the last before one, lies on the berth\'s own line, at least four of the vessel\'s lengths out'),
  back: z.boolean().default(true).describe('true: at the end of the route it goes back the same way, and so on; it never turns round, so it goes back stern first. false: it stays at the end'),
}).strict()
export type VesselSettings = z.infer<typeof vesselSettingsSchema>

/** A vessel as the law sails it, on a flat sheet about the first point of its route. */
export interface Sailing { readonly f: Figures; readonly origin: LonLat; readonly route: Route }
const lonLat = ([lon, lat]: readonly [number, number]): LonLat => ({ lon, lat })
export const sailingOf = (s: VesselSettings): Sailing => {
  const f = figures({ length: s.length, width: s.width, displacement: s.displacement, 'top-speed': s['top-speed'] / 3.6, 'service-speed': s['service-speed'] / 3.6, power: s.power * 1_000 }), origin = lonLat(s.route[0]!.at)
  return { f, origin, route: { back: s.back, points: s.route.map(({ at, knots, berth }) => ({ ...toLocal(origin, lonLat(at)), speed: knots === undefined ? s['service-speed'] / 3.6 : knots * KNOT, ...(berth === undefined ? {} : { berth: { out: berth.out, stands: berth.stands } }) })) } }
}
/** What is wrong with a vessel's route, in words. */
export const faultsOf = ({ f, route }: Sailing): string[] => routeFaults(f, route)
export const beginning = ({ f, route }: Sailing): Voyage => begins(f, route, route.points[0]!.berth!.out)
export const placeOf = ({ origin }: Sailing, at: { readonly east: number; readonly north: number }): LonLat => fromLocal(origin, at)

export const DOES = ['lies', 'guided-out', 'sails', 'guided-in', 'stopped'] as const
export const vesselDataSchema = z.object({
  type: z.literal('vessel'), settings: vesselSettingsSchema,
  now: z.object({
    does: z.enum(DOES),
    /** The berth it lies at, comes from or goes to. */
    berth: z.string(),
    /** Where it has stopped, why. */
    why: z.string().optional(),
  }).strict(),
}).strict()
export type VesselData = z.infer<typeof vesselDataSchema>
export const vesselDataOf = (object: OperationalObject): VesselData | undefined => object.pluginId === maritimePluginId ? vesselDataSchema.safeParse(object.pluginData).data : undefined

/** What is kept of a run: how far its clock has come, and every vessel's voyage. */
const number = z.number(), curve = z.object({ t0: number, speed: number, long: number, aside: number, slope: number, bend: number }).strict()
const order = { course: number.optional(), speed: number.optional() }
const motionSchema = z.object({
  t: number, east: number, north: number, heading: number, speed: number, turn: number, thrust: number, helm: number,
  ordered: z.object(order).strict(), coming: z.array(z.object({ ...order, at: number }).strict()),
}).strict()
export const runStateSchema = z.object({
  atMs: z.number().int().min(0),
  voyages: z.record(z.string(), z.object({
    m: motionSchema, at: z.number().int().min(0), way: z.union([z.literal(1), z.literal(-1)]), ends: z.union([z.literal(1), z.literal(-1)]),
    does: z.discriminatedUnion('is', [
      z.object({ is: z.literal('lies'), until: number.optional() }).strict(), z.object({ is: z.literal('guided-out'), t0: number }).strict(), z.object({ is: z.literal('sails') }).strict(),
      z.object({ is: z.literal('guided-in'), curve }).strict(), z.object({ is: z.literal('stopped'), why: z.string() }).strict(),
    ]),
  }).strict()),
}).strict()
export interface RunState { readonly atMs: number; readonly voyages: Readonly<Record<string, Voyage>> }

/** A kept run, or in words why it is not one of these vessels. */
export const savedRun = (vessels: ReadonlyMap<string, Sailing>, raw: unknown): RunState => {
  const read = runStateSchema.safeParse(raw)
  if (!read.success) throw new Error('What was kept of the vessels cannot be read')
  const { atMs, voyages } = read.data, ids = Object.keys(voyages)
  if (ids.length !== vessels.size || ids.some(id => !vessels.has(id))) throw new Error('What was kept is of other vessels than the scene has')
  for (const [id, { route }] of vessels) if (voyages[id]!.at >= route.points.length) throw new Error(`What was kept of ${id} is of another route`)
  return { atMs, voyages: voyages as RunState['voyages'] }
}
