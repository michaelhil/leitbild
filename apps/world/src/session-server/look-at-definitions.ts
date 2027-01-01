// A look at definitions, answered by whoever holds them: those for all, the agent's own, and those of other agents that are for it (9, 70, 86).

import { type Answer, type Data, type Definition, type SessionForm, type LookAtDefinitionsMessage, type Named, type Refused, isFor, no, readDefinitionName, same, toldKept, wordsIn, wordsOfAction } from '@leitbild/scenario'
import { type DefinitionsHeld, ifReadable } from '../scenarios/store.ts'
import type { WhyNot } from './can-run.ts'

/** The definitions under a name that the agent may see, each read. One that cannot be read is left out. */
export const seenBy = async (definitions: DefinitionsHeld, keeper: string, under: string): Promise<Definition[]> => {
  const read = await Promise.all(definitions.names(under).filter(name => !name.startsWith('session/')).map(name => ifReadable(definitions.read(name))))
  return read.filter(definition => definition !== undefined && isFor(definition, keeper)) as Definition[]
}
export const noDefinition = (name: string): Refused =>
  no('name', `There is no definition ${name} for you.`, 'Look at the definitions with no name, or for a word, and take the name from that look.')

/** The one of this name and number, where it is for the agent. Whether one that cannot be read is for others is not known: only whose own it is is told so. */
export const oneFor = async (definitions: DefinitionsHeld, keeper: string, found: string): Promise<Definition | undefined> => {
  const one = await (isFor({ name: found }, keeper) ? definitions.read(found) : ifReadable(definitions.read(found)))
  return one !== undefined && isFor(one, keeper) ? one : undefined
}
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
const wholeOf = async (definitions: DefinitionsHeld, keeper: string, definition: Definition, above: readonly string[] = []): Promise<Whole> => {
  const { name, of } = definition, base = of === undefined || above.includes(of) ? undefined : await ifReadable(definitions.read(definitions.find(of) ?? of))
  const below: Whole = base && isFor(base, keeper) ? await wholeOf(definitions, keeper, base, [...above, name]) : {}
  const label = ownLabel(definition) ?? below.label, tags = ownTags(definition) ?? below.tags, session = below.session === undefined ? definition.session : { ...below.session, ...definition.session }
  return { ...(label === undefined ? {} : { label }), ...(tags === undefined ? {} : { tags }), ...(session === undefined ? {} : { session }) }
}

/** Without the scenarios this server cannot run, and without what is filed under one of them. */
const withoutThose = async (definitions: DefinitionsHeld, keeper: string, all: readonly Definition[], whyNot: WhyNot): Promise<readonly Definition[]> => {
  const not = (await Promise.all(all.map(async one => (await whyNot(one.name) !== undefined && (await wholeOf(definitions, keeper, one)).session !== undefined ? [plain(one)] : [])))).flat()
  return not.length === 0 ? all : all.filter(one => !not.some(name => plain(one) === name || plain(one).startsWith(`${name}/`)))
}

/** A list leaves out what this server cannot run (`whyNot`); one that is named is told as it is written. */
export const lookAtDefinitions = async (definitions: DefinitionsHeld, keeper: string, sent: LookAtDefinitionsMessage, listed: number, whyNot: WhyNot = async () => undefined): Promise<Answer> => {
  // By its number one is told also when it is held only because something kept names it (74): a session that was kept is drawn by it.
  const { name, word } = sent, found = name === undefined ? undefined : definitions.find(name) ?? (name.includes('#') ? name : undefined)
  if (found !== undefined && word === undefined) {
    const one = await oneFor(definitions, keeper, found)
    if (one === undefined) return noDefinition(name!)
    // What was kept holds what engines carried: a start and a `take in` have it, and no look tells it (39).
    const seen = one.kept ? await toldKept(definitions, one) : one
    return { done: true, seen, ...(same(seen, one) ? {} : { told: 'What is for an engine alone is left out.' }) }
  }
  const listedAs = async (definition: Definition, as = definition.name): Promise<Named<Data>> => {
    const order = ownOrder(definition)
    return { name: as, means: definition.means, ...await wholeOf(definitions, keeper, definition), ...(order === undefined ? {} : { order }) }
  }
  let all = await withoutThose(definitions, keeper, await seenBy(definitions, keeper, name ?? ''), whyNot)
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
