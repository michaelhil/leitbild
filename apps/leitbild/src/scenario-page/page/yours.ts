// All that is a person's own, their sessions and what they kept: what of it shows and in which order, what is said of each, and many requests of the bin at once.

import { type Answer, type BinAction, type Definition, type ListedBin, type ListedOwn, readAgent, readDefinitionName } from '@leitbild/scenario'
import { numberInWords } from './in-words.ts'
import { type Messages, asksBin, inOwnTime, saidBy } from './messages.ts'
import { calledAs, labelOf } from './scenarios.ts'

const DAY = 24 * 3600 * 1000

/** A session says its scenario, and what was kept says what it means. */
export type OwnSession = ListedOwn & Required<Pick<ListedOwn, 'scenario' | 'is' | 'roles'>>
export const isSession = (one: ListedOwn): one is OwnSession => one.scenario !== undefined

/** What it is called: a session as its scenario is, what was kept by the last part of its name. */
const calledBy = ({ name, scenario }: Pick<ListedOwn, 'name' | 'scenario'>, definitions: ReadonlyMap<string, Definition>): string => {
  if (scenario === undefined) return calledAs(name)
  const definition = definitions.get(scenario)
  return definition === undefined ? calledAs(scenario) : labelOf(definition)
}
/** The name under which the bin takes it: something kept goes with all its numbers, so it is named without one. */
const underWhich = (one: ListedOwn): string => (isSession(one) ? `session/${one.name}` : readDefinitionName(one.name)?.name ?? one.name)
/** What is asked of the bin: a name as the bin knows it, and what it is called on the page. */
export type OfBin = { readonly under: string; readonly called: string }
export type Own = ListedOwn & OfBin
export type InBin = ListedBin & OfBin
export const asOwn = (one: ListedOwn, definitions: ReadonlyMap<string, Definition>): Own => ({ ...one, called: calledBy(one, definitions), under: underWhich(one) })
export const asInBin = (one: ListedBin, definitions: ReadonlyMap<string, Definition>): InBin => ({ ...one, called: calledBy(one, definitions), under: one.name })

/** Whether this person can lay it in the bin: what they kept, and a session that they are in charge of. */
export const isTheirs = (one: ListedOwn): boolean => !isSession(one) || one.may === 'in charge'

const latestFirst = (a: Pick<ListedOwn, 'last'>, b: Pick<ListedOwn, 'last'>): number => Date.parse(b.last) - Date.parse(a.last)
/** The few that were used last. */
export const newest = <One extends ListedOwn>(all: readonly One[], many: number): readonly One[] => [...all].sort(latestFirst).slice(0, many)

export type Order = 'latest' | 'earliest' | 'largest' | 'name'
export const ORDERS: readonly (readonly [order: Order, words: string])[] = [['latest', 'last used, newest first'], ['earliest', 'last used, oldest first'], ['largest', 'size, largest first'], ['name', 'name']]
const byName = (a: Own, b: Own): number => a.called.localeCompare(b.called, undefined, { numeric: true }) || (a.name < b.name ? -1 : 1)
const BY: Readonly<Record<Order, (a: Own, b: Own) => number>> = {
  latest: (a, b) => latestFirst(a, b) || byName(a, b), earliest: (a, b) => latestFirst(b, a) || byName(a, b), largest: (a, b) => b.bytes - a.bytes || byName(a, b), name: byName,
}
/** What the person chose to see. `words`: each of them stands in what is said of it. `days`: it was not used for as many; null: whenever it was. */
export type Choice = { readonly words: string; readonly days: number | null; readonly order: Order }
export const shownOf = (all: readonly Own[], { words, days, order }: Choice, now: number): readonly Own[] => {
  const each = words.toLowerCase().split(/\s+/).filter(word => word !== '')
  return all.filter(one => {
    const text = [one.called, one.name, one.scenario, one.means, ...one.roles ?? []].join(' ').toLowerCase()
    return each.every(word => text.includes(word)) && (days === null || now - Date.parse(one.last) >= days * DAY)
  }).sort(BY[order])
}
export const bytesOf = (all: readonly Pick<ListedOwn, 'bytes'>[]): number => all.reduce((sum, { bytes }) => sum + bytes, 0)

