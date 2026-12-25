import { z } from 'zod'
import { marksWatchSchema, movingMarkSchema } from '../../core/plugins/moving-marks.ts'
import type { SimulationCapability } from '../../simulation/protocol.ts'

export const TRAFFIC_CARS = 'world.traffic.cars', TRAFFIC_WATCH = 'world.traffic.watch'

export const trafficCarsSchema = z.object({
  /** `loading`: the roads are still on their way; `failed`: there is no traffic in this scene, and why. */
  state: z.enum(['loading', 'driving', 'failed']),
  reason: z.string().nullable(),
  marks: z.array(movingMarkSchema),
  /** People on foot, near whoever looks. */
  people: z.array(movingMarkSchema),
  labels: z.record(z.string(), z.string()),
  trips: z.array(z.object({ id: z.string(), label: z.string(), state: z.enum(['waiting', 'driving', 'done']), problem: z.string().nullable() }).strict()),
  /** Cars taken away because they had stood for a minute and a half where nobody looked, since the scene opened, and the seconds driven since. */
  cleared: z.number().int(), drivenS: z.number(),
}).strict()

export const trafficCapabilities: ReadonlyArray<SimulationCapability> = [{
  id: TRAFFIC_CARS, kind: 'query', risk: 'read', idempotent: true,
  title: 'Where the traffic is',
  description: 'The people on foot where somebody looks from near by, the cars of the background traffic and the scene\'s own trips as they are now: id, longitude, latitude, heading in degrees from north and speed in m/s; and how each trip stands. They take no orders and are no objects of the scene.',
  searchTerms: ['cars', 'traffic', 'trip'],
  input: z.object({}).strict(), output: trafficCarsSchema,
}, {
  id: TRAFFIC_WATCH, kind: 'query', risk: 'read', idempotent: true,
  title: 'Look at the traffic near a place',
  description: 'A page that shows a place from close by says so every few seconds: people walk about there, and no car of the background traffic appears or is taken away meanwhile. It changes nothing else.',
  searchTerms: ['traffic', 'ride along'],
  input: marksWatchSchema, output: z.object({}).strict(),
}]
