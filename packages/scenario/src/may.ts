// Who may come to a session, to what somebody kept or into a group, and what they may with it. A right is one line: who, what they may, from when, until when, and how many
// come in by it. Rights lie beside what they are of and not in it: whoever holds the sessions keeps them, and sends no agent on that has none.
// A right can be for a group: it gives its word to everybody who is in that group, as the group's own rights say it. Who that is, whoever holds the rights
// writes beside the line before it is read here (`came`), and it is never kept with it.
// Pure: real time, in milliseconds since 1970, and the secret of a link are given in.

import type { Refused } from './form.ts'
import { no } from './limits.ts'

/** Each holds what stands before it. Of a session: `use`, to come in and take a role that leads nothing; `change`, any role that is for them; `in charge`, to say
 *  who comes in, and to end it. Of what somebody kept: to start it, look at it and take it in; to keep under its name too; to say who may, and to take it away. Of a
 *  group: `use`, to be in it; `in charge`, to say who is, and to take it away. */
export const MAY = ['use', 'change', 'in charge'] as const
export type May = (typeof MAY)[number]
export type Right = {
  /** `everybody`, `person` and a name, `group` and a name, or `link` and its secret: whoever has the link comes in by it. */
  readonly who: string
  /** One of the three words, or the full name of a role: that role and no other. */
  readonly may: string
  /** With a role: the scenario it was given for, by its name with no number. In another one a role of the same name is another role, and the right counts for nothing there. */
  readonly of?: string
  /** Real times in UTC. Left out: from now on, and without end. */
  readonly from?: string; readonly until?: string
  /** How many may come in by it. */
  readonly many?: number
  /** The names of the persons who came in by it; of a group, of those who are in it now. */
  readonly came?: readonly string[]
  /** Nobody new comes in by it. */
  readonly closed?: true
  /** The name of the person who wrote it, and when. */
  readonly by: string; readonly at: string
  /** What the person calls themselves. */
  readonly called?: string
  /** Of everybody, to what was kept: whoever wrote it had signed in. Without that it is there for whoever has its name, and no list and no search names it. */
  readonly signed?: true
}
/** What an agent may now, by all its rights together. */
export type Has = { readonly word?: May; readonly roles: readonly string[] }
/** Sent with `let in`. `who` is `link` for a new one, and `link` and its secret for one that is there. */
export type LetIn = Pick<Right, 'who' | 'may' | 'from' | 'until' | 'many'>
export type Changed = { readonly rights: readonly Right[] }
/** A role that a person has now, themselves or by their AI. `needs`: what one has to be let in for to have it. Left out: the session rests and does not say; then
 *  any word is taken for enough, so that nobody is given more than they had. */
export type HasRole = { readonly person: string; readonly role: string; readonly needs?: May }

/** The real time, in milliseconds since 1970, and the scenario the session is of now, by its name with no number. */
export type Now = { readonly time: number; readonly of: string }
export const EVERYBODY = 'everybody'
export const inText = (now: number): string => `${new Date(now).toISOString().slice(0, 19)}Z`
export const isWord = (may: string): may is May => (MAY as readonly string[]).includes(may)
/** Whether what somebody has is as much as the word says, or more. */
export const isAtLeast = (has: Has, word: May): boolean => has.word !== undefined && MAY.indexOf(has.word) >= MAY.indexOf(word)
/** The rights of a session that is open to everybody who has its name, as it is when its scenario is for everybody. */
export const openTo = (starter: string, at: string): readonly Right[] =>
  [...onlyFor(starter, at), { who: EVERYBODY, may: 'change', by: starter, at }]
/** The rights of a session that only whoever started it comes into. */
export const onlyFor = (starter: string, at: string): readonly Right[] => [{ who: `person ${starter}`, may: 'in charge', by: starter, at }]

const hasBegun = ({ from }: Right, now: Now): boolean => from === undefined || Date.parse(from) <= now.time
const hasEnded = ({ until }: Right, now: Now): boolean => until !== undefined && now.time >= Date.parse(until)
/** Whether a right says anything of the scenario the session is of now. */
const isHere = ({ of }: Right, now: Now): boolean => of === undefined || of === now.of
const holdsNow = (right: Right, now: Now): boolean => isHere(right, now) && hasBegun(right, now) && !hasEnded(right, now)
const isFull = ({ many, came = [] }: Right): boolean => many !== undefined && came.length >= many
/** The group a right is for, by its name of one part. */
export const groupIn = (who: string): string | undefined => (who.startsWith('group ') ? who.slice('group '.length) : undefined)
/** Whether a right is this person's, whatever the time. Asked of a group, by its full name `group/…`, it says what whoever is in it has by that alone: the name of a
 *  person is of one part, so none is taken for a group. */
