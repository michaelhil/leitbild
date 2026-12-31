import { z } from 'zod'
import { idSchema } from '../../../core/model/ids.ts'
import { lexiconSchema, unitLexiconSchema } from './lexicon.ts'
import { maxOrderUnits } from './order-schema.ts'

/**
 * The structure of a Fieldwork plugin Selection config. It names no asset type:
 * unit types, task templates, load classes, properties and all wording are
 * data. This module holds structure only and imports no map catalogue, so UI
 * code may read the types; `fieldworkConfigSchema` in `config-validation.ts` is
 * the authoritative parser, adding every semantic refusal.
 */

/** Ids the configuration declares and references: types, templates, load classes, priorities, properties, tags, services, groups and sides.
 *  A kind's, a group's and a side's is its name in the scene, so an id is any name World lets a scene give. */
export const configIdSchema = idSchema
/** The side of a unit, a task or a group: at most 64 characters, as a side's tracks are called after it and are ids too
 *  (engine/combat-model.ts, trackId). */
export const sideIdSchema = configIdSchema.max(64)
const labelSchema = z.string().trim().min(1).max(120)
const pluralSchema = z.object({ one: labelSchema, other: labelSchema }).strict()
const iconSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/).max(100).describe('The symbol it is drawn with on the map and the desk, by name')
const idList = (max: number) => z.array(configIdSchema).max(max)
/** A number is stated where it is used: a missing one is refused by its key, and no default decides it. */
const finite = z.number({ error: issue => issue.input === undefined ? `${String(issue.path?.at(-1))} is not stated; state it, because no default decides it` : undefined }).finite()
const seconds = finite.min(0).max(86_400)
const metres = finite.positive().max(100_000)


/** `show`: the dispatch surface shows the property's value on the unit's row and card. Planning names a fact's quantity by
 *  the property's id, in at most 64 characters (packages/contracts, planningFactSchema). */
const propertyBase = { id: configIdSchema.max(64), label: labelSchema, show: z.boolean().default(false) }
/** A typed property of a unit type; instances hold their own values. */
export const propertySchema = z.discriminatedUnion('kind', [
  z.object({ ...propertyBase, kind: z.literal('number'), unit: z.string().trim().min(1).max(16).optional(), min: finite.optional(), max: finite.optional(), default: finite }).strict(),
  z.object({ ...propertyBase, kind: z.literal('boolean'), default: z.boolean() }).strict(),
  z.object({ ...propertyBase, kind: z.literal('enum'), values: z.array(z.object({ id: configIdSchema, label: labelSchema }).strict()).min(1).max(32), default: configIdSchema }).strict(),
])

export const roeModes = ['hold', 'return-fire', 'free'] as const
/** The task a unit makes for each step it loses, and how many of each load class a step is. */
export const onStepLostSchema = z.object({ createTask: configIdSchema, perStep: z.record(configIdSchema, z.number().int().min(1).max(20)) }).strict()

/**
 * A unit type in the dispatch library's words: each word is a property of the library's base, `library/dispatch-unit`,
 * which declares its unit (a number here is in that unit), and a unit type is a library type resolved with what its
 * scene sets. Which words give a unit each capability (it moves, serves, carries, receives, senses, is seen, fires,
 * takes damage) is said once, in unit-capabilities.ts; its standing orders are `deliver-rule`, `return-after-idle`,
 * `rules-of-engagement`, `withdraw-when-damaged` and `on-step-lost`. No default decides a value: what neither the
 * library type nor the scene states is unset. A type always states its `tags` and whether every side sees it
 * (`public`), as the plugin's whole() refuses one that does not (form-answers.ts); it has no properties of its own
 * unless it says so. `lexicon`, `properties` and `on-step-lost` are tables in this configuration's own form, which
 * the library offers as tables.
 */