const others = (many: number): string => (many === 1 ? '1 other person has' : `${numberInWords(many)} other people have`)
/** What is said of one beside its name, its size and when it was used last. */
export const detailsOf = (one: Own): readonly string[] => {
  const number = readDefinitionName(one.name)?.number ?? 1, goes = one['bin at']
  return [
    ...(isSession(one)
      ? [one.name, ...(one.roles.length > 0 ? [`you have ${one.roles.join(', ')}`] : []), ...(one.others ? [`${others(one.others)} a role in it`] : []), ...(isTheirs(one) ? [] : ['somebody else is in charge of it'])]
      : [...(one.means === undefined ? [] : [one.means]), ...(number > 1 ? [`number ${number}, with those kept before it under this name`] : [])]),
    ...(goes === undefined ? [] : [`goes into the bin by itself on ${inOwnTime(goes)} if nobody comes to it`]),
  ]
}
/** Whom it puts out when these go into the bin. Undefined: nobody. Somebody who has a role in two of them is counted in both, for no answer says who it is. */
export const putsOutInWords = (of: readonly Pick<ListedOwn, 'others'>[]): string | undefined => {
  const inThem = of.filter(each => each.others), people = inThem.reduce((sum, each) => sum + (each.others ?? 0), 0)
  if (people === 0) return undefined
  return `${others(people)} a role in ${of.length === 1 ? 'this session' : `${numberInWords(inThem.length)} of these ${numberInWords(of.length)}`}, and ${people === 1 ? 'is' : 'are'} put out.`
}

/** How a session came into the bin. `me`: the name of this person, where it is known. */
const cameThere = (by: string | undefined, me: string | undefined): string => {
  if (by === undefined) return 'went there by itself: nobody had come to it for long'
  const who = readAgent(by)
  if (who?.is === 'ai') return `laid there by the AI ${who.name.split(' for ')[0]}`
  return who === undefined || me === undefined ? 'laid there by a person' : who.name === me ? 'laid there by you' : 'laid there by another person who is in charge of it'
}
/** What is said of one that lies in the bin. What was kept nobody else can lay there, so it is not said who did. */
export const detailsInBin = (one: InBin, me: string | undefined): readonly string[] => {
  const goes = one['gone at']
  return [...(one.scenario !== undefined ? [one.name.replace(/^session\//, ''), cameThere(one.by, me)] : one.means !== undefined ? [one.means] : []), ...(goes === undefined ? [] : [`gone for good on ${inOwnTime(goes)}`])]
}

/** What became of many requests: those that were done and those that were refused, each with its answer. */
type Answered = OfBin & { readonly answer: Answer }
export type Became = { readonly action: BinAction; readonly done: readonly Answered[]; readonly refused: readonly Answered[] }
const AT_ONCE = 4
/** One request for each, four under way at a time. A refusal stops none of the others. `tells`: called after each answer. */
export const asksEach = async (messages: Messages, of: readonly OfBin[], action: BinAction, tells: () => void): Promise<Became> => {
  const answers: Answer[] = [], left = of.entries()
  const works = async (): Promise<void> => { for (const [at, { under }] of left) { answers[at] = await asksBin(messages, under, action); tells() } }
  await Promise.all(Array.from({ length: AT_ONCE }, works))
  const all = of.map(({ under, called }, at) => ({ under, called, answer: answers[at]! }))
  return { action, done: all.filter(({ answer }) => answer.done), refused: all.filter(({ answer }) => !answer.done) }
}
const ARE: Readonly<Record<BinAction, string>> = { 'take out': 'lie in the bin now', 'bring back': 'are back', end: 'are gone for good' }
/** Of one the server's own words, which say more: for how long the bin holds it, or what stands under its name since. */
export const doneInWords = ({ action, done }: Became): string => (done.length === 1 ? `${done[0]!.called}: ${saidBy(done[0]!.answer)}` : `${numberInWords(done.length)} ${ARE[action]}.`)