const isOf = (right: Right, person: string): boolean => right.who === `person ${person}` || (person.startsWith('group/') && groupIn(right.who) === person.slice('group/'.length)) || right.came?.includes(person) === true
  || (right.who === EVERYBODY && right.closed !== true && !isFull(right))

export const hasNow = (rights: readonly Right[], person: string, now: Now): Has => {
  const its = rights.filter(right => holdsNow(right, now) && isOf(right, person)).map(({ may }) => may)
  const word = [...MAY].reverse().find(one => its.includes(one))
  return { ...(word === undefined ? {} : { word }), roles: its.filter(may => !isWord(may)) }
}
export const mayComeIn = (has: Has): boolean => has.word !== undefined || has.roles.length > 0
/** Whether everybody comes in, now or later, whom nobody has named: also where all places are taken just now. */
export const isOpen = (rights: readonly Right[], now: Now): boolean => rights.some(right => right.who === EVERYBODY && !right.closed && !hasEnded(right, now))
/** Who else comes in by these rights, now or later: their names, or `anybody` where a right that lets people in still names nobody. A group is told as one, by its full
 *  name `group/…`: whoever joins it later comes in too. */
export const othersIn = (rights: readonly Right[], person: string, now: Now): readonly string[] | 'anybody' => {
  const left = rights.filter(right => !hasEnded(right, now)), isNamed = ({ who }: Right): boolean => who.startsWith('person ')
  if (left.some(right => !isNamed(right) && groupIn(right.who) === undefined && !right.closed)) return 'anybody'
  return both([], left.flatMap(right => (isNamed(right) ? [right.who.slice('person '.length)] : groupIn(right.who) !== undefined ? [`group/${groupIn(right.who)!}`] : right.came ?? []))).filter(name => name !== person)
}
/** Why a person who has no right now does not come in: it opens later, nobody new comes in, all places are taken, it was open until a time that is past, or
 *  nobody let them in. */
export type WhyNot = { readonly opens: string } | { readonly ended: string } | 'full' | 'closed' | 'not let in'
export const whyNotIn = (rights: readonly Right[], person: string, now: Now): WhyNot => {
  const opens = rights.filter(right => isHere(right, now) && !hasBegun(right, now) && isOf(right, person)).map(({ from }) => from!).sort()[0]
  if (opens !== undefined) return { opens }
  const wide = rights.filter(right => right.who === EVERYBODY && isHere(right, now) && !hasEnded(right, now))
  if (wide.some(({ closed }) => closed)) return 'closed'
  if (wide.some(isFull)) return 'full'
  const ended = rights.filter(right => isHere(right, now) && hasEnded(right, now) && isOf(right, person)).map(({ until }) => until!).sort().at(-1)
  return ended === undefined ? 'not let in' : { ended }
}
/** The persons who are in by name or by a link now: of a group, everybody who is in it. */
export const peopleIn = (rights: readonly Right[], now: Now): readonly string[] =>
  both([], rights.filter(right => holdsNow(right, now)).flatMap(right => (right.who.startsWith('person ') ? [right.who.slice('person '.length)] : right.came ?? [])))
/** The next real time at which a right begins or ends. Infinity: none does. */
export const nextChange = (rights: readonly Right[], now: number): number =>
  Math.min(Infinity, ...rights.flatMap(({ from, until }) => [from, until]).flatMap(time => (time === undefined ? [] : [Date.parse(time)])).filter(time => time > now))

const both = (some: readonly string[] = [], more: readonly string[]): readonly string[] => [...new Set([...some, ...more])]
const isLink = ({ who }: Right): boolean => who.startsWith('link ')
const lets = (has: Has, { role, needs = 'use' }: Omit<HasRole, 'person'>): boolean => has.roles.includes(role) || isAtLeast(has, needs)
/** Whether a right by itself lets whoever has it have the role. */
const givesRole = ({ may }: Right, role: Omit<HasRole, 'person'>): boolean => lets(isWord(may) ? { word: may, roles: [] } : { roles: [may] }, role)
/** Who has a role now by this right and by none of the others. */
const onlyBy = (right: Right, others: readonly Right[], inside: readonly HasRole[], now: Now): readonly string[] =>
  inside.filter(one => givesRole(right, one) && !lets(hasNow(others, one.person, now), one)).map(({ person }) => person)
