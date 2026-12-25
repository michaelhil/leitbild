import { figures, fromLocal, routeOf, type Figures, type LonLat, type Route, type Voyage } from '@leitbild/sea'
import { z } from 'zod'
import type { AdapterId, OperationalObject } from '../../core/model/index.ts'

export const maritimePluginId = 'maritime', maritimeRuntimeId = 'leitbild-maritime'
export const maritimeAdapterId = maritimeRuntimeId as AdapterId
/** The role it plays, and its word for it. */
export const VESSEL = 'vessel'

const routePointSchema = z.object({
  at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).describe('Longitude, then latitude'),
  knots: z.number().positive().max(60).optional().describe('How fast it sails to this point at most, in knots; between two points the slower of the two holds. Left out: its service speed'),
  berth: z.object({
    name: z.string().trim().min(1).max(60).describe('What the place is called, such as Moss'),
    out: z.number().min(0).lt(360).describe('The way out to sea along the berth, degrees from true north. The vessel lies along it and comes and goes along it'),
    stands: z.number().min(0).max(86_400).describe('Seconds it lies there before it leaves'),
  }).strict().optional().describe('A place to lie at; at is then where the middle of the vessel lies. Without it the vessel sails by'),
}).strict()
export const vesselSettingsSchema = z.object({
  length: z.number().positive(), width: z.number().positive(), displacement: z.number().positive(), 'top-speed': z.number().positive(), 'service-speed': z.number().positive(), power: z.number().positive(),
  'reversal-time': z.number().positive().optional().describe('Seconds from full ahead to full astern; left out, a rule by its length stands in'),
  draught: z.number().positive().optional(),
  'thruster-pull': z.number().positive().optional().describe('kN of each of its two thrusters at rest, any way. With the draught and the place of the thrusters it docks by them; without all three it is only guided at its berths'),
  'thruster-place': z.number().positive().optional().describe('Metres from its middle to the thruster ahead and to the one astern'),
  'described-by': z.string().regex(/^[a-z0-9-]{1,60}$/).optional().describe('The shared component that shows it in the 3D view'),
  route: z.array(routePointSchema).min(2).max(100).describe('Its way over the water, from the berth where it lies when the scene begins, with its bow pointing out, to a berth at the end. The first point after a berth, and the last before one, lies on the berth\'s own line, at least four of the vessel\'s lengths out'),
}).strict()
export type VesselSettings = z.infer<typeof vesselSettingsSchema>

/** A vessel as the law sails it, on a flat sheet about the first point of its route. */
export interface Sailing { readonly f: Figures; readonly origin: LonLat; readonly route: Route }
export const sailingOf = (s: VesselSettings): Sailing => {
  const f = figures({ length: s.length, width: s.width, displacement: s.displacement, 'top-speed': s['top-speed'] / 3.6, 'service-speed': s['service-speed'] / 3.6, power: s.power * 1_000,
    'reversal-time': s['reversal-time'], draught: s.draught, 'thruster-pull': s['thruster-pull'] === undefined ? undefined : s['thruster-pull'] * 1_000, 'thruster-place': s['thruster-place'] })
  const [lon, lat] = s.route[0]!.at, origin = { lon, lat }
  return { f, origin, route: routeOf(origin, s.route, s['service-speed'] / 3.6) }
}
export const placeOf = ({ origin }: Sailing, at: { readonly east: number; readonly north: number }): LonLat => fromLocal(origin, at)

const DOES = ['lies', 'guided-out', 'sails', 'guided-in', 'undocks', 'docks', 'stopped', 'hand'] as const
export const vesselDataSchema = z.object({
  type: z.literal('vessel'), settings: vesselSettingsSchema,
  now: z.object({
    does: z.enum(DOES),
    /** The berth it lies at, comes from or goes to. */
    berth: z.string(),
    /** It goes, or lies as it came, with its stern first. */
    astern: z.boolean(),
    /** Where it has stopped, why. */
    why: z.string().optional(),
    /** Told to wait until it is told to leave: on the water, or at the berth it lies at or comes to. */
    waits: z.enum(['here', 'berth']).optional(),
    /** Taken over: who has it, and the way it is ordered to go, degrees from true north, and how fast. */
    hand: z.object({ by: z.string(), course: z.number(), knots: z.number() }).strict().optional(),
  }).strict(),
}).strict()
export type VesselData = z.infer<typeof vesselDataSchema>
export const vesselDataOf = (object: OperationalObject): VesselData | undefined => object.pluginId === maritimePluginId ? vesselDataSchema.safeParse(object.pluginData).data : undefined

/** Who has taken a vessel over: their name, which everybody sees, and the mark they are known by, which goes with their orders. It keeps two people apart; it is no secret. */
const handSchema = z.object({ name: z.string(), mark: z.string() }).strict()
export type Hand = z.infer<typeof handSchema>
/** What is kept of a run: how far its clock has come, every vessel's voyage, and who has which. */
const runStateSchema = z.object({
  atMs: z.number().int().min(0),
  voyages: z.record(z.string(), z.custom<Voyage>(v => typeof v === 'object' && v !== null && 'm' in v && 'at' in v && 'does' in v)),
  hands: z.record(z.string(), handSchema),
}).strict()
export interface RunState { readonly atMs: number; readonly voyages: Readonly<Record<string, Voyage>>; readonly hands: Readonly<Record<string, Hand>> }

/** A kept run, or in words why it is not one of these vessels. */
export const savedRun = (vessels: ReadonlyMap<string, Sailing>, raw: unknown): RunState => {
  const read = runStateSchema.safeParse(raw)
  if (!read.success) throw new Error('What was kept of the vessels cannot be read')
  const { atMs, voyages, hands } = read.data, ids = Object.keys(voyages)
  if (ids.length !== vessels.size || ids.some(id => !vessels.has(id))) throw new Error('What was kept is of other vessels than the scene has')
  for (const [id, { route }] of vessels) if (route[voyages[id]!.at] === undefined) throw new Error(`What was kept of ${id} is of another route`)
  for (const id of ids) if ((voyages[id]!.does.is === 'hand') !== (hands[id] !== undefined)) throw new Error(`What was kept of ${id} does not say who has it`)
  return { atMs, voyages, hands }
}
