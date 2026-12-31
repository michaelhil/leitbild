// What the situation monitor answers about a scene (packages/components, Plugin): for its feeds and its watched areas, the
// schema it checks a thing's settings with, which its words and the shapes describe gives are read from
// (core/scenes/words.ts): its sources' and areas' schemas but a thing's name and label, which are the form's own. Nothing
// is written down twice.
import { z } from 'zod'
import type { PluginRole } from '../../core/plugins/protocol.ts'
import { situationSourceSchema, watchedAreaSchema } from '../../engines/monitor/laws/model.ts'
import { FEED, WATCHED } from './scene-share.ts'

/** A thing's name and label are the form's own: an entry's id and name. */
const NAMED = { id: true, name: true } as const

/** A source of any adapter without its name, checked as its own adapter's is. */
const feed = z.discriminatedUnion('adapter', situationSourceSchema.options.map((source: z.ZodObject) => source.omit(NAMED)) as [z.ZodObject, ...z.ZodObject[]])

/** The roles it plays: a feed and a watched area, neither a thing on the map. */
export const situationMonitorPlays: Readonly<Record<string, PluginRole>> = {
  [FEED]: { as: FEED, settings: feed },
  [WATCHED]: { as: WATCHED, settings: watchedAreaSchema.omit(NAMED) },
}