/** Of a right that so many of everybody have, those who have a role by it alone are among the many. Who came another way takes no place, and is given nothing by it. */
const counted = (rights: readonly Right[], inside: readonly HasRole[], now: Now): readonly Right[] => {
  const counts = (right: Right): boolean => right.who === EVERYBODY && right.many !== undefined && !right.closed && holdsNow(right, now), others = rights.filter(right => !counts(right))
  return rights.map(right => {
    if (!counts(right)) return right
    const its = { ...right, came: both(right.came, onlyBy(right, others, inside, now)) }
    others.push(its)
    return its
  })
}
/** Every way in by which people come whom nobody named is closed to those who are not in. `inside`: who has a role now. They keep it, and are given no other. */
export const nobodyNew = (rights: readonly Right[], inside: readonly HasRole[], now: Now): readonly Right[] => {
  const closed = rights.filter(right => right.who !== EVERYBODY)
  return rights.map(right => {
    if (right.who !== EVERYBODY) return isLink(right) ? { ...right, closed: true } : right
    // One with a number has its people already.
    const isWide = !right.closed && right.many === undefined && holdsNow(right, now), shut: Right = { ...right, came: isWide ? both(right.came, onlyBy(right, closed, inside, now)) : right.came ?? [], closed: true }
    closed.push(shut)
    return shut
  })
}

/** A right is written, in place of the one that said the same word or role of the same. Of a link that is there, named by its secret, its one right is written
 *  anew: one that was closed lets people in again, and those who came by it are still in by it. `inGroup`: who is in the group it is for. `most`: how many a session has, and how far ahead one begins. */
export const letIn = (rights: readonly Right[], by: string, sent: LetIn, given: { readonly now: Now; readonly inside: readonly HasRole[]; readonly secret: () => string; readonly called?: string; readonly inGroup?: readonly string[]; readonly most: { readonly rights: number; readonly beginsWithin: number } }): Changed & { readonly right: Right } | Refused => {
  const { now, inside, most } = given, { who, may, from, until, many } = sent, { time } = now, begins = from === undefined ? time : Date.parse(from), of = isWord(may) ? undefined : now.of
  if (may === 'in charge' && (!who.startsWith('person ') || from !== undefined || until !== undefined || many !== undefined))
    return no('data', 'Only a person who is named is put in charge, and without a time or a number.', 'Say "person" and the name, or give "change".')
  if (many !== undefined && who.startsWith('person ')) return no('data', 'A right of one person says no "many".', 'Leave it out.')
  if (many !== undefined && groupIn(who) !== undefined) return no('data', 'A right of a group says no "many": everybody in it has it.', 'Leave it out. How many come into the group, the link of the group says.')
  if (until !== undefined && Date.parse(until) <= Math.max(begins, time)) return no('data', 'It would end before it begins.', 'Say a later "until".')
  if (begins > time + most.beginsWithin * 1000) return no('limit', `A right begins at most ${Math.floor(most.beginsWithin / 86_400)} days from now.`, 'Say an earlier "from".')
  const isSame = (right: Right): boolean => right.who === who && isWord(right.may) === isWord(may) && (isWord(may) || (right.may === may && right.of === of))
  const before = who === 'link' ? undefined : rights.find(right => (isLink(right) ? right.who === who : isSame(right))), others = rights.filter(right => right !== before)
  if (before === undefined && who.startsWith('link ')) return no('name', 'There is no such link.', 'Look at the rights, or make a new link.')
  if (before?.may === 'in charge' && may !== 'in charge' && !others.some(right => right.may === 'in charge')) return LAST
  if (others.length >= most.rights) return no('limit', `There are at most ${most.rights} rights to one session, or to what was kept under one name.`, 'Take one away first.')
  const came = (who === EVERYBODY && many !== undefined) || who.startsWith('link') ? before?.came ?? [] : groupIn(who) !== undefined ? given.inGroup ?? [] : undefined
  const right: Right = { who: who === 'link' ? `link ${given.secret()}` : who, may, ...(of === undefined ? {} : { of }), ...(from === undefined ? {} : { from }), ...(until === undefined ? {} : { until }), ...(many === undefined ? {} : { many }),
    ...(came === undefined ? {} : { came }), by, at: inText(time), ...(given.called === undefined ? {} : { called: given.called }) }
  return { rights: counted(before === undefined ? [...others, right] : rights.map(one => (one === before ? right : one)), inside, now), right }
}
const LAST = no('role', 'Somebody has to be in charge, and nobody else is.', 'Put somebody else in charge first, or take it away.')

