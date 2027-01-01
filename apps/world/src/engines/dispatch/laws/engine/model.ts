import { z } from 'zod'
import { commandIdSchema, geoJsonLineStringSchema, geoJsonPointSchema, idSchema, type GeoJsonPoint, type RouteImpact } from '../../../../core/model/index.ts'
import { configIdSchema, roeModes, sideIdSchema, type FieldworkConfig, type LoadClass, type Priority, type TaskTemplate, type UnitType } from '../config-schema.ts'
import { validateFieldworkConfig } from '../config-validation.ts'
import { unitPhases } from '../lexicon.ts'
import { orderByMaxLength, ordersSchema } from '../steps.ts'
import { emptyCombatState, type CombatState, type Sighting, type TrackIndexRecord, type TrackRecord } from './combat-model.ts'

const simulationMs = z.number().finite().nonnegative()
/** A validated point typed as the core's read-only GeoJSON point. */
export const pointSchema: z.ZodType<GeoJsonPoint> = geoJsonPointSchema
const countsSchema = z.record(configIdSchema, z.number().int().positive())

export const propertyValueSchema = z.union([z.number().finite(), z.boolean(), configIdSchema])
export type PropertyValue = z.output<typeof propertyValueSchema>

/**
 * The longest `lastAction.by`. In a scene with roles it names the roles a
 * caller holds by label, so compile refuses a scene whose declared roles,
 * all held at once, would name more (`role_labels_too_long`). An actor id or
 * a standing order is far shorter.
 */
export const lastActionByMaxLength = orderByMaxLength

/** A prepared route: geometry, travel time at this unit's own full speed, distance and the router that produced it. */
export const legSchema = z.object({
  geometry: geoJsonLineStringSchema,
  durationMs: z.number().finite().nonnegative(),
  distanceM: z.number().finite().nonnegative(),
  provider: z.string().min(1).max(120),
}).strict()
export type Leg = z.output<typeof legSchema>

export const actionVerbs = ['create', 'send', 'divert', 'move', 'deliver', 'recall', 'release', 'adjust', 'set', 'close', 'engage', 'queue', 'remove', 'undo', 'resume'] as const
/**
 * The last order a record received: what, towards which object, by whom and
 * why, at which scene time. An order that adds or removes a step of the unit's
 * plan names it in `stepId`. The command `unit.undo` names is the unit's
 * `lastCommand`, never this record, which standing orders overwrite.
 */
export const lastActionSchema = z.object({
  verb: z.enum(actionVerbs),
  target: idSchema.optional(),
  /** The core actor, `scene` or `standing-order:<id>`; in a scene with roles, the labels of the roles the caller holds. */
  by: z.string().trim().min(1).max(lastActionByMaxLength),
  cause: z.string().trim().min(1).max(500).optional(),
  atMs: simulationMs,
  stepId: idSchema.optional(),
}).strict()
export type LastAction = z.output<typeof lastActionSchema>

/** A standing alert on a record. It stays until what raised it is resolved. */
export const recordAlertSchema = z.object({ code: z.string().min(1).max(64), message: z.string().min(1).max(500), sinceMs: simulationMs }).strict()
export type RecordAlert = z.output<typeof recordAlertSchema>
/**
 * A record's standing alerts, at most one per code and ordered by code. Each
 * producer raises and clears only its own codes, so one alert never hides
 * another.
 */
const alertsSchema = z.array(recordAlertSchema).max(16)
  .refine(alerts => alerts.every((alert, index) => index === 0 || alerts[index - 1]!.code < alert.code), 'At most one alert per code, ordered by code')

/** Raises an alert, replacing the one of its code; one standing with the same message keeps its start. */
export const raiseAlert = (alerts: ReadonlyArray<RecordAlert>, alert: RecordAlert): RecordAlert[] => {
  const standing = alerts.find(entry => entry.code === alert.code)
  const raised = standing?.message === alert.message ? standing : alert
  return [...alerts.filter(entry => entry.code !== alert.code), raised].sort((a, b) => a.code < b.code ? -1 : a.code > b.code ? 1 : 0)
}

