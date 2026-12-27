// Whoever holds the sessions: many at once, each started with the package's `startSession`. It gives a session its name, hands it its
// messages, lets real seconds pass in it, lets go of it when it rests and brings it back when an agent comes, and clears it away.
// What a session does is the package's: its answers are passed on unchanged.

import { randomBytes } from 'node:crypto'
import {
  type Answer, type Data, type Definition, type EngineCode, type FileForm, type Given, type Later, type Limits, type Listed, type LookMessage, type Named, type RealTime,
  type Refused, type RequestMessage, type Session, type Use, checkMessage, listedFrom, readDefinitionName, startSession,
} from '@leitbild/scenario'
import { restNow } from './asked.ts'
import type { DefinitionsHeld } from './definitions.ts'
import type { Agent } from './let-in.ts'
import type { ServerLimits } from './limits.ts'
import { isFor, lookAtDefinitions, noDefinition, seenBy } from './look-at-definitions.ts'

export type SessionsGiven = {
  readonly definitions: DefinitionsHeld
  readonly code: Named<EngineCode>
  readonly files: (file: FileForm) => Later<Uint8Array>
  readonly sessionLimits: Limits
  readonly limits: ServerLimits
  /** Real time, in seconds. */
  readonly now: () => number
  /** Calls `does` after so many real seconds, unless what it gives is called before. */
  readonly after: RealTime['after']
  /** Told what whoever runs the server should read. */
  readonly tell: (words: string) => void
}
export type Sessions = {
  /** One of the four messages, from an agent that was let in. `told` is given each later answer of what stays open, until `until`. */
  send(who: Agent, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer>
  /** Real time has gone on: every session that runs is told how far. None waits for another, and one that is still busy with the last time is left out. */
  tick(): Promise<void>
  /** Clears away the sessions that rested for too long, and what was taken away and is named no more. */
  sweep(): Promise<void>
  /** Lets every session rest, before the server stops. */
  stop(): Promise<void>
}

/** A session this server knows, running or resting. */
type Known = {
  readonly name: string
  /** Who started it, as the forms write an agent. */
  readonly by: string
  /** Of one that rests: its definition as it was written, with nothing but who started it and who has which role. */
  rested?: Definition
  /** The session where it is held in memory; none where it rests on disk. */
  held?: Promise<Session> | undefined
  /** How many messages it has not answered yet, and how many looks and requests are open. */
  busy: number; open: number
  /** When an agent last came, and up to when real time has passed in it. */
  came: number; passedTo: number
  passing: boolean
}
/** The name an agent keeps under: its own, and for an AI that of the person it comes for (84). */
const keeperOf = (who: Agent): string => who.for ?? who.name
/** An agent as the forms write one, and as the package is told one (84). */
const written = (who: Agent): string => `${who.sort} ${who.name}`
const toPackage = (who: Agent): Given['by'] => (who.for === undefined ? written(who) : { agent: written(who), for: who.for })
const SIGNS = '0123456789abcdefghjkmnpqrstvwxyz'
/** A name that cannot be guessed: sixteen signs of five bits each. */
const newName = (): string => [...randomBytes(16)].map((byte, i) => (i > 0 && i % 4 === 0 ? '-' : '') + SIGNS[byte % 32]).join('')
/** The most real seconds that pass in a session at once: what an agent sends meanwhile waits no longer. A slow engine makes the time run slower (33). */
const TURN = 0.25

const no = (because: Refused['because'], why: string, instead: string): Refused => ({ done: false, why, instead, because })

/** Of what was written: who has taken which role, and nothing else. Thousands of sessions rest, and a look with no session wakes none. */
const rolesOf = <T extends Definition | Use>(use: T): Pick<T, 'role' | 'contains'> => {
  const contains = Object.entries(use.contains ?? {}).flatMap(([name, inner]) => {
    const roles = inner && rolesOf(inner)
    return roles?.role || roles?.contains ? [[name, roles]] : []
  })
  return { ...(use.role?.['taken by']?.length ? { role: { 'taken by': use.role['taken by'] } } : {}), ...(contains.length > 0 ? { contains: Object.fromEntries(contains) } : {}) }
}
const restedAs = ({ form, name, means, of, session, ...more }: Definition): Definition =>
  ({ form, name, means, ...(of === undefined ? {} : { of }), session: { 'started by': session?.['started by'] ?? '' }, ...rolesOf(more as Definition) })

export const holdSessions = async (given: SessionsGiven): Promise<Sessions> => {
  const { definitions, limits, now, tell } = given, known = new Map<string, Known>()
  const know = (name: string, by: string): Known => {
    const one: Known = { name, by, busy: 0, open: 0, came: now(), passedTo: now(), passing: false }
    known.set(name, one)
    return one
  }
  for (const full of definitions.names('session')) {
    const name = readDefinitionName(full)!.name.split('/')
    if (name.length !== 2) continue
    const rested = restedAs((await definitions.read(full))!)
    know(name[1]!, rested.session!['started by']!).rested = rested
  }

  const realTime: RealTime = { now, after: given.after, 'an engine has': limits.engineHas }
  const begin = (name: string, who: Agent, scenario: string): ReturnType<typeof startSession> =>
    startSession({ definitions, code: given.code, files: given.files, name, by: toPackage(who), scenario, limits: given.sessionLimits, 'real time': realTime })

  const running = (): number => [...known.values()].filter(one => one.held !== undefined).length
  const tooMany = (): Refused | undefined =>
    running() < limits.running ? undefined : no('limit', `This server runs at most ${limits.running} sessions at once.`, 'Send it again later, when another session rests or has ended.')
  const forget = async (one: Known): Promise<void> => { known.delete(one.name); await definitions.takeAway(`session/${one.name}`) }
  /** After anything was done in a session: one that ended is gone with all it kept for itself, one that rests is let go of once it is on disk. */
  const settle = async (one: Known, session: Session): Promise<void> => {
    if (known.get(one.name) !== one) return
    if (session.is === 'ended') return forget(one)
    if (session.is !== 'resting') return
    const rested = await definitions.read(`session/${one.name}`)
    if (rested !== undefined && one.busy === 0 && session.is === 'resting') one.rested = restedAs(rested), one.held = undefined
  }

  const start = async (who: Agent, scenario: string): Promise<Answer> => {
    const by = written(who), found = definitions.find(scenario), definition = found === undefined ? undefined : await definitions.read(found)
    if (definition === undefined || !isFor(keeperOf(who), definition)) return noDefinition(scenario)
    if ([...known.values()].filter(one => one.by === by).length >= limits.sessionsOfOne)
      return no('limit', `One agent has at most ${limits.sessionsOfOne} sessions, running and resting.`, 'Look with no "session" to find yours, and end those you do not need.')
    if (known.size >= limits.sessions) return no('limit', `This server holds at most ${limits.sessions} sessions.`, 'Tell whoever runs the server.')
    const full = tooMany()
    if (full !== undefined) return full
    const name = newName(), one = know(name, by), started = begin(name, who, found!)
    // No time passes in it until it is there, and nobody knows its name before.
    one.passing = true
    one.held = started.then(({ session }) => session!)
    const { answer, session } = await started.catch(failure => { known.delete(name); throw failure })
    if (session === undefined) known.delete(name)
    one.passedTo = now(), one.passing = false
    return answer
  }

  /** The session in memory. One that rests goes on from what was written: the same name, and whoever started it (78). */
  const heldOf = (one: Known, who: Agent): Promise<Session> => one.held ??= (async () => {
    const { answer, session } = await begin(one.name, who, `session/${one.name}`)
    if (session === undefined) { one.held = undefined; throw new CannotGoOn(answer) }
    one.passedTo = now()
    return session
  })().catch(failure => { one.held = undefined; throw failure })

  const toSession = async (who: Agent, sent: (LookMessage | RequestMessage) & { readonly session: string }, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer> => {
    const one = known.get(sent.session)
    if (one === undefined) return no('name', `There is no session ${sent.session}.`, 'Look with no "session" to find your sessions.')
    if (one.held === undefined) { const full = tooMany(); if (full !== undefined) return full }
    one.busy += 1, one.came = now()
    try {
      const opens = sent.open === true && until !== undefined
      let isOpen = opens
      const over = (): void => { if (isOpen) isOpen = false, one.open -= 1, one.came = now() }
      if (opens) one.open += 1, until.addEventListener('abort', over, { once: true })
      // What stays open is over when the agent has gone, and when it is refused, at once or later.
      const session = await heldOf(one, who).catch(failure => { over(); throw failure })
      const answer = await session.send(toPackage(who), sent, told && (later => { if (!later.done) over(); told(later) }), until)
      if (!answer.done) over()
      return answer
    } catch (failure) {
      if (failure instanceof CannotGoOn) return failure.answer
      throw failure
    } finally {
      one.busy -= 1
      const session = await one.held?.catch(() => undefined)
      if (session !== undefined) await settle(one, session)
    }
  }

  /** A look with no session: the sessions the agent started or has a role in, and what it kept (87). It wakes none of them. */
  const own = async (who: Agent): Promise<Answer> => {
    const keeps = `agent/${keeperOf(who)}`, sessions: Listed[] = []
    for (const one of known.values()) {
      const session = await one.held?.catch(() => undefined), { rested } = one
      const listed = session !== undefined ? session.listed(toPackage(who)) : rested && listedFrom(rested, toPackage(who))
      if (listed !== undefined) sessions.push(listed)
    }
    const kept = (await seenBy(definitions, keeperOf(who), keeps)).map((definition): Named<Data> => ({ name: definition.name, means: definition.means }))
    return { done: true, seen: [...sessions, ...kept], 'keeps under': keeps }
  }
  /** An agent takes away a definition under its own name, unless another definition under its name is of it (88). */
  const takeAway = async (who: Agent, name: string): Promise<Answer> => {
    const mine = `agent/${keeperOf(who)}`, found = name.startsWith(`${mine}/`) ? definitions.find(name) : undefined
    if (found === undefined) return no('name', `There is no definition ${name} under your name.`, 'Look with no "session" to see what you kept.')
    for (const other of definitions.names(mine, true)) if ((await definitions.read(other))?.of === found)
      return no('name', `The definition ${other} under your name is of ${found}.`, `Take ${other} away first, or leave both.`)
    await definitions.takeAway(found)
    return { done: true, told: `The definition ${found} is taken away. It is not brought back.` }
  }

  const send: Sessions['send'] = async (who, message, told, until) => {
    const { data: sent, faults } = checkMessage(message)
    if (sent === undefined) return no('message', `The message is not understood: ${faults!.map(fault => `${fault.in}: ${fault.why}`).join('; ')}.`, 'Send one of the four messages, as the guide writes them.')
    if ('open' in sent && sent.open && told === undefined) return no('message', 'What stays open is sent over a socket, and this came as one request.', 'Open a socket at the same path, or leave "open" out and send "since".')
    if (sent.do === 'look at definitions') return lookAtDefinitions(definitions, keeperOf(who), sent, limits.listed)
    if (sent.do === 'start') return start(who, sent.scenario)
    if (!('session' in sent)) return 'action' in sent ? takeAway(who, sent.name) : own(who)
    return sent.session === undefined ? own(who) : toSession(who, { ...sent, session: sent.session }, told, until)
  }

  /** Real time passes in one session. Engines slower than the time make it run slower, and hold up no other session. */
  const passIn = async (one: Known): Promise<void> => {
    const session = await one.held!, to = now(), alone = one.busy === 0 && one.open === 0 && to - one.came > limits.runsOnAlone
    if (session.is !== 'running') { one.passedTo = to; return settle(one, session) }
    if (alone && await restNow(session)) return settle(one, session)
    const seconds = Math.min(to - one.passedTo, TURN)
    one.passedTo = to
    // A session left alone for too long, where the package cannot let it rest yet: no time passes in it until an agent comes.
    if (alone || !(seconds > 0)) return
    await session.pass(seconds)
    await settle(one, session)
  }
  return {
    send,
    tick: async () => {
      await Promise.all([...known.values()].filter(one => one.held !== undefined && !one.passing).map(async one => {
        one.passing = true
        try { await passIn(one) }
        catch (failure) { tell(`the session ${one.name} failed while its time ran: ${String(failure)}`) }
        finally { one.passing = false }
      }))
    },
    sweep: async () => {
      const last = new Map<string, number>()
      for (const full of definitions.names('session', true)) {
        const name = full.split('/')[1]!.split('#')[0]!
        last.set(name, Math.max(last.get(name) ?? 0, await definitions.writtenAt(full)))
      }
      for (const [name, at] of last) {
        if (known.get(name)?.held !== undefined || Date.now() - at <= limits.restsFor * 1000) continue
        known.delete(name)
        await definitions.takeAway(`session/${name}`)
      }
      await definitions.clear(limits.restsFor)
    },
    stop: async () => {
      await Promise.all([...known.values()].map(async one => {
        const session = await one.held?.catch(() => undefined)
        if (session?.is === 'running' && !await restNow(session)) tell(`the session ${one.name} is lost: the package cannot let it rest on request yet`)
      }))
    },
  }
}
/** What was written of a session that rested does not start: its answer says why, and is passed on. */
class CannotGoOn extends Error { constructor(readonly answer: Answer) { super('a session that rested does not go on') } }
