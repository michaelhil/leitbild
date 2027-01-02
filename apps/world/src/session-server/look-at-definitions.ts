// A look at definitions, answered by whoever holds them: those for all, the agent's own, and those of other agents that are for it (9, 70, 86). What one holds
// goes with it: of a definition that is for them everything is told that it has of others.

import { type Answer, type Data, type Definition, type SessionForm, type LookAtDefinitionsMessage, type Named, type Refused, no, readDefinitionName, same, toldKept, wordsIn, wordsOfAction } from '@leitbild/scenario'
import { type DefinitionsHeld, ifReadable } from '../scenarios/store.ts'
import type { WhyNot } from './can-run.ts'

/** Whether the definition of a name is for whoever looks. */
export type IsFor = (name: string) => boolean
/** The definitions under a name that the agent may see, each read. One that cannot be read is left out. */
export const seenBy = async (definitions: DefinitionsHeld, isFor: IsFor, under: string): Promise<Definition[]> => {
  const read = await Promise.all(definitions.names(under).filter(name => !name.startsWith('session/') && isFor(name)).map(name => ifReadable(definitions.read(name))))
  return read.filter(definition => definition !== undefined) as Definition[]
}
export const noDefinition = (name: string): Refused =>
  no('name', `There is no definition ${name} for you.`, 'Look at the definitions with no name, or for a word, and take the name from that look.')

/** The one of this name and number, where it is for the agent. */
export const oneFor = async (definitions: DefinitionsHeld, isFor: IsFor, found: string): Promise<Definition | undefined> => (isFor(found) ? await definitions.read(found) : undefined)
/** `what`: the definition or the session that was named; `why` it is not read. */
export const cannotRead = (what: string, why: string): Refused =>
  no('server', `The ${what} ${why}.`, 'It stays as it is. Take another, or tell whoever runs the server.')

const plain = (definition: Definition): string => readDefinitionName(definition.name)!.name
/** What a definition itself says it is called where it is shown. */
const ownLabel = ({ parameters }: Definition): string | undefined => {
  const label = (parameters?.label as { readonly is?: unknown } | undefined)?.is
  return typeof label === 'string' && label !== '' ? label : undefined
}
/** What a definition itself says it is about: its parameter `tags`, a list of words. */
const ownTags = ({ parameters }: Definition): readonly string[] | undefined => {
  const tags = (parameters?.tags as { readonly is?: unknown } | undefined)?.is, words = Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string' && tag !== '') : []
  return words.length > 0 ? words : undefined
}
/** Where a definition itself says it stands in a list of scenarios: its parameter `order`, a number, the lowest first. What is of another stands where it says itself, or nowhere. */
const ownOrder = ({ parameters }: Definition): number | undefined => {
  const order = (parameters?.order as { readonly is?: unknown } | undefined)?.is
  return typeof order === 'number' && Number.isFinite(order) ? order : undefined
}
/** What a word is looked for in: the name of a definition, what it is of, what it means, the label it is shown under, its tags, and the actions it says itself. */
const wordsOf = (definition: Definition): string => [definition.name, definition.of ?? '', definition.means, ownLabel(definition) ?? '', ...ownTags(definition) ?? [],
  ...Object.entries(definition.actions ?? {}).map(([name, action]) => wordsOfAction(name, action))].join('\n').toLowerCase()

type Whole = { readonly label?: string; readonly tags?: readonly string[]; readonly session?: SessionForm }
/** What the whole definition says under `session`, its label and its tags: its own, over that of what it is of (7). `session` tells what is meant to be started. */
const wholeOf = async (definitions: DefinitionsHeld, definition: Definition, above: readonly string[] = []): Promise<Whole> => {
  const { name, of } = definition, base = of === undefined || above.includes(of) ? undefined : await ifReadable(definitions.read(definitions.find(of) ?? of))
  const below: Whole = base ? await wholeOf(definitions, base, [...above, name]) : {}
  const label = ownLabel(definition) ?? below.label, tags = ownTags(definition) ?? below.tags, session = below.session === undefined ? definition.session : { ...below.session, ...definition.session }
  return { ...(label === undefined ? {} : { label }), ...(tags === undefined ? {} : { tags }), ...(session === undefined ? {} : { session }) }
}

/** Without the scenarios this server cannot run, and without what is filed under one of them. */
const withoutThose = async (definitions: DefinitionsHeld, all: readonly Definition[], whyNot: WhyNot): Promise<readonly Definition[]> => {
  const not = (await Promise.all(all.map(async one => (await whyNot(one.name) !== undefined && (await wholeOf(definitions, one)).session !== undefined ? [plain(one)] : [])))).flat()
  return not.length === 0 ? all : all.filter(one => !not.some(name => plain(one) === name || plain(one).startsWith(`${name}/`)))
}

/** What a list names of what others kept, and what they call themselves. Left out: all that is for whoever looks, and nobody. */
type InLists = { readonly names: IsFor; readonly by: (name: string) => string | undefined }
/** A list leaves out what this server cannot run (`whyNot`); one that is named is told as it is written. */
export const lookAtDefinitions = async (definitions: DefinitionsHeld, isFor: IsFor, sent: LookAtDefinitionsMessage, listed: number, whyNot: WhyNot = async () => undefined, lists: InLists = { names: isFor, by: () => undefined }): Promise<Answer> => {
  // By its number one is told also when it is held only because something kept names it (74): a session that was kept is drawn by it.
  const { name, word } = sent, found = name === undefined ? undefined : definitions.find(name) ?? (name.includes('#') ? name : undefined)
  if (found !== undefined && word === undefined) {
    const one = await oneFor(definitions, isFor, found)
    if (one === undefined) return noDefinition(name!)
    // What was kept holds what engines carried: a start and a `take in` have it, and no look tells it (39).
    const seen = one.kept ? await toldKept(definitions, one) : one
    return { done: true, seen, ...(same(seen, one) ? {} : { told: 'What is for an engine alone is left out.' }) }
  }
  const listedAs = async (definition: Definition, as = definition.name): Promise<Named<Data>> => {
    const order = ownOrder(definition), by = lists.by(definition.name)
    return { name: as, means: definition.means, ...await wholeOf(definitions, definition), ...(order === undefined ? {} : { order }), ...(by === undefined ? {} : { by }) }
  }
  let all = await withoutThose(definitions, await seenBy(definitions, lists.names, name ?? ''), whyNot)
  if (word !== undefined) {
    const words = wordsIn(word)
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
