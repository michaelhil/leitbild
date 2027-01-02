// Who may come to a thing, looked at and changed: to a session, or to what somebody kept. Both have the same lines and the same three actions; what
// differs is who is in it now, what whoever is let in would see, and the words in which it is told.

import { type Answer, type Data, type Has, type HasRole, type LetIn, type LetOut, type May, type Named, type NameMessage, type Now, type Proven, type Refused, type Right, type RightsAction,
  goIn, hasNow, isAtLeast, leave, letIn, letOut, mayComeIn, no, nobodyNew, whyNotIn } from '@leitbild/scenario'
import type { ServerLimits } from './limits.ts'

/** What rights are of: a session this server knows, or a name under which somebody kept something. */
export type Thing = {
  /** `session/one`, or `agent/one/a room`. */
  readonly name: string
  rights(): readonly Right[]
  /** The time, and the scenario a session is of now. */
  now(): Now
  /** The roles that persons have in it, and what one has to be let in for, for each: none of what was kept. */
  inside(): Promise<readonly HasRole[]>
  needs(): Promise<Named<May> | undefined>
  calledIn(person: string): string | undefined
  /** Whether this person ever came: nobody else is let in by name. */
  hasCome(person: string): boolean
  comes(who: Proven): void
  /** What they would see that was not for them, by its names with no number. `person` left out: anybody. Or why it cannot be shown. */
  shows(person: string | undefined, by: string): Promise<readonly string[] | Refused>
  write(rights: readonly Right[]): Promise<void>
  inTurn<T>(does: () => Promise<T>): Promise<T>
}
const keeperOf = (who: Proven): string => who.for ?? who.name
const isKept = ({ name }: Thing): boolean => name.startsWith('agent/')
/** Whose name it lies under, of what was kept: they are in charge of it whatever its lines say. */
const ownerOf = (thing: Thing): string | undefined => (isKept(thing) ? thing.name.split('/')[1] : undefined)
const personIn = (who: string): string | undefined => (who.startsWith('person ') ? who.slice('person '.length) : undefined)
/** For people to read, without whose it is: that is what the page calls it. */
export const inQuotes = (name: string): string => `"${name.replace(/#\d+$/, '').replace(/^agent\/[^/]+\//, '')}"`

/** Whether somebody comes in who has only the address, and if not, why. */
const isOpenToAll = (thing: Thing): boolean | string | { readonly opens: string } => {
  const rights = thing.rights(), now = thing.now()
  if (mayComeIn(hasNow(rights, '', now))) return true
  const why = whyNotIn(rights, '', now)
  return why === 'not let in' ? false : typeof why === 'object' && 'ended' in why ? 'ended' : why
}

export const lookAtRights = async (thing: Thing, who: Proven): Promise<Answer> => {
  const rights = thing.rights(), now = thing.now(), person = keeperOf(who), has: Has = hasNow(rights, person, now), isInCharge = has.word === 'in charge' && who.sort === 'person', { calledIn } = thing
  const needs = await thing.needs(), inside = isInCharge ? await thing.inside() : [], told = ({ came, called: _called, ...right }: Right): Named<Data> => {
    const name = personIn(right.who), is = name === undefined ? undefined : calledIn(name)
    return { name: right.who, ...right, ...(came === undefined ? {} : { came: came.length }), ...(is === undefined ? {} : { called: is }) }
  }
  const named = new Set(rights.map(right => right.who)), others = isInCharge ? [...new Set([...rights.flatMap(right => right.came ?? []), ...inside.map(({ person }) => person)])].filter(name => !named.has(`person ${name}`)) : []
  return {
    done: true,
    seen: [...rights.filter(right => isInCharge || right.may === 'in charge' || right.who === `person ${person}`).map(told),
      ...others.map((name): Named<Data> => { const called = calledIn(name); return { name: `person ${name}`, ...(called === undefined ? {} : { called }) } })],
    tells: {
      you: person, may: has.word ?? null, roles: [...has.roles], 'in charge': isInCharge, open: isOpenToAll(thing), of: now.of, ...(needs === undefined ? {} : { needs }),
      ...(isInCharge ? { inside: Object.fromEntries(inside.map(({ role }) => [role, inside.filter(each => each.role === role).map(({ person }) => person)])) } : {}),
    },
  }
}