export const unitTypeSchema = z.object({
  id: configIdSchema,
  label: labelSchema,
  icon: iconSchema,
  tags: idList(16),
  public: z.boolean(),
  'mobility-mode': z.enum(['road', 'direct']).optional(),
  'speed-factor': finite.positive().max(4).optional(),
  speed: finite.positive().max(400).optional(),
  'mobilize-time': seconds.optional(),
  provides: idList(16).min(1).optional(),
  'on-scene-time': seconds.optional(),
  'carry-capacity': finite.int().min(1).max(100).optional(),
  'carry-classes': idList(16).min(1).optional(),
  accepts: idList(16).min(1).optional(),
  slots: finite.int().min(1).max(100).optional(),
  'handover-time': seconds.optional(),
  accepting: z.boolean().optional(),
  'detect-range': metres.optional(),
  'identify-range': finite.min(0).max(100_000).optional(),
  'signature-factor': finite.positive().max(10).optional(),
  'halted-factor': finite.positive().max(1).optional(),
  'conceal-after': seconds.optional(),
  'fired-factor': finite.min(1).max(10).optional(),
  'weapon-range': metres.optional(),
  'fire-rate': finite.positive().max(100).optional(),
  targets: idList(16).min(1).optional(),
  'step-fire-time': finite.positive().max(86_400).optional(),
  'deliver-rule': z.enum(['nearest-accepting', 'none']).optional(),
  'return-after-idle': seconds.optional(),
  'rules-of-engagement': z.enum(roeModes).optional(),
  'withdraw-when-damaged': z.boolean().optional(),
  /** The shared component (packages/components) that describes the real thing; its card links to that page, and no mechanic reads it. */
  'described-by': configIdSchema.optional(),
  lexicon: unitLexiconSchema.optional(),
  /** Its own typed properties; a type that declares none has none. */
  properties: z.array(propertySchema).max(24).default([]),
  'on-step-lost': onStepLostSchema.optional(),
}).strict()

/** A closed comparison on a declared property: `atLeast`/`atMost` for numbers, `equals` for booleans and enums. */
export const conditionSchema = z.union([
  z.object({ property: configIdSchema, atLeast: finite, atMost: finite.optional() }).strict(),
  z.object({ property: configIdSchema, atMost: finite }).strict(),
  z.object({ property: configIdSchema, equals: z.union([z.boolean(), configIdSchema]) }).strict(),
])

/** `count` units providing `provides`, each meeting every `where` comparison. */
export const requirementSchema = z.object({
  provides: configIdSchema,
  count: z.number().int().min(1).max(20),
  label: pluralSchema,
  where: z.array(conditionSchema).max(8).default([]),
}).strict()

/** So many units of a type: an entry of what scripted advice proposes to send. */
export const unitCountSchema = z.object({
  type: configIdSchema.describe('A unit type, by its id'),
  count: z.number().int().min(1).max(20).describe('How many of it'),
}).strict()

/**
 * Advice the scene scripts for calls of a template. The desk shows it in place of its own suggestion where the scene
 * says so (`scriptedAdvice`), from `after` seconds after the call came in. With `units`, the call's record says whether
 * the person then sent exactly that (`engine/desk.ts`).
 */
export const adviceSchema = z.object({
  text: z.string().trim().min(1).max(400).describe('What the adviser says, as the person reads it'),
  after: seconds.describe('Seconds after the call came in from which the advice shows'),
  units: z.array(unitCountSchema).min(1).max(12).optional().describe('What it proposes to send, as unit types and counts; stated, the record says whether the person then sent exactly that'),
}).strict()

/**
 * A question the person at the desk may ask on a call of a template, once: the scene's answer shows on the call `delay`
 * seconds after it was asked (`engine/desk.ts`).
 */
export const callQuestionSchema = z.object({
  id: configIdSchema.describe('The question\'s id, its own among the questions of the kind of call'),
  text: z.string().trim().min(1).max(160).describe('The question, as the person reads it on the call\'s card'),
  answer: z.string().trim().min(1).max(400).describe('The answer the scene gives'),
  delay: seconds.describe('Seconds from the asking until the answer shows'),
}).strict()

