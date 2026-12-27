// A look at definitions, answered by whoever holds them: those for all, the agent's own, and those of other agents that are for it (9, 70, 86).

import { type Answer, type Data, type Definition, type LookAtDefinitionsMessage, type Named, type Refused, definitionOver, isFor, no, readDefinitionName } from '@leitbild/scenario'
import type { DefinitionsHeld } from '../scenarios/store.ts'

/** The definitions under a name that the agent may see, each read. */
export const seenBy = async (definitions: DefinitionsHeld, keeper: string, under: string): Promise<Definition[]> => {
  const read = await Promise.all(definitions.names(under).filter(name => !name.startsWith('session/')).map(name => definitions.read(name)))
  return read.filter(definition => definition !== undefined && isFor(definition, keeper)) as Definition[]
}
export const noDefinition = (name: string): Refused =>
  no('name', `There is no definition ${name} for you.`, 'Look at the definitions with no name, or for a word, and take the name from that look.')

/** What a word is looked for in: the name of a definition, what it is of, what it means, and the label it is shown under. */
const wordsOf = ({ name, of = '', means, parameters }: Definition): string => {
  const label = (parameters?.label as { readonly is?: unknown } | undefined)?.is
  return `${name}\n${of}\n${means}\n${typeof label === 'string' ? label : ''}`.toLowerCase()
}

/** A definition with everything of those it is of (7). */
const wholeOf = async (definitions: DefinitionsHeld, own: Definition): Promise<Definition> => {
  const below = own.of === undefined ? undefined : await definitions.read(own.of)
  return below === undefined ? own : definitionOver(await wholeOf(definitions, below), own)
}
/** One of a list: its name, what it means, and what it says a session of it does (forms 11). A name with no definition is what others are filed under. */
const listedAs = async (definitions: DefinitionsHeld, name: string, one?: Definition): Promise<Named<Data>> => {
  const session = one && (await wholeOf(definitions, one)).session
  return { name, ...(one === undefined ? {} : { means: one.means }), ...(session === undefined ? {} : { session: session as Data }) }
}

export const lookAtDefinitions = async (definitions: DefinitionsHeld, keeper: string, sent: LookAtDefinitionsMessage, listed: number): Promise<Answer> => {
  const { name, word } = sent, found = name === undefined ? undefined : definitions.find(name)
  if (found !== undefined && word === undefined) {
    const one = await definitions.read(found)
    return one !== undefined && isFor(one, keeper) ? { done: true, seen: one } : noDefinition(name!)
  }
  let all = await seenBy(definitions, keeper, name ?? '')
  if (word !== undefined) {
    const words = word.toLowerCase().split(/\s+/).filter(each => each !== '')
    all = all.filter(definition => { const text = wordsOf(definition); return words.every(each => text.includes(each)) })
    if (all.length === 0) return { done: true, seen: [], told: `No definition for you has ${words.length > 1 ? 'all these words' : 'this word'}. Look for fewer, or for another.` }
  } else if (name === undefined) {
    const byName = new Map(all.map(definition => [definition.name, definition]))
    return { done: true, seen: await Promise.all([...new Set(all.map(definition => definition.name.split('/')[0]!))].map(first => listedAs(definitions, first, byName.get(first)))) }
  }
  if (name !== undefined && all.length === 0) return noDefinition(name)
  const plain = (definition: Definition): string => readDefinitionName(definition.name)!.name
  const left = sent.after === undefined ? all : all.filter(definition => plain(definition) > sent.after!), told = left.slice(0, listed)
  return {
    done: true, seen: await Promise.all(told.map(definition => listedAs(definitions, definition.name, definition))),
    ...(left.length > told.length ? { cut: { after: plain(told.at(-1)!) } } : {}),
  }
}