const withoutIn = (right: Right, person: string): Right => (right.came === undefined || groupIn(right.who) !== undefined ? right : { ...right, came: right.came.filter(one => one !== person) })
/** A right is taken away, with whoever came in by it alone. `stay`: of a link, those who came in stay and nobody new comes. Of a person: all their rights and
 *  the links they made go, with whoever came by these; with `stay` they only are shut, and the others stay. Nobody new comes in, for they could come again under another name. By a group they are in still: that group lets them out. */
export const letOut = (rights: readonly Right[], who: string, inside: readonly HasRole[], now: Now, stay = false): Changed | Refused => {
  const person = who.startsWith('person ') ? who.slice('person '.length) : undefined
  if (person === undefined) {
    if (!rights.some(right => right.who === who)) return no('name', 'There is no such right.', 'Look at the rights.')
    return { rights: counted(stay ? rights.map(right => (right.who === who ? { ...right, closed: true } : right)) : rights.filter(right => right.who !== who), inside, now) }
  }
  if (!rights.some(right => right.may === 'in charge' && right.who !== who)) return LAST
  const its = stay ? [] : rights.filter(right => isLink(right) && right.by === person)
  const left = rights.filter(right => right.who !== who && !its.includes(right)).map(right => withoutIn(right, person))
  const others = inside.filter(one => one.person !== person)
  return { rights: nobodyNew(counted(left, others, now), others, now) }
}
/** Somebody goes by themselves: what they alone were given goes, and nothing else. The links stay as they are, also those they made, and nobody else is put out. */
export const leave = (rights: readonly Right[], person: string, inside: readonly HasRole[], now: Now): Changed | Refused => {
  const who = `person ${person}`
  if (!rights.some(right => right.who === who || (groupIn(right.who) === undefined && right.came?.includes(person)))) return no('name', 'You were not let in by yourself: there is nothing to take away.', 'Just do not come back.')
  if (hasNow(rights, person, now).word === 'in charge' && !rights.some(right => right.may === 'in charge' && right.who !== who)) return LAST
  return { rights: counted(rights.filter(right => right.who !== who).map(right => withoutIn(right, person)), inside, now) }
}
/** Somebody comes with a link: from then on they are in by it, for as long as it holds. `most`: how many names one right has. */
export const goIn = (rights: readonly Right[], person: string, secret: string, now: Now, most: number): Changed | Refused => {
  const right = rights.find(one => one.who === `link ${secret}`), not = (why: string, instead = 'Tell whoever sent it to you: they can make another.'): Refused => no('role', why, instead)
  if (right === undefined || !isHere(right, now)) return not('This link lets nobody in any more.')
  if (hasEnded(right, now)) return not(`This link let people in until ${right.until}.`)
  if (right.came?.includes(person) || hasNow(rights, person, now).word === 'in charge') return { rights }
  if (!hasBegun(right, now)) return not(opensAt(right.from!), LATER)
  if (right.closed) return not('Nobody new comes in by this link.')
  // Whoever opens it in a second browser is told why they are not known there.
  if (isFull(right) || right.came!.length >= most) return not('All places of this link are taken.', 'If you opened it on another device, go on there: here you count as somebody else. Or tell whoever sent it to you: they can make another.')
  return { rights: rights.map(one => (one === right ? { ...one, came: [...one.came!, person] } : one)) }
}
export const opensAt = (time: string): string => `It opens at ${time}.`
const LATER = 'Come back then.'
/** Somebody takes a role that only a right of so many of everybody lets them have: they are one of the many from then on, of that right and of no other. With
 *  nothing to count, the rights as they are. */
export const comesIn = (rights: readonly Right[], one: HasRole, now: Now): Changed | Refused => {
  const wide = rights.filter(right => right.who === EVERYBODY && right.many !== undefined && holdsNow(right, now) && !right.came?.includes(one.person))
  // One that is closed lets nobody new in, as if it were not there.
  const its = wide.filter(right => !right.closed && givesRole(right, one))
  if (its.length === 0 || lets(hasNow(rights.filter(right => !wide.includes(right)), one.person, now), one)) return { rights }
  // The right to that role before the wider one.
  const free = its.filter(right => !isFull(right)).sort((a, b) => Number(isWord(a.may)) - Number(isWord(b.may)))[0]
  if (free === undefined) return no('role', 'All places are taken, and no more are let in.', 'Tell whoever is in charge of the session.')
  return { rights: rights.map(right => (right === free ? { ...right, came: [...right.came ?? [], one.person] } : right)) }
}