/**
 * A type of incident the person at the desk may give a call, with the units the scene proposes for it. The package is
 * a proposal only: it is never what the call needs, and no order is judged by it (`engine/desk.ts`, `recommend.ts`).
 */
export const incidentTypeSchema = z.object({
  id: configIdSchema.describe('The incident type\'s id'),
  label: labelSchema.describe('Its name, as the person reads it'),
  package: z.array(unitCountSchema).min(1).max(maxOrderUnits)
    .refine(units => units.reduce((sum, entry) => sum + entry.count, 0) <= maxOrderUnits, { message: `A package is sent as one order, so it proposes at most ${maxOrderUnits} units` })
    .describe(`The units proposed for it, as unit types and counts, at most ${maxOrderUnits} units in all`),
}).strict()

/**
 * `priority` is the priority of tasks made from the template unless the task names its own; without one, a task takes the lowest declared priority.
 * `extra-units` lets units the task does not need be sent to it (`engine/coverage.ts`, `takesExtraUnits`); without it such an order is refused.
 */
export const taskTemplateSchema = z.object({
  id: configIdSchema,
  label: labelSchema,
  icon: iconSchema,
  priority: configIdSchema.optional().describe("The priority of a call made from it, by the priority's id, unless the call names its own"),
  requires: z.array(requirementSchema).max(12).default([]).describe('The units a call needs: for each, how many (count) of those that provide a service (provides), each meeting every comparison of its properties (where), and what they are called (label, one and other)'),
  'extra-units': z.boolean().optional().describe('Whether units the call does not need may be sent to it too: such a unit drives there and stays until the call is closed or the unit is ordered elsewhere, and never counts towards what the call needs'),
  advice: adviceSchema.optional().describe('Scripted advice for a call of this kind: its text, the seconds after the call came in from which it shows (after), and what it proposes to send (units); the desk shows it where the scene sets scriptedAdvice'),
  questions: z.array(callQuestionSchema).min(1).max(8).optional().describe('Questions the person at the desk may ask on a call of this kind, each once: its id, its text, the answer the scene gives, and the seconds from the asking until the answer shows (delay)'),
}).strict()

/**
 * What a carrier picks up, counted per class. Load classes carry no
 * priority: a task's urgency is its own priority. Coverage and pick-up take
 * the classes in declared order.
 */
export const loadClassSchema = z.object({
  id: configIdSchema, label: labelSchema,
  code: z.string().trim().min(1).max(8).describe('Its short form on rows and cards, at most 8 characters'),
  noun: pluralSchema.describe('What one of it is called, and more than one (one, other)'),
}).strict()

/**
 * A task priority, declared highest first. `code` is the short form shown
 * on rows and cards ("P1"). `responseTargetS`, when declared, is how long a
 * task of this priority may wait before it is overdue.
 */
export const prioritySchema = z.object({
  id: configIdSchema,
  label: labelSchema,
  code: z.string().trim().min(1).max(8),
  responseTargetS: finite.positive().max(86_400).optional(),
}).strict()

/**
 * A group of units: a heading the dispatch surface lists its units under.
 * Once any group is declared, every unit that is not of a public type names
 * exactly one. `category` is the heading of related groups, in the
 * Scene's own words ("Haulers", "Crews"). Only in a scene with sides
 * does a group also become an operator role (`group:<id>`) commanding
 * exactly its units; `side` is required exactly then. The labels may become
 * role labels, so they keep a role label's length.
 */
export const groupSchema = z.object({
  id: configIdSchema,
  label: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(80),
  side: sideIdSchema.optional(),
}).strict()

/** A set of a special place of the 3D view, by the names Synergon gives the two (wiki/50-implementation/framed-page.md there). */
const placeSetSchema = z.string().max(120).regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, 'name a set as "place/set"')

