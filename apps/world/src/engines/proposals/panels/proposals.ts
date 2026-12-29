// What the panel of the cards shows, and how a card is answered: the step as it would be requested, read from `component`, `action` and `with`
// and from nothing the AI says of it; which cards stand on the page and in what order; and what came of each. No page in it.
import { type Data, type Named, type Spec, checkData, fullName, scenarioOf, sortOf, timeInWords } from '@leitbild/scenario'
import { asSentence, saidBy } from '@leitbild/view'
import type { Reach } from '../../../views/panel.ts'
import { calledIn, definitionOf } from '../../../views/scenario/shown.ts'
import { calledNow, inMinutes, inWords, isLonLat, visualOf } from '../../../views/visuals.ts'
import { type Card, STAY } from '../card.ts'

/** The cards, as the variable holds them: data with names, so the list stands under `list`. */
export const cardsIn = (data: Data | undefined): readonly Card[] => ((data as unknown as { readonly list?: readonly Card[] } | undefined)?.list ?? [])

// The step.

type Seen = Pick<Reach, 'all' | 'definitions'>
/** One thing that is sent. `marked`: why whoever reads should look twice. */
export type Sent = { readonly name: string; readonly says: string; readonly means?: string; readonly marked?: string }
export type Step = {
  /** What the component is called; its full name stands on the card itself. */
  readonly called: string; readonly isSeen: boolean
  readonly means?: string; readonly loses?: string
  readonly sent: readonly Sent[]; readonly marks: readonly string[]
  /** The request as it is, with nothing put into words. */
  readonly raw: string
}
const own = <T>(named: Named<T> | undefined, name: string): T | undefined => (named !== undefined && Object.hasOwn(named, name) ? named[name] : undefined)
/** The digits after the point that a number has where it is read: a person says yes to what is sent, and not to something near it. */
const digitsOf = (x: number, unit: string | undefined): number => {
  const [, after = '', less = '0'] = /^-?\d+(?:\.(\d+))?(?:e-(\d+))?$/.exec(String(unit === 'K' ? Number((x - 273.15).toFixed(9)) : x)) ?? []
  return Math.min(100, after.length + Number(less))
}
const isPlace = (x: Data): boolean => isLonLat(x) && Object.keys(x).length === 2
const exactly = (x: Data, unit: string | undefined): string => {
  if (typeof x === 'string') return `“${x}”`
  if (Array.isArray(x)) {
    if (x.length > 0 && x.every(one => typeof one === 'number')) return inWords(x, unit, Math.max(...x.map(one => digitsOf(Number(one), unit))))
    return x.length === 0 ? 'none' : x.map(one => exactly(one as Data, unit)).join(', ')
  }
  if (typeof x === 'object' && x !== null && !isPlace(x)) return JSON.stringify(x)
  return inWords(x, unit, typeof x === 'number' ? digitsOf(x, unit) : undefined)
}
/** Data as a person reads it, with what is to be marked about it. A name is read from the scenario that the component is in, as the session reads it. */
const worded = (x: Data, spec: Spec | undefined, around: string, { all, definitions }: Seen): Pick<Sent, 'says' | 'marked'> => {
  const marks: string[] = [], sort = spec && sortOf(spec), isName = sort === 'name' || (Array.isArray(sort) && sort[0] === 'name')
  const named = (name: Data): string => {
    if (typeof name !== 'string') return exactly(name, undefined)
    const full = fullName(around, name), held = all.get(full?.replace(/\.[^./]*$/, '') ?? '')
    if (held === undefined) marks.push(`You do not see ${full ?? `“${name}”`} here.`)
    return held === undefined ? full ?? `“${name}”` : `${calledIn(held, definitionOf(held, definitions))} (${full})`
  }
  const says = isName ? (Array.isArray(x) ? x.map(one => named(one as Data)).join(', ') || 'none' : named(x)) : exactly(x, spec?.unit)
  if (spec === undefined) marks.push('The definition does not know this. It stands here as it is sent.')
  else marks.push(...(checkData(spec, x).faults ?? []).map(({ why }) => asSentence(`It does not fit: ${why}`)))
  return { says, ...(marks.length === 0 ? {} : { marked: marks.join(' ') }) }
}
export const stepOf = ({ component, action, with: data }: Card, seen: Seen): Step => {
  const held = seen.all.get(component), definition = definitionOf(held, seen.definitions), spec = own(definition?.actions, action), around = scenarioOf(component) ?? '/', marks: string[] = []
  if (held === undefined) marks.push('None of your roles sees this component.')
  else if (definition === undefined) marks.push('What this component is, is not known on this page.')
  else if (spec === undefined) marks.push(`The definition of this component has no action “${action}”.`)
  const told = Object.entries(data).map(([name, x]): Sent => { const its = own(spec?.with, name); return { name, ...(its === undefined ? {} : { means: its.means }), ...worded(x, its, around, seen) } })
  // What the AI left out is requested too, where the definition says what it is then.
  const left = Object.entries(spec?.with ?? {}).filter(([name]) => !Object.hasOwn(data, name)).map(([name, its]): Sent =>
    ({ name, means: its.means, ...(its.is === undefined ? { says: 'not said' } : { says: worded(its.is, its, around, seen).says, marked: 'The AI did not say this. It is so because the definition says it.' }) }))
  return {
    called: held === undefined ? component : calledIn(held, definition), isSeen: held !== undefined, sent: [...told, ...left], marks, raw: `${component}: ${action} with ${JSON.stringify(data)}`,
    ...(spec === undefined ? {} : { means: spec.means }), ...(spec?.loses === undefined ? {} : { loses: spec.loses }),
  }
}
/** Whether the step fits what the component does now, as far as its definition says it: the engine decides. */
export const fitsNow = ({ component, action }: Card, { all, definitions }: Seen): boolean => { const held = all.get(component); return held === undefined || calledNow(visualOf(definitionOf(held, definitions), 'text'), held, action) !== undefined }