/** Clears the alerts of the given codes and no other. */
export const clearAlerts = (alerts: ReadonlyArray<RecordAlert>, codes: ReadonlyArray<string>): RecordAlert[] =>
  alerts.filter(alert => !codes.includes(alert.code))

/** The task alert raised when a unit is released with the task's work still waiting. */
export const workReturnedCode = 'work_returned'

/** Presentation copied from the configuration when the object is created. */
const presentationSchema = z.object({ icon: z.string().min(1).max(100), typeLabel: z.string().min(1).max(120) }).strict()
/**
 * A task's also says when the scene hides what calls need (`needsHidden`), so the map, which reads only the object, says
 * nothing of its cover; and, where the scene states incident types, that the call has none yet (`untyped`): once a
 * person picks one, `typeLabel` is that type's name.
 */
const taskPresentationSchema = presentationSchema.extend({ needsHidden: z.literal(true).optional(), untyped: z.literal(true).optional() }).strict()

export const integrities = ['healthy', 'damaged', 'destroyed'] as const

/**
 * A unit's `pluginData`. It changes only on transitions (phase, task, load,
 * leg, integrity, values, alerts, last order, rules of engagement,
 * targets, posture, chain); its position, leg progress and fire received are
 * per-cycle runtime state. A site is a unit whose type has
 * `receiving` and no `mobility`; it alone carries `accepting` and `received`.
 * `orders` is the unit's job chain (`steps.ts`): `taskId`, `siteId` and the
 * leg carry out its active step.
 */
export const unitDataSchema = z.object({
  type: z.literal('unit'),
  unitType: configIdSchema,
  side: sideIdSchema.optional(),
  /** The declared group the unit belongs to, set at create; absent when the configuration declares no groups, and on a public unit. */
  group: configIdSchema.optional(),
  presentation: presentationSchema,
  base: pointSchema,
  atBase: z.boolean(),
  /** Its values of the properties its type declares, by property id. */
  values: z.record(configIdSchema, propertyValueSchema),
  phase: z.enum(unitPhases),
  phaseSinceMs: simulationMs,
  phaseDueMs: simulationMs.optional(),
  integrity: z.enum(integrities),
  taskId: idSchema.optional(),
  siteId: idSchema.optional(),
  load: countsSchema,
  leg: legSchema.optional(),
  accepting: z.boolean().optional(),
  received: countsSchema.optional(),
  lastAction: lastActionSchema.optional(),
  alerts: alertsSchema,
  /** When the unit last lost a step; present once damaged. */
  integritySinceMs: simulationMs.optional(),
  /** Rules of engagement, on a unit with an effector. */
  roe: z.enum(roeModes).optional(),
  /** The own-side track ordered as priority target, and the one fired on in the last engagement step. */
  engage: idSchema.optional(),
  target: idSchema.optional(),
  /** On a unit with a signature: since when it has stood still, absent while it moves. Halted once still for its conceal-after time. */
  stillSinceMs: simulationMs.optional(),
  /** On a unit with a signature: it fired within the last 60 s, so it is seen further away. */
  revealed: z.literal(true).optional(),
  /** The job chain: the active step first, then the queued ones. */
  orders: ordersSchema,
  /** The number of the last step the unit was given; absent before its first. Step ids never repeat on a unit. */
  stepSerial: z.number().int().positive().optional(),
  /** Stopped where it is by a person (`unit.halt`), its plan and leg kept: it moves only as it is placed, and no standing order runs on it. */
  held: z.literal(true).optional(),
  /** Held so that a person drives it by hand: without word from them it goes on by itself (`runtime/hand-watch.ts`). Only on a held unit. */
  byHand: z.literal(true).optional(),
  /**
   * The latest command that changed the unit's plan, which `unit.undo` must
   * name: the first stop an order gave the unit (`stepId`; an undo is
   * refused once the plan no longer holds it, and a command that gave no
   * stop has none), and the task the order dropped, which an undo gives back.
   * An undo is itself such a command and says so (`undo`): it leaves nothing
   * more to take back.
   */
  lastCommand: z.object({ id: commandIdSchema, stepId: idSchema.optional(), drops: idSchema.optional(), undo: z.literal(true).optional() }).strict().optional(),
}).strict()

