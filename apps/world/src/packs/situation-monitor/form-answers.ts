// What the situation monitor answers about a scene (packages/components, Plugin): for its feeds and its watched areas, the
// schema it checks a thing's settings with, which its words and the shapes describe gives are read from
// (core/scenes/words.ts): its sources' and areas' schemas but a thing's name and label, which are the form's own. Nothing
// is written down twice.
import { z } from 'zod'
import type { PackRole } from '../../core/packs/protocol.ts'
import { situationSourceSchema, watchedAreaSchema } from './model.ts'
import { FEED, WATCHED } from './scene-share.ts'

/** A thing's name and label are the form's own: an entry's id and name. */
const NAMED = { id: true, name: true } as const

/** The roles it plays: a feed, checked as a source of any of its adapters is, and a watched area. */
export const situationMonitorPlays: Readonly<Record<string, PackRole>> = {
  [FEED]: { as: FEED, settings: z.union(situationSourceSchema.options.map((source: z.ZodObject) => source.omit(NAMED))) },
  [WATCHED]: { as: WATCHED, settings: watchedAreaSchema.omit(NAMED) },
}
