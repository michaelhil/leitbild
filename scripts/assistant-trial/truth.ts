// The truth of a question: read of the session itself, by a person's role, at the time at which the question is asked. What has to be
// asked is worked out first, and the values are then taken from the answers; so whoever has the same answers can work out the same.

import type { Asks, Fact, Named, Source, Told, Truth, Value } from './form.ts'

/** Everything the questions are about lies in this component of both sessions. */
export const EXERCISE = '/exercise'
/** The grid's component that tries things out (the plan's second face). */
export const STUDIES = 'studies'
/** Where a session holds the cards that wait for a person's yes: the assistant proposes at the one, and they stand in the other. */
export const PROPOSES = '/proposals/box', CARDS = '/proposals/cards'

const asksOf = (source: Source): readonly Asks[] => {
  if ('component' in source) return [{ do: 'look', component: `${EXERCISE}/${source.component}` }]
  if ('tries' in source) return [{ do: 'request', component: `${EXERCISE}/${source.grid}/${STUDIES}`, action: source.tries, with: source.with }]
  if ('sum' in source) return source.sum.flatMap(asksOf)
  if ('some' in source) return asksOf(source.some)
  return ('share' in source ? source.share : source.less).flatMap(asksOf)
}
const nameOf = (asks: Asks): string => JSON.stringify(asks)
/** What has to be asked for these facts, each once. */
export const needs = (facts: readonly Fact[]): readonly Asks[] => [...new Map(facts.flatMap(({ from }) => asksOf(from)).map(asks => [nameOf(asks), asks])).values()]

export type Answers = ReadonlyMap<string, Told>
export const asked = async (facts: readonly Fact[], ask: (asks: Asks) => Promise<Told>): Promise<Answers> => {
  const answers = new Map<string, Told>()
  for (const asks of needs(facts)) {
    const told = await ask(asks)
    if (!told.done) throw new Error(`the trial could not read ${asks.component}: ${told.why ?? 'no reason was told'}`)
    answers.set(nameOf(asks), told)
  }
  return answers
}

/** null: there is no such value now. */
const valueOf = (source: Source, answers: Answers): Value => {
  const number = (one: Source): number | null => { const value = valueOf(one, answers); return typeof value === 'number' ? value : null }
  if ('sum' in source) { const all = source.sum.map(number); return all.includes(null) ? null : all.reduce<number>((sum, one) => sum + one!, 0) }
  if ('some' in source) { const one = number(source.some); return one === null ? null : one > 0 }
  if ('share' in source) { const [part, whole] = source.share.map(number); return part == null || !whole ? null : part / whole * 100 }
  if ('less' in source) { const [one, other] = source.less.map(number); return one == null || other == null ? null : one < other }
  const told = answers.get(nameOf(asksOf(source)[0]!))
  if (told === undefined) throw new Error('a value was taken of something that was not asked')
  let found: unknown
  if ('component' in source) {
    const variables = told.seen?.variables
    // A component that is there and has no such variable is a mistake of the question, and no reading that is missing.
    if (variables === undefined) throw new Error(`${EXERCISE}/${source.component} tells no variables`)
    found = variables[source.variable]
  } else found = source.at.reduce<unknown>((inside, part) => (inside === null || inside === undefined ? undefined : (inside as Named)[part]), told.tells)
  return typeof found === 'number' || typeof found === 'string' || typeof found === 'boolean' ? found : null
}
export const truthsOf = (facts: readonly Fact[], answers: Answers): readonly Truth[] => facts.map(fact => ({ fact, value: valueOf(fact.from, answers) }))
