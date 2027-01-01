// Whoever holds the sessions: many at once, each started with the package's `startSession`. It gives a session its name, hands it its
// messages, lets real seconds pass in it, lets go of it when it rests and brings it back when an agent comes, and clears it away.
// What a session does is the package's: its answers are passed on unchanged.

import { randomBytes } from 'node:crypto'
import {
  type Answer, type Data, type Definition, type Definitions, type EngineCode, type FileForm, type Given, type Limits, type LimitsMessage, type Listed, type LogLines, type LookMessage, type Has, type HasRole, type LetIn, type LetOut, type NameMessage, type Named, type Proven, type RealTime,
  type Refused, type RequestMessage, type RightsAction, type Now, type Right, type Seen, type Session, type Use, CannotRead, checkMessage, comesIn, goIn, hasNow, inText, isAtLeast, isFor, isOfItself, isRightsAction, keptForSome, letIn, letOut, mayComeIn, isOpen, namesIn, nextChange, nobodyNew, onlyFor, openTo, opensAt, othersIn, readAgent, whyNotIn, keptTime, listedFrom, no, rolesWritten, readDefinitionName, startSession, toldKept, inOneText,
} from '@leitbild/scenario'
import { type DefinitionsHeld, ifReadable } from '../scenarios/store.ts'
import { canRun, insideOf } from './can-run.ts'
import { forOneSession } from './in-worker.ts'
import type { ServerLimits } from './limits.ts'
import type { LimitsHere } from './limits-told.ts'
import { howLong, nameOfSession, ownThings } from './own-things.ts'
import { noProgram, oneLine } from './programs.ts'
import type { RightsHeld } from './rights-on-disk.ts'
import { cannotRead, lookAtDefinitions, noDefinition, oneFor, seenBy } from './look-at-definitions.ts'
import { carefulFigure, measuredAs, whatStartsTake } from './what-a-start-takes.ts'

