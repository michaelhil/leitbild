// Who may come into a session, as the page tells it: what the server says, taken apart, and in words.

import { type Answer, type Data, type Has, type LetIn, type LetOut, type May, type Named, type Right, MAY, isAtLeast } from '@leitbild/scenario'
import type { Messages } from './messages.ts'

export type Line = Omit<Right, 'came' | 'who' | 'by' | 'at'> & { readonly name: string; readonly by?: string; readonly came?: number
  /** It is for a role of a scenario that this session is not of now: there it counts for nothing. */
  readonly isElsewhere?: true }
export type Person = { readonly name: string; readonly called: string; readonly isYou: boolean; readonly word?: May; readonly roles: readonly string[]; readonly until?: string; readonly has: readonly string[] }
/** Whether somebody comes in who has only the address. If not: all places are taken, nobody new comes in, it was open until a time that is past, or it opens at
 *  the time it says. `false`: it never was open. */
export type Opened = boolean | 'full' | 'closed' | 'ended' | { readonly opens: string }
export type Rights = {
  readonly you: string; readonly has: Has
  /** Whether this person says who comes in. */
  readonly inCharge: boolean; readonly open: Opened
  readonly everybody: readonly Line[]; readonly links: readonly Line[]; readonly people: readonly Person[]
  /** What one has to be let in for, for each role: known while the session runs. */
  readonly needs: Named<May>
}
const isWord = (may: string): may is May => (MAY as readonly string[]).includes(may)
/** What people are called who have not said it: the last signs of their name tell two of them apart. */
const orVisitor = (called: string | undefined, name: string): string => called ?? `A visitor (${name.slice(-4)})`

export const rightsIn = (answer: Answer): Rights | undefined => {
  if (!answer.done || !Array.isArray(answer.seen)) return undefined
  const lines = answer.seen as unknown as readonly (Partial<Line> & { readonly name: string })[], tells = answer.tells as Named<Data>, you = tells.you as string, inside = (tells.inside ?? {}) as Named<readonly string[]>
  const written = lines.filter((line): line is Line => line.may !== undefined).map(line => (line.of === undefined || line.of === tells.of ? line : { ...line, isElsewhere: true as const })), names = [...new Set(lines.filter(({ name }) => name.startsWith('person ')).map(({ name }) => name))]
  const people = names.map((line): Person => {
    const its = lines.filter(({ name }) => name === line), name = line.slice('person '.length), word = its.find(({ may }) => may !== undefined && isWord(may)), called = its.find(({ called }) => called !== undefined)?.called
    // Whoever started a session has the right to it from themselves.
    return { name, called: called ?? (name === you ? 'You' : word?.may === 'in charge' && word.by === name ? 'Whoever started it (no name given)' : orVisitor(undefined, name)), isYou: name === you, ...(word === undefined ? {} : { word: word.may as May }), ...(word?.until === undefined ? {} : { until: word.until }),
      roles: its.flatMap(({ may, of }) => (may === undefined || isWord(may) || (of !== undefined && of !== tells.of) ? [] : [may])), has: Object.entries(inside).flatMap(([role, who]) => (who.includes(name) ? [role] : [])) }
  })
  // Two who call themselves the same are told apart, or the wrong one is put in charge.
  const told = people.map(one => (people.some(other => other !== one && other.called === one.called) ? { ...one, called: orVisitor(undefined, one.name).replace('A visitor', one.called) } : one)), word = tells.may
  return {
    you, has: { ...(typeof word === 'string' && isWord(word) ? { word } : {}), roles: (tells.roles ?? []) as readonly string[] }, inCharge: tells['in charge'] === true, open: (tells.open ?? false) as Opened,
    everybody: written.filter(({ name }) => name === 'everybody'), links: written.filter(({ name }) => name.startsWith('link ')), people: told, needs: (tells.needs ?? {}) as Named<May>,
  }
}
/** `out`: this person is not in the session, or no more, and why. Undefined: the server did not answer. */
export const looksAtRights = async (messages: Messages, session: string): Promise<Rights | { readonly out: string } | undefined> => {
  const answer = await messages.send({ do: 'look', name: `session/${session}`, rights: true })
  // One that ended or lies in the bin is not there for them: that is an answer, and no silence.
  if (!answer.done && answer.because === 'name') return { out: answer.why }
  return !answer.done && answer.because === 'role' ? { out: 'You are no longer in this session: your time was over, or whoever is in charge ended it.' } : rightsIn(answer)
}
/** Whoever has a link comes in by it. It is sent again while the server is away, as a look is: whoever is in by it already is in, and nothing more. */
export const goesIn = (messages: Messages, session: string, link: string): Promise<Answer> => messages.list({ do: 'request', name: `session/${session}`, action: 'go in', with: { link } })
/** A change of the rights, as it is requested. */
export type Change = { readonly action: 'let in'; readonly sent: LetIn } | { readonly action: 'let out'; readonly sent: LetOut } | { readonly action: 'nobody new'; readonly sent?: undefined }
export const rightsRequest = (messages: Messages, session: string, { action, sent }: Change, tried?: true): Promise<Answer> =>
  messages.send({ do: 'request', name: `session/${session}`, action, ...(sent === undefined ? {} : { with: sent }), ...(tried ? { tried } : {}) })

