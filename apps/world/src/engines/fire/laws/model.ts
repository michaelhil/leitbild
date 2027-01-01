// The fire plugin's words: what a fire's object on the map carries (a report, never the truth), and what a saved scene keeps of its fires.
import { z } from 'zod'
import { isoTimestampSchema, type OperationalObject } from '../../../core/model/index.ts'
import { STAGES } from './law/burning.ts'
import { FIRE_CLASS_IDS } from './law/classes.ts'
import { FLAMES, REPORTED_STAGES, SMOKE } from './report.ts'

export const firePluginId = 'fire', fireRuntimeId = 'fire-local'

/** What an order can light: a class of the law, or nothing, which makes its call a false alarm. */
export const NOTHING = 'nothing'
export const FIRE_KINDS = [...FIRE_CLASS_IDS, NOTHING] as const

/** One fire a call, and its object is named after the call. */
export const fireObjectId = (call: string): string => `fire:${call}`

/** What somebody at the fire said of it, in fixed words, and who said it when (scene time). */
export const fireReportSchema = z.object({
  smoke: z.enum(SMOKE), flames: z.enum(FLAMES), stage: z.enum(REPORTED_STAGES),
  by: z.string().min(1), at: isoTimestampSchema,
}).strict()
export type FireReport = z.infer<typeof fireReportSchema>

/** A fire's object: where it is, the call it belongs to and the last report. No number of the fire itself. */
export const fireDataSchema = z.object({ type: z.literal('fire'), call: z.string().min(1), report: fireReportSchema }).strict()
export type FireData = z.infer<typeof fireDataSchema>
export const fireDataOf = (object: OperationalObject): FireData | undefined => object.pluginId === firePluginId ? fireDataSchema.parse(object.pluginData) : undefined

const second = z.number().int()
/** A unit that stands, or stood, at a fire's call: seconds of the scene at which it came and went, and whether its tank is counted. */
const crewSchema = z.object({ unitType: z.string(), label: z.string(), arrivedS: second, leftS: second.optional(), tank: z.boolean() }).strict()
export type Crew = z.infer<typeof crewSchema>

const burningSchema = z.object({
  stage: z.enum(STAGES), burntMJ: z.number(), wetOpen: z.number(), wetHidden: z.number(), waterS: z.number(), dampingLeftS: z.number(), nowKW: z.number(), areaM2: z.number(),
}).strict()
const waterSchema = z.object({ tankL: z.number(), capacityL: z.number(), firstOnS: z.number().optional(), flowing: z.boolean(), short: z.boolean() }).strict()

const burningFireSchema = z.object({
  call: z.string().min(1),
  at: z.tuple([z.number(), z.number()]),
  kind: z.enum(FIRE_KINDS),
  /** Its own growth, peak and energy, and which of them were drawn (the others were given). */
  curve: z.object({ growth: z.number(), peakKW: z.number(), energyMJ: z.number() }).strict(),
  drawn: z.array(z.enum(['growth', 'peakKW', 'energyMJ'])),
  hydrantLPerMin: z.number().optional(),
  /** s it had burnt already when it was lit. */
  burningForS: z.number().int().min(0),
  /** The second of the scene it was lit, and the truth of it as it stands at the second the plugin has stepped to. */
  litS: second,
  fire: z.object({ burning: burningSchema, water: waterSchema }).strict(),
  crews: z.record(z.string(), crewSchema),
  /** The last report, at the second it was made. */
  report: z.object({ smoke: z.enum(SMOKE), flames: z.enum(FLAMES), stage: z.enum(REPORTED_STAGES), by: z.string().min(1), atS: second }).strict().optional(),
}).strict()
export type BurningFire = z.infer<typeof burningFireSchema>

/** What a saved scene keeps: the second of the scene every fire has been stepped to, and the fires by their call. */
export const fireStateSchema = z.object({ atS: second, fires: z.record(z.string(), burningFireSchema) }).strict()
export type FireState = z.infer<typeof fireStateSchema>
