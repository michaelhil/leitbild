import { z } from 'zod'
import { commandResultSchema, objectIdSchema } from '../../core/model/index.ts'
import { defineSimulationCommandCapability, defineSimulationQueryCapability } from '../../simulation/capabilities.ts'
import type { SimulationCapability } from '../../simulation/protocol.ts'

export const MARITIME_VESSELS = 'world.maritime.vessels'
const vessel = objectIdSchema.describe('The vessel, by its id')
/** Who asks. A page sends the mark it made for its person; an agent and the scene need none. */
const holder = z.string().min(8).max(64).optional().describe('The mark of the page whose person has the vessel; agents leave it out')

export const maritimeInputs = {
  'vessel.order': z.object({ vessel, order: z.enum(['leave', 'hold']) }).strict(),
  'control.take': z.object({ vessel, holder, name: z.string().trim().min(1).max(40).optional().describe('The name of the person who takes it; agents leave it out'), over: z.boolean().default(false).describe('A person takes it from whoever has it, whose page may be closed') }).strict(),
  'course.set': z.object({
    vessel, holder, course: z.number().min(0).max(360).optional().describe('The way it is to go over the water, degrees from true north; which end leads stays as it is'),
    knots: z.number().min(0).max(60).optional().describe('Its speed through the water, in knots; 0 stops it'),
  }).strict().refine(({ course, knots }) => course !== undefined || knots !== undefined, 'give a course, a speed or both'),
  'control.give': z.object({ vessel, holder }).strict(),
} as const
export type MaritimeOrder = keyof typeof maritimeInputs
export const maritimeCommandId = (order: MaritimeOrder): string => `world.maritime.${order}`

const searchTerms = ['vessel', 'ship', 'ferry', 'boat', 'skip', 'ferje', 'ferge']
const command = (order: MaritimeOrder, title: string, description: string, schedulable = false): SimulationCapability => defineSimulationCommandCapability({
  id: maritimeCommandId(order), title, description, input: maritimeInputs[order], output: commandResultSchema, idempotent: true, schedulable, searchTerms,
  buildCommand: raw => { const payload = maritimeInputs[order].parse(raw); return { targetObjectIds: [payload.vessel], payload } },
})
export const maritimeCapabilities: ReadonlyArray<SimulationCapability> = [
  defineSimulationQueryCapability({
    id: MARITIME_VESSELS, title: 'Read where the vessels are and what they do',
    description: 'Every vessel with its place, heading, speed, what it does now, its next berth and when it is there; whether it is told to wait, who has taken it over and the course and speed they have ordered; whether it is guided, when a drawn curve moves it and no law; and what the laws that sail and dock it leave out.',
    input: z.object({ holder }).strict(), output: z.record(z.string(), z.unknown()), searchTerms,
  }),
  command('vessel.order', 'Tell a vessel to leave or to wait', 'leave: go from its berth now, or sail on where it was told to wait. hold: wait until it is told to leave, at the berth where it lies or is being brought in, else on the water as soon as it can stand; too near a berth to stand before it, it goes in and waits there. Refused while somebody has taken the vessel over.', true),
  command('control.take', 'Take a vessel over', 'On open water only: from then on it leaves its route and keeps the course and speed that whoever has it orders, beginning with those it has. Nothing keeps it off the shore, shallow water or other vessels. An agent takes over only what sails by itself, never from a person.'),
  command('course.set', 'Order a course and a speed', 'The course, the speed, or both, of a vessel that you have taken over.'),
  command('control.give', 'Give a vessel back', 'It sails by itself again to the berth it was bound for, from the nearest leg of its route. Refused in words where it would not come into that berth from where it is.'),
]
