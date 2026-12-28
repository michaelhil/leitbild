import { z } from 'zod'
import { commandResultSchema, objectIdSchema } from '../../core/model/index.ts'
import { defineObservationCapability } from '../../core/observation/capabilities.ts'
import { defineSimulationCommandCapability, defineSimulationQueryCapability } from '../../simulation/capabilities.ts'
import type { SimulationCapability } from '../../simulation/protocol.ts'
import { lfrControls, lfrControlWriteId, lfrEventId, lfrEvents, lfrEventsLogId, lfrLogSheetId, lfrOperationsLogId, lfrProjectionSchema, lfrSignalsReadId, lfrStatusId, lfrTripResetId, type LfrControl, type LfrEventId } from '../../engines/lead-plant/laws/model.ts'
import { signalReferenceSchema } from '../../engines/lead-plant/laws/plant-kit.ts'
import { lfrProcedureQueryIds } from '../../engines/lead-plant/laws/procedures.ts'
import { operationSchema, sheetLineSchema } from '../../engines/lead-plant/laws/sim/saves.ts'

export const lfrAlarmsStatusId = 'world.lfr-1.alarms.status'
export const lfrAcknowledgeId = 'world.lfr-1.alarms.acknowledge'
export const lfrObservationIds = {
  declarations: 'world.lfr-1.observation.declarations',
  read: 'world.lfr-1.observation.read',
  topology: 'world.lfr-1.observation.topology',
} as const

const plantIdSchema = objectIdSchema.describe('The LFR-01 unit\'s object id in the scene.')
export const plantInputSchema = z.object({ plantId: plantIdSchema }).strict()
export const signalsReadInputSchema = plantInputSchema.extend({
  signals: z.array(signalReferenceSchema).min(1).max(64).describe('Signals by path, as world.scene.observables.search and the unit\'s displays name them.'),
}).strict()
const takes = (control: LfrControl): string => control.form === 'press' ? 'pushbutton' : control.form === 'switch' ? `true: ${control.on}, false: ${control.off}`
  : `${control.min} to ${control.max} ${control.unit}${control.automatic === undefined ? '' : `, while ${control.automatic} is false`}`
export const controlWriteInputSchema = plantInputSchema.extend({
  path: z.enum(lfrControls.map(control => control.path) as [string, ...string[]]).describe(`The control: ${lfrControls.map(control => `${control.path} (${control.label}; ${takes(control)})`).join(', ')}.`),
  value: z.union([z.boolean(), z.number().finite()]).optional().describe('What it is set to: true or false for a switch, a number for a demand. Left out for a pushbutton.'),
}).strict()
export const eventInputSchema = plantInputSchema.extend({
  event: z.enum(lfrEvents.map(event => event.id) as [LfrEventId, ...LfrEventId[]]).describe(`What happens: ${lfrEvents.map(event => `${event.id} (${event.label}: ${event.what})`).join(' ')}`),
}).strict()
export const acknowledgeInputSchema = plantInputSchema.extend({
  lifecycleId: z.string().min(1).describe('The alarm\'s or trip\'s id, as world.lfr-1.alarms.status gives it.'),
}).strict()

const unitSchema = z.string().trim().min(1).max(128).optional()
export const procedureSignalsInputSchema = plantInputSchema.extend({
  signals: z.array(z.object({ tagId: z.string().min(1), requestedUnit: unitSchema }).strict()).min(1).describe('The tags a procedure names, each the path of a signal, with the unit it asks for.'),
}).strict()
export const procedureTagsInputSchema = plantInputSchema.extend({
  tags: z.array(z.object({ id: z.string().min(1), units: unitSchema }).strict()).describe('The tags a procedure declares, each with its unit.'),
}).strict()
export const procedureAssessmentsInputSchema = plantInputSchema.extend({ assessmentIds: z.array(z.string().min(1)).min(1) }).strict()
const recordsSchema = z.array(z.record(z.string(), z.unknown()))

const namesPlant = (input: unknown) => [plantInputSchema.passthrough().parse(input).plantId]
/** A command of the unit: whether sending it again changes nothing more, whether an AI agent may send it, and whether an event of the scene may. */
const command = (config: { readonly id: string; readonly title: string; readonly description: string; readonly input: z.ZodType }, { again = true, forAgents = true, forScene = false } = {}): SimulationCapability =>
  defineSimulationCommandCapability({ ...config, ...(forAgents ? {} : { audience: 'persons' as const }), ...(forScene ? { schedulable: true } : {}), idempotent: again, output: commandResultSchema, buildCommand: raw => ({ targetObjectIds: namesPlant(raw), payload: config.input.parse(raw) }) })

