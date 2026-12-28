// Whether this server can run a scenario: whether it has the program of every engine in it (32). It is read from the definitions and from the
// folder of the programs, and nothing is started for it. A look at the definitions and a start both follow it. No definition says it of
// itself: it is a fact about the server.
//
// Whether a program that is there runs here is found out only when it is started: then its engine stands, and says so.

import { type Definition, type FileForm, type Use, definitionOver, naming, useOver } from '@leitbild/scenario'
import type { DefinitionsHeld } from '../scenarios/store.ts'

/** Every program that an engine in a definition names, however far in, with what each use of a component changes. Of what people wrote it is
 *  worked out once: that is the same for as long as the server runs. */
export const programsOf = (definitions: Pick<DefinitionsHeld, 'read' | 'find'>): (name: string) => Promise<readonly FileForm[]> => {
  const known = new Map<string, readonly FileForm[]>()
  /** With everything of the definitions it is of, and with the number of each name (7, 8). One that is of itself ends there, and does not start. */
  const whole = async (name: string, above: readonly string[] = []): Promise<Definition | undefined> => {
    const read = above.includes(name) ? undefined : await definitions.read(name), said = read && naming(read, one => (one.includes('#') ? one : definitions.find(one) ?? one))
    const base = said?.of === undefined ? undefined : await whole(said.of, [...above, name])
    return base === undefined ? said : definitionOver(base, said!)
  }
  /** `above`: every use this one stands in. One that stands in the very same would have no end, and does not start. */
  const inUse = async ({ of, contains }: Use, above: readonly string[]): Promise<readonly FileForm[]> => {
    const same = JSON.stringify([of, contains])
    if (of === undefined || above.includes(same)) return []
    const found = contains === undefined ? known.get(of) : undefined
    if (found !== undefined) return found
    const its = await whole(of), inside = Object.values(useOver({ contains: its?.contains ?? {} }, { contains: contains ?? {} })!.contains!)
    const all = [...its?.engine?.program ? [its.engine.program] : []]
    for (const use of inside) if (use !== null) all.push(...await inUse(use, [...above, same]))
    const each = [...new Map(all.map(one => [`${one.file} ${one.checksum}`, one])).values()]
    if (contains === undefined && !/^(session|agent)\//.test(of)) known.set(of, each)
    return each
  }
  return async name => inUse({ of: definitions.find(name) ?? name }, [])
}

/** Why this server cannot run what a definition says, in the words of the first program it has not got; undefined: it can. */
export type WhyNot = (name: string) => Promise<string | undefined>
export const canRun = (definitions: Pick<DefinitionsHeld, 'read' | 'find'>, hasNot: (program: FileForm) => Promise<string | undefined>): WhyNot => {
  const needs = programsOf(definitions)
  return async name => {
    for (const program of await needs(name)) { const why = await hasNot(program); if (why !== undefined) return why }
    return undefined
  }
}
