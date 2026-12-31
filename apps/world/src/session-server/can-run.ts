// Whether this server can run a scenario: whether it has the program of every engine in it (32). It is read from the definitions and from the
// folder of the programs, and nothing is started for it. A look at the definitions and a start both follow it. No definition says it of
// itself: it is a fact about the server.
//
// Whether a program that is there runs here is found out only when it is started: then its engine stands, and says so.

import { type Definition, type EngineForm, type FileForm, type Use, definitionOver, naming, useOver } from '@leitbild/scenario'
import { type DefinitionsHeld, ifReadable } from '../scenarios/store.ts'

/** What a definition holds, itself with it: how many components, and each engine once that names another code, program or files than the rest. */
export type Inside = { readonly components: number; readonly engines: readonly EngineForm[] }
export type InsideOf = (name: string) => Promise<Inside>
/** What is in a definition, however far in, with what each use of a component changes. Of what people wrote, and of what an agent
 *  kept, by its number, it is worked out once: that is the same for as long as the server runs. */
export const insideOf = (definitions: Pick<DefinitionsHeld, 'read' | 'find'>): InsideOf => {
  const known = new Map<string, Inside>()
  /** With everything of the definitions it is of, and with the number of each name (7, 8). One that is of itself ends there, and does not start. */
  const whole = async (name: string, above: readonly string[] = []): Promise<Definition | undefined> => {
    const read = above.includes(name) ? undefined : await ifReadable(definitions.read(name)), said = read && naming(read, one => (one.includes('#') ? one : definitions.find(one) ?? one))
    const base = said?.of === undefined ? undefined : await whole(said.of, [...above, name])
    return base === undefined ? said : definitionOver(base, said!)
  }
  /** `read`: what was read whole for this answer, each once, however many uses are of it. `above`: every use this one stands in. One that stands in the very same would have no end, and does not start. */
  const inUse = async ({ of, contains }: Use, above: readonly string[], read: Map<string, Definition | undefined>): Promise<Inside> => {
    const same = JSON.stringify([of, contains])
    if (of === undefined || above.includes(same)) return { components: 1, engines: [] }
    const found = contains === undefined ? known.get(of) : undefined
    if (found !== undefined) return found
    if (!read.has(of)) read.set(of, await whole(of))
    const its = read.get(of), inside = Object.values(useOver({ contains: its?.contains ?? {} }, { contains: contains ?? {} })!.contains!)
    const engines = its?.engine === undefined ? [] : [its.engine]
    let components = 1
    for (const use of inside) if (use !== null) { const more = await inUse(use, [...above, same], read); components += more.components, engines.push(...more.engines) }
    const each = { components, engines: [...new Map(engines.map(one => [JSON.stringify([one.code, one.program, one.files]), one])).values()] }
    // How a session rested has another number each time, and is let go of; what is not there may come.
    if (contains === undefined && (!/^(session|agent)\//.test(of) || its !== undefined && /^agent\/.*#\d+$/.test(of))) known.set(of, each)
    return each
  }
  return async name => inUse({ of: definitions.find(name) ?? name }, [], new Map())
}
/** Every program that an engine in a definition names, each once. */
export const programsOf = (inside: InsideOf) => async (name: string): Promise<readonly FileForm[]> =>
  [...new Map((await inside(name)).engines.flatMap(({ program }) => (program ? [[`${program.file} ${program.checksum}`, program] as const] : []))).values()]

/** Why this server cannot run what a definition says, in the words of the first program it has not got; undefined: it can. */
export type WhyNot = (name: string) => Promise<string | undefined>
export const canRun = (inside: InsideOf, hasNot: (program: FileForm) => Promise<string | undefined>): WhyNot => {
  const needs = programsOf(inside)
  return async name => {
    for (const program of await needs(name)) { const why = await hasNot(program); if (why !== undefined) return why }
    return undefined
  }
}
