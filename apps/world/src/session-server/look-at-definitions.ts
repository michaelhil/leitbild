// A look at definitions, answered by whoever holds them: those for all, the agent's own, and those of other agents that are for it (9, 70, 86).

import { type Answer, type Data, type Definition, type SessionForm, type LookAtDefinitionsMessage, type Named, type Refused, isFor, no, readDefinitionName, same, toldKept } from '@leitbild/scenario'
import type { DefinitionsHeld } from '../scenarios/store.ts'
import type { WhyNot } from './can-run.ts'

/** The definitions under a name that the agent may see, each read. */
export const seenBy = async (definitions: DefinitionsHeld, keeper: string, under: string): Promise<Definition[]> => {
  const read = await Promise.all(definitions.names(under).filter(name => !name.startsWith('session/')).map(name => definitions.read(name)))
  return read.filter(definition => definition !== undefined && isFor(definition, keeper)) as Definition[]
}
export const noDefinition = (name: string): Refused =>
  no('name', `There is no definition ${name} for you.`, 'Look at the definitions with no name, or for a word, and take the name from that look.')

const plain = (definition: Definition): string => readDefinitionName(definition.name)!.name
/** What a word is looked for in: the name of a definition, what it is of, what it means, and the label it is shown under. */
const wordsOf = ({ name, of = '', means, parameters }: Definition): string => {
  const label = (parameters?.label as { readonly is?: unknown } | undefined)?.is
  return `${name}\n${of}\n${means}\n${typeof label === 'string' ? label : ''}`.toLowerCase()
}

/** What the whole definition says under `session`: its own, over that of what it is of (7). It tells what is meant to be started. */
const sessionOf = async (definitions: DefinitionsHeld, keeper: string, { name, of, session }: Definition, above: readonly string[] = []): Promise<SessionForm | undefined> => {
  const base = of === undefined || above.includes(of) ? undefined : await definitions.read(definitions.find(of) ?? of)
  const below = base && isFor(base, keeper) ? await sessionOf(definitions, keeper, base, [...above, name]) : undefined
  return below === undefined ? session : { ...below, ...session }
}

/** Without the scenarios this server cannot run, and without what is filed under one of them. */
const withoutThose = async (definitions: DefinitionsHeld, keeper: string, all: readonly Definition[], whyNot: WhyNot): Promise<readonly Definition[]> => {
  const not = (await Promise.all(all.map(async one => (await whyNot(one.name) !== undefined && await sessionOf(definitions, keeper, one) !== undefined ? [plain(one)] : [])))).flat()
  return not.length === 0 ? all : all.filter(one => !not.some(name => plain(one) === name || plain(one).startsWith(`${name}/`)))
}

/** A list leaves out what this server cannot run (`whyNot`); one that is named is told as it is written. */
export const lookAtDefinitions = async (definitions: DefinitionsHeld, keeper: string, sent: LookAtDefinitionsMessage, listed: number, whyNot: WhyNot = async () => undefined): Promise<Answer> => {
  const { name, word } = sent, found = name === undefined ? undefined : definitions.find(name)
  if (found !== undefined && word === undefined) {
    const one = await definitions.read(found)
    if (one === undefined || !isFor(one, keeper)) return noDefinition(name!)
    // What was kept holds what engines carried: a start and a `take in` have it, and no look tells it (39).
    const seen = one.kept ? await toldKept(definitions, one) : one
    return { done: true, seen, ...(same(seen, one) ? {} : { told: 'What is for an engine alone is left out.' }) }
  }
  const listedAs = async (definition: Definition, as = definition.name): Promise<Named<Data>> => {
    const session = await sessionOf(definitions, keeper, definition)
    return { name: as, means: definition.means, ...(session === undefined ? {} : { session }) }
  }
  let all = await withoutThose(definitions, keeper, await seenBy(definitions, keeper, name ?? ''), whyNot)
  if (word !== undefined) {
    const words = word.toLowerCase().split(/\s+/).filter(each => each !== '')
    all = all.filter(definition => { const text = wordsOf(definition); return words.every(each => text.includes(each)) })
    if (all.length === 0) return { done: true, seen: [], told: `No definition for you has ${words.length > 1 ? 'all these words' : 'this word'}. Look for fewer, or for another.` }
  } else if (name === undefined) {
    const firsts = new Map<string, Definition | undefined>()
    for (const definition of all) {
      const [first = '', ...rest] = plain(definition).split('/')
      if (rest.length === 0 || !firsts.has(first)) firsts.set(first, rest.length === 0 ? definition : undefined)
    }
    return { done: true, seen: await Promise.all([...firsts].map(([first, one]) => (one === undefined ? { name: first } : listedAs(one, first)))) }
  }
  if (name !== undefined && all.length === 0) return noDefinition(name)
  const left = sent.after === undefined ? all : all.filter(definition => plain(definition) > sent.after!), told = left.slice(0, listed)
  return {
    done: true, seen: await Promise.all(told.map(definition => listedAs(definition))),
    ...(left.length > told.length ? { cut: { after: plain(told.at(-1)!) } } : {}),
  }
}
