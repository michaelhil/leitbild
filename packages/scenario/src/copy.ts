// The copy a session runs on (54): every component by its full name. A component here is never changed but put anew, so that what
// was can be given back: a change that is refused, or only tried, leaves nothing (36, 103).

import { type Data, type Named, tidy } from './data.ts'
import type { Engine } from './engine.ts'
import type { HeldProgram } from './program.ts'
import type { AnswerFault, At, Because, Definition, FileForm, LetGo, Link, RoleForm, Stands } from './form.ts'
import { fullName, inScenario, lastPart, plainName, scenarioOf } from './names.ts'

/** What is wrong in a copy. `to`: the full name it leads to; to a role that may not see that, `less` is told and not `why` (48). */
export type Wrong = AnswerFault & { readonly because?: Because; readonly to?: string; readonly less?: string }
export type RoleInCopy = {
  readonly for: readonly string[]; readonly sees: readonly string[]; readonly requests: readonly string[]; readonly changes: readonly string[]
  readonly 'when left'?: LetGo; readonly 'at most'?: number; readonly 'taken by': readonly string[]
}
/** A role as the copy holds it, from what is said of it: null and what is not said are the same. */
export const roleWith = (says: RoleForm, takenBy: readonly string[]): RoleInCopy => tidy<RoleInCopy>({
  for: says.for ?? [], sees: says.sees ?? [], requests: says.requests ?? [], changes: says.changes ?? [],
  'when left': says['when left'] ?? undefined, 'at most': says['at most'] ?? undefined, 'taken by': takenBy,
})
export type EngineInCopy = {
  readonly code?: string; readonly moves: readonly string[]; readonly files: readonly FileForm[]; readonly program?: FileForm
  readonly 'computed to': number
  readonly stands?: Stands
  /** It starts on variables it left: then it waits until time passes (35). */
  readonly left?: true
}
/** The code that runs for an engine. `told`: the number of the last line it was told of. `reads`: it reads what was requested. */
export type Runs = { readonly engine: Engine; readonly program?: HeldProgram; told: number; reads: boolean }
/** A component in the copy. Its definition is whole. Names stand here as they were written. */
export type InCopy = {
  readonly name: string; readonly of: string; readonly definition: Definition; readonly ofs: readonly string[]
  readonly at?: At; readonly link?: Link; readonly connected: readonly string[]
  /** The names of one part of what is directly in it. */
  readonly contains: readonly string[]
  readonly parameters: Named<Data>; readonly variables: Named<Data>
  readonly engine?: EngineInCopy; readonly role?: RoleInCopy; readonly runs?: Runs
}
/** What has changed since a moment, by full name: what was there. */
export type Journal = {
  readonly before: ReadonlyMap<string, InCopy | undefined>
  /** Everything is again as it was. */
  back(): void
  /** What changed stays. */
  stay(): void
}
export type Copy = {
  /** Counts up when a component comes, goes, or leads elsewhere: what is worked out from the copy holds until then. */
  readonly shape: number
  readonly size: number
  get(name: string): InCopy | undefined
  has(name: string): boolean
  all(): Iterable<InCopy>
  put(here: InCopy): void
  drop(name: string): void
  /** The full names of what a component is connected with, whichever of the two says it (13). */
  connected(name: string): ReadonlySet<string>
  /** Whether it is this one that says it. */
  saysConnected(name: string, other: string): boolean
  begin(): Journal
  /** One as it was before the change that is being made just now, where one is; and the names of all that this change has touched. */
  settled(name: string): InCopy | undefined
  touched(): Iterable<string>
}

