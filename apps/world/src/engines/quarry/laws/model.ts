import { z } from 'zod'
import { adapterIdSchema, pluginIdSchema } from '../../../core/model/ids.ts'

/**
 * A shared place is somewhere in Norway where several people work together in
 * 3D, each at a machine of their own. A program of Synergon's plays it
 * (apps/synergon/packages/place): it owns the machines and the ground. World
 * asks it over HTTP how things stand and shows that; it never moves a machine.
 */
export const sharedPlacePluginId = pluginIdSchema.parse('shared-place')
export const sharedPlaceRuntimeId = adapterIdSchema.parse('shared-place-remote')

const word = z.string().regex(/^[a-z0-9-]{1,40}$/)
/** What a scene says of a machine: the place, the machine's name there, and its sign on the map (a name of world.map.symbols). */
export const placeMachineSchema = z.object({ place: word, machine: word, symbol: z.string().min(1).default('truck') }).strict()
/** What a scene says of a task: so many tonnes brought by one machine to within so many metres of where it stands, in so many minutes. */
export const placeTaskSchema = z.object({
  place: word,
  /** The machine whose load counts when it is tipped there. */
  carrier: word,
  tonnes: z.number().positive().max(1_000),
  minutes: z.number().positive().max(240),
  withinM: z.number().positive().max(500),
}).strict()

const readingSchema = z.object({ id: z.string().min(1), label: z.string().min(1), unit: z.string(), value: z.number() })
/** How a machine stands, as the place says it (Outline, apps/synergon/packages/place/messages.ts). */
export const machineStateSchema = z.object({
  label: z.string().min(1),
  at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  heading: z.number().min(0).max(360),
  readings: z.array(readingSchema).max(50),
  /** Who sits in it. */
  by: z.string().min(1).optional(),
})
export type MachineState = z.infer<typeof machineStateSchema>
export const outlineSchema = z.object({ machines: z.record(z.string(), machineStateSchema) })
export type Outline = z.infer<typeof outlineSchema>

/** What a machine's object carries: which one it is, and how it stood when the place was last heard; not yet there before the first answer. */
export const machineDataSchema = placeMachineSchema.extend({ state: machineStateSchema.omit({ at: true, heading: true }).optional() }).strict()
export type MachineData = z.infer<typeof machineDataSchema>

const seconds = z.number().nonnegative(), tonnesCounted = z.number().nonnegative()
/** What one machine did while the task ran: who sat in it, and for how long it moved, stood with a driver, and had none. */
const taskWorkSchema = z.object({ by: z.array(z.string().min(1)), movedS: seconds, stoodS: seconds, emptyS: seconds }).strict()
export type TaskWork = z.infer<typeof taskWorkSchema>
export const taskStateSchema = z.object({
  /** Time in which the place was heard, since the first driver sat down. */
  spentS: seconds,
  /** The carrier's load up to which it has been counted. */
  load: tonnesCounted,
  loadedT: tonnesCounted,
  broughtT: tonnesCounted,
  elsewhereT: tonnesCounted,
  work: z.record(z.string(), taskWorkSchema),
  /** All of it was brought, or the time was over first. */
  ended: z.enum(['done', 'late']).optional(),
}).strict()
export type TaskState = z.infer<typeof taskStateSchema>
/** What the task's object carries; no state before the first driver. */
export const taskDataSchema = placeTaskSchema.extend({ state: taskStateSchema.optional() }).strict()
export type TaskData = z.infer<typeof taskDataSchema>

export const sharedPlaceConfigSchema = z.object({}).strict()

/** Where the program that plays the places answers, and the page that shows one. */
export interface PlaceAddresses {
  readonly program: string
  readonly page: string
}

/** The session of a place that belongs to a scene: each scene has a place of its own. */
export const placeAddress = (addresses: PlaceAddresses, place: string, sceneId: string): string =>
  `${addresses.program}/${place}/${sceneId}`

export const placeViewSchema = z.object({
  /** The page of this scene's place, for a frame or a link: `as=above` looks from the air, `as=<machine>` sits down; null on a server without shared places. */
  page: z.url().nullable(),
  /** Why nothing is heard from the place now; null while it answers. */
  trouble: z.string().nullable(),
  /** Whether the scene is paused; the place goes on all the same. */
  paused: z.boolean(),
}).strict()
export type PlaceView = z.infer<typeof placeViewSchema>