const WORDS: Readonly<Record<May, string>> = { use: 'take part', change: 'take part and lead', 'in charge': 'be in charge' }
export const mayInWords = (may: string): string => (isWord(may) ? WORDS[may] : `take ${may}`)
const inTime = (time: string): string => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
/** What somebody may, as a word and roles say it: "take part and take /crew". */
export const hasInWords = ({ word, roles }: Pick<Person, 'word' | 'roles'>): string => [...(word === undefined ? [] : [mayInWords(word)]), ...roles.map(mayInWords)].join(' and ')
/** What stands beside the name of a person. */
export const personInWords = ({ word, roles, until }: Person): string =>
  (word === 'in charge' ? 'in charge' : word === undefined && roles.length === 0 ? 'came by the address or by a link' : `may ${hasInWords({ ...(word === undefined ? {} : { word }), roles })}${until === undefined ? '' : `, until ${inTime(until)}`}`)
/** The roles that a word gives here, of those that are told: the page says them before somebody is let in. */
export const rolesBy = (word: May, needs: Named<May>, roles: readonly string[]): readonly string[] => roles.filter(role => needs[role] !== undefined && isAtLeast({ word, roles: [] }, needs[role]!))
/** What this person may, and what each role needs. */
export type What = Pick<Rights, 'has' | 'needs'>
/** Whether what this person may lets them have a role. Where the server did not say what the role needs, nothing is made up: then no. */
export const mayHave = ({ has, needs }: What, role: string): boolean => has.roles.includes(role) || (needs[role] !== undefined && isAtLeast(has, needs[role]!))

/** What one can be let in for: a word, with the roles it gives here, and each role by itself. `not`: a word that gives none cannot be chosen, for whoever came by it
 *  would find no role. A session at rest does not say what a role needs: then nothing is held back. */
