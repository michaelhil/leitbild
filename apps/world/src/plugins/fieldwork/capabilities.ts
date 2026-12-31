import { z } from 'zod'
import { commandResultSchema, idSchema, objectIdSchema, type ObjectId } from '../../core/model/index.ts'
import { pluginMapFeatureSchema } from '../../core/plugins/protocol.ts'
import { defineSimulationCommandCapability, defineSimulationQueryCapability } from '../../simulation/capabilities.ts'
import type { SimulationCapability } from '../../simulation/protocol.ts'
import { queuedPlanRoutesId, queuedPlanRoutesInputSchema } from './chain-path.ts'
import { configurationOutputSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { intentFields } from '../../engines/dispatch/laws/engine/intents.ts'
import { unitOrderInputSchema, unitRecallInputSchema, unitStopRemoveInputSchema, unitUndoInputSchema } from '../../engines/dispatch/laws/order-schema.ts'
import { outcomesSchema } from './outcomes.ts'
import { fieldworkPlanningCapability } from './planning-source.ts'
import { recommendAnswerSchema } from '../../engines/dispatch/laws/recommendation-schema.ts'
import { packageAnswerSchema, situationInputSchema, situationSchema, unitOptionsInputSchema, unitOptionsSchema } from '../../engines/dispatch/laws/situation/schema.ts'

/**
 * The Fieldwork Capabilities: eight queries and sixteen commands. Commands are
 * validated against the current state when they commit, never against a
 * token: a refusal reads `<code>: <message>` in the configuration's own
 * words and sets `code`. Every command but `unit.place`, a hand at the
 * wheel, is schedulable from the scene timeline; in a scene that declares roles, creating units and tasks and
 * adjusting property values are controller-only.
 *
 * Every unit carries out a plan of stops (`orders`, see `steps.ts`):
 * `unit.order` gives it one, all or nothing; `unit.stop.remove` takes one
 * stop out; `unit.undo` takes an order back while none of it has been
 * carried out; `unit.recall` empties the plan and brings the unit home. An
 * accepted command answers with its `commandId`, which `unit.undo` names.
 *
 * `unit.halt` stops a unit where it is with its plan kept and lets it go on;
 * `unit.place` says where a stopped one is while a person drives it.
 *
 * `task.advice.shown` is the desk's own report: it showed a call's scripted
 * advice to a person (`engine/desk.ts`). `task.ask` asks one of the questions
 * a call's kind states; the scene answers it after its delay. `task.type.set`
 * gives a call one of the scene's incident types, and the query
 * `task.package` picks the units that type proposes (`recommend.ts`).
 */

export const fieldworkCommandIds = {
  order: 'world.fieldwork.unit.order',
  stopRemove: 'world.fieldwork.unit.stop.remove',
  undo: 'world.fieldwork.unit.undo',
  recall: 'world.fieldwork.unit.recall',
  taskClose: 'world.fieldwork.task.close',
  adviceShown: 'world.fieldwork.task.advice.shown',
  ask: 'world.fieldwork.task.ask',
  typeSet: 'world.fieldwork.task.type.set',
  siteSet: 'world.fieldwork.site.set',
  taskCreate: 'world.fieldwork.task.create',
  unitCreate: 'world.fieldwork.unit.create',
  unitAdjust: 'world.fieldwork.unit.adjust',
  halt: 'world.fieldwork.unit.halt',
  place: 'world.fieldwork.unit.place',
  setRoe: 'world.fieldwork.unit.set-roe',
  engage: 'world.fieldwork.unit.engage',
} as const
export const fieldworkQueryIds = {
  situation: 'world.fieldwork.situation',
  recommend: 'world.fieldwork.recommend',
  package: 'world.fieldwork.task.package',
  unitOptions: 'world.fieldwork.unit.options',
  queuedRoutes: queuedPlanRoutesId,
  configuration: 'world.fieldwork.configuration',
  outcomes: 'world.fieldwork.outcomes',
  planningBasis: fieldworkPlanningCapability.id,
} as const

export const commandInputSchemas = {
  [fieldworkCommandIds.order]: unitOrderInputSchema,
  [fieldworkCommandIds.stopRemove]: unitStopRemoveInputSchema,
  [fieldworkCommandIds.undo]: unitUndoInputSchema,
  [fieldworkCommandIds.recall]: unitRecallInputSchema,
  [fieldworkCommandIds.taskClose]: z.object(intentFields.taskClose).strict(),
  [fieldworkCommandIds.adviceShown]: z.object(intentFields.adviceShown).strict(),
  [fieldworkCommandIds.ask]: z.object(intentFields.questionAsk).strict(),
  [fieldworkCommandIds.typeSet]: z.object(intentFields.incidentSet).strict(),
  [fieldworkCommandIds.siteSet]: z.object(intentFields.siteSet).strict(),
  [fieldworkCommandIds.taskCreate]: z.object({ ...intentFields.taskCreate, id: idSchema.optional().describe('The task\'s id, which no record of the scene holds; without one the runtime gives one. A call an event of a scene adds is given its name in the scene.') }).strict(),
  [fieldworkCommandIds.unitCreate]: z.object({ ...intentFields.unitCreate, label: intentFields.unitCreate.label.optional().describe('The unit\'s label; without one, the type\'s label and the next free number.') }).strict(),
  [fieldworkCommandIds.unitAdjust]: z.object(intentFields.unitAdjust).strict(),
  [fieldworkCommandIds.halt]: z.object(intentFields.unitHalt).strict(),
  [fieldworkCommandIds.place]: z.object(intentFields.unitPlace).strict(),
  [fieldworkCommandIds.setRoe]: z.object(intentFields.setRoe).strict(),
  [fieldworkCommandIds.engage]: z.object(intentFields.engage).strict(),
}
export type FieldworkCommandId = keyof typeof commandInputSchemas
export type CommandInput<K extends FieldworkCommandId> = z.output<typeof commandInputSchemas[K]>

export const isFieldworkCommand = (kind: string): kind is FieldworkCommandId => Object.hasOwn(commandInputSchemas, kind)

export const recommendInputSchema = z.object({ taskId: idSchema.describe('The task to recommend units for, as world.fieldwork.situation lists it.') }).strict()
export const packageInputSchema = z.object({ taskId: idSchema.describe('The call whose incident type\'s proposed units to pick, as world.fieldwork.situation lists it.') }).strict()

/** How an agent searching the Workspace finds the dispatch surface: plugin-owned words, never a domain's. */
const dispatchTerms = ['dispatch', 'send', 'assign', 'respond', 'transport', 'deliver', 'status', 'what is running'] as const

const objectIds = (...ids: ReadonlyArray<string>): ReadonlyArray<ObjectId> => ids.map(id => objectIdSchema.parse(id))

const command = <K extends FieldworkCommandId>(config: {
  readonly id: K
  readonly title: string
  readonly description: string
  readonly searchTerms: ReadonlyArray<string>
  readonly idempotent: boolean
  /** Given only by a person, at the moment: neither a scene's timeline nor an AI agent gives it. */
  readonly byHand?: true
  readonly targets: (input: CommandInput<K>) => ReadonlyArray<ObjectId>
}): SimulationCapability => defineSimulationCommandCapability({
  id: config.id,
  title: config.title,
  description: config.description,
  searchTerms: config.searchTerms,
  input: commandInputSchemas[config.id],
  output: commandResultSchema,
  idempotent: config.idempotent,
  schedulable: config.byHand !== true,
  ...(config.byHand === true ? { withheldFromAgents: () => true } : {}),
  buildCommand: raw => {
    const payload = commandInputSchemas[config.id].parse(raw) as CommandInput<K>
    return { targetObjectIds: config.targets(payload), payload }
  },
})

export const fieldworkCapabilities: ReadonlyArray<SimulationCapability> = [
  fieldworkPlanningCapability,
  defineSimulationQueryCapability({
    id: fieldworkQueryIds.situation,
    title: 'What is running in the dispatch simulation',
    description: 'What is running now in the dispatch simulation. Open calls (called *tasks*; the configured words are in `words`) are ranked by priority, with waiting time, needs, coverage, assigned units and `planned` ones (a later stop). Every unit has its type, group, status, plan with ETAs, predicted delivery, and its last order: who gave it and whether world.fieldwork.unit.undo would take it back now. Sites have accepting state and free slots, and there are counts. Start here. For who should go, call `world.fieldwork.recommend {taskId}`. Re-read after each order. Example: `{}`, or `{group:\'<group id>\'}`.',
    searchTerms: [...dispatchTerms, 'overview', 'calls', 'units', 'sites', 'waiting', 'overdue'],
    input: situationInputSchema,
    output: situationSchema,
  }),
  defineSimulationQueryCapability({
    id: fieldworkQueryIds.recommend,
    title: 'Recommend units for a task',
    description: 'Who should go to a task: the smallest set of free units covering what it needs beyond the units on it and those holding it as a later stop, by fit then ETA, as `proposal.order`, ready to send unchanged with world.fieldwork.unit.order. Only free units are proposed, so two recommendations with an order between never propose the same unit. Also other free units per need (each with its own order), why other units are not proposed, and for carriers the sites to deliver to. ETAs include turnout. Example: `{taskId:\'c-1\'}`.',
    searchTerms: [...dispatchTerms, 'recommend', 'suggest', 'who should go', 'nearest'],
    input: recommendInputSchema,
    output: recommendAnswerSchema,
  }),
  defineSimulationQueryCapability({
    id: fieldworkQueryIds.package,
    title: 'Pick the units a call\'s incident type proposes',
    description: 'Only in a scene that states incident types (`features.incidentTypes` in world.fieldwork.situation), for a call that has been given one (world.fieldwork.task.type.set). Picks the units its package proposes beyond those already on the call: for each unit type the nearest free units by ETA, as world.fieldwork.recommend picks. All or nothing: `order` is ready for world.fieldwork.unit.order, or it is null and `refusal` names what is not free. The package is a proposal, never what the call needs, so the order is judged as any other. Example: `{taskId:\'c-4\'}`.',
    searchTerms: [...dispatchTerms, 'package', 'proposed units', 'incident type', 'nearest'],
    input: packageInputSchema,
    output: packageAnswerSchema,
  }),
  defineSimulationQueryCapability({
    id: fieldworkQueryIds.unitOptions,
    title: 'Where a unit may be ordered',
    description: 'For one unit: its ordered stop ids and states, and valid targets with a verb, travel estimate, and separate permission to replace the active stop or add to the queue. Use when "after" for a target marked afterOnly. Copy plan into expectedPlan to reject an order if another edit or the run has changed the stops. A busy unit names the task an order with when "now" drops. A target carrying `planned` is already covered by other units\' later stops: say so before sending this unit too. Example: `{unitId:"a4"}`.',
    searchTerms: [...dispatchTerms, 'targets', 'options', 'where can'],
    input: unitOptionsInputSchema,
    output: unitOptionsSchema,
  }),
  defineSimulationQueryCapability({
    id: fieldworkQueryIds.outcomes,
    title: 'How the play went',
    description: 'Every call, open and closed, by its name in the scene, in seconds of scene time from when the scene began: when it came (createdS), when each unit reached it (arrivedS), when it closed (closedS) and how long its priority lets it wait for a first unit (targetS, when declared); and the totals of calls, those closed, those never reached and unit orders refused. Read it after a play to judge it. Example: `{}`.',
    searchTerms: ['outcomes', 'results', 'how did it go', 'response time', 'arrived', 'closed', 'judge'],
    input: z.object({}).strict(),
    output: outcomesSchema,
  }),
  defineSimulationQueryCapability({
    id: fieldworkQueryIds.configuration,
    title: 'Read the Fieldwork configuration',
    description: 'The configuration in force (unit types, properties, task templates, load classes, priorities, groups, wording) and its revision. Authoring material: no instances or positions, and nothing of scripted advice or of the answers to a call\'s questions, which the scene says at their time. Example: `{}`.',
    searchTerms: ['configuration', 'unit types', 'task templates', 'priorities'],
    input: z.object({}).strict(),
    output: configurationOutputSchema,
  }),
  defineSimulationQueryCapability({
    id: fieldworkQueryIds.queuedRoutes,
    title: 'Read queued map routes',
    description: 'Routes the selected unit’s queued destinations for map display while its observed plan still holds. Example: `{unitId:"a4",expectedPlan:[{id:"step-1",state:"active"},{id:"step-2",state:"queued"}]}`.',
    searchTerms: ['queued route', 'map', 'next stop'],
    input: queuedPlanRoutesInputSchema,
    output: z.object({ features: z.array(pluginMapFeatureSchema) }).strict(),
  }),
  command({
    id: fieldworkCommandIds.order,
    title: 'Order units',
    description: 'Give units a plan, all or nothing. Example (pick up, then deliver): `{units:[\'a4\'], stops:[{taskId:\'c-1\'},{siteId:\'clinic\'}]}`. For a busy unit, set `when`: `after` appends; `now` replaces its job and needs `drops` = its current task. A carrier under a deliver standing order with no site stop delivers to the nearest accepting site. Refusals: `when_required`, `drops_mismatch`, `requirement_unmet`, `site_not_accepting`, `divert_after_arrival`, `unit_loaded`, `chain_full`, `already_in_plan`.',
    searchTerms: [...dispatchTerms, 'order', 'move', 'plan', 'stops', 'divert'],
    idempotent: false,
    targets: input => objectIds(...input.units),
  }),
  command({
    id: fieldworkCommandIds.stopRemove,
    title: 'Remove a stop',
    description: 'Remove one stop from a unit\'s plan. A queued stop leaves; the active one is released as a recall releases it (load not yet picked up returns to its task), and the unit stops where it is and starts its next stop. A stop that delivers load the unit carries, or will carry, stays (unit_loaded); an unknown stop is refused step_not_found. Example: `{unitId:\'a4\', stopId:\'step-3\'}`.',
    searchTerms: ['remove stop', 'cancel stop', 'plan'],
    idempotent: false,
    targets: input => objectIds(input.unitId),
  }),
  command({
    id: fieldworkCommandIds.undo,
    title: 'Undo an order',
    description: 'Take back a unit\'s order while none of it has been carried out: its stops leave quietly, and a task it dropped gets the unit back. Name the commandId the order answered with. Refused newer_order_exists when another command changed the unit\'s plan since; nothing_to_undo once the unit has arrived at or passed the order\'s first stop, for a return or a removed stop, and after an undo; unit_loaded rather than leave load without its delivery. Example: `{unitId:\'a4\', commandId:\'<commandId>\'}`.',
    searchTerms: ['undo', 'take back', 'revert', 'cancel order'],
    idempotent: false,
    targets: input => objectIds(input.unitId),
  }),
  command({
    id: fieldworkCommandIds.recall,
    title: 'Return a unit to base',
    description: 'Empty a unit\'s plan, releasing it from its task, if any, and send it back to base. Load not yet picked up returns to the task with its original age. A unit carrying load must deliver first (unit_loaded). Example: `{unitId:\'a4\'}`.',
    searchTerms: ['return', 'recall', 'back to base', 'release'],
    idempotent: false,
    targets: input => objectIds(input.unitId),
  }),
  command({
    id: fieldworkCommandIds.taskClose,
    title: 'Close a task',
    description: 'Close a task, such as a report that needs no unit. Load not yet picked up is dropped; units still on it stop and are free. A served task closes by itself. Example: `{taskId:\'c-4\', reason:\'False alarm\'}`.',
    searchTerms: ['close', 'cancel call', 'false alarm'],
    idempotent: false,
    targets: input => objectIds(input.taskId),
  }),
  command({
    id: fieldworkCommandIds.adviceShown,
    title: 'Record that a call\'s advice was shown',
    description: 'The desk\'s own report, in a scene with scripted advice (`scriptedAdvice`), where the desk suggests nothing itself: a person has been shown the advice the scene said for a call (`advice` on the call in world.fieldwork.situation). The call\'s record keeps the first time; a repeat changes nothing. Orders that then send units to the call are recorded with it: when the first came, and whether the units on the call are exactly those the advice proposes. Refused no_advice while the scene has said none for the call. Example: `{taskId:\'c-4\'}`.',
    searchTerms: ['advice', 'advice shown', 'adviser'],
    idempotent: true,
    byHand: true,
    targets: input => objectIds(input.taskId),
  }),
  command({
    id: fieldworkCommandIds.ask,
    title: 'Ask a question on a call',
    description: 'Ask one of the questions a call lists (`questions` on the call in world.fieldwork.situation; a scene states them per kind of call). Each can be asked once. The scene\'s answer shows on the call after the question\'s delay, with the scene time it came: read world.fieldwork.situation again then. The call\'s record keeps who asked what and when, and when the answer came. Refused unknown_question for an id the call does not list, already_asked for a repeat. Example: `{taskId:\'c-4\', question:\'<question id>\'}`.',
    searchTerms: ['ask', 'question', 'answer', 'more information'],
    idempotent: false,
    targets: input => objectIds(input.taskId),
  }),
  command({
    id: fieldworkCommandIds.typeSet,
    title: 'Give a call an incident type',
    description: 'Only in a scene that states incident types (`features.incidentTypes` in world.fieldwork.situation: each with a name and the units proposed for it). Gives a call one of them, or another one later; a call has none until then (`incidentType` on the call). The call\'s record keeps every change with the old and the new type, when and by whom. The type proposes units and decides nothing: for them, call world.fieldwork.task.package. The same type again changes nothing. Refused unknown_incident_type for an id the scene does not state. Example: `{taskId:\'c-4\', type:\'<incident type id>\'}`.',
    searchTerms: ['incident type', 'type', 'classify', 'category'],
    idempotent: true,
    targets: input => objectIds(input.taskId),
  }),
  command({
    id: fieldworkCommandIds.siteSet,
    title: 'Open or close a site',
    description: 'Set whether a site (a unit whose type receives load) accepts arrivals. When it stops accepting, carriers under a deliver standing order heading there deliver elsewhere at once; handovers under way finish. Example: `{siteId:\'clinic\', accepting:false}`.',
    searchTerms: ['site', 'accepting', 'close site', 'open site', 'deliver'],
    idempotent: true,
    targets: input => objectIds(input.siteId),
  }),
  command({
    id: fieldworkCommandIds.taskCreate,
    title: 'Create a task',
    description: 'In a scene that declares roles: controller only. Add a task from a declared template at a point, with counted load per load class and an optional priority (else the template\'s, else the lowest). The runtime gives the id. Example: `{template:\'<template id>\', label:\'C-21\', at:{type:\'Point\', coordinates:[11.4, 59.12]}, loads:{\'<class>\':1}}`.',
    searchTerms: ['create task', 'new call', 'add call', 'incident'],
    idempotent: false,
    targets: () => [],
  }),
  command({
    id: fieldworkCommandIds.unitCreate,
    title: 'Create a unit',
    description: 'In a scene that declares roles: controller only. Add a unit of a declared type at a point, with an optional base, label and property values; unnamed properties take the type\'s defaults. The runtime gives the id. A side is required exactly when the scene declares sides, and a group once the configuration declares groups, unless the type is public. Example: `{type:\'<type id>\', at:{type:\'Point\', coordinates:[11.4, 59.12]}}`.',
    searchTerms: ['create unit', 'add unit', 'new unit'],
    idempotent: false,
    targets: () => [],
  }),
  command({
    id: fieldworkCommandIds.unitAdjust,
    title: 'Adjust unit properties',
    description: 'In a scene that declares roles: controller only. Set property values of a unit, validated against its type, with a recorded reason. A unit on a task may not drop below a condition of its task\'s requirement. Example: `{unitId:\'e2\', properties:{\'<property>\':2500}, reason:\'Refilled\'}`.',
    searchTerms: ['adjust', 'properties', 'set value'],
    idempotent: true,
    targets: input => objectIds(input.unitId),
  }),
  command({
    id: fieldworkCommandIds.halt,
    title: 'Stop a unit where it is, or let it go on',
    description: 'Stop a unit where it is: it keeps its stops, its task and its load, and no standing order moves it until it is let go on, ordered elsewhere or returned to base. With halted false it goes on to where it was going, by a new route when it was driven off its own. A unit on task or at a site is refused unit_committed. Example: `{unitId:\'a4\', halted:true}`.',
    searchTerms: ['stop', 'halt', 'go on', 'continue', 'wait there'],
    idempotent: true,
    targets: input => objectIds(input.unitId),
  }),
  command({
    id: fieldworkCommandIds.place,
    title: 'Place a stopped unit driven by hand',
    description: 'Used by the ride along while a person drives a unit by hand, about once a second: where the stopped unit is now and how fast it goes. Not for AI agents, which move a unit with world.fieldwork.unit.order. A unit that is not stopped is refused unit_not_stopped, a place more than 1 km from its last place_too_far. Example: `{unitId:\'a4\', at:{type:\'Point\', coordinates:[11.4, 59.12]}, speedMps:12}`.',
    searchTerms: ['drive by hand', 'position', 'ride along'],
    idempotent: true,
    byHand: true,
    targets: input => objectIds(input.unitId),
  }),
  command({
    id: fieldworkCommandIds.setRoe,
    title: 'Set rules of engagement',
    description: 'Combat configurations only: a unit with an effector. Set its rules of engagement from the next 2 s engagement step on: hold (never fire), return-fire (fire only on tracks whose unit fired in the last 60 s) or free (fire on any eligible track). Example: `{unitId:\'b1\', roe:\'return-fire\'}`.',
    searchTerms: ['rules of engagement', 'roe', 'weapons'],
    idempotent: true,
    targets: input => objectIds(input.unitId),
  }),
  command({
    id: fieldworkCommandIds.engage,
    title: 'Engage a track',
    description: 'Combat configurations only. Name one of the unit\'s own side\'s identified tracks of a hostile side as its priority target; it fires whenever the fire gate passes (a fix, in range, rules of engagement allow). Another side\'s track is refused cross_side_reference; a contact, a destroyed track or one it cannot engage track_not_engageable. Example: `{unitId:\'b1\', trackId:\'track:blue:3\'}`.',
    searchTerms: ['engage', 'target', 'track'],
    idempotent: true,
    targets: input => objectIds(input.unitId),
  }),
]

/** The plugin's one line of guidance for agents (≤ 200 characters), fenced in the scene context. */
export const fieldworkGuidance = 'Dispatch: read world.fieldwork.situation, then world.fieldwork.recommend {taskId} for a ready order; send it with world.fieldwork.unit.order. Re-read situation after each order.'