/** What is said of a session, and of what was kept. */
type Words = {
  readonly aiByLink: string; readonly aiChanges: string; readonly notInCharge: string; readonly nobodyNew: string; readonly onlyThose: string; readonly youAreOut: string; readonly stillCan: string; readonly theyAreOut: string; readonly neverCame: string
  /** What whoever is let in can do, once the line holds. */
  readonly can: string
  readonly seesToo: (names: string, isAnybody: boolean) => string
}
const OF_A_SESSION: Words = {
  aiByLink: 'An AI comes in with the person it comes for, and by no link of its own.', aiChanges: 'Tell the person you come for: whoever is in charge does it on the page of the session, under "Who is in".',
  notInCharge: 'Who comes in is said by a person who is in charge of the session.', nobodyNew: 'Nobody new can come in now. Whoever has a role stays.', onlyThose: 'Only those you let in can come in now.',
  youAreOut: 'You are out.', stillCan: 'come in', theyAreOut: 'They are out, and nobody new can come in until you open the session again.', neverCame: 'has come to this session', can: 'come in',
  seesToo: (names, isAnybody) => `They can read all of ${names} too, also what their role does not see. It was not kept for ${isAnybody ? 'everybody' : 'them'}.`,
}
const GOES_ON = 'What they started goes on, and so does what they kept of it.'
const OF_WHAT_WAS_KEPT: Words = {
  aiByLink: 'An AI has what the person it comes for has, and nothing by a link of its own.', aiChanges: 'Tell the person you come for: whoever is in charge does it on the page of it, under "Who can use it".',
  notInCharge: 'Who can use it is said by a person who is in charge of it.', nobodyNew: 'Nobody new can use it now. Whoever came by a link still can.', onlyThose: `Only those you let in can use it now. ${GOES_ON}`,
  youAreOut: 'You are out.', stillCan: 'use it', theyAreOut: `They are out, and nobody new can use it until you open it again. ${GOES_ON}`, neverCame: 'has come to it', can: 'start it, see inside it and copy it',
  seesToo: names => `With it they get ${names}, which lies in it.`,
}