export type Choice = { readonly may: string; readonly words: string; readonly not?: true }
/** The first of many names, and how many more there are: a choice is one line. */
const someOf = (names: readonly string[]): string => (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '))
export const choicesOf = ({ needs }: Pick<Rights, 'needs'>, roles: readonly string[]): readonly Choice[] => {
  const words = (['use', 'change'] as const).map((may): Choice => {
    const gives = rolesBy(may, needs, roles)
    return gives.length > 0 ? { may, words: `${mayInWords(may)} (${someOf(gives)})` } : roles.some(role => needs[role] !== undefined) ? { may, words: `${mayInWords(may)} (gives no role here)`, not: true } : { may, words: mayInWords(may) }
  })
  return [...words, ...roles.map((may): Choice => ({ may, words: mayInWords(may) }))]
}
/** What the form lets in for: what was chosen, or else the first that gives a role. */
export const chosenOf = (choices: readonly Choice[], chosen: string | undefined): string => (choices.find(({ may, not }) => may === chosen && !not) ?? choices.find(({ not }) => !not))?.may ?? 'use'

/** What one right gives, without whose it is: "take part, from 31 Dec 2026, 15:30, 3 of 12 came". */
export const lineInWords = ({ may, from, until, many, came }: Omit<Line, 'name'>): string => [mayInWords(may), from === undefined ? undefined : `from ${inTime(from)}`, until === undefined ? undefined : `until ${inTime(until)}`,
  many !== undefined ? came === undefined ? `at most ${many}` : `${came} of ${many} came` : came === undefined || came === 0 ? undefined : `${came} came`].filter(words => words !== undefined).join(', ')
const isOver = ({ until }: Pick<Line, 'until'>, now: number): boolean => until !== undefined && Date.parse(until) <= now
/** Whether somebody new comes in by it, now or later. */
export const isUsed = (line: Line, now: number): boolean => !line.closed && !line.isElsewhere && !isOver(line, now)
/** One right as a sentence: who comes in by it, and what they may; or that nobody does any more. */
export const sentenceOf = (line: Line, now: number): string => {
  const isLink = line.name !== 'everybody', whose = isLink ? 'Whoever has this link' : 'Everybody with the address', may = mayInWords(line.may), came = line.came ?? 0
  if (line.isElsewhere) return `${whose} may ${may} in another scenario. In this one it lets nobody in.`
  if (isOver(line, now)) return `${whose} could ${may} until ${inTime(line.until!)}. That is over.`
  if (!line.closed) return `${whose} may ${lineInWords(line)}.`
  return `${isLink ? 'This link is shut' : 'Closed'}: nobody new comes in.${came === 0 ? '' : ` ${came} came before. They stay, and may ${may}.`}`
}
/** Who comes in now, in a few words: they stand on the button that opens the panel. */
export const openInWords = ({ open, links, people, inCharge }: Rights, now: number): string => {
  if (open === true) return 'open to everybody'
  if (typeof open === 'object') return `opens ${inTime(open.opens)}`
  if (open === 'full') return 'all places taken'
  if (links.some(line => isUsed(line, now))) return 'only with a link'
  return open === 'closed' ? 'nobody new' : inCharge && people.length === 1 ? 'only you can come in' : 'only those let in'
}

/** What stands there, to be sent again: the same word or role and number, and the times as far as they are ahead. */
const asItWas = (who: string, { may, from, until, many }: Pick<Line, 'may' | 'from' | 'until' | 'many'>, now: number): LetIn => {
  const isAhead = (time: string | undefined): time is string => time !== undefined && Date.parse(time) > now
  return { who, may, ...(isAhead(from) ? { from } : {}), ...(isAhead(until) ? { until } : {}), ...(many === undefined ? {} : { many }) }
}
/** What opens a session to everybody again: as it was, or, where it never was open, so that they may lead. Undefined: it is open, it opens by itself, or its places
 *  are taken, and then a larger number is given in the form. */
export const openAgain = ({ open, everybody }: Pick<Rights, 'open' | 'everybody'>, now: number): LetIn | undefined =>
  (open === true || open === 'full' || typeof open === 'object' ? undefined : asItWas('everybody', everybody.find(line => !line.isElsewhere) ?? { may: 'change' }, now))
/** The same for a link that is shut. In place of one that is over, or of another scenario, a new one is made. */
export const linkAgain = (line: Line, now: number): LetIn | undefined => (line.closed && !line.isElsewhere && !isOver(line, now) ? asItWas(line.name, line, now) : undefined)

/** What is lost or shown by a change, as the server tells whoever makes it, also where it was only tried. */
type Does = { readonly out?: readonly { readonly name: string; readonly called?: string }[]; readonly 'links closed'?: number; readonly shows?: readonly string[] }
const andMore = (names: readonly string[]): string => (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} others` : names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`)
/** What a change does to people that its button does not say, with their names: it is asked before the change is sent. `tried`: the server's answer to the change when it
 *  was only tried. Undefined: there is nothing to ask, and it is sent at once. `yes`: what the button says that sends it. */