const tally = z.number().int().nonnegative()
/** Per requirement: units on their way (mobilizing or en route), on task, and finished. */
export const requirementCoverageSchema = z.object({ provides: configIdSchema, count: z.number().int().positive(), enRoute: tally, onTask: tally, completed: tally }).strict()
/** Per load class: load not yet picked up, and how much of it assigned units' free capacity covers. */
export const loadCoverageSchema = z.object({ classId: configIdSchema, waiting: tally, covered: tally }).strict()
export const coverageSchema = z.object({ requirements: z.array(requirementCoverageSchema), loads: z.array(loadCoverageSchema) }).strict()
export type TaskCoverage = z.output<typeof coverageSchema>

/** A task's `pluginData`: located, counted demand on a side, of a declared priority, with the coverage the engine derives on each transition. */
export const taskDataSchema = z.object({
  type: z.literal('task'),
  template: configIdSchema,
  side: sideIdSchema.optional(),
  presentation: taskPresentationSchema,
  point: pointSchema,
  createdAtMs: simulationMs,
  loads: countsSchema,
  pickedUp: countsSchema,
  served: countsSchema,
  priority: configIdSchema,
  coverage: coverageSchema,
  closedAtMs: simulationMs.optional(),
  /** When each unit reached it, in order; absent until one has (world.fieldwork.outcomes). */
  arrivedAtMs: z.array(simulationMs).optional(),
  /**
   * Scripted advice on the call (`desk.ts`), absent until the scene has said it: when it said it, when the desk first
   * showed it to a person, when the first order then sent units to the call, and after the last such order what stood
   * committed to the call by unit type and, where the advice names units, whether that was exactly them.
   */
  advice: z.object({
    saidAtMs: simulationMs,
    shownAtMs: simulationMs.optional(),
    orderedAtMs: simulationMs.optional(),
    sent: countsSchema.optional(),
    followed: z.boolean().optional(),
  }).strict().optional(),
  /** The questions asked on the call (`desk.ts`), in the order asked: which, when and by whom, when its answer is due, and when the answer came. */
  asked: z.array(z.object({
    question: configIdSchema,
    askedAtMs: simulationMs,
    dueMs: simulationMs,
    answeredAtMs: simulationMs.optional(),
    by: z.string().trim().min(1).max(lastActionByMaxLength),
  }).strict()).optional(),
  /** The incident type a person gave the call (`desk.ts`), absent until one has: the type now, and every change of it with the old and the new type, when and by whom. */
  incident: z.object({
    type: configIdSchema,
    changes: z.array(z.object({
      atMs: simulationMs,
      from: configIdSchema.optional(),
      to: configIdSchema,
      by: z.string().trim().min(1).max(lastActionByMaxLength),
    }).strict()).min(1),
  }).strict().optional(),
  lastAction: lastActionSchema.optional(),
  alerts: alertsSchema,
}).strict()

export const fieldworkDataSchema = z.discriminatedUnion('type', [unitDataSchema, taskDataSchema])
export type UnitData = z.output<typeof unitDataSchema>
export type TaskData = z.output<typeof taskDataSchema>
export type UnitRecord = UnitData & { readonly id: string; readonly label: string }
export type TaskRecord = TaskData & { readonly id: string; readonly label: string }

/** Per-cycle state of a unit, never journaled: its position, leg progress, the route impacts slowing it and its last failed reflex attempt. */
export interface UnitMotion {
  readonly point: GeoJsonPoint
  readonly progressMs: number
  readonly impacts: ReadonlyArray<RouteImpact>
  readonly reflexAttemptMs?: number
  /** How fast a held unit is driven, as told with its last place; every other unit's speed follows from its leg. */
  readonly speedMps?: number
}

/** The configuration indexed for lookups. Load classes and priorities keep their declared order; priorities are highest first. */
export interface Catalog {
  readonly config: FieldworkConfig
  readonly types: ReadonlyMap<string, UnitType>
  readonly templates: ReadonlyMap<string, TaskTemplate>
  readonly classes: ReadonlyArray<LoadClass>
  readonly classIds: ReadonlyArray<string>
  readonly priorities: ReadonlyArray<Priority>
  readonly priorityRank: ReadonlyMap<string, number>
}

