// A definition whole: with everything of the definitions it is of (7), and only for whom it is (9, 70).
// And a use laid over what was said before it, which is how a scenario says only what differs (16, 17).

import { type Named, saidOf, tidy } from './data.ts'
import { type Definitions, namesIn, naming } from './definitions.ts'
import { type Definition, type Use, checkDefinition } from './form.ts'
import type { Agent } from './given.ts'
import { plainName, readAgent } from './names.ts'

/** Who an agent is in a session: as lines write it, and the name its own definitions lie under (84). */
export type Who = { readonly agent: string; readonly keeps?: string }
export const whoOf = (agent: Agent): Who => {
  const written = typeof agent === 'string' ? agent : agent.agent, read = readAgent(written)
  const keeps = read?.is === 'person' ? read.name : read?.is === 'ai' && typeof agent !== 'string' ? agent.for : undefined
  return keeps === undefined ? { agent: written } : { agent: written, keeps }
}

/** `ofs`: the names, with no numbers, of the definition and of every definition it is of: an engine that moves one moves it (7). */
export type Whole = { readonly definition: Definition; readonly ofs: readonly string[] }
export type Reader = {
  /** The definition of this name, or the one given, whole; or why there is none for this agent. With no agent, the session reads. */
  whole(name: string | Definition, who?: Who): Promise<Whole | string>
  read(name: string): Promise<Definition | undefined>
  /** With the number that each name of a definition in it means now (8). */
  numbered<T extends Definition | Use>(said: T): Promise<T>
}

export const laid = <T extends object>(below: T | undefined, above: T | undefined): T | undefined =>
  (below === undefined ? above : above === undefined ? below : { ...below, ...above })
/** What a use says, laid over what was said before: what it names again differs, null is "not there", and another `of` is a new
 *  copy (16, 17). Both say the numbers of their definitions, or neither does. */
export const useOver = (before: Use | null | undefined, use: Use | null): Use | null =>
  use === null || before === null || before === undefined || (use.of !== undefined && use.of !== before.of) ? use
  : tidy<Use>({
    ...before, ...use, parameters: laid(before.parameters, use.parameters), variables: laid(before.variables, use.variables),
    role: laid(before.role, use.role), engine: laid(before.engine, use.engine),
    contains: use.contains === undefined ? before.contains : containsOver(before.contains, use.contains),
  })
export const containsOver = (before: Named<Use | null> = {}, said: Named<Use | null> = {}): Named<Use | null> =>
  Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(said)])].map(name =>
    [name, Object.hasOwn(said, name) ? useOver(saidOf(before, name), said[name]!) : before[name]!]))

/** A definition, with everything of the whole one it is of (7). */
export const definitionOver = (below: Definition, said: Definition): Definition => {
  const { written: _written, for: _for, kept: _kept, ...passed } = below
  return tidy<Definition>({
    ...passed, ...said, properties: laid(below.properties, said.properties), parameters: laid(below.parameters, said.parameters),
    variables: laid(below.variables, said.variables), actions: laid(below.actions, said.actions), visuals: laid(below.visuals, said.visuals),
    engine: laid(below.engine, said.engine), role: laid(below.role, said.role), session: laid(below.session, said.session),
    contains: below.contains === undefined && said.contains === undefined ? undefined : containsOver(below.contains, said.contains),
  })
}

/** Whether a definition is for an agent that keeps under this name: one of a session for that session, one of an agent for that agent and for those it names (9, 70). */
export const isFor = (definition: Pick<Definition, 'name' | 'for'>, keeps: string | undefined, session?: string): boolean => {
  const [first, whose] = plainName(definition.name).split('/')
  if (first === 'session') return whose === session
  return first !== 'agent' || definition.for === 'all' || (keeps !== undefined
    && (keeps === whose || definition.for?.includes(keeps) === true))
}

type All = Whole & { readonly all: readonly Definition[] }
export const readerOf = (definitions: Definitions, session: string): Reader => {
  // By name with its number: what is written under a number is never written again (8).
  const held = new Map<string, All>()
  const read = async (name: string): Promise<Definition | undefined> => held.get(name)?.all[0] ?? await definitions.read(name)
  const numbered = async <T extends Definition | Use>(said: T): Promise<T> => {
    const now = new Map<string, string>()
    for (const name of namesIn(said)) if (!name.includes('#') && !now.has(name)) now.set(name, await definitions.find(name) ?? name)
    return now.size === 0 ? said : naming(said, name => now.get(name) ?? name)
  }
  const make = async (raw: Definition, chain: readonly string[]): Promise<All | string> => {
    const found = held.get(raw.name), own = plainName(raw.name)
    if (found !== undefined) return found
    if (chain.includes(own)) return `the definition ${own} is of itself`
    const { faults } = checkDefinition(raw)
    if (faults !== undefined) return `the definition ${raw.name} is not as the form says: ${faults.map(fault => `${fault.in}: ${fault.why}`).join('; ')}`
    const said = await numbered(raw)
    if (said.of === undefined) return { definition: said, ofs: [own], all: [said] }
    const baseSaid = await read(said.of)
    if (baseSaid === undefined) return `there is no definition ${said.of}, and ${own} is of it`
    const base = await make(baseSaid, [...chain, own])
    if (typeof base === 'string') return base
    const below = base.definition, more = (['variables', 'actions'] as const).flatMap(list =>
      Object.keys(said[list] ?? {}).filter(name => saidOf(below[list] as Named<unknown> | undefined, name) === undefined))
    if (more.length > 0)
      return `the definition ${own} is of ${plainName(below.name)} and has the same variables and actions: it cannot add ${more.join(', ')}`
    return { ofs: [own, ...base.ofs], all: [said, ...base.all], definition: definitionOver(below, said) }
  }
  return {
    read, numbered,
    whole: async (name, who) => {
      const said = typeof name === 'string' ? await read(name) : name
      if (said === undefined) return `there is no definition ${name as string}`
      const made = await make(said, [])
      if (typeof made === 'string') return made
      if (typeof name === 'string') held.set(said.name, made)
      const not = who && made.all.find(one => !isFor(one, who.keeps, session))
      return not === undefined ? made : `the definition ${not.name} is not for ${who!.agent}`
    },
  }
}