export const lfrCapabilities: ReadonlyArray<SimulationCapability> = [
  defineSimulationQueryCapability({
    id: lfrStatusId,
    title: 'Read LFR-01 status',
    description: 'What an LFR-01 unit is doing: running or stopped (with the reason), whether a trip stands, what caused it first and which alarms stood when it came, how many alarms stand now, and its leading values.',
    input: plantInputSchema,
    output: z.object({ plantId: z.string(), status: z.string() }).extend(lfrProjectionSchema.shape).strict(),
    inspectObjectIds: namesPlant,
  }),
  defineSimulationQueryCapability({
    id: lfrSignalsReadId,
    title: 'Read LFR-01 signals',
    description: 'Values of named signals of an LFR-01 unit now, each with its unit and quality. The values are the model\'s, not those of a calibrated instrument.',
    input: signalsReadInputSchema,
    output: z.object({ plantId: z.string(), signals: z.array(z.object({
      path: z.string(), label: z.string(), unit: z.string(), value: z.union([z.number(), z.boolean(), z.string()]).nullable(), quality: z.string(), reason: z.string().optional(),
    }).strict()) }).strict(),
    inspectObjectIds: namesPlant,
  }),
  command({
    id: lfrControlWriteId,
    title: 'Operate LFR-01',
    description: 'Work one control of an LFR-01 unit: a pushbutton such as the reactor trip, a switch, or a number asked for. A number that a controller sets is taken only while that controller is by hand. The unit obeys at its next step.',
    input: controlWriteInputSchema,
  }),
  command({
    id: lfrTripResetId,
    title: 'Reset an LFR-01 trip',
    description: 'Reset the reactor trip and the turbine trip of an LFR-01 unit. Refused, with the reason, while a cause stands or a bank of shutdown rods is not in. The shutdown rods stay in until they are drawn out.',
    input: plantInputSchema,
  }),
  command({
    id: lfrEventId,
    title: 'Cause an LFR-01 event',
    description: 'Let one thing happen to an LFR-01 unit, to see what follows: lost pumps, steam, sea water or argon, a tube that leaks, air or slag in the lead. For a person or a scene.',
    input: eventInputSchema,
    // Each time, one more lead pump stops.
  }, { again: false, forAgents: false, forScene: true }),
  defineSimulationQueryCapability({
    id: lfrAlarmsStatusId,
    title: 'Read LFR-01 alarms',
    description: 'The alarms and trips an LFR-01 unit shows now: those that stand, and those that cleared and nobody has acknowledged.',
    input: plantInputSchema,
    output: z.object({ plantId: z.string(), alarms: z.array(z.record(z.string(), z.unknown())) }).strict(),
    inspectObjectIds: namesPlant,
  }),
  command({
    id: lfrAcknowledgeId,
    title: 'Acknowledge an LFR-01 alarm',
    description: 'Acknowledge one alarm or trip of an LFR-01 unit. It changes nothing in the plant.',
    input: acknowledgeInputSchema,
  }),
  defineSimulationQueryCapability({
    id: lfrLogSheetId,
    title: 'Read the LFR-01 log sheet',
    description: 'Each hour of an LFR-01 unit since its reactor was shut down, the latest first: how many hours ago it began, the coldest and the hottest lead during it, and, as it began, the position of the air dampers and the heat from decay and heaters and to water and air. It keeps five days.',
    input: plantInputSchema,
    output: z.object({ plantId: z.string(), lines: z.array(sheetLineSchema.omit({ elapsedMs: true }).extend({ hoursAgo: z.number().nonnegative() }).strict()) }).strict(),
    inspectObjectIds: namesPlant,
  }),
  defineSimulationQueryCapability({
    id: lfrOperationsLogId,
    title: 'Read the LFR-01 operations log',
    description: 'What people and AI agents did to an LFR-01 unit, the latest first: when, who, on what and which order. It keeps the latest, 64 at most. What an instructor lets happen does not stand in it.',
    input: plantInputSchema,
    output: z.object({ plantId: z.string(), operations: z.array(operationSchema) }).strict(),
    inspectObjectIds: namesPlant,
  }),
  defineSimulationQueryCapability({
    id: lfrEventsLogId,
    title: 'Read what an instructor let happen to LFR-01',
    description: 'What persons let happen to an LFR-01 unit from the instructor\'s window, the latest first, with the scene\'s time. Events of the scene itself do not stand in it. For a person.',
    audience: 'persons',
    input: plantInputSchema,
    output: z.object({ plantId: z.string(), events: z.array(operationSchema.pick({ id: true, at: true }).extend({ label: z.string() }).strict()) }).strict(),
    inspectObjectIds: namesPlant,
  }),
  defineSimulationQueryCapability({
    id: lfrProcedureQueryIds.signals,
    title: 'Read LFR-01 signals for a procedure',
    description: 'Current values of the tags a procedure names, all of one moment of the unit, with their evidence. The values are the model\'s, not those of a calibrated instrument. A unit that stands still answers with its last values, marked stale.',
    input: procedureSignalsInputSchema,
    output: z.object({ plantId: z.string(), evidence: z.record(z.string(), z.unknown()), signals: recordsSchema }).strict(),
    inspectObjectIds: namesPlant,
  }),
  defineSimulationQueryCapability({
    id: lfrProcedureQueryIds.tags,
    title: 'Check a procedure\'s tags on LFR-01',
    description: 'Whether an LFR-01 unit has the tags a procedure declares, in the units it declares.',
    input: procedureTagsInputSchema,
    output: z.object({ plantId: z.string(), tags: recordsSchema }).strict(),
    inspectObjectIds: namesPlant,
  }),
  defineSimulationQueryCapability({
    id: lfrProcedureQueryIds.assessments,
    title: 'Judge LFR-01 safety functions for a procedure',
    description: 'LFR-01\'s procedures judge their steps by readings and name no safety function, so the answer is an empty list.',
    input: procedureAssessmentsInputSchema,
    output: z.object({ plantId: z.string(), assessments: recordsSchema }).strict(),
    inspectObjectIds: namesPlant,
  }),
  defineObservationCapability('declarations', {
    id: lfrObservationIds.declarations,
    title: 'Declare LFR-01 observables',
    description: 'What World\'s observation layer may read of each LFR-01 unit: its signals with their limits and series, its equipment and lines, and its alarms.',
  }),
  defineObservationCapability('read', {
    id: lfrObservationIds.read,
    title: 'Read LFR-01 observables',
    description: 'Values of LFR-01 observables now, for World\'s observation layer.',
  }),
  defineObservationCapability('topology', {
    id: lfrObservationIds.topology,
    title: 'Read LFR-01 topology',
    description: 'How the equipment of an LFR-01 unit is connected, for World\'s generated displays.',
  }),
]