/** Indexes a configuration; one that cannot run as written is an error, never partly used. */
export const createCatalog = (config: FieldworkConfig): Catalog => {
  const issues = validateFieldworkConfig(config)
  if (issues.length > 0) throw new Error(`Fieldwork configuration cannot run: ${issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`)
  return {
    config,
    types: new Map(config.unitTypes.map(type => [type.id, type])),
    templates: new Map(config.taskTemplates.map(template => [template.id, template])),
    classes: config.loadClasses,
    classIds: config.loadClasses.map(loadClass => loadClass.id),
    priorities: config.priorities,
    priorityRank: new Map(config.priorities.map((priority, index) => [priority.id, index])),
  }
}

/** Everything the engine decides from: canonical records, per-cycle motion and the scene time they hold at. */
export interface EngineState {
  readonly catalog: Catalog
  /** The scene's declared sides; empty in open mode. Sides are opaque ids to the engine. */
  readonly sides: ReadonlyArray<string>
  readonly timeMs: number
  readonly units: ReadonlyMap<string, UnitRecord>
  readonly tasks: ReadonlyMap<string, TaskRecord>
  readonly motion: ReadonlyMap<string, UnitMotion>
  /** Tracks, fixes and fire received: see `combat-model.ts`. */
  readonly combat: CombatState
}

/**
 * A record's `pluginData` changed at `atMs`. A unit transition also carries
 * where the unit was then, a track transition its sighting. A dropped track
 * is deleted.
 */
export type Transition =
  | { readonly kind: 'unit'; readonly atMs: number; readonly record: UnitRecord; readonly point: GeoJsonPoint; readonly progressMs: number }
  | { readonly kind: 'task'; readonly atMs: number; readonly record: TaskRecord }
  | { readonly kind: 'track'; readonly atMs: number; readonly record: TrackRecord; readonly sighting: Sighting }
  | { readonly kind: 'track-index'; readonly atMs: number; readonly record: TrackIndexRecord }
  | { readonly kind: 'track-dropped'; readonly atMs: number; readonly record: Pick<TrackRecord, 'id' | 'side'> }

export const emptyEngineState = (input: { readonly config: FieldworkConfig; readonly sides: ReadonlyArray<string>; readonly timeMs: number }): EngineState => {
  if (!Number.isFinite(input.timeMs) || input.timeMs < 0) throw new Error('Invalid Fieldwork engine time')
  return { catalog: createCatalog(input.config), sides: input.sides, timeMs: input.timeMs, units: new Map(), tasks: new Map(), motion: new Map(), combat: emptyCombatState() }
}

export const unitTypeOf = (catalog: Catalog, unit: UnitRecord): UnitType => {
  const type = catalog.types.get(unit.unitType)
  if (type === undefined) throw new Error(`${unit.id}: unit type ${unit.unitType} is not declared`)
  return type
}

export const templateOf = (catalog: Catalog, task: Pick<TaskRecord, 'id' | 'template'>): TaskTemplate => {
  const template = catalog.templates.get(task.template)
  if (template === undefined) throw new Error(`${task.id}: task template ${task.template} is not declared`)
  return template
}

/** Lower is more urgent: the index of a priority in declared order, highest first. */
export const priorityRankOf = (catalog: Catalog, priorityId: string): number => {
  const rank = catalog.priorityRank.get(priorityId)
  if (rank === undefined) throw new Error(`Priority ${priorityId} is not declared`)
  return rank
}

export const priorityOf = (catalog: Catalog, priorityId: string): Priority => catalog.priorities[priorityRankOf(catalog, priorityId)]!

/** Whether priority `a` is strictly higher (more urgent) than priority `b`. */
export const isHigherPriority = (catalog: Catalog, a: string, b: string): boolean => priorityRankOf(catalog, a) < priorityRankOf(catalog, b)

export const motionOf = (state: Pick<EngineState, 'motion'>, unitId: string): UnitMotion => {
  const motion = state.motion.get(unitId)
  if (motion === undefined) throw new Error(`${unitId}: no motion state`)
  return motion
}
