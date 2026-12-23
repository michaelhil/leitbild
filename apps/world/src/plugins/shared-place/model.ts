import { z } from 'zod'
import { adapterIdSchema, pluginIdSchema } from '../../core/model/ids.ts'

/**
 * A shared place is somewhere in Norway where several people work together in
 * 3D, each at a machine of their own. A program of Synergon's plays it
 * (apps/synergon/packages/place): it owns the machines and the ground. World
 * asks it over HTTP how things stand and shows that; it never moves a machine.
 */
export const sharedPlacePluginId = pluginIdSchema.parse('shared-place')
export const sharedPlaceRuntimeId = adapterIdSchema.parse('shared-place-remote')

const word = z.string().regex(/^[a-z0-9-]{1,40}$/)
/** What a scene says of a machine: the place, and the machine's name there. */
export const placeMachineSchema = z.object({ place: word, machine: word }).strict()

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
  /** The page of this scene's place, for a frame or a link: `watch=above` looks from the air, `seat=<machine>` sits down; null on a server without shared places. */
  page: z.url().nullable(),
  /** Why nothing is heard from the place now; null while it answers. */
  trouble: z.string().nullable(),
}).strict()
export type PlaceView = z.infer<typeof placeViewSchema>
