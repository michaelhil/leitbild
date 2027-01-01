// The situation monitor's share of a scene and its configuration, each made from the other: its feeds are its sources and
// its watched areas its areas, a thing's name and label an entry's id and name, a thing's settings in force the rest of the
// entry. Both ways are said here, once: the plugin reads a scene's things into its configuration (plugin.ts), and the panel's
// "Save sources to this scene" writes a configuration back into the scene as things (ui/MonitorPanel.svelte). Pure, for the
// panel runs in the browser, which has no library: which things are the monitor's it reads from who plays each component
// and kept setting (core/scenes/components.ts, playersOf), never from a thing's name or component.
import type { Scene, Thing, Things } from '@shared/components'
import type { Players } from '../../core/scenes/components.ts'
import type { SituationConfig } from '../../engines/monitor/laws/model.ts'

/** The roles of its things, and its words for them (WorldPlugin.plays). */
export const FEED = 'feed', WATCHED = 'watched-area'
/** The list of its configuration that holds the things of each of its words. */
const LISTS = { sources: FEED, areas: WATCHED } as const
type Entry = { readonly id: string; readonly name?: string | undefined; readonly [word: string]: unknown }

/** A thing the monitor plays, as compile gives it a share of a scene. */
interface Shared { readonly id: string; readonly label?: string; readonly as: string; readonly inForce: Readonly<Record<string, unknown>> }

/** Its configuration from its things in a scene: in each list the things of its word, by name and label, with their
 *  settings in force; a list with none is left unsaid. */
export const configOfThings = (things: ReadonlyArray<Shared>): Readonly<Record<string, ReadonlyArray<Entry>>> =>
  Object.fromEntries(Object.entries(LISTS).flatMap(([list, as]) => {
    const listed = things.filter(thing => thing.as === as).map(thing => ({ id: thing.id, name: thing.label, ...thing.inForce }))
    return listed.length > 0 ? [[list, listed]] : []
  }))

/**
 * A scene's arrangement with the monitor's things made from its configuration: a thing it plays that an entry of its word
 * names keeps its component and place, its label the entry's name and its settings the rest of the entry (every value in
 * force, not only what differs); one that no entry names goes; an entry no thing has is a new thing at the scene's top, of
 * the one component the monitor plays as that word. `plugin` is the monitor's id, `players` who plays each component and
 * kept setting. What cannot be made so is refused, naming it.
 */
export const arrangedWith = (arranged: Scene, config: SituationConfig, players: Players, plugin: string): Scene => {
  const entries = new Map<string, { readonly as: string; readonly entry: Entry }>()
  for (const [list, as] of Object.entries(LISTS)) for (const entry of config[list as keyof typeof LISTS] as ReadonlyArray<Entry>) {
    if (entries.has(entry.id)) throw new Error(`${entry.id}: a feed and a watched area have this name; give one another`)
    entries.set(entry.id, { as, entry })
  }
  const playedAs = (thing: Thing) => players[thing.is]?.plugin === plugin ? players[thing.is]!.as : undefined
  const made = ({ id: _, name, ...set }: Entry) => ({ ...(name !== undefined && { label: name }), ...(Object.keys(set).length > 0 && { set: set as NonNullable<Thing['set']> }) })
  const kept = new Set<string>(), named = new Set<string>()
  const walk = (things: Things): Things => Object.fromEntries(Object.entries(things).flatMap(([id, thing]): [string, Thing][] => {
    const as = playedAs(thing)
    if (as === undefined) {
      named.add(id)
      return [[id, thing.parts === undefined ? thing : { ...thing, parts: walk(thing.parts) }]]
    }
    const wanted = entries.get(id)
    if (wanted === undefined || wanted.as !== as) return []
    named.add(id); kept.add(id)
    const { label: _, set: __, ...rest } = thing
    return [[id, { ...rest, ...made(wanted.entry) }]]
  }))
  const parts: Record<string, Thing> = { ...walk(arranged.parts) }
  const componentOf = (as: string): string => {
    const each = Object.entries(players).filter(([is, who]) => who.plugin === plugin && who.as === as && arranged.types?.[is] === undefined).map(([is]) => is)
    if (each.length !== 1) throw new Error(`a new ${as} would be a thing of ${each.length === 0 ? 'no component here' : `one of ${each.join(', ')}; say which in the scene`}`)
    return each[0]!
  }
  for (const [id, { as, entry }] of entries) {
    if (kept.has(id)) continue
    if (named.has(id)) throw new Error(`${id}: the scene has another thing of this name`)
    parts[id] = { is: componentOf(as), ...made(entry) }
  }
  return { ...arranged, parts }
}