/** How often each says that it is connected with which other; and of each, how often which others say it. */
type Ends = Map<string, Map<string, number>>
const counts = (ends: Ends, name: string, other: string, by: 1 | -1): void => {
  const all = ends.get(name) ?? new Map<string, number>(), many = (all.get(other) ?? 0) + by
  if (many > 0) all.set(other, many); else all.delete(other)
  if (all.size > 0) ends.set(name, all); else ends.delete(name)
}
const leads = ['of', 'link', 'connected', 'contains', 'parameters', 'definition', 'at'] as const
export const copyWith = (components: Iterable<InCopy> = []): Copy => {
  let held = new Map<string, InCopy>(), shape = 0
  const journals: { readonly before: Map<string, InCopy | undefined>; order?: readonly string[] }[] = []
  const note = (name: string, goes: boolean): void => {
    for (const journal of journals) {
      if (!journal.before.has(name)) journal.before.set(name, held.get(name))
      if (goes) journal.order ??= [...held.keys()]
    }
  }
  // Laid out when it is first asked, and from then on kept as components come, change and go: so one change that connects many reckons each once.
  let ends: { readonly says: Ends; readonly saidBy: Ends } | undefined
  const isSaid = (name: string, was: readonly string[] = [], is: readonly string[] = []): void => {
    if (ends === undefined || was === is) return
    const scenario = scenarioOf(name) ?? '/'
    let first = 0, wasTo = was.length, isTo = is.length
    while (first < wasTo && first < isTo && was[first] === is[first]) first += 1
    while (wasTo > first && isTo > first && was[wasTo - 1] === is[isTo - 1]) wasTo -= 1, isTo -= 1
    for (const [list, by] of [[was.slice(first, wasTo), -1], [is.slice(first, isTo), 1]] as const) for (const written of list) {
      const other = fullName(scenario, written)
      if (other !== undefined) counts(ends.says, name, other, by), counts(ends.saidBy, other, name, by)
    }
  }
  const endsNow = (): NonNullable<typeof ends> => {
    if (ends === undefined) { ends = { says: new Map(), saidBy: new Map() }; for (const here of held.values()) isSaid(here.name, [], here.connected) }
    return ends
  }
  const copy: Copy = {
    get shape() { return shape }, get size() { return held.size },
    get: name => held.get(name), has: name => held.has(name), all: () => held.values(),
    put: here => {
      const was = held.get(here.name)
      note(here.name, false)
      if (was === undefined || leads.some(name => was[name] !== here[name]) || (['sees', 'requests', 'changes'] as const).some(list => was.role?.[list] !== here.role?.[list])) shape += 1
      isSaid(here.name, was?.connected, here.connected)
      held.set(here.name, here)
    },
    settled: name => (journals[0]?.before.has(name) ? journals[0].before.get(name) : held.get(name)), touched: () => journals[0]?.before.keys() ?? [],
    drop: name => { note(name, true); isSaid(name, held.get(name)?.connected); held.delete(name); shape += 1 },
    connected: name => new Set([...endsNow().says.get(name)?.keys() ?? [], ...endsNow().saidBy.get(name)?.keys() ?? []]),
    saysConnected: (name, other) => endsNow().says.get(name)?.has(other) === true,
    begin: () => {
      const journal: (typeof journals)[number] = { before: new Map() }, from = shape
      journals.push(journal)
      const over = (): void => void journals.splice(journals.indexOf(journal), 1)
      return {
        before: journal.before, stay: over,
        back: () => {
          over()
          for (const [name, was] of journal.before) {
            isSaid(name, held.get(name)?.connected, was?.connected)
            if (was === undefined) held.delete(name); else held.set(name, was)
          }
          if (journal.order !== undefined) held =
            new Map(journal.order.flatMap(name => { const here = held.get(name); return here ? [[name, here]] : [] }))
          if (shape !== from) shape += 1
        },
      }
    },
  }
  for (const here of components) copy.put(here)
  return copy
}
/** A component and everything in it, however far in: each before what it contains. */
export const within = (copy: Copy, name: string): InCopy[] => {
  const here = copy.get(name), out: InCopy[] = here ? [here] : []
  for (let i = 0; i < out.length; i += 1) for (const inner of out[i]!.contains) {
    const one = copy.get(inScenario(out[i]!.name, inner))
    if (one !== undefined) out.push(one)
  }
  return out
}
/** By the scenario they are in: components by their names of one part. */
const byScenario = (copy: Copy, names: readonly string[]): ReadonlyMap<InCopy, ReadonlySet<string>> => {
  const all = new Map<InCopy, Set<string>>()
  for (const name of names) {
    const around = copy.get(scenarioOf(name) ?? '')
    if (around !== undefined) all.set(around, (all.get(around) ?? new Set()).add(lastPart(name)))
  }
  return all
}
/** Puts components in the copy, and those of them that `names` says into the scenario around them. */
export const putIn = (copy: Copy, here: readonly InCopy[], names: readonly string[] = here.slice(0, 1).map(one => one.name)): void => {
  for (const one of here) copy.put(one)
  for (const [around, inner] of byScenario(copy, names)) copy.put({ ...around, contains: [...new Set([...around.contains, ...inner])] })
}
/** Takes components out of the copy, with everything in them. */
export const dropFrom = (copy: Copy, ...names: readonly string[]): readonly InCopy[] => {
  const gone = names.flatMap(name => within(copy, name)), all = byScenario(copy, names)
  for (const one of gone) copy.drop(one.name)
  for (const [around, inner] of all) if (copy.has(around.name)) copy.put({ ...around, contains: around.contains.filter(name => !inner.has(name)) })
  return gone
}
/** Why this one does not take in a component that is of `ofs`: it says which definitions it takes (19). */
export const takesNot = ({ name, definition: { takes } }: Pick<InCopy, 'name' | 'definition'>, ofs: readonly string[]): string | undefined =>
  (takes === undefined || takes.some(taken => ofs.includes(plainName(taken))) ? undefined : `${name} takes only ${takes.join(', ')}`)
