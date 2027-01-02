// A definition whole: with everything of the definitions it is of (7), and only for whom it is (9, 70). That is asked of the name somebody says,
// and of nothing that lies inside what it names: what a definition holds goes with it.
// And a use laid over what was said before it, which is how a scenario says only what differs (16, 17).

import { type Named, inOneText, saidOf, tidy } from './data.ts'
import { CannotRead, type Definitions, namesIn, naming } from './definitions.ts'
import { type Definition, type Use, checkDefinition, usedTwice } from './form.ts'
import type { Agent, Given } from './given.ts'
import type { May } from './may.ts'
import { plainName, readAgent } from './names.ts'

/** Who an agent is in a session: as lines write it, and the name its own definitions lie under (84). */
export type Who = { readonly agent: string; readonly keeps?: string }
export const whoOf = (agent: Agent): Who => {
  const { agent: written, for: person } = typeof agent === 'string' ? { agent } : agent, read = readAgent(written)
  return tidy<Who>({ agent: written, keeps: read?.is === 'person' ? read.name : read?.is === 'ai' ? person : undefined })
}

/** `ofs`: the names, with no numbers, of the definition and of every definition it is of: an engine that moves one moves it (7). One that
 *  was kept again under its own name has that name in it more than once. */
export type Whole = { readonly definition: Definition; readonly ofs: readonly string[]
  /** The definition as it is written, and every one it is of, each saying only what differs. */
  readonly all: readonly Definition[] }
export type Reader = {
  /** The definition of this name, or the one given, whole; or why there is none for this agent. With no agent, the session reads. */
  whole(name: string | Definition, who?: Who): Promise<Whole | string>
  read(name: string): Promise<Definition | undefined>
  /** Why the definition of a name is not for an agent, whether or not there is one; undefined: it is. */
  notFor(name: string, who: Who): string | undefined
  /** With the number that each name of a definition in it means now (8). */
  numbered<T extends Definition | Use>(said: T): Promise<T>
}

export const laid = <T extends object>(below: T | undefined, above: T | undefined): T | undefined =>
  (below === undefined ? above : above === undefined ? below : { ...below, ...above })
const LAID = ['properties', 'parameters', 'variables', 'actions', 'visuals', 'engine', 'role', 'session'] as const
type Says = { readonly [name in (typeof LAID)[number]]?: object } & { readonly contains?: Named<Use | null> }
/** Everything one text says, over everything another does: what stands under each of these names is laid together name by name. */
const allOver = <T extends Says>(below: Says, above: T): T => tidy<T>({
  ...below, ...above, ...Object.fromEntries(LAID.map(name => [name, laid(below[name], above[name])])),
  contains: below.contains === undefined && above.contains === undefined ? undefined : containsOver(below.contains, above.contains),
})
/** What a use says, laid over what was said before: what it names again differs, null is "not there", and another `of` is a new
 *  copy (16, 17). Both say the numbers of their definitions, or neither does. */
export const useOver = (before: Use | null | undefined, use: Use | null): Use | null =>
  use === null || before === null || before === undefined || (use.of !== undefined && use.of !== before.of) ? use
  : allOver(before, use)
export const containsOver = (before: Named<Use | null> = {}, said: Named<Use | null> = {}): Named<Use | null> =>
  Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(said)])].map(name =>
    [name, Object.hasOwn(said, name) ? useOver(saidOf(before, name), said[name]!) : before[name]!]))

/** A definition, with everything of the whole one it is of (7). */
export const definitionOver = (below: Definition, said: Definition): Definition => {
  const { written: _written, kept: _kept, ...passed } = below
  return allOver(passed, said)
}

/** What whoever keeps under this name may with the definition of a name, of whatever number: what a session kept is for that session, and what an agent kept is that
 *  agent's own, and for others as far as the server says (9, 70). Undefined: to them there is none. */
export const mayWith = (name: string, keeps: string | undefined, others?: Given['may with'], session?: string): May | undefined => {
  const plain = plainName(name), [first, whose] = plain.split('/')
  if (first === 'session') return whose === session ? 'use' : undefined
  return first !== 'agent' ? 'use' : keeps !== undefined && keeps === whose ? 'in charge' : others?.(name, keeps)
}

