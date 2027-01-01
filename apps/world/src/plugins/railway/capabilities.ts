import { z } from 'zod'
import { commandResultSchema, objectIdSchema } from '../../core/model/index.ts'
import { defineSimulationCommandCapability, defineSimulationQueryCapability } from '../../simulation/capabilities.ts'
import type { SimulationCapability } from '../../simulation/protocol.ts'
import { NOTCHES } from '../../engines/rail/laws/engine/train.ts'

const place = z.string().min(1).max(80)
const train = objectIdSchema.describe('The train, by its id')
/** Who asks. A page sends the mark it made when its person sat down; an agent and the scene need none. */
const holder = z.string().min(8).max(64).optional().describe('The mark of the page whose person holds the seat; agents leave it out')

export const railwayInputs = {
  'seat.take': z.object({ seat: place.describe('dispatcher, or the id of a train'), name: z.string().trim().min(1).max(40), holder: z.string().min(8).max(64), over: z.boolean().default(false).describe('Take it from whoever sits there, whose page may be closed') }).strict(),
  'seat.leave': z.object({ seat: place, holder: z.string().min(8).max(64) }).strict(),
  'route.set': z.object({ route: place.describe('Its id, as world.railway.line lists it: first signal>last signal'), holder }).strict(),
  'route.cancel': z.object({ route: place, holder }).strict(),
  'section.close': z.object({ section: place, why: z.string().trim().max(120).default(''), holder }).strict(),
  'section.reopen': z.object({ section: place, holder }).strict(),
  'train.order': z.object({ train, order: z.enum(['depart', 'hold']), holder }).strict(),
  'message.send': z.object({ from: place.describe('The seat it comes from'), to: place.describe('The seat it is for'), text: z.string().trim().min(1).max(200), holder }).strict(),
  'handle.set': z.object({ train, notch: z.number().int().min(NOTCHES.least).max(NOTCHES.most).describe('5 full power, 0 rolling, -5 full brake, -6 emergency brake'), holder }).strict(),
  'train.turn': z.object({ train, holder }).strict(),
  'awake.press': z.object({ train, holder }).strict(),
  'brake.release': z.object({ train, holder }).strict(),
} as const
export type RailwayOrder = keyof typeof railwayInputs
/** What only the person at the controls does. */
export const AT_THE_CONTROLS: ReadonlySet<string> = new Set<RailwayOrder>(['handle.set', 'train.turn', 'awake.press', 'brake.release', 'seat.take', 'seat.leave'])
export const railwayCommandId = (order: RailwayOrder): string => `world.railway.${order}`

const command = (order: RailwayOrder, title: string, description: string, more: { readonly idempotent?: boolean; readonly schedulable?: boolean } = {}): SimulationCapability => defineSimulationCommandCapability({
  id: railwayCommandId(order), title, description, input: railwayInputs[order], output: commandResultSchema, idempotent: more.idempotent ?? true, schedulable: more.schedulable ?? false,
  searchTerms: ['railway', 'train', 'dispatcher', 'jernbane', 'tog', 'togleder'],
  buildCommand: raw => {
    const payload = railwayInputs[order].parse(raw) as { readonly train?: z.infer<typeof objectIdSchema> }
    return { targetObjectIds: payload.train === undefined ? [] : [payload.train], payload }
  },
})
/** Checked in full where it is made (views.ts); told here as the plain data it is. */
const answer = z.record(z.string(), z.unknown())
const query = (id: string, title: string, description: string, input: z.ZodType = z.object({}).strict()): SimulationCapability =>
  defineSimulationQueryCapability({ id: `world.railway.${id}`, title, description, input, output: answer, searchTerms: ['railway', 'train', 'signal', 'jernbane', 'tog'] })

export const railwayCapabilities: ReadonlyArray<SimulationCapability> = [
  query('line', 'Read the railway line', 'The line as it is built: stations, halts (platforms without signals of their own, where trains stop too), tracks, points, sections, signals, level crossings and every route from one signal to the next, with the ids the commands take. Signals and sections are placed by rule, not as in reality.'),
  query('dispatcher', 'Read what the dispatcher sees', 'Which sections are free, set, taken or closed, how points, signals and level crossings stand, which train is in which section and when it is expected at each station, messages and alarms. A train is known by its section only, never by its exact place.', z.object({ holder }).strict()),
  query('driver', 'Read what a driver sees', 'Speed, handle, brake, speed limit, the train stop\'s panel, the timetable, messages, and the lamps in sight of one train.', z.object({ train, holder }).strict()),
  query('track', 'Read how the line lies in the country', 'For the picture from the cab: every track as longitude, latitude and height above the sea every few metres, bridges and tunnels, and where the masts with lamps, the speed boards and the barriers stand.'),
  query('sight', 'Read what can be seen from a train', 'For the picture from the cab: the trains near it with the track they run on, speed and acceleration, which lamps burn, and which barriers are down.', z.object({ train }).strict()),
  query('record', 'Read who did what and when', 'Every order, message, refusal and incident of the run in order, with the name of who gave it.', z.object({ after: z.number().int().min(0).default(0).describe('Only entries after this number') }).strict()),
  command('seat.take', 'Take a seat', 'A person sits down as the dispatcher or as the driver of a train, by a typed name. One person a seat; with over, from whoever sits there. A train whose driver sits down is driven by hand from then on.'),
  command('seat.leave', 'Leave a seat', 'Gives a seat up. The automatic driver takes over a train its driver leaves.'),
  command('route.set', 'Set a route', 'Sets the way from one main signal to the next: sections are held, points move and lock, crossings close, and then the signal clears. Refused in words when something is in the way.', { schedulable: true }),
  command('route.cancel', 'Take a route back', 'The signal goes to stop at once. With a train near it the track stays locked for 90 seconds.', { schedulable: true }),
  command('section.close', 'Close a section', 'No route is set over it until it is reopened.', { schedulable: true }),
  command('section.reopen', 'Reopen a section', 'Routes may be set over it again.', { schedulable: true }),
  command('train.order', 'Tell the automatic driver to leave or wait', 'depart: go when the train is ready and the signal clears; hold: stand, or stop. The signal alone gives leave to go.', { schedulable: true }),
  command('message.send', 'Send a message to a seat', 'A short text between the dispatcher and a driver. It gives no leave to pass a signal.', { idempotent: false, schedulable: true }),
  command('handle.set', 'Set a train\'s handle', 'Only for the person in the driver\'s seat.'),
  command('train.turn', 'Change ends', 'Only for the person in the driver\'s seat, where a trip turns round: with the whole train standing in the station the driver walks to the cab at the other end, and the train goes on from there the other way. An automatic driver does it by itself.', { idempotent: false }),
  command('awake.press', 'Press the awake button', 'Only for the person in the driver\'s seat.', { idempotent: false }),
  command('brake.release', 'Let the forced brake go', 'After the train stop has braked and the train stands. Only for the person in the driver\'s seat.'),
]