export const questionOf = (rights: Pick<Rights, 'you' | 'people'>, change: Change, tried: Answer): { readonly words: string; readonly yes: string } | undefined => {
  if (!tried.done) return undefined
  const { out = [], 'links closed': closes = 0, shows = [] } = (tried.tells ?? {}) as Does, { you, people } = rights, who = change.sent?.who ?? '', person = who.startsWith('person ') ? who.slice('person '.length) : undefined
  const isYou = person === you, nameOf = (name: string, called?: string): string => people.find(one => one.name === name)?.called ?? orVisitor(called, name), called = nameOf(person ?? ''), inCharge = people.filter(({ word }) => word === 'in charge')
  const isLetOut = change.action === 'let out' && person !== undefined, isWithLink = change.action === 'let out' && who.startsWith('link ') && !change.sent.stay
  const lose = out.map(({ name, called }) => ({ name: name.slice('person '.length), called })).filter(({ name }) => name !== you && !(isLetOut && name === person)).map(({ name, called }) => nameOf(name, called))
  // A link that is shut by its own button is opened again beside it. Of all others it is said.
  const more = isWithLink ? 0 : closes - (change.action === 'let out' && change.sent.stay ? 1 : 0)
  const words = [
    ...(isLetOut && isYou ? [`You leave this session, and cannot come back unless ${andMore(inCharge.filter(one => !one.isYou).map(one => one.called))} lets you in.`] : []),
    ...(isLetOut && !isYou ? [`${called} is out at once.`] : []),
    ...(isLetOut ? [`Nobody new can come in until the session is opened again.${isYou ? '' : ' If it is opened to everybody, they can come back too.'}`] : []),
    ...(isWithLink ? ['This link is gone for good. Whoever came by it alone cannot come back by it.'] : []),
    ...(change.action === 'let in' && person !== undefined && inCharge.every(({ name }) => name !== person) && change.sent.may === 'in charge' ? [`${called} can then take any role, let people in and out, you too, and end the session.`] : []),
    ...(change.action === 'let in' && inCharge.some(({ name }) => name === person) && change.sent.may !== 'in charge' && isWord(change.sent.may) ? [isYou ? 'You are then no longer in charge, and cannot put yourself in charge again.' : `${called} is then no longer in charge.`] : []),
    ...(!isLetOut && out.some(({ name }) => name === `person ${you}`) ? ['You lose your role at once.'] : []),
    ...(lose.length === 0 ? [] : [`${andMore(lose)} ${lose.length === 1 ? 'loses' : 'lose'} their role at once.${change.action === 'let out' && who === 'everybody' ? ' To keep them, choose “Nobody new”.' : ''}`]),
    ...(more <= 0 ? [] : [`${more === 1 ? 'One link lets' : `${more} links let`} nobody in any more.`]),
    ...(shows.length === 0 ? [] : [`Not kept for ${person === undefined ? 'everybody' : 'them'}: ${shows.map(name => `“${name.replace(/^agent\/[^/]+\//, '')}”`).join(', ')}. ${person === undefined ? 'Whoever comes in' : called} can then read all of it, also what their role does not see.`]),
  ]
  if (words.length === 0) return undefined
  const yes = isLetOut ? isYou ? 'Leave' : 'Let out' : isWithLink ? 'Take it away' : change.action === 'let out' ? 'Only those I let in' : change.action === 'nobody new' ? 'Nobody new' : person !== undefined ? 'Yes, do it' : who === 'link' ? 'Make the link' : 'Open it'
  return { words: words.join(' '), yes }
}
/** What a field for a day and an hour says, as a message has it. Undefined: it says nothing. */
export const timeSent = (field: string): string | undefined => (field === '' || Number.isNaN(Date.parse(field)) ? undefined : `${new Date(field).toISOString().slice(0, 19)}Z`)