export type SessionsGiven = {
  readonly definitions: DefinitionsHeld
  readonly code: Named<EngineCode>
  readonly files: NonNullable<Given['files']>
  /** The programs that do the work of engines (32): how one is started, how a file that comes with it is read, and why this server has not got it. Left out: there is none here. */
  readonly programs?: { readonly start: NonNullable<Given['programs']>; readonly read: NonNullable<Given['program files']>; readonly hasNot: (program: FileForm) => Promise<string | undefined> }
  /** Where the lines of the logs of a session lie while it runs. */
  readonly logs: (session: string) => LogLines
  /** Those of the server and of each session, as they hold now. */
  readonly limits: LimitsHere
  /** Who may come into which session. */
  readonly rights: RightsHeld
  /** Real time, in milliseconds since 1970: what a right goes by, and how long a session has rested. */
  readonly today: () => number
  /** Real time, in seconds. */
  readonly now: () => number
  /** Calls `does` after so many real seconds, unless what it gives is called before. */
  readonly after: RealTime['after']
  /** The bytes of memory in use, with those of the programs that do the work of engines. Read anew before each session starts or goes on. */
  readonly memory: () => number | Promise<number>
  /** Collects what is held no more, so that `memory` does not count it. It is done when this comes back. `isEmpty`: no session is held, and what the runtime
   *  keeps to be quick may go too: it is made again when one runs. */
  readonly collects: (isEmpty: boolean) => void
  /** What is written beside each line of a session. Left out: nothing. */
  readonly stamps?: NonNullable<Given['stamps']>
  /** The bytes that are free on the disk where sessions and what was kept lie. */
  readonly free: () => Promise<number>
  /** Told what whoever runs the server should read. */
  readonly tell: (words: string) => void
}
export type Sessions = {
  /** One of the four messages, from an agent that was let in. `told` is given each later answer of what stays open, until `until`. */
  send(who: Proven, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer>
  /** Real time has gone on: every session that runs is told how far. None waits for another, and one that is still busy with the last time is left out.
   *  Of those that were not written for as long as the server says, one is written: so never do many stand still for it at once. */
  tick(): Promise<void>
  /** Lays the sessions that rested for too long in the bin, and clears away what lay there for too long, where nothing kept names it. */
  sweep(): Promise<void>
  /** Lets every session rest, before the server stops. From then on no message is carried out. */
  stop(): Promise<void>
}

/** A session this server knows, running or resting. */
export type Known = {
  readonly name: string
  /** Of one that rests: its definition as it was written, with nothing but who started it and who has which role. */
  rested?: Definition
  /** The session where it is held in memory; none where it rests on disk. */
  held?: Promise<Session> | undefined
  /** The session once it has begun, where it cannot go on from what was kept. */
  stuck?: Session | undefined
  /** It is there: not one that still waits for its turn to begin. */
  isThere?: boolean
  /** Its turn to begin has come: from then on it has a place, also while it still begins beside others. */
  hasTurn?: boolean
  /** How many messages it has not answered yet, and what is open: each until its signal says that the agent is gone. */
  busy: number; readonly open: Set<AbortSignal>
  /** When it was last written, went on or started, and when it last kept itself or did so; as what it was last written, and whether it is written now while it runs. */
  writtenAt: number; keptAt: number; last?: { readonly at: string; readonly name: string } | undefined; isWriting?: boolean
  /** When an agent last came, and up to when real time has passed in it. */
  came: number; passedTo: number
  passing: boolean
  /** The scenario it was last started from or went on with. */
  runs?: string
  /** How many programs it is about to start: they count before they are there. */
  starting: number
  /** How many real seconds its last turn in the line of the server took; and its last very long one, with when that was over: one that works long now and then is no quick one
   *  because of the short turns between. */
  took: number; long: { readonly took: number; readonly at: number }
  /** The bytes it is to take, as far as was known when it began; and those that count beside the memory in use, while it still begins and others may begin beside it. */
  willTake: number; counts: number
  /** Who started it, as it is written; and the scenario it is of now, by its name with no number. */
  starter: string; scenario: string
  /** When its next right begins or ends. */
  nextRight: number
  /** The person each AI that came comes for; and the persons who came in since this server began, with what they call themselves. */
  readonly persons: Map<string, string>; readonly visitors: Map<string, string | undefined>
  /** What changes its rights goes one after the other. */
  lastRight: Promise<unknown>
}
/** The name an agent keeps under: its own, and for an AI that of the person it comes for (84). */
const keeperOf = (who: Proven): string => who.for ?? who.name
/** An agent as the forms write one, and as the package is told one (84). */
const written = (who: Proven): string => `${who.sort} ${who.name}`
const toPackage = (who: Proven): Given['by'] => (who.for === undefined ? written(who) : { agent: written(who), for: who.for })
/** The name of a definition with no number. */
const nameOnly = (name = ''): string => readDefinitionName(name)?.name ?? name
/** The same for people to read, without whose it is: that is what the page calls it. */
const inQuotes = (name: string): string => `"${nameOnly(name).replace(/^agent\/[^/]+\//, '')}"`
/** The definitions a message brings into a session, tried or not. */
const broughtBy = (sent: LookMessage | RequestMessage): readonly string[] => (sent.do === 'request' && (sent.action === 'set' || sent.action === 'take in') && sent.with !== undefined ? namesIn(sent.with as Use) : [])
/** Whether a message sets a session back to what it kept of itself, or forward again. */
const isBack = (sent: LookMessage | RequestMessage): boolean => {
  const of = sent.do === 'request' && sent.component === '/' && sent.action === 'set' && sent.tried !== true ? sent.with?.of : undefined
  return typeof of === 'string' && keptTime(of) !== undefined
}
const SIGNS = '0123456789abcdefghjkmnpqrstvwxyz'
/** A name that cannot be guessed: sixteen signs of five bits each. */
const newName = (): string => [...randomBytes(16)].map((byte, i) => (i > 0 && i % 4 === 0 ? '-' : '') + SIGNS[byte % 32]).join('')
/** So many times the bytes of its file a session that wakes takes while it is read: the bytes, the text, what it says as data, and copies of that. MEASURED: 16 to 18
 *  times from 20 to 40 MB, the start of the server with it, and what that leaves behind, among them (`fileBytes`). */
const READING = 16
/** The most real seconds that pass in a session at once: what an agent sends meanwhile waits no longer. A slow engine makes the time run slower (33). */
const TURN = 0.25

/** Of what was written: who has taken which role, and nothing else. Thousands of sessions rest, and a look with no session wakes none. */
const rolesOf = <T extends Definition | Use>(use: T): Pick<T, 'role' | 'contains'> => {
  const contains = Object.entries(use.contains ?? {}).flatMap(([name, inner]) => {
    const roles = inner && rolesOf(inner)
    return roles?.role || roles?.contains ? [[name, roles]] : []
  })
  return { ...(use.role?.['taken by']?.length ? { role: { 'taken by': use.role['taken by'] } } : {}), ...(contains.length > 0 ? { contains: Object.fromEntries(contains) } : {}) }
}
/** The agents that have a role in what was written. */
const restedAs = ({ form, name, means, of, session, ...more }: Definition): Definition =>
  ({ form, name, means, ...(of === undefined ? {} : { of }), session: { 'started by': session?.['started by'] ?? '' }, ...rolesOf(more as Definition) })

export const holdSessions = async (given: SessionsGiven): Promise<Sessions> => {
  const { definitions, now, tell } = given, { limits, sessionLimits }: { readonly limits: ServerLimits; readonly sessionLimits: Limits } = given.limits, known = new Map<string, Known>()
  const inside = insideOf(definitions), whyNot = canRun(inside, given.programs?.hasNot ?? (async ({ file }) => noProgram(file)))
  let stopping = false
  const know = (name: string): Known => {
    const one: Known = { name, busy: 0, open: new Set(), writtenAt: now(), keptAt: now(), came: now(), passedTo: now(), passing: false, starting: 0, took: 0, long: { took: 0, at: 0 }, willTake: 0, counts: 0, starter: '', scenario: '', nextRight: -Infinity, persons: new Map(), visitors: new Map(), lastRight: Promise.resolve() }
    known.set(name, one)
    return one
  }
  /** The sessions that this release cannot read, each with why. */
  const unread = new Map<string, string>()
  for (const full of definitions.names('session')) {
    const name = readDefinitionName(full)!.name.split('/')
    if (name.length !== 2) continue
    // One that cannot be read holds up no other, and no server. It stays where it is for as long as any that rests.
    try {
      const rested = restedAs((await definitions.read(full))!)
      const one = know(name[1]!)
      one.rested = rested, one.starter = rested.session!['started by']!, one.scenario = nameOnly(rested.of)
    } catch (failure) {
      unread.set(name[1]!, (failure instanceof CannotRead ? failure : new CannotRead(full)).why)
      // Of a file that is not as this release reads it the store has told.
      if (!(failure instanceof CannotRead)) tell(`the session ${name[1]} cannot be read, and does not go on: ${String(failure)}`)
    }
  }

  // Rights of a session that is gone, as where the server ended between the two.
  for (const full of given.rights.names()) { const [first, name = ''] = full.split('/'); if (first === 'session' && !known.has(name) && !unread.has(name)) await given.rights.drop(full) }
  const isInBin = (one: Known): boolean => given.rights.binOf(nameOfSession(one)) !== undefined
  const byWhom = 'Whoever runs the server can change that.'
  const isFull = (): Refused | undefined => ([...known.values()].filter(one => !isInBin(one)).length < limits.sessions ? undefined
    : no('limit', `This server holds no more sessions: ${limits.sessions} run or rest. ${byWhom}`, 'Go on with one you have, or take away those you do not need.'))
  /** So much room is kept free on the disk: what runs goes on being written there, and whoever clears away can. */
  const isDiskFull = async (): Promise<Refused | undefined> => (await given.free() >= limits.diskFree ? undefined
    : no('limit', `The disk of this server is nearly full: ${Math.round(limits.diskFree / 1e6)} MB of it are kept free, and nothing new is written there. ${byWhom}`, 'End for good, in the bin, the sessions that you do not need: only then is their room free. What runs goes on.'))

  /** The person an agent of a session comes for, or is. An AI has the name of its person in its own, as whoever lets it in makes it. */
  const personOf = (one: Known, agent: string): string => {
    const read = readAgent(agent)
    return read?.is !== 'ai' ? read?.name ?? '' : one.persons.get(agent) ?? /^.* for (.+)$/.exec(read.name)?.[1] ?? ''
  }
  const rightsOf = (one: Known): readonly Right[] => {
    const its = given.rights.of(nameOfSession(one)), starter = personOf(one, one.starter), at = inText(0)
    return its === 'unread' ? onlyFor(starter, at) : its ?? openTo(starter, at)
  }
  const nowIn = (one: Known, of = one.scenario): Now => ({ time: given.today(), of })
  const hasIn = (one: Known, person: string, scenario?: string): Has => hasNow(rightsOf(one), person, nowIn(one, scenario))
  const rolesNow = async (one: Known): Promise<ReturnType<Session['roles']>> => (await one.held?.catch(() => undefined))?.roles() ?? (one.rested && rolesWritten(one.rested))
  /** The roles that persons have in it, by themselves or by their AI. */
  const insideNow = async (one: Known): Promise<readonly HasRole[]> => {
    const roles = await rolesNow(one)
    return [...roles ?? []].flatMap(([role, { 'taken by': agents, needs }]) => [...new Set(agents.filter(agent => readAgent(agent)?.is !== 'engine').map(agent => personOf(one, agent)))]
      .map(person => ({ person, role, ...(needs === undefined ? {} : { needs }) })))
  }
  const calledIn = (one: Known, person: string): string | undefined => (one.visitors.get(person) ?? rightsOf(one).find(right => right.who === `person ${person}`)?.called) || undefined
  /** Nobody is told more than that it is there: whoever has its name knows that. */
  const notLetIn = (one: Known, whom: Proven): Refused => {
    const rights = rightsOf(one), why = whyNotIn(rights, keeperOf(whom), nowIn(one)), who = rights.filter(({ may }) => may === 'in charge').flatMap(right => calledIn(one, right.who.slice('person '.length)) ?? [])[0]
    // Nobody can let in by name whom the session has not seen. So the way in is a link, and that is a person's to open.
    const tell = whom.sort === 'ai' ? 'Tell the person you come for: you come in with them.' : who === undefined ? 'Ask whoever sent you its address for a link.' : `${who} is in charge of it: ask them for a link.`
    // Not "agent": a page then has itself let in anew and tries again without end.
    if (typeof why === 'object') return 'opens' in why ? no('role', opensAt(why.opens), 'Come back then.') : no('role', `This session was open to you until ${why.ended}.`, tell)
    return no('role', why === 'full' ? 'All places in this session are taken.' : why === 'closed' ? 'Nobody new comes into this session now.' : 'This session is not open to everybody.', tell)
  }
  /** Whether somebody comes in who has only the address of the session, and if not, why. */
  const isOpenToAll = (one: Known): boolean | string | { readonly opens: string } => {
    if (mayComeIn(hasIn(one, ''))) return true
    const why = whyNotIn(rightsOf(one), '', nowIn(one))
    return why === 'not let in' ? false : typeof why === 'object' && 'ended' in why ? 'ended' : why
  }
  /** One after the other, so that two who come at once do not both have the last place. */
  const inTurn = <T>(one: Known, does: () => Promise<T>): Promise<T> => {
    const now = one.lastRight.then(does)
    one.lastRight = now.catch(() => undefined)
    return now
  }
  /** On disk first, then for the session that runs: whoever has lost a right is let go before this comes back. */
  const writeRights = async (one: Known, rights: readonly Right[]): Promise<void> => {
    if (known.get(one.name) !== one) return
    await given.rights.write(nameOfSession(one), rights)
    one.nextRight = nextChange(rights, given.today())
    // Written is written: the door asks at every message, so whoever could not be let go now does nothing in it either.
    try { await (await one.held?.catch(() => undefined))?.afterRights() } catch (failure) { tell(`the rights of the session ${one.name} changed, and it could not be told: ${String(failure)}`) }
  }
  const lookAtRights = async (one: Known, who: Proven): Promise<Answer> => {
    const rights = rightsOf(one), person = keeperOf(who), has = hasIn(one, person), isInCharge = has.word === 'in charge' && who.sort === 'person'
    const roles = (await one.held?.catch(() => undefined))?.roles(), inside = isInCharge ? await insideNow(one) : [], told = ({ came, called: _called, ...right }: Right): Named<Data> => {
      const name = right.who.startsWith('person ') ? right.who.slice('person '.length) : undefined, is = name === undefined ? undefined : calledIn(one, name)
      return { name: right.who, ...right, ...(came === undefined ? {} : { came: came.length }), ...(is === undefined ? {} : { called: is }) }
    }
    const named = new Set(rights.map(right => right.who)), others = isInCharge ? [...new Set([...rights.flatMap(right => right.came ?? []), ...inside.map(({ person }) => person)])].filter(name => !named.has(`person ${name}`)) : []
    return {
      done: true,
      seen: [...rights.filter(right => isInCharge || right.may === 'in charge' || right.who === `person ${person}`).map(told),
        ...others.map((name): Named<Data> => { const called = calledIn(one, name); return { name: `person ${name}`, ...(called === undefined ? {} : { called }) } })],
      tells: {
        you: person, may: has.word ?? null, roles: [...has.roles], 'in charge': isInCharge, open: isOpenToAll(one), of: one.scenario,
        ...(roles === undefined ? {} : { needs: Object.fromEntries([...roles].flatMap(([name, { needs }]) => (needs === undefined ? [] : [[name, needs]]))) }),
        ...(isInCharge ? { inside: Object.fromEntries(inside.map(({ role }) => [role, inside.filter(each => each.role === role).map(({ person }) => person)])) } : {}),
      },
    }
  }
  /** What was kept for some, and whoever is let in would see: what is in the session now, and what it kept of itself to go back to. `person` left out: anybody.
   *  Whoever may come in already is shown nothing new. */
  const showsAnew = async (one: Known, person?: string): Promise<readonly string[]> => {
    if (mayComeIn(hasIn(one, person ?? ''))) return []
    const session = await one.held?.catch(() => undefined), all = await keptForSome(definitions, [...session?.definitionsIn() ?? [], ...definitions.names(`session/${one.name}`)])
    return [...new Set(all.filter(each => !isFor(each, person)).map(({ name }) => nameOnly(name)))]
  }
  const changesRights = (one: Known, who: Proven, sent: NameMessage<RightsAction>): Promise<Answer> => inTurn(one, async () => {
    if (who.sort === 'ai') return sent.action === 'go in' ? no('role', 'An AI comes in with the person it comes for, and by no link of its own.', 'Tell them to open the link: then you are in too.')
      : no('role', 'An AI lets nobody in or out.', 'Tell the person you come for: whoever is in charge does it on the page of the session, under "Who is in".')
    const rights = rightsOf(one), today = nowIn(one), inside = await insideNow(one)
    /** Whom a change puts out of a role they have now, and how many links it closes: the rights before and after are held against each other, whatever the change was. */
    const loses = (now: readonly Right[]): Named<Data> => {
      const lets = (its: readonly Right[], { person, role, needs = 'use' }: HasRole): boolean => { const has = hasNow(its, person, today); return has.roles.includes(role) || isAtLeast(has, needs) }
      const out = new Set(inside.filter(each => lets(rights, each) && !lets(now, each)).map(({ person }) => person))
      const links = (its: readonly Right[]): readonly string[] => its.filter(right => right.who.startsWith('link ') && !right.closed && (right.until === undefined || Date.parse(right.until) > today.time)).map(right => right.who), left = links(now)
      return { out: [...out].map((person): Named<Data> => { const called = calledIn(one, person); return { name: `person ${person}`, ...(called === undefined ? {} : { called }) } }), 'links closed': links(rights).filter(link => !left.includes(link)).length }
    }
    /** Tried or not, whoever changes the rights is told what others lose by it. */
    const done = async (now: readonly Right[], told: string, tells: Named<Data> = {}): Promise<Answer> => {
      const lost = sent.action === 'go in' ? {} : loses(now)
      if (sent.tried !== true && now !== rights) try { await writeRights(one, now) } catch (failure) {
        tell(`the rights of the session ${one.name} could not be written: ${String(failure)}`)
        return no('server', 'It could not be written, and nothing was changed.', 'Try again in a while.')
      }
      return { done: true, told: sent.tried === true ? 'It can be done. Nothing was changed.' : told, ...(sent.action === 'go in' ? {} : { tells: { ...lost, ...tells } }) }
    }
    if (sent.action === 'go in') {
      const now = goIn(rights, who.name, sent.with!.link as string, today, limits.cameByOne)
      if ('done' in now) return now
      comes(one, who)
      return done(now.rights, 'You are in.')
    }
    if (hasIn(one, who.name).word !== 'in charge') return no('role', 'Who comes in is said by a person who is in charge of the session.', 'Tell whoever is in charge.')
    if (sent.action === 'nobody new') return done(nobodyNew(rights, inside, today), 'Nobody new can come in now. Whoever has a role stays.')
    if (sent.action === 'let out') {
      const { who: whom, stay } = sent.with as LetOut, now = letOut(rights, whom, inside, today, stay)
      if ('done' in now) return now
      return done(now.rights, whom === 'everybody' ? 'Only those you let in can come in now.' : whom === `person ${who.name}` ? 'You are out, and nobody new can come in until the session is opened again.' : whom.startsWith('person ') ? 'They are out, and nobody new can come in until you open the session again.'
        : stay ? 'Nobody new comes in by this link. Those who came by it stay.' : 'This link lets nobody in any more, and whoever came in by it alone is out.')
    }
    const its = sent.with as unknown as LetIn, person = its.who.startsWith('person ') ? its.who.slice('person '.length) : undefined
    // A name that is written wrong would be a right that nobody ever has.
    if (person !== undefined && !one.visitors.has(person) && !inside.some(one => one.person === person) && !rights.some(right => right.who === its.who || right.came?.includes(person)))
      return no('name', `Nobody called ${person} has come to this session.`, 'Give them a link, or let them in once they have come.')
    const called = person === undefined ? undefined : calledIn(one, person)
    const now = letIn(rights, who.name, its, { now: today, inside, secret: newName, ...(called === undefined ? {} : { called }), most: { rights: limits.rights, beginsWithin: limits.beginsWithin } })
    if ('done' in now) return now
    const shows = await showsAnew(one, person), wasInCharge = person !== undefined && hasNow(rights, person, today).word === 'in charge', later = its.from !== undefined && Date.parse(its.from) > today.time ? ', from the time that was set' : ''
    const told = its.may === 'in charge' ? 'They are in charge now too.' : wasInCharge && hasNow(now.rights, person, today).word !== 'in charge' ? `${person === who.name ? 'You are' : 'They are'} no longer in charge.`
      : person !== undefined ? 'They are let in.' : its.who === 'everybody' ? `Everybody with the address can come in${later}.` : `${its.who === 'link' ? 'The link is made. ' : ''}Whoever has this link can come in${later}.`
    return done(now.rights, `${told}${shows.length === 0 ? '' : ` They can read all of ${shows.map(inQuotes).join(', ')} too, also what their role does not see. It was not kept for ${person === undefined ? 'everybody' : 'them'}.`}`,
      { ...(its.who === 'link' && sent.tried !== true ? { link: now.right.who.slice('link '.length) } : {}), ...(shows.length > 0 ? { shows } : {}) })
  })

  /** One line for the whole server: a message to a session, a session whose time runs on, and one that works for long and lets others go on, wait in it. One goes on at a
   *  time, and whatever else the server has to do comes between any two. Whoever's last turn was long lets the quick ones go first: it counts as if it had come
   *  a hundred times as much later. So it waits where there is more to do than time, and never without end. Those of one session keep their order. */
  const inLine: { readonly one: Known; readonly came: number; readonly goesOn: () => void }[] = []
  const place = ({ one, came }: (typeof inLine)[number]): number => came + 100 * Math.max(one.took, one.long.took * 0.5 ** ((now() - one.long.at) / FORGETS))
  /** A turn is very long from so many real seconds on. After it no other session that had such a one goes on for a twentieth of what it took: what else the server does, such as
   *  writing a session, is often a chain of short steps, and with a long turn between any two of them it would take as many times as long. And for every FORGETS
   *  seconds since, half of it is forgotten. */
  const VERY_LONG = 0.25, FORGETS = 10
  type Turn = { readonly one: Known; readonly began: number; ended?: number }
  let isMoving = false, isFree = false, last: Turn | undefined
  const moves = (): (() => void) => given.after(0, () => {
    if (last !== undefined) {
      const { one, began, ended: at = now() } = last, took = at - began
      one.took = took, last = undefined
      if (took > VERY_LONG) one.long = { took, at }, isFree = true, given.after(took / 20, () => { isFree = false; if (!isMoving) isMoving = true, moves() })
    }
    const next = inLine.reduce<(typeof inLine)[number] | undefined>((first, other) => (first === undefined || place(other) < place(first) ? other : first), undefined)
    isMoving = next !== undefined && !(isFree && next.one.long.took > 0)
    if (next === undefined || !isMoving) return
    inLine.splice(inLine.indexOf(next), 1)
    const its: Turn = { one: next.one, began: now() }
    last = its
    next.goesOn()
    // Its turn is what it does until it waits for something: whatever else the program does before the next turn, such as answering others, is not charged to it.
    queueMicrotask(() => process.nextTick(() => { its.ended = now() }))
    moves()
  })
  const waitsInLine = (one: Known, goesOn: () => void): void => { inLine.push({ one, came: now(), goesOn }); if (!isMoving) isMoving = true, moves() }
  const itsTurn = (one: Known): Promise<void> => new Promise(goesOn => waitsInLine(one, goesOn))
  /** Real time as one session is given it. */
  const realTimeFor = (one: Known): RealTime => ({
    now, 'an engine has': limits.engineHas, 'an engine has to begin': limits.engineHasToBegin,
    after: (seconds, does) => {
      if (seconds > 0) return given.after(seconds, does)
      let isCalled = true
      waitsInLine(one, () => { if (isCalled) does() })
      return () => { isCalled = false }
    },
  })
  /** What sessions kept by themselves goes, the oldest first, where all of it is more than this server holds. */
  const letGo = async (): Promise<void> => {
    for (const name of definitions.above(limits.keptBytes)) {
      await definitions.takeAway(name)
      const of = keptTime(name)?.session
      if (of !== undefined) void known.get(of)?.held?.then(other => other.wasLetGo(name), () => undefined)
    }
  }
  /** Where nothing passed in a session that runs since it was last written, it is not written again: its time and its last line say so. */
  const writingFor = (one: Known): Definitions => ({
    ...definitions,
    write: async definition => {
      // What it keeps of itself, and of what is taken out, is written by this way too.
      if (definition.name !== `session/${one.name}`) {
        const name = await definitions.write(definition)
        // What is taken out is kept also while the time stands, and no session keeps itself.
        if (isOfItself(definition.name)) await letGo()
        return name
      }
      const at = `${definition.session?.time} ${definition.written?.at(-1)?.n}`
      if (one.isWriting && one.last?.at === at) return one.last.name
      const name = await definitions.write(definition)
      one.last = { at, name }
      return name
    },
  })
  const inMB = (bytes: number): string => `${Math.ceil(bytes / 1e6)} MB`
  /** Which limit stands in the way, by how much, and what makes room. */
  const full = (why: string): Refused => no('limit', `What runs on this server now leaves no room for this scenario: ${why}.`,
    `${limits.givesWay === Infinity ? 'Leave a session that you do not need' : `Close a session that you do not need: one that nobody looks at makes room after ${howLong(limits.givesWay)}`}. Or try again in a while, or start a smaller scenario. Whoever runs this server can change the limit.`)
  const fullOf = (needs: number, taken: number): Refused => full(`it needs up to ${inMB(needs)} of memory, and of ${inMB(limits.memory)} that sessions may have ${inMB(taken)} are in use or kept for what runs`)
  /** The memory in use, and what the programs will take that are about to start. One that starts while it is read counts twice, and never not at all. */
  const inUse = async (of: Known): Promise<number> => { const soon = [...known.values()].reduce((sum, one) => sum + one.starting * limits.programStartingBytes + (one === of ? 0 : one.counts), 0); return await given.memory() + soon }
  /** The runtime lets go of what is held no more once it is quiet, which a server in use may never be, and the memory in use counts it until then.
   *  So the server collects itself: at a tick after a session ended or was let go of to rest, once for all of them; before each start and waking,
   *  which itself leaves much behind; and before it says that there is no room. Every session stands still for as long as it takes, so not again
   *  within `collectsAgain` seconds: after an end it is then done at a later tick. Whether it did. */
  let isToCollect = false, collectedAt = -Infinity
  const collect = (isLetGo = false): boolean => {
    if (!isLetGo && now() - collectedAt < limits.collectsAgain) return false
    given.collects(held().length === 0)
    collectedAt = now(), isToCollect = false
    return true
  }
  const isRoomFor = async (one: Known, many: number): Promise<boolean> => {
    const isRoom = async (): Promise<boolean> => await inUse(one) + many * limits.programStartingBytes < limits.memory
    return await isRoom() || collect() && isRoom()
  }
  const takes = whatStartsTake({ measured: limits.measured, careful: carefulFigure(inside, given.code, limits.startCounts), memory: async () => given.memory(), now })
  /** One asks for room after the other: what the first was given the second finds taken. */
  let lastAsked: Promise<unknown> = Promise.resolve()
  const roomIn = (one: Known) => (many: number): Promise<Refused | (() => void)> => {
    const asked = lastAsked.then(async () => {
      if (!await isRoomFor(one, many)) return fullOf(many * limits.programStartingBytes, await inUse(one))
      one.starting = many
      return () => { one.starting = 0 }
    })
    lastAsked = asked.catch(() => undefined)
    return asked
  }
  /** Once a program is there, or is not to be, no room is kept for it. */
  const programsFor = (one: Known, start: NonNullable<Given['programs']>): NonNullable<Given['programs']> => async (...which) => {
    try { return await start(...which) } finally { one.starting = Math.max(0, one.starting - 1) }
  }
  const held = (): Known[] => [...known.values()].filter(one => one.held !== undefined)
  /** What those count with that begin beside it. */
  const countedBeside = (one: Known): number => [...known.values()].reduce((sum, other) => sum + (other === one ? 0 : other.counts), 0)
  /** The scenario it counts as: the one that was measured where it is that, or is of it, as what a session kept and one of a person's own are. */
  const countsAs = async (name: string): Promise<string> => {
    for (let at: string | undefined = name; at !== undefined; at = (await ifReadable(definitions.read(at)))?.of) if (Object.hasOwn(limits.measured, measuredAs(at))) return at
    return name
  }
  /** Whether exactly these were measured beside each other. */
  const isMeasuredTogether = (scenarios: readonly string[]): boolean => { const its = scenarios.map(measuredAs).toSorted().join(' | '); return limits.together.some(company => company.toSorted().join(' | ') === its) }
  /** What the server may come to have in use when those that run and the one that is to begin are at their highest. Of one that nobody measured
   *  and that never ran alone nobody knows it: what is in use now tells of that. */
  const atTheirHighest = (running: readonly string[], will: number): number => running.reduce((sum, name) => sum + takes.highest(name), limits.empty + will)
  /** Beside others it starts only where there is room for what it will take, now and when they are all at their highest; alone, where there is any: else one that is large would never start.
   *  `onlyCounted`: there would be room if those that begin now had begun. What they take is in the memory in use by and by, and what they count
   *  with is counted beside it, so nobody can say before that there is none. */
  const tooMany = async (one: Known, scenario: string): Promise<{ readonly full: Refused; readonly onlyCounted: boolean; readonly fits: (without: readonly Known[]) => boolean } | undefined> => {
    // One that still waits for its turn to begin has no place yet: else two that come at once would each be refused for the other.
    const besides = held().filter(other => other !== one && other.hasTurn === true), others = besides.length
    const fits = (without: readonly Known[], will: number): boolean => { const left = besides.filter(other => !without.includes(other)); return left.length < limits.running && (left.length === 0 || atTheirHighest(left.map(other => other.runs ?? ''), will) < limits.memory) }
    if (others >= limits.running) return { full: full(`${others} run, and ${limits.running} is the most at once`), onlyCounted: false, fits: without => fits(without, 0) }
    // One that wakes takes what the scenario takes that it was started from.
    const of = one.rested?.of ?? scenario, name = await countsAs(definitions.find(of) ?? of), isRead = collect(), counted = countedBeside(one), stands = await inUse(one), reads = one.rested === undefined ? 0 : READING * await definitions.bytesOf(`session/${one.name}`),
      will = Math.max(reads, await takes.of(name, besides.some(other => other.runs === name)))
    const running = besides.map(other => other.runs ?? ''), isMeasured = others > 0 && isMeasuredTogether([...running, name])
    // No waiting for those that begin helps where all that run and it are too much.
    if (others > 0 && !isMeasured && atTheirHighest(running, will) >= limits.memory) return { full: fullOf(will, atTheirHighest(running, 0)), onlyCounted: false, fits: without => fits(without, will) }
    const takesAll = stands + (others === 0 || isMeasured ? 0 : will)
    if (takesAll >= limits.memory) return { full: others === 0 ? full(`${inMB(stands)} of memory are in use, and from ${inMB(limits.memory)} on none starts`) : fullOf(will, stands), onlyCounted: counted > 0 && takesAll - counted < limits.memory, fits: without => fits(without, will) }
    one.runs = name, one.willTake = will
    if (isRead && (others === 0 || besides.some(other => other.runs === name))) takes.watch(one.name, name, stands, besides.map(other => other.name))
    return undefined
  }
  /** One begins after the other: only then does the memory say whether there is room for the next. */
  let lastBegan: Promise<unknown> = Promise.resolve()
  /** Whether nobody has looked at it or requested anything in it for so long that it gives way. One that still waits for its turn to begin does
   *  not: whoever begins now would wait for it, and it for them. */
  const isLeft = (one: Known): boolean => one.held !== undefined && one.isThere === true && one.busy === 0 && one.open.size === 0 && now() - one.came >= limits.givesWay
  /** In how many real seconds the first of those gives way that nobody looks at now, such as one whose page was just closed; undefined, where
   *  there is none, or all of them together would not make the room. */
  const givesWayIn = (but: Known, fits: (without: readonly Known[]) => boolean): number | undefined => {
    const soon = held().filter(one => one !== but && one.isThere === true && one.busy === 0 && one.open.size === 0)
    return soon.length > 0 && fits(soon) ? Math.max(0, Math.min(...soon.map(one => one.came + limits.givesWay - now()))) : undefined
  }
  /** Where one that starts or wakes, `but`, finds no room, those rest that nobody looks at: nothing of them is lost, and they need not first run
   *  for as long as their scenarios say. For one that is started those that cannot go on rest too, also where a page looks at them; for one that
   *  wakes they do not: else two of them that are looked at would wake in turn, each in the place of the other. Whether any did. */
  const giveWay = async (but: Known, isNew: boolean): Promise<boolean> => {
    let did = false
    for (const one of [...known.values()]) {
      // Asked at its turn: somebody may have come to it while the one before it was written.
      if (one === but || !(isLeft(one) || isNew && one.stuck?.is === 'running')) continue
      try {
        const session = await one.held
        if (session === undefined) continue
        await session.rest()
        await settle(one, session)
        did ||= one.held === undefined
      } catch (failure) { tell(`the session ${one.name} was to give way, and could not be written to rest: ${String(failure)}`) }
    }
    // What they held is in the memory in use until it is collected, and that is read next.
    if (did) collect(true)
    return did
  }
  /** Those that wait until one that is counted has begun, or could not. */
  const waiting = new Set<() => void>()
  const untilOneHasBegun = (seconds: number): Promise<void> => new Promise(goOn => {
    const goes = (): void => { waiting.delete(goes), notLonger(); goOn() }, notLonger = given.after(seconds, goes)
    waiting.add(goes)
  })
  /** `until`: up to when it waits for others that begin. `hasWaited`: for one that gives way; once is enough, for by then it has, or somebody came back to it. */
  const begin = (one: Known, who: Proven, scenario: string, isNew = false, until = now() + limits.waitsForRoom, hasWaited = false): ReturnType<typeof startSession> => {
    one.isThere = one.hasTurn = false
    // The next begins once all its engines have started and its memory is in use: what they request then holds up the start of no other. Where that takes long, what it
    // is to take is counted, and the next does not wait for it.
    let goesOn = (): void => undefined, notLong = (): void => undefined
    const next = new Promise<void>(tell => { goesOn = tell }), isThere = (): void => { const didCount = one.counts > 0; notLong(), one.counts = 0; goesOn(); if (didCount) for (const goes of [...waiting]) goes() }, began = lastBegan.then(async (): ReturnType<typeof startSession> => {
      const full = await tooMany(one, scenario), left = until - now()
      // It waits beside the line, not in it: whoever comes after it and finds room begins meanwhile.
      if (full?.onlyCounted === true && left > 0) {
        // One may have begun while the memory was read: then it asks again at once.
        const begun = countedBeside(one) > 0 ? untilOneHasBegun(left) : undefined
        goesOn()
        await begun
        return begin(one, who, scenario, isNew, until, hasWaited)
      }
      const not = full !== undefined && await giveWay(one, isNew) ? await tooMany(one, scenario) : full
      // Whoever closed a page to start another scenario is not refused for the one just left: it is waited for, beside the line too.
      const waits = not === undefined || hasWaited ? undefined : givesWayIn(one, not.fits), still = until - now()
      if (waits !== undefined && waits < still) {
        goesOn()
        await untilOneHasBegun(waits + 0.05)
        return begin(one, who, scenario, isNew, until, true)
      }
      if (not !== undefined) return { answer: full?.onlyCounted === true ? { ...not.full, why: `${not.full.why} It waited ${limits.waitsForRoom} seconds for another that starts.` } : not.full }
      one.hasTurn = true
      notLong = given.after(limits.beginsAlone, () => { one.counts = one.willTake; goesOn() })
      return beginNow(one, who, scenario, isThere).finally(() => { isThere(), takes.hasBegun(one.name) })
    })
    lastBegan = Promise.race([began.catch(() => undefined), next])
    return began
  }
  const beginNow = async (one: Known, who: Proven, scenario: string, hasBegun: () => void): ReturnType<typeof startSession> => {
    const { name } = one, logs = given.logs(name)
    one.last = undefined
    const started = await startSession({
      definitions: writingFor(one), may: (agent, of) => hasIn(one, personOf(one, agent), of), code: forOneSession(given.code), files: given.files, ...(given.stamps && { stamps: given.stamps }), ...(given.programs && { programs: programsFor(one, given.programs.start), 'room for programs': roomIn(one), 'program files': given.programs.read, tells: (words: string) => tell(oneLine(words)) }), logs, name, by: toPackage(who), scenario, limits: sessionLimits, 'engines request': limits.enginesRequest, 'lines have': limits.linesBytes, ...(limits.heldFor === Infinity ? {} : { 'held for': limits.heldFor }), 'a refusal keeps': limits.refusedSigns, 'real time': realTimeFor(one), 'has begun': hasBegun,
    })
    if (started.session === undefined) logs.drop()
    one.stuck = started.session?.goesOn === false ? started.session : undefined
    one.writtenAt = one.keptAt = one.passedTo = one.came = now(), one.isThere = one.hasTurn = started.session !== undefined
    return started
  }

  const forget = async (one: Known): Promise<void> => { known.delete(one.name), isToCollect = true; await definitions.takeAway(`session/${one.name}`); await given.rights.drop(nameOfSession(one)) }
  /** After anything was done in a session: one that ended is gone with all it kept for itself, one that rests is let go of once it is on disk. */
  const settle = async (one: Known, session: Session): Promise<void> => {
    if (known.get(one.name) !== one) return
    if (session.is === 'ended') return forget(one)
    if (session.is !== 'resting') return
    const rested = await Promise.resolve(definitions.read(`session/${one.name}`)).catch((failure: unknown): undefined => {
      if (!(failure instanceof CannotRead)) throw failure
      // It is on the disk, and is not read back: it is known no more, and whoever names it is told why.
      if (one.busy === 0 && session.is === 'resting') known.delete(one.name), unread.set(one.name, failure.why), isToCollect = true, one.open.clear()
    })
    if (rested !== undefined && one.busy === 0 && session.is === 'resting') one.rested = restedAs(rested), one.held = one.stuck = undefined, isToCollect = true, one.open.clear()
  }

  const start = async (who: Proven, scenario: string): Promise<Answer> => {
    const found = definitions.find(scenario), definition = found === undefined ? undefined : await oneFor(definitions, keeperOf(who), found)
    if (definition === undefined) return noDefinition(scenario)
    const not = await whyNot(found!)
    if (not !== undefined) return no('server', not, 'Start another: a look at the definitions lists the scenarios this server can run.')
    const isForSome = (await keptForSome(definitions, [found!])).length > 0
    const noRoom = isFull() ?? await isDiskFull()
    if (noRoom !== undefined) return noRoom
    const name = newName(), one = know(name), person = keeperOf(who)
    one.starter = written(who)
    comes(one, who)
    // Only a scenario with nothing in it that is kept for some makes a session that everybody comes into. Written first: at no moment is it open.
    if (isForSome) try { await given.rights.write(`session/${name}`, onlyFor(person, inText(given.today()))) } catch (failure) {
      known.delete(name)
      tell(`the rights of a new session could not be written: ${String(failure)}`)
      return no('server', 'Who comes into the session could not be written, and so it is not started.', 'Try again in a while.')
    }
    const gone = async (): Promise<void> => { known.delete(name); await given.rights.drop(`session/${name}`) }, started = begin(one, who, found!, true)
    // No time passes in it until it is there, and nobody knows its name before.
    one.passing = true
    one.held = started.then(({ session }) => session!)
    const { answer, session } = await started.catch(async failure => { await gone(); throw failure })
    if (session === undefined) await gone(); else one.scenario = nameOnly(session.listed(one.starter)?.scenario)
    one.passing = false
    return answer
  }

  /** The session in memory. One that rests goes on from what was written: the same name, and whoever started it (78). */
  const heldOf = (one: Known, who: Proven): Promise<Session> => one.held ??= (async () => {
    const at = given.today(), { answer, session } = await begin(one, who, `session/${one.name}`)
    if (session === undefined) { one.held = undefined; throw new CannotGoOn(answer) }
    // A right that ended while it rested is seen to by the session. One that ends while it starts is seen to next.
    one.nextRight = nextChange(rightsOf(one), at)
    return session
  })().catch(failure => { one.held = undefined; throw failure })

  const comes = (one: Known, who: Proven): void => { if (who.sort === 'ai') one.persons.set(written(who), who.for); else { one.visitors.set(who.name, who.called ?? one.visitors.get(who.name)); if (who.called !== undefined) callsAnew(one, who.name, who.called) } }
  /** What a person is called stands in their right too, for when the session has rested. Where they say another name, or none any more, it goes from there as well. */
  const callsAnew = (one: Known, person: string, called: string): void => {
    const isOld = (right: Right): boolean => right.who === `person ${person}` && right.called !== undefined && right.called !== called
    if (!rightsOf(one).some(isOld)) return
    void inTurn(one, async () => {
      const rights = rightsOf(one)
      if (known.get(one.name) !== one || !rights.some(isOld)) return
      await given.rights.write(nameOfSession(one), rights.map(right => { if (!isOld(right)) return right; const { called: _old, ...rest } = right; return { ...rest, ...(called === '' ? {} : { called }) } }))
    }).catch((failure: unknown) => tell(`what somebody is called in the session ${one.name} could not be written: ${String(failure)}`))
  }
  /** Whoever takes a role by a right that only so many of everybody have, is one of them from then on. If the role is not taken, they are not. All of it in one turn: no
   *  other change of the rights comes between, and of two who come at once the second finds the place taken. */
  const countsWhile = (one: Known, session: Session, person: string, role: string, takes: () => Promise<Answer>): Promise<Answer> => inTurn(one, async () => {
    const rights = rightsOf(one), needs = session.roles()?.get(role)?.needs, now = needs === undefined ? { rights } : comesIn(rights, { person, role, needs }, nowIn(one))
    if ('done' in now) return now
    if (now.rights === rights) return takes()
    await given.rights.write(nameOfSession(one), now.rights)
    let isTaken = false
    try {
      const answer = await takes()
      isTaken = answer.done
      return answer
    } finally { if (!isTaken && known.get(one.name) === one) await given.rights.write(nameOfSession(one), rights) }
  })

  /** What is brought into a session is shown to all who come into it, now or later. So what is kept for some is not shown to everybody by one press of somebody who may
   *  not know it; and an AI shows what its person kept to nobody else. What is in the session, what the session kept of itself, and what was kept from it goes through:
   *  that was in it. What is not for whoever brings it, the session refuses. */
  const isNotToBeShown = async (one: Known, session: Session, who: Proven, sent: RequestMessage, names: readonly string[]): Promise<Refused | undefined> => {
    const person = keeperOf(who), rights = rightsOf(one), isAi = who.sort === 'ai', open = isOpen(rights, nowIn(one)), others = othersIn(rights, person, nowIn(one))
    if (isAi ? others.length === 0 : !open) return undefined
    const all = (await keptForSome(definitions, names)).filter(each => isFor(each, person) && (!isAi || others === 'anybody' || others.some(name => !isFor(each, name))))
    if (all.length === 0) return undefined
    const seen = new Set((await keptForSome(definitions, [...session.definitionsIn(), ...names.filter(name => name.startsWith(`session/${one.name}/`))])).map(({ name }) => name))
    const not = all.find(({ name }) => !seen.has(name) && !session.keptHere(name))
    if (not === undefined) return undefined
    const name = inQuotes(not.name), isWhole = sent.component === '/' && sent.action === 'set' && names.length === 1
    if (isAi) return no('role', `${name} is not kept for everybody who comes into this session.`, open ? 'Tell the person you come for: they can use it in a session that only they come into.' : 'Tell the person you come for: they can do it themselves, and the others then see it.')
    const first = hasIn(one, person).word === 'in charge' ? 'let in here only those you choose, under "Who is in", and then do it again.' : undefined
    return no('role', `${name} is not kept for everybody, and everybody with the address comes into this session.`,
      isWhole ? `Start a copy of it: only you come into that session.${first === undefined ? '' : ` Or first ${first}`}` : first === undefined ? 'Take it into a session of your own, into which only those come whom you choose.' : `First ${first}`)
  }
  /** In one turn with the rights: nobody opens the session meanwhile. */
  const bringsIn = (one: Known, session: Session, who: Proven, sent: RequestMessage, names: readonly string[], sets: () => Promise<Answer>): Promise<Answer> => inTurn(one, async () => {
    const not = await isNotToBeShown(one, session, who, sent, names)
    if (not !== undefined) return not
    const answer = await sets()
    one.scenario = nameOnly(session.listed(one.starter)?.scenario ?? one.scenario)
    return answer
  })

  /** The session of that name, where this agent may come into it, or why not: whoever is not let in wakes nothing and keeps nothing awake. */
  const atItsDoor = (name: string, who: Proven): Known | Refused => {
    const one = known.get(name)
    if (one === undefined) return unread.has(name) ? cannotRead(`session ${name}`, unread.get(name)!) : no('name', `There is no session ${name}.`, 'Look with no "session" to find your sessions.')
    if (isInBin(one)) return theirOwn.whereItLies(one, who)
    return mayComeIn(hasIn(one, keeperOf(who))) ? one : notLetIn(one, who)
  }
  /** Who comes into a session, looked at or changed: no session wakes for that. */
  const toItsRights = async (who: Proven, sent: LookMessage | NameMessage<RightsAction>): Promise<Answer> => {
    const name = sent.name!.slice('session/'.length), at = atItsDoor(name, who), one = known.get(name)
    // Whoever has a link stands before the door still.
    if (sent.do === 'request' && sent.action === 'go in' && one !== undefined && !isInBin(one)) return changesRights(one, who, sent)
    if ('done' in at) return at
    comes(at, who)
    return sent.do === 'look' ? lookAtRights(at, who) : changesRights(at, who, sent)
  }
  const toSession = async (who: Proven, sent: (LookMessage | RequestMessage) & { readonly session: string }, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer> => {
    const one = atItsDoor(sent.session, who)
    if ('done' in one) return one
    comes(one, who)
    const noRoom = sent.do === 'request' && sent.action === 'keep' && !sent.tried ? await isDiskFull() : undefined
    if (noRoom !== undefined) return noRoom
    one.busy += 1, one.came = now()
    // Only what this message added is taken back: others that are held open over the same socket stay so.
    let stays = false, isAdded = false
    try {
      if (sent.open !== undefined && until !== undefined && !until.aborted && !one.open.has(until)) {
        one.open.add(until), isAdded = true
        until.addEventListener('abort', () => { one.open.delete(until), one.came = now() }, { once: true })
      }
      const session = await heldOf(one, who)
      await itsTurn(one)
      // It may have been laid in the bin, or the agent let out, while it came to go on: then it is not woken again.
      const notNow = (): Refused | undefined => { const at = atItsDoor(one.name, who); return 'done' in at ? at : undefined }
      const sends = async (): Promise<Answer> => notNow() ?? session.send(toPackage(who), sent, told, until)
      if (isBack(sent) && notNow() === undefined) await keepWhereItIs(one, session, who, sent.from)
      const names = broughtBy(sent), answer = await (sent.do === 'request' && names.length > 0 ? bringsIn(one, session, who, sent, names, sends) : sent.do === 'request' && sent.action === 'take' && !sent.tried ? countsWhile(one, session, keeperOf(who), sent.component, sends) : sends())
      // From then on the later times stay for `keptApart` real seconds: at any speed a person has those to go forward again (76).
      if (answer.done && isBack(sent)) one.keptAt = now()
      stays = answer.done
      return answer
    } catch (failure) {
      if (failure instanceof CannotGoOn) return failure.answer
      throw failure
    } finally {
      one.busy -= 1, one.came = now()
      // What was refused does not stay open, and keeps nothing awake.
      if (!stays && isAdded) one.open.delete(until!)
      const session = await one.held?.catch(() => undefined)
      if (session !== undefined) await settle(one, session)
    }
  }

  /** How a session is told an agent that has something to do with it: that started it, was let in to it or has a role in it. It is not woken. */
  const listedFor = async (one: Known, who: Proven): Promise<(Listed & { readonly may?: string }) | undefined> => {
    const has = hasIn(one, keeperOf(who)), may = has.word === undefined ? {} : { may: has.word }
    if (isInBin(one) || !mayComeIn(has)) return undefined
    const session = await one.held?.catch(() => undefined), { rested } = one, listed = session !== undefined ? session.listed(toPackage(who)) : rested && listedFrom(rested, toPackage(who))
    if (listed !== undefined) return { ...listed, ...may }
    // One is shown to whoever was let in to it too, before they have a role.
    const isNamed = who.sort === 'person' && rightsOf(one).some(right => right.who === `person ${keeperOf(who)}` || right.came?.includes(keeperOf(who)))
    const scenario = isNamed ? rested?.of ?? session?.listed(one.starter)?.scenario : undefined
    return scenario === undefined ? undefined : { name: one.name, scenario, is: session?.is === 'running' ? 'running' : 'resting', roles: [], ...may }
  }
  const theirOwn = ownThings({
    definitions, rights: given.rights, limits, today: given.today, tell, known, listedFor, hasIn, insideNow, calledIn, inTurn, settle, forget, isFull, starterOf: one => personOf(one, one.starter),
    numbers: async () => {
      const all = [...known.values()], there = all.filter(one => !isInBin(one)), free = await given.free(), runs = there.filter(one => one.held !== undefined).length
      return { running: runs, resting: there.length - runs, 'in the bin': all.length - there.length, 'cannot be read': unread.size, 'memory in use': Math.round(await given.memory()), ...(free === Infinity ? {} : { 'disk free': free }) }
    },
    agentsNow: async one => [...await rolesNow(one) ?? []].flatMap(([, { 'taken by': agents }]) => agents).filter(agent => readAgent(agent)?.is !== 'engine'),
  })
  /** A look with no session: the sessions the agent started or has a role in, and what it kept (87). It wakes none of them. */
  const own = async (who: Proven): Promise<Answer> => {
    const keeps = `agent/${keeperOf(who)}`, sessions: Listed[] = []
    for (const one of known.values()) { const listed = await listedFor(one, who); if (listed !== undefined) sessions.push(listed) }
    const kept = (await seenBy(definitions, keeperOf(who), keeps)).map((definition): Named<Data> => ({ name: definition.name, means: definition.means }))
    return { done: true, seen: [...sessions, ...kept], 'keeps under': keeps }
  }

  /** What a session is made of is seen by all who may come into it, also what somebody kept for fewer: without it they would not see it drawn. Whoever let
   *  them in was told so. Undefined: they may not come in, or it is not in there. */
  const lookThrough = async (session: string, who: Proven, name: string): Promise<Answer | undefined> => {
    const one = known.get(session), full = definitions.find(name) ?? name
    if (one === undefined || isInBin(one) || !mayComeIn(hasIn(one, keeperOf(who)))) return undefined
    const runs = await one.held?.catch(() => undefined), found = runs && (await keptForSome(definitions, runs.definitionsIn())).find(each => each.name === full)
    return found === undefined ? undefined : { done: true, seen: await toldKept(definitions, found) }
  }

  /** Who set which is told to whoever runs the server, for no answer says it later. */
  const setsLimits = async (who: Proven, { with: said, tried }: LimitsMessage): Promise<Answer> => {
    if (who.administers !== 'always') return no('role', who.administers === undefined ? 'The limits are set by whoever looks after this server.' : 'You look after this server for a time, and set no limits.', 'Tell whoever runs it.')
    const its = await given.limits.set(said, tried)
    if ('wrong' in its) return no('limit', its.wrong, 'Say another number. A look with "all": "limits" tells what each is for.')
    if (tried !== true) tell(`${written(who)}, who looks after this server, set ${Object.entries(said).map(([name, is]) => `${name} to ${is}`).join(', ')}`)
    return { done: true, told: tried === true ? 'It can be set. Nothing was changed.' : its.holds.length > 1 ? 'It is written down. From when on each holds, the list of limits says.' : HOLDS[its.holds[0]!] }
  }

  const answerTo: Sessions['send'] = async (who, message, told, until) => {
    if (stopping) return no('server', 'This server is stopping, and every session rests.', 'Send it again when the server is there again.')
    const { data: sent, faults } = checkMessage(message)
    if (sent === undefined) return no('message', `The message is not understood: ${inOneText(faults!)}.`, 'Send one of the four messages, as the guide writes them.')
    if (sent.do === 'look' && sent.open && told === undefined) return no('message', 'A look that stays open is sent over a socket, and this came as one message.', 'Open a socket at the same path, or leave "open" out and send "since".')
    // Nobody would hear that whoever sent it is gone.
    if (sent.do === 'request' && 'open' in sent && sent.open === true && told === undefined && limits.heldFor === Infinity) return no('message', 'A request that stays open until it is ended is sent over a socket, and this came as one message.', 'Say with "open" for how many seconds it is held, or open a socket at the same path.')
    const signs = 'word' in sent ? sent.word?.length ?? 0 : 0
    if (signs > limits.wordSigns) return no('limit', `The words to look for have ${signs} signs, and they have at most ${limits.wordSigns} together.`, 'Look for fewer words.')
    if (sent.do === 'look at definitions') {
      const answer = await lookAtDefinitions(definitions, keeperOf(who), sent, limits.listed, whyNot)
      return answer.done || sent.session === undefined ? answer : await lookThrough(sent.session, who, sent.name!) ?? answer
    }
    if (sent.do === 'start') return start(who, sent.scenario)
    if (sent.do === 'request' && 'name' in sent && sent.action === 'set') return setsLimits(who, sent)
    if (sent.do === 'request' && 'name' in sent) return isRightsAction(sent.action) ? toItsRights(who, { ...sent, action: sent.action }) : theirOwn.request(who, { ...sent, action: sent.action })
    if (sent.do === 'look' && sent.name !== undefined) return toItsRights(who, sent)
    if (sent.do === 'look' && sent.all !== undefined) return sent.all === 'limits' ? { done: true, seen: given.limits.told() } : theirOwn.look(who, sent.all, sent.after)
    return sent.session === undefined ? own(who) : toSession(who, { ...sent, session: sent.session }, told, until)
  }

  /** Whoever names what this release cannot read is told that, and it is no fault of the server. */
  const send: Sessions['send'] = async (...sent) => {
    try { return await answerTo(...sent) } catch (failure) { if (failure instanceof CannotRead) return cannotRead(`definition ${failure.definition}`, failure.why); throw failure }
  }

  /** The session that is to be written now: the one that was not for longest, if that is long enough. */
  const toWrite = (all: readonly Known[]): Known | undefined => {
    const [first] = [...all].sort((a, b) => a.writtenAt - b.writtenAt)
    return first !== undefined && !stopping && now() - first.writtenAt >= limits.writtenEvery ? first : undefined
  }
  /** What ran since is at most what is lost when the server ends hard. A disk that takes nothing holds up no session: it is told, and tried again in its turn. */
  const write = async (one: Known, session: Session): Promise<void> => {
    one.writtenAt = now(), one.isWriting = true
    try { await session.write() }
    catch (failure) { tell(`the session ${one.name} runs, and could not be written: ${String(failure)}`) }
    finally { one.isWriting = false }
  }
  /** One keeps itself, to be set back to, and is written with it where that would be due before it can keep itself again. */
  const keep = async (one: Known, session: Session, writes: boolean, held = limits.keptHeld): Promise<void> => {
    one.keptAt = now()
    if (writes) one.writtenAt = now(), one.isWriting = true
    try {
      for (const { engine, why } of await session.keepItself(held, writes)) tell(`the session ${one.name} did not keep itself this time: ${engine} cannot give what it carries: ${why}`)
    } catch (failure) { tell(`the session ${one.name} runs, and could not keep itself: ${String(failure)}`) }
    finally { one.isWriting = false }
  }
  /** Before it is set back it keeps itself, so that it goes forward again to where it was; one more than it holds, so that none it may be set
   *  to is let go. Not where it has left times already: it goes forward to these. And only for a role that may set it back. */
  const keepWhereItIs = async (one: Known, session: Session, who: Proven, from: string | undefined): Promise<void> => {
    const seen = from === undefined ? undefined : await session.send(toPackage(who), { do: 'look', session: one.name, from, component: '/' }), its = seen?.done ? seen.seen as Seen : undefined
    if (its?.session === undefined || its['may be changed']?.includes('set') !== true || its.session['goes forward to'] !== undefined) return
    if ((its.session['goes back to']?.at(-1) ?? -1) < Math.floor(its.session.time ?? 0)) await keep(one, session, false, limits.keptHeld + 1)
  }
  /** Real time passes in one session. Engines slower than the time make it run slower, and hold up no other session. */
  const passIn = async (one: Known, isWritten: boolean, turn: { isTaken: boolean }): Promise<void> => {
    const session = await one.held!
    // What the engines of all sessions compute is so much work that whatever else the server has to do comes between two of them.
    if (session.is === 'running') await itsTurn(one)
    const to = now(), alone = one.busy === 0 && one.open.size === 0 && to - one.came > limits.runsOnAlone
    if (session.is !== 'running') { one.passedTo = to; return settle(one, session) }
    if (alone) { await session.rest(); return settle(one, session) }
    const seconds = Math.min(to - one.passedTo, TURN)
    one.passedTo = to
    if (!(seconds > 0)) return
    await session.pass(seconds)
    // One of them keeps itself at a time, as one is written.
    if (!stopping && !turn.isTaken && now() - one.keptAt >= limits.keptApart && session.isToKeepItself(limits.keptEvery)) {
      turn.isTaken = true
      await keep(one, session, isWritten || now() - one.writtenAt >= limits.writtenEvery - limits.keptApart)
    } else if (isWritten && session.is === 'running') await write(one, session)
    await settle(one, session)
  }
  return {
    send,
    tick: async () => {
      if (isToCollect) collect()
      for (const one of known.values()) if (one.held !== undefined && one.isThere === true && one.nextRight <= given.today()) {
        one.nextRight = nextChange(rightsOf(one), given.today())
        void one.held.then(session => session.afterRights()).catch(failure => tell(`the rights of the session ${one.name} changed, and it could not be told: ${String(failure)}`))
      }
      const all = held().filter(one => !one.passing), due = toWrite(all), turn = { isTaken: false }
      // No session waits for it.
      void takes.read(held().map(one => one.name)).catch(failure => tell(`the memory in use could not be read: ${String(failure)}`))
      await Promise.all(all.map(async one => {
        one.passing = true
        try { await passIn(one, one === due, turn) }
        // One that would not wake just then: whoever looked is told why.
        catch (failure) { if (!(failure instanceof CannotGoOn)) tell(`the session ${one.name} failed while its time ran: ${String(failure)}`) }
        finally { one.passing = false }
      }))
    },
    sweep: async () => {
      // One that runs stays.
      const names = new Set(definitions.names('session', true).map(full => full.split('/')[1]!.split('#')[0]!).filter(name => known.get(name)?.held === undefined))
      const forTooLong = (since: number, seconds: number): boolean => given.today() - since > seconds * 1000
      for (const name of names) {
        const one = known.get(name)
        const seesTo = async (): Promise<void> => {
          // The time is read now: it may have been brought back since the sweep began.
          const written = await Promise.all(definitions.names(`session/${name}`, true).map(full => definitions.writtenAt(full).catch(() => given.today())))
          if (written.length === 0 || (one !== undefined && (one.held !== undefined || one.busy > 0 || known.get(name) !== one))) return
          const last = Math.max(...written), rested = theirOwn.restedSince({ name }, last), lies = given.rights.binOf(`session/${name}`)
          // Of one that this release cannot read, or whose rights it cannot, nobody is told that it lies in the bin: it stays as long as another does in both.
          const isUnread = one === undefined || given.rights.of(`session/${name}`) === 'unread'
          if (lies === undefined && !isUnread) {
            if (!forTooLong(rested, limits.restsFor)) return
            await given.rights.lay(`session/${name}`, { at: inText(given.today()) })
            // Somebody came to it while that was written: then it stays.
            if (one.held !== undefined || one.busy > 0) await given.rights.lay(`session/${name}`, undefined)
            return
          }
          // One that was written after it was laid there was used in a release that knows no bin: its days count from then.
          if (!(lies === undefined ? forTooLong(rested, limits.restsFor + limits.binsFor) : forTooLong(Math.max(Date.parse(lies.at), last), limits.binsFor))) return
          known.delete(name), unread.delete(name)
          await definitions.takeAway(`session/${name}`)
          await given.rights.drop(`session/${name}`)
        }
        // In one turn with whoever takes it away or brings it back. One that cannot be written holds up no other.
        try { await (one === undefined ? seesTo() : inTurn(one, seesTo)) } catch (failure) { tell(`the session ${name} could not be laid in the bin or cleared away: ${String(failure)}`) }
      }
      await definitions.clear(limits.binsFor)
    },
    stop: async () => {
      stopping = true
      await Promise.all([...known.values()].map(async one => {
        try { await (await one.held?.catch(() => undefined))?.rest() }
        catch (failure) { tell(`the session ${one.name} could not be written, and goes on from when it last rested: ${String(failure)}`) }
      }))
    },
  }
}
const HOLDS = { 'at once': 'It holds now.', 'for sessions that start or go on from then': 'It holds for every session that starts or goes on from now on.', 'once the server has started again': 'It is written down, and holds once the server has started again.' } as const
/** What was written of a session that rested does not start: its answer says why, and is passed on. */
class CannotGoOn extends Error { constructor(readonly answer: Answer) { super('a session that rested does not go on') } }