// Which cards stand on the page.

/** A card in its place on the page. It stays there when it has ended, so that nothing moves under a hand and whoever reads it sees what came of it. */
export type Drawn = {
  readonly id: string; readonly card: Card
  /** The session was set back to before it, or holds it no longer though it had not ended. */
  readonly gone: boolean
  /** How often it waited anew after it had ended, as when the session is set back to before the answer: it is to be answered again then. */
  readonly round: number
}
/** The number is a name and no count: nobody is shown it. */
const idOf = ({ number }: Card): string => String(number)
export const isOver = ({ card, gone }: Pick<Drawn, 'card' | 'gone'>): boolean => gone || (card.is !== 'waits' && card.is !== 'under way')
/** Whether it can be answered. One whose time has passed waits no more, though its engine has not said so yet. */
export const isOpen = ({ card, gone }: Pick<Drawn, 'card' | 'gone'>, time: number): boolean => !gone && card.is === 'waits' && time < card['lapses at']
/** The cards as they stand now: those that stood there in their places, and below them what came. `away`: the ended ones that this person put away. */
export const drawnOf = (had: readonly Drawn[], cards: readonly Card[], away: ReadonlySet<string> = new Set()): readonly Drawn[] => {
  const now = new Map(cards.map(card => [idOf(card), card])), stood = new Set(had.map(({ id }) => id)), isFull = cards.filter(card => isOver({ card, gone: false })).length >= STAY
  const stay = had.map((one): Drawn => {
    const card = now.get(one.id)
    if (card !== undefined) return { ...one, card, gone: false, round: one.round + (isOver(one) && !isOver({ card, gone: false }) ? 1 : 0) }
    // Of those that ended the engine lets go once it holds enough later ones. Else the session is at a time before the card.
    return { ...one, gone: one.gone || !isOver(one) || !isFull }
  })
  const come = cards.filter(card => !stood.has(idOf(card)) && !isOver({ card, gone: false })).map((card): Drawn => ({ id: idOf(card), card, gone: false, round: 0 }))
  return [...stay, ...come].filter(one => !isOver(one) || !away.has(one.id))
}
/** The cards that ended before this page saw them wait, or that were put away: the newest first. */
export const earlierOf = (cards: readonly Card[], drawn: readonly Drawn[]): readonly Drawn[] =>
  cards.map((card): Drawn => ({ id: idOf(card), card, gone: false, round: 0 })).filter(({ id }) => !drawn.some(one => one.id === id)).reverse()