/** What somebody kept that is in these definitions and is not for those who are meant, each once: themselves, what they are of and what they contain, however far in.
 *  `isFor` says of one, by its name and number, whether it is for them: then so is all it holds, and it is not gone into. What people wrote names nothing that was kept, and
 *  is not read. One that cannot be read is left out: nothing is made of it. */
export const notForThem = async (definitions: Pick<Definitions, 'read' | 'find'>, names: readonly string[], isFor: (name: string) => boolean): Promise<readonly Definition[]> => {
  const met = new Set<string>(), all: Definition[] = []
  const goInto = async (name: string): Promise<void> => {
    const full = /^(agent|session)\//.test(name) && !name.includes('#') ? await definitions.find(name) ?? name : name
    if (!/^(agent|session)\//.test(name) || met.has(full)) return
    met.add(full)
    if (full.startsWith('agent/') && isFor(full)) return
    let said: Definition | undefined
    try { said = await definitions.read(full) } catch (failure) { if (failure instanceof CannotRead) return; throw failure }
    if (said === undefined) return
    if (full.startsWith('agent/')) all.push(said)
    for (const inner of namesIn(said)) await goInto(inner)
  }
  for (const name of names) await goInto(name)
  return all
}

export const readerOf = (definitions: Definitions, session: string, others?: Given['may with']): Reader => {
  // By name with its number: what is written under a number is never written again (8).
  const held = new Map<string, Whole>()
  const read = async (name: string): Promise<Definition | undefined> => held.get(name)?.all[0] ?? await definitions.read(name)
  /** The definition of this name, or why there is none to go on with. */
  const found = async (name: string, none: string): Promise<Definition | string> => {
    try { return await read(name) ?? none } catch (failure) { if (failure instanceof CannotRead) return failure.message; throw failure }
  }
  const numbered = async <T extends Definition | Use>(said: T): Promise<T> => {
    const now = new Map<string, string>()
    for (const name of namesIn(said)) if (!name.includes('#') && !now.has(name)) now.set(name, await definitions.find(name) ?? name)
    return now.size === 0 ? said : naming(said, name => now.get(name) ?? name)
  }
  /** `chain`: the definitions, by name and number, that this one was met in. A number of a name may be of an earlier number of it: so is what
   *  is started, changed and kept again. Met twice under one number it has no end. A name written with no number was read as the newest. */
  const make = async (raw: Definition, chain: readonly string[]): Promise<Whole | string> => {
    const made = held.get(raw.name), own = plainName(raw.name)
    if (made !== undefined) return made
    if (chain.includes(raw.name)) return `the definition ${own} is of itself`
    const { faults } = checkDefinition(raw)
    if (faults !== undefined) return `the definition ${raw.name} is not as the form says: ${inOneText(faults)}`
    const said = await numbered(raw)
    if (said.of === undefined) return { definition: said, ofs: [own], all: [said] }
    const baseSaid = await found(said.of, `there is no definition ${said.of}, and ${own} is of it`)
    if (typeof baseSaid === 'string') return baseSaid
    const base = await make(baseSaid, [...chain, raw.name])
    if (typeof base === 'string') return base
    const definition = definitionOver(base.definition, said), twice = usedTwice(definition).map(([, name]) => name)
    if (twice.length > 0) return `the definition ${own}, with what it has of ${plainName(base.definition.name)}, uses a name twice: ${twice.join(', ')}`
    return { ofs: [own, ...base.ofs], all: [said, ...base.all], definition }
  }
  const notFor = (name: string, who: Who): string | undefined => (mayWith(name, who.keeps, others, session) !== undefined ? undefined : `the definition ${name} is not for ${who.agent}`)
  return {
    read, numbered, notFor,
    whole: async (name, who) => {
      const said = typeof name === 'string' ? await found(name, `there is no definition ${name}`) : name
      if (typeof said === 'string') return said
      const made = await make(said, [])
      if (typeof made === 'string') return made
      if (typeof name === 'string') held.set(said.name, made)
      return who === undefined ? made : notFor(said.name, who) ?? made
    },
  }
}
