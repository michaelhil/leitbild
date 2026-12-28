// What is seen of a component before anything of it is read: that it is off, and that alarms stand about it. A card and a mark say both.
// Neither asks whether a list of alarms shows them: one that is folded under what it follows from counts here as any other. Pure.
//
// That it is off, a component says itself, in its visual `text`: under `shows` the variable, under `off` at which of its values, and what is
// said then. Without `says` the value itself is said. Every view reads it there: a card, a mark, a text.
//
//   "text": {"shows": {"label": "called", "off": "powered"}, "off": {"when": [false], "says": "No power"}}
//   "text": {"shows": {"label": "called", "off": "is"}, "off": {"when": ["open", "tripped"]}}
import { type Data, type Definition, type Named, fullName, scenarioOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { followed, visualOf } from './visuals.ts'

type All = ReadonlyMap<string, Held>
/** What says that it is off now, in words; undefined while it is not, while the variable is not set, or where nothing says it. */
export const offOf = (held: Held, definition: Definition | undefined): string | undefined => {
  const visual = visualOf(definition, 'text'), is = visual === undefined ? undefined : followed(visual, held).off
  const { when, says } = (visual?.off ?? {}) as { readonly when?: readonly unknown[]; readonly says?: string }
  return is !== undefined && when?.includes(is) === true ? says ?? String(is) : undefined
}
/** What says that it is being prepared: an engine that the server starts again while the session goes on says `prepares`. In the words its visual has for being
 *  off, and otherwise by its name. Each sentence once. */
export const preparedIn = (all: All, definitions: ReadonlyMap<string, Definition>): readonly string[] => [...new Set([...all.values()].flatMap(held =>
  (held.engine === undefined || held.variables?.prepares !== true ? [] : [`${offOf(held, definitions.get(held.of ?? '')) ?? `${held.name} is being prepared`}. It goes on by itself in a moment.`])))]
/** What a visual `text` says in rows: not its label, which is its name, nor what says that it is off, which stands by itself. */
export const rowsIn = (definition: Definition | undefined): readonly (readonly [name: string, of: string])[] =>
  Object.entries((visualOf(definition, 'text')?.shows ?? {}) as Named<string>).filter(([name]) => name !== 'label' && name !== 'off')

/** How much an alarm presses, the least first. */
export const PRIORITIES = ['notice', 'caution', 'warning', 'alarm', 'emergency'] as const
export type Priority = (typeof PRIORITIES)[number]
export const rankOf = (priority: Data | undefined): number => PRIORITIES.indexOf(priority as Priority)
/** The alarms that stand, each with the component it is about, where it says one. */
export const standingIn = (all: All): readonly { readonly alarm: Held; readonly priority: Priority; readonly about: string | undefined }[] => [...all.values()].flatMap(alarm => {
  const priority = PRIORITIES[rankOf(alarm.parameters?.priority)], about = alarm.parameters?.about
  return alarm.variables?.standing !== true || priority === undefined ? [] : [{ alarm, priority, about: typeof about === 'string' ? fullName(scenarioOf(alarm.name) ?? '/', about) : undefined }]
})

/** `label`: of the one to look at first: the one that presses most; of two, the one that follows from no other, then the one that came first. */
export type Alarmed = { readonly count: number; readonly priority: Priority; readonly label: string }
/** What stands in alarm, by the component: about it, or about something in it. An alarm that does not say what it is about is about what
 *  its list is in. */
export const alarmedIn = (all: All): ReadonlyMap<string, Alarmed> => {
  const found = new Map<string, { readonly count: number; readonly worst: Held }>()
  const order = ({ parameters, variables }: Held): readonly number[] => [-rankOf(parameters?.priority), variables?.['follows from'] ? 1 : 0, variables?.['came first'] === true ? 0 : 1, Number(variables?.since ?? 0)]
  const before = (a: Held, b: Held): boolean => { const x = order(a), y = order(b), i = x.findIndex((each, at) => each !== y[at]); return i !== -1 && x[i]! < y[i]! }
  for (const { alarm, about } of standingIn(all)) {
    let at = about ?? scenarioOf(alarm.name)
    // A list of alarms says how many stand in it itself.
    while (about === undefined && at !== undefined && typeof all.get(at)?.variables?.standing === 'number') at = scenarioOf(at)
    for (; at !== undefined && at !== '/'; at = scenarioOf(at)) {
      const has = found.get(at)
      found.set(at, { count: (has?.count ?? 0) + 1, worst: has === undefined || before(alarm, has.worst) ? alarm : has.worst })
    }
  }
  return new Map([...found].map(([name, { count, worst }]) => [name, { count, priority: worst.parameters?.priority as Priority, label: String(worst.parameters?.label || worst.name) }]))
}
export const alarmedInWords = ({ count, priority, label }: Alarmed): string => (count === 1 ? `One alarm stands: ${label} (${priority}).` : `${count} alarms stand. The first to look at: ${label} (${priority}).`)
