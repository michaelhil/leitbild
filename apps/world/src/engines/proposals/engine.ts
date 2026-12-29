// Steps that wait for a person's yes. An AI puts a card, and nothing is done until a person says yes to that very card: then the engine
// requests the step from its own role, once. The lock is in the roles and not here: `propose` lies on one component, `yes` and `no` on
// another, and what the engine's role may not request, no yes brings about.
// It carries nothing in its code: everything is on the cards, so that they are kept, set back and gone on with as the session is.

import { type CarriedOut, type Data, type EngineCode, type EngineRequest, type Named, type Read, type Refusal, type Requested, type Variables, isIn, same, timeInWords } from '@leitbild/scenario'
import { NO_ROLE, fromRole, roleOf } from '../moment/requesting.ts'
import { type Card, STAY } from './card.ts'

/** How many wait at once. */
const WAIT = 5
/** Why a card can be answered no more. */
const OVER: Named<string> = {
  'under way': 'somebody said yes to it, and it is under way', done: 'somebody said yes to it, and it was done', refused: 'somebody said yes to it, and the step was refused',
  declined: 'somebody said no to it', lapsed: 'its time has passed',
}
const LOOK = 'Look at the cards: they say which wait.'

const cardsIn = (read: Read): string => `${read.engine}/cards`
const cardsOf = (read: Read): readonly Card[] => (read.component(cardsIn(read))!.variables.cards as unknown as { readonly list: readonly Card[] }).list
const isOver = ({ is }: Card): boolean => is !== 'waits' && is !== 'under way'

/** The cards as they are at this time. What came of a step that is under way is read among what was requested since: it is the last
 *  request of its kind from the role, for only one is ever under way. One whose time has passed has lapsed, also where nothing has computed since. */
const cardsAt = (read: Read, now: number, computes: boolean): readonly Card[] => {
  // Read each time, whether or not one is under way: only an engine that reads this is told at once what came of its request.
  const role = roleOf(read), answers = read.requested.filter(({ from }) => from === role)
  return cardsOf(read).map((card): Card => {
    if (card.is === 'waits') return now < card['lapses at'] ? card : { ...card, is: 'lapsed', 'ended at': card['lapses at'] }
    if (card.is !== 'under way') return card
    const came = answers.filter(({ component, action }) => component === card.component && action === card.action).at(-1)
    // While it carries something out, the answer may still be to come. When it computes, one that is not there never comes.
    if (came === undefined && !computes) return card
    return came?.done ? { ...card, is: 'done', 'ended at': now }
      : { ...card, is: 'refused', 'ended at': now, answer: came?.why ?? 'The session did not say what came of it. Look at the component.' }
  })
}
/** The cards as they are given: of those that are over the last ten to end stay. One that ends now stays before one that had ended,
 *  however long ago it was put: somebody waits to read what came of it. */
const given = (read: Read, cards: readonly Card[]): Variables => {
  const before = new Set(cardsOf(read).filter(isOver).map(({ number }) => number)), isNew = ({ number }: Card): number => (before.has(number) ? 0 : 1)
  const over = cards.filter(isOver).sort((a, b) => isNew(a) - isNew(b) || a['ended at']! - b['ended at']!), goes = over.slice(0, Math.max(0, over.length - STAY))
  return { [cardsIn(read)]: { cards: { list: cards.filter(card => !goes.includes(card)) as unknown as Data } } }
}
const no = (why: string, instead: string): Refusal => ({ done: false, why, instead })

const propose = ({ with: sent, tried }: Requested, read: Read, role: string): CarriedOut | Refusal => {
  const now = read.computedTo, cards = cardsAt(read, now, false), said = (name: string): string => String(sent[name] ?? '').trim()
  const empty = ['title', 'component', 'action', 'why'].find(name => said(name) === '')
  if (empty !== undefined) return no(`no "${empty}" was sent`, 'Send "title", "component", "action" and "why".')
  const title = said('title'), component = said('component'), action = said('action'), step = (sent.with ?? {}) as Named<Data>, watch = said('watch'), there = read.component(component)
  if (title.length > 100) return no('the title is more than a few words', 'Send a title of 100 signs at most, and the rest under "why".')
  if (read.component(role) === undefined) return no(`the role ${role} is not there, and no step is requested without it`, 'Tell the person in words what you would do.')
  if (there === undefined) return no(`there is no component ${component} that this engine may read`, 'Look at the scenario around it, and take the name from that look.')
  if (isIn(component, read.engine)) return no('a card is not about the cards themselves', 'Propose a step of another component.')
  if (!there.actions.includes(action)) return no(`${component} offers no action "${action}"`, `It offers: ${there.actions.join(', ') || 'none of its own'}.`)
  if (cards.some(card => !isOver(card) && card.component === component && card.action === action && same(card.with, step)))
    return no('a card with this step waits already', 'Wait until it is answered, or until it lapses.')
  if (cards.filter(({ is }) => is === 'waits').length >= WAIT) return no(`${WAIT} cards wait, and no more than that wait at once`, 'Wait until one is answered, or until one lapses.')
  // From the clock, and not counted: in a session that was set back, a number would else name another card than the one somebody has read.
  const number = Math.max(Date.now(), ...cards.map(card => card.number + 1)), until = now + (read.component(read.engine)!.parameters['lapses after'] as number)
  const card: Card = { number, title, component, action, with: step, why: said('why'), ...(watch === '' ? {} : { watch }), 'put at': now, 'lapses at': until, is: 'waits' }
  return {
    done: true, variables: given(read, [...cards, card]),
    told: `The card ${JSON.stringify(title)} ${tried ? 'would wait' : 'waits'} for a person's yes until ${timeInWords(until, read.date, now)}. Nothing is done before that.`,
  }
}
/** Yes and no, to the card that was read. Of two that say yes the second finds it under way or over: the step is requested once. */
const answer = ({ action, with: sent, tried }: Requested, read: Read, role: string): CarriedOut | Refusal => {
  const now = read.computedTo, cards = cardsAt(read, now, false), card = cards.find(({ number }) => number === sent.card), why = String(sent.why ?? '').trim()
  if (card === undefined) return no('there is no card with this number', LOOK)
  if (card.is !== 'waits') return no(`the card ${JSON.stringify(card.title)} does not wait any more: ${OVER[card.is]}`, LOOK)
  const so = (now: Card): Variables => given(read, cards.map(one => (one === card ? now : one)))
  if (action === 'no') return { done: true, told: `The card ${JSON.stringify(card.title)} ${tried ? 'would be' : 'is'} declined. Its step is not done.`,
    variables: so({ ...card, is: 'declined', 'ended at': now, ...(why === '' ? {} : { answer: why }) }) }
  const step: EngineRequest = { from: role, component: card.component, action: card.action, with: card.with }
  return { done: true, told: `The step of the card ${JSON.stringify(card.title)} ${tried ? 'would be' : 'is'} requested. What came of it stands on the card.`,
    variables: so({ ...card, is: 'under way' }), requests: fromRole(read, role, [step]) }
}

export const engine: EngineCode = () => ({
  compute: (to, read) => {
    if (roleOf(read) === undefined) return NO_ROLE
    const cards = cardsAt(read, to, true)
    return same(cards, cardsOf(read)) ? {} : { variables: given(read, cards) }
  },
  carryOut: (request, read) => {
    const role = roleOf(read)
    return role === undefined ? NO_ROLE : request.action === 'propose' ? propose(request, read, role) : answer(request, read, role)
  },
})