// The answer.

export type Said = { readonly what: 'yes' | 'no'; readonly is: 'on its way' | 'taken' | 'refused'; readonly why?: string }
export const markOf = ({ id, round }: Pick<Drawn, 'id' | 'round'>): string => `${id} ${round}`
/** What sends a yes or a no, once for each card: while one is on its way, or was taken, a second is not sent. `told`: what was said so far. */
export const answering = (ask: Reach['request'], component: () => string, told: (said: ReadonlyMap<string, Said>) => void) => {
  let said: ReadonlyMap<string, Said> = new Map()
  const keep = (mark: string, is: Said): void => { said = new Map(said).set(mark, is); told(said) }
  return async (one: Drawn, what: Said['what'], why = ''): Promise<void> => {
    const mark = markOf(one), before = said.get(mark)
    if (before !== undefined && before.is !== 'refused') return
    keep(mark, { what, is: 'on its way' })
    const answer = await ask(component(), what, { card: one.card.number, ...(what === 'no' && why.trim() !== '' ? { why: why.trim() } : {}) })
    keep(mark, answer.done ? { what, is: 'taken' } : { what, is: 'refused', why: saidBy(answer) })
  }
}

// In words.

type Clock = Pick<Reach, 'time' | 'date'>
export const waitingInWords = (count: number): string => (count === 0 ? 'No card waits for an answer.' : count === 1 ? '1 card waits for an answer.' : `${count} cards wait for an answer.`)
export const putInWords = ({ card }: Drawn, { time, date }: Clock): string => `Put at ${timeInWords(card['put at'], date, time)}.`
export const untilInWords = ({ card }: Drawn, { time, date }: Clock): string => `It waits until ${timeInWords(card['lapses at'], date, time)}, ${inMinutes(card['lapses at'] - time)} more of the session's time.`
/** What came of a card that cannot be answered now. `said`: what was said here; `isEarlier`: this page did not see it wait, and does not know who answered. */
export const cameOf = (one: Drawn, { time, date }: Clock, said?: Said, isEarlier = false): string => {
  const { card, gone } = one, when = card['ended at'] !== undefined ? ` at ${timeInWords(card['ended at'], date, time)}` : ''
  const isMine = said !== undefined && said.is !== 'refused', by = (what: Said['what']): string => (isMine && said.what === what ? `You said ${what}` : `Somebody said ${what}${isEarlier ? '' : ' elsewhere'}`)
  const answer = card.answer === undefined ? '' : ` ${asSentence(card.answer)}`, late = said?.is === 'refused' ? ` Your ${said.what} came too late.` : ''
  if (gone) return 'This card is not in the session any more: the session was set back to before it was put. It cannot be answered.'
  if (card.is === 'waits' || card.is === 'lapsed') return `Nobody answered in time: it lapsed${when || ` at ${timeInWords(card['lapses at'], date, time)}`}, and nothing was requested.${late}`
  if (card.is === 'under way') return `${by('yes')}. The step was requested, and the answer is awaited.`
  if (card.is === 'done') return `${by('yes')}, and it was done${when}.${answer}${late}`
  if (card.is === 'refused') return `${by('yes')}, but the step was refused${when}.${answer}${late}`
  return `${by('no')}${when}, and nothing was requested.${answer}${late}`
}