/** Every field defaults to empty, so `{}` is a valid configuration declaring nothing. */
export const fieldworkConfigShapeSchema = z.object({
  hostility: z.record(configIdSchema, idList(16)).default({}),
  lexicon: lexiconSchema.default({}),
  loadClasses: z.array(loadClassSchema).max(12).default([]),
  unitTypes: z.array(unitTypeSchema).max(100).default([]),
  taskTemplates: z.array(taskTemplateSchema).max(100).default([]),
  priorities: z.array(prioritySchema).max(12).default([]).describe('The priorities of calls, the most urgent first: each with its id, label, short code and, if stated, how long a call of it may wait before it is overdue (responseTargetS, in seconds)'),
  groups: z.array(groupSchema).max(100).default([]),
  needsHidden: z.boolean().optional().describe('Whether the desk hides what calls need: the card, the list, the map and the reasons of refusals then say nothing of what a call needs or whether it is covered; the needs still hold, and the record keeps them'),
  scriptedAdvice: z.boolean().optional().describe('Whether the desk shows scripted advice in place of its own suggestion: it then asks for and shows no suggestion of its own, and a call shows the advice its kind states (advice) once the time for it has come'),
  incidentTypes: z.array(incidentTypeSchema).min(1).max(40).optional().describe('The incident types the person at the desk picks from for a call, each with its name (label) and the units proposed for it (package: unit types and counts). Where a scene states them, a call has no type until the person picks one, and the desk sends the proposed units in one step; the package is a proposal only, never what the call needs, so the kinds of call it may be sent to set extra-units, and must where needsHidden is set'),
  placeSets: z.array(placeSetSchema).min(1).max(40).optional().describe('The sets that Ride along shows of the special places in its 3D view, beside what always stands there: each by the place\'s name and the set\'s, as in "moss-harbour/afloat". What stands in a set is scenery: it stands still and takes no orders. A set the 3D view does not know is not shown'),
}).strict()

export type FieldworkConfig = z.output<typeof fieldworkConfigShapeSchema>

/**
 * The `world.fieldwork.configuration` answer: the configuration in force and
 * its revision, without what the scene says only at its time: the scripted
 * advice, and the answers to the questions on a call (`configurationRead`). It lives here, beside the structure it carries, so the
 * Dispatch panel validates the answer in the browser with the schema the Capability
 * declares, without loading the engine.
 */
const readTemplateSchema = taskTemplateSchema.omit({ advice: true }).extend({ questions: z.array(callQuestionSchema.omit({ answer: true })).optional() }).strict()
export const configurationOutputSchema = z.object({
  revision: z.number().int().nonnegative(),
  config: fieldworkConfigShapeSchema.extend({ taskTemplates: z.array(readTemplateSchema) }).strict(),
}).strict()

/** A configuration as `world.fieldwork.configuration` reads it out. */
export const configurationRead = (config: FieldworkConfig): z.output<typeof configurationOutputSchema>['config'] => ({
  ...config,
  taskTemplates: config.taskTemplates.map(({ advice: _advice, questions, ...template }) => ({
    ...template,
    ...(questions === undefined ? {} : { questions: questions.map(({ answer: _answer, ...question }) => question) }),
  })),
})
export type UnitType = z.output<typeof unitTypeSchema>
export type UnitProperty = z.output<typeof propertySchema>
export type TaskTemplate = z.output<typeof taskTemplateSchema>
export type Requirement = z.output<typeof requirementSchema>
export type Advice = z.output<typeof adviceSchema>
export type CallQuestion = z.output<typeof callQuestionSchema>
export type IncidentType = z.output<typeof incidentTypeSchema>
export type UnitCount = z.output<typeof unitCountSchema>
export type Condition = z.output<typeof conditionSchema>
export type LoadClass = z.output<typeof loadClassSchema>
export type Priority = z.output<typeof prioritySchema>
export type Group = z.output<typeof groupSchema>