export const changeRights = (given: { readonly limits: ServerLimits; readonly secret: () => string; readonly tell: (words: string) => void }) =>
  (thing: Thing, who: Proven, sent: NameMessage<RightsAction>): Promise<Answer> => thing.inTurn(async () => {
    const say = isKept(thing) ? OF_WHAT_WAS_KEPT : OF_A_SESSION, { calledIn } = thing, { limits } = given
    if (who.sort === 'ai') return sent.action === 'go in' ? no('role', say.aiByLink, 'Tell them to open the link: then you are in too.') : no('role', 'An AI lets nobody in or out.', say.aiChanges)
    const rights = thing.rights(), today = thing.now(), inside = await thing.inside()
    /** Whom a change puts out of a role they have now, and how many links it closes: the rights before and after are held against each other, whatever the change was. */
    const loses = (now: readonly Right[]): Named<Data> => {
      const lets = (its: readonly Right[], { person, role, needs = 'use' }: HasRole): boolean => { const has = hasNow(its, person, today); return has.roles.includes(role) || isAtLeast(has, needs) }
      const out = new Set(inside.filter(each => lets(rights, each) && !lets(now, each)).map(({ person }) => person))
      const links = (its: readonly Right[]): readonly string[] => its.filter(right => right.who.startsWith('link ') && !right.closed && (right.until === undefined || Date.parse(right.until) > today.time)).map(right => right.who), left = links(now)
      return { out: [...out].map((person): Named<Data> => { const called = calledIn(person); return { name: `person ${person}`, ...(called === undefined ? {} : { called }) } }), 'links closed': links(rights).filter(link => !left.includes(link)).length }
    }
    /** Tried or not, whoever changes the rights is told what others lose by it. */
    const done = async (now: readonly Right[], told: string, tells: Named<Data> = {}): Promise<Answer> => {
      const lost = sent.action === 'go in' ? {} : loses(now)
      if (sent.tried !== true && now !== rights) try { await thing.write(now) } catch (failure) {
        given.tell(`the rights of ${thing.name} could not be written: ${String(failure)}`)
        return no('server', 'It could not be written, and nothing was changed.', 'Try again in a while.')
      }
      return { done: true, told: sent.tried === true ? 'It can be done. Nothing was changed.' : told, ...(sent.action === 'go in' ? {} : { tells: { ...lost, ...tells } }) }
    }
    if (sent.action === 'go in') {
      const now = goIn(rights, who.name, sent.with!.link as string, today, limits.cameByOne)
      if ('done' in now) return now
      thing.comes(who)
      return done(now.rights, isKept(thing) ? 'You can use it now.' : 'You are in.')
    }
    const owner = ownerOf(thing)
    // Nobody is held: whoever goes by themselves needs nobody for it, and shuts nothing behind them.
    if (sent.action === 'let out' && (sent.with as unknown as LetOut).who === `person ${who.name}` && who.name !== owner) {
      const now = leave(rights, who.name, inside, today)
      if ('done' in now) return now
      return done(now.rights, mayComeIn(hasNow(now.rights, who.name, today)) ? `What was given to you alone is gone. Everybody with the address can ${say.stillCan}, and so can you.` : say.youAreOut)
    }
    if (hasNow(rights, who.name, today).word !== 'in charge') return no('role', say.notInCharge, 'Tell whoever is in charge.')
    if (sent.action === 'nobody new') return done(nobodyNew(rights, inside, today), say.nobodyNew)
    const its = sent.with as unknown as LetIn & LetOut, person = personIn(its.who)
    if (person !== undefined && person === owner) return no('role', 'It lies under their name: they stay in charge of it.', 'Whoever keeps it can lay it in the bin.')
    if (sent.action === 'let out') {
      const now = letOut(rights, its.who, inside, today, its.stay)
      if ('done' in now) return now
      return done(now.rights, its.who === 'everybody' ? say.onlyThose : person !== undefined ? say.theyAreOut
        : its.stay ? 'Nobody new comes in by this link. Those who came by it stay.' : 'This link lets nobody in any more, and whoever came in by it alone is out.')
    }
    // A name that is written wrong would be a right that nobody ever has.
    if (person !== undefined && !thing.hasCome(person) && !inside.some(one => one.person === person) && !rights.some(right => right.who === its.who || right.came?.includes(person)))
      return no('name', `Nobody called ${person} ${say.neverCame}.`, 'Give them a link, or let them in once they have come.')
    const called = person === undefined ? undefined : calledIn(person)
    const now = letIn(rights, who.name, its, { now: today, inside, secret: given.secret, ...(called === undefined ? {} : { called }), most: { rights: limits.rights, beginsWithin: limits.beginsWithin } })
    if ('done' in now) return now
    const shows = await thing.shows(person, who.name)
    if ('done' in shows) return shows
    // What somebody without an account opens to everybody has nobody who answers for it: it is there by its address, and in no search.
    const isNamed = isKept(thing) && its.who === 'everybody', lines = isNamed && who.signed !== undefined ? now.rights.map((right): Right => (right.who === 'everybody' ? { ...right, signed: true } : right)) : now.rights
    const wasInCharge = person !== undefined && hasNow(rights, person, today).word === 'in charge', later = its.from !== undefined && Date.parse(its.from) > today.time ? ', from the time that was set' : ''
    const told = its.may === 'in charge' ? 'They are in charge now too.' : wasInCharge && hasNow(now.rights, person, today).word !== 'in charge' ? `${person === who.name ? 'You are' : 'They are'} no longer in charge.`
      : person !== undefined ? 'They are let in.' : its.who === 'everybody' ? `Everybody with the address can ${say.can}${later}.` : `${its.who === 'link' ? 'The link is made. ' : ''}Whoever has this link can ${say.can}${later}.`
    const search = !isNamed ? '' : who.signed === undefined ? ' The search does not name it: sign in and open it again for that.' : ' The search names it.'
    return done(lines, `${told}${search}${shows.length === 0 ? '' : ` ${say.seesToo(shows.map(inQuotes).join(', '), person === undefined)}`}`,
      { ...(its.who === 'link' && sent.tried !== true ? { link: now.right.who.slice('link '.length) } : {}), ...(shows.length > 0 ? { shows } : {}) })
  })
