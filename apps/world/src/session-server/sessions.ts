// Whoever holds the sessions: many at once, each started with the package's `startSession`. It gives a session its name, hands it its
// messages, lets real seconds pass in it, lets go of it when it rests and brings it back when an agent comes, and clears it away.
// What a session does is the package's: its answers are passed on unchanged.

import { randomBytes } from 'node:crypto'
import {
  type Answer, type Data, type Definition, type Definitions, type EngineCode, type FileForm, type Given, type Later, type Limits, type Listed, type LogLines, type LookMessage, type Named, type Proven, type RealTime,
  type Refused, type RequestMessage, type Session, type Use, checkMessage, isFor, listedFrom, no, readDefinitionName, startSession,
} from '@leitbild/scenario'
import type { DefinitionsHeld } from '../scenarios/store.ts'
import type { ServerLimits } from './limits.ts'
import { lookAtDefinitions, noDefinition, seenBy } from './look-at-definitions.ts'

export type SessionsGiven = {
  readonly definitions: DefinitionsHeld
  readonly code: Named<EngineCode>
  readonly files: (file: FileForm) => Later<Uint8Array>
  /** Where the lines of the logs of a session lie while it runs. */
  readonly logs: (session: string) => LogLines
  readonly sessionLimits: Limits
  readonly limits: ServerLimits
  /** Real time, in seconds. */
  readonly now: () => number
  /** Calls `does` after so many real seconds, unless what it gives is called before. */
  readonly after: RealTime['after']
  /** What day it is, in milliseconds since 1970, as the disk says when a file was written. */
  readonly today: () => number
  /** Told what whoever runs the server should read. */
  readonly tell: (words: string) => void
}
export type Sessions = {
  /** One of the four messages, from an agent that was let in. `told` is given each later answer of what stays open, until `until`.
   *  `from`: the address it came from; undefined where it came from this machine, and then nothing is counted by address. */
  send(who: Proven, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal, from?: string): Promise<Answer>
  /** Real time has gone on: every session that runs is told how far. None waits for another, and one that is still busy with the last time is left out.
   *  Of those that were not written for as long as the server says, one is written: so never do many stand still for it at once. */
  tick(): Promise<void>
  /** Clears away the sessions that rested for too long, and what was taken away and is named no more. */
  sweep(): Promise<void>
  /** Lets every session rest, before the server stops. From then on no message is carried out. */
  stop(): Promise<void>
}

/** A session this server knows, running or resting. */
type Known = {
  readonly name: string
  /** Who started it, as the forms write an agent. */
  readonly by: string
  /** Of one that rests: its definition as it was written, with nothing but who started it and who has which role. */
  rested?: Definition
  /** Of one that rests: whether only one person was ever in it. */
  isOfOne?: boolean
  /** While it runs: the address that started it or woke it. */
  from?: string | undefined
  /** The session where it is held in memory; none where it rests on disk. */
  held?: Promise<Session> | undefined
  /** How many messages it has not answered yet, and what is open: each until its signal says that the agent is gone. */
  busy: number; readonly open: Set<AbortSignal>
  /** When it was last written, went on or started; as what it was last written, and whether it is written now while it runs. */
  writtenAt: number; last?: { readonly at: string; readonly name: string } | undefined; isWriting?: boolean
  /** When an agent last came, and up to when real time has passed in it. */
  came: number; passedTo: number
  passing: boolean
}
/** The name an agent keeps under: its own, and for an AI that of the person it comes for (84). */
const keeperOf = (who: Proven): string => who.for ?? who.name
/** An agent as the forms write one, and as the package is told one (84). */
const written = (who: Proven): string => `${who.sort} ${who.name}`
const toPackage = (who: Proven): Given['by'] => (who.for === undefined ? written(who) : { agent: written(who), for: who.for })
const SIGNS = '0123456789abcdefghjkmnpqrstvwxyz'
/** A name that cannot be guessed: sixteen signs of five bits each. */
const newName = (): string => [...randomBytes(16)].map((byte, i) => (i > 0 && i % 4 === 0 ? '-' : '') + SIGNS[byte % 32]).join('')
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
const restedAs = ({ form, name, means, of, session, ...more }: Definition): Definition =>
  ({ form, name, means, ...(of === undefined ? {} : { of }), session: { 'started by': session?.['started by'] ?? '' }, ...rolesOf(more as Definition) })

/** Who had a role in it or requested in it, by what was written. An AI counts as the person it comes for, whose name its own ends with. Whoever
 *  only looked is not written, and does not count. */
const wasOfOne = ({ session, written: lines = [], ...more }: Definition): boolean => {
  const inRoles = (use: Pick<Use, 'role' | 'contains'>): readonly string[] => [...(use.role?.['taken by'] ?? []), ...Object.values(use.contains ?? {}).flatMap(inner => (inner ? inRoles(inner) : []))]
  const all = [session?.['started by'], ...inRoles(rolesOf(more as Definition)), ...lines.map(({ by }) => by)]
  return new Set(all.flatMap(by => (by === undefined || !/^(person|ai) /.test(by) ? [] : [/^ai .* for (.+)$/.exec(by)?.[1] ?? by.replace(/^\w+ /, '')]))).size <= 1
}

export const holdSessions = async (given: SessionsGiven): Promise<Sessions> => {
  const { definitions, limits, now, tell } = given, known = new Map<string, Known>()
  let stopping = false
  const know = (name: string, by: string): Known => {
    const one: Known = { name, by, busy: 0, open: new Set(), writtenAt: now(), came: now(), passedTo: now(), passing: false }
    known.set(name, one)
    return one
  }
  for (const full of definitions.names('session')) {
    const name = readDefinitionName(full)!.name.split('/')
    if (name.length !== 2) continue
    // One that cannot be read holds up no other, and no server: it stays where it is for as long as any that rests.
    try {
      const written = (await definitions.read(full))!, rested = restedAs(written), one = know(name[1]!, rested.session!['started by']!)
      one.rested = rested, one.isOfOne = wasOfOne(written)
    } catch (failure) { tell(`the session ${name[1]} cannot be read, and does not go on: ${String(failure)}`) }
  }

  const realTime: RealTime = { now, after: given.after, 'an engine has': limits.engineHas }
  /** Where nothing passed in a session that runs since it was last written, it is not written again: its time and its last line say so. */
  const writingFor = (one: Known): Definitions => ({
    ...definitions,
    write: async definition => {
      // What an agent keeps of it is written by this way too.
      if (!definition.name.startsWith('session/')) return definitions.write(definition)
      const at = `${definition.session?.time} ${definition.written?.at(-1)?.n}`
      if (one.isWriting && one.last?.at === at) return one.last.name
      const name = await definitions.write(definition)
      one.last = { at, name }
      return name
    },
  })
  const begin = async (one: Known, who: Proven, scenario: string): ReturnType<typeof startSession> => {
    const { name } = one, logs = given.logs(name)
    one.last = undefined
    const started = await startSession({
      definitions: writingFor(one), code: given.code, files: given.files, logs, name, by: toPackage(who), scenario, limits: given.sessionLimits, 'real time': realTime,
    })
    if (started.session === undefined) logs.drop()
    one.writtenAt = one.passedTo = now()
    return started
  }

  const running = (): number => [...known.values()].filter(one => one.held !== undefined).length
  const tooMany = (from: string | undefined): Refused | undefined =>
    from !== undefined && [...known.values()].filter(one => one.held !== undefined && one.from === from).length >= limits.runningOfAddress
      ? no('limit', `From one address at most ${limits.runningOfAddress} sessions run at once. Others who come from yours count too.`, 'End one you do not need, or leave it: it rests soon after nobody looks at it.')
      : running() < limits.running ? undefined : no('limit', `This server runs at most ${limits.running} sessions at once.`, 'Send it again later, when another session rests or has ended.')
  const forget = async (one: Known): Promise<void> => { known.delete(one.name); await definitions.takeAway(`session/${one.name}`) }
  /** After anything was done in a session: one that ended is gone with all it kept for itself, one that rests is let go of once it is on disk. */
  const settle = async (one: Known, session: Session): Promise<void> => {
    if (known.get(one.name) !== one) return
    if (session.is === 'ended') return forget(one)
    if (session.is !== 'resting') return
    const rested = await definitions.read(`session/${one.name}`)
    if (rested !== undefined && one.busy === 0 && session.is === 'resting') one.rested = restedAs(rested), one.isOfOne = wasOfOne(rested), one.held = undefined, one.from = undefined
  }

  /** Of each agent: how many looks it sent since when. Requests a session counts itself. */
  const looks = new Map<string, { since: number; many: number }>()
  const tooManyLooks = (who: Proven): Refused | undefined => {
    const by = written(who), last = looks.get(by), one = last !== undefined && now() - last.since < limits.looksIn ? last : { since: now(), many: 0 }
    looks.set(by, one)
    return (one.many += 1) <= limits.looksOfOne ? undefined
      : no('limit', `An agent looks at most ${limits.looksOfOne} times in ${limits.looksIn} seconds.`, 'Wait a little, or hold a look open: it is told what changes, and counts as one.')
  }
  /** Of each address: how many sessions it started since when. */
  const starts = new Map<string, { since: number; many: number }>()
  const tooManyStarts = (from: string): Refused | undefined => {
    const last = starts.get(from), one = last !== undefined && now() - last.since < limits.startsIn ? last : { since: now(), many: 0 }
    if (one.many >= limits.startsOfAddress) return no('limit', `From one address at most ${limits.startsOfAddress} sessions are started in ${limits.startsIn / 3600} hours. Others who come from yours count too.`, 'Go on with one you have: look with no "session" to find yours.')
    one.many += 1, starts.set(from, one)
    return undefined
  }
  const start = async (who: Proven, scenario: string, from: string | undefined): Promise<Answer> => {
    const by = written(who), found = definitions.find(scenario), definition = found === undefined ? undefined : await definitions.read(found)
    if (definition === undefined || !isFor(definition, keeperOf(who))) return noDefinition(scenario)
    if ([...known.values()].filter(one => one.by === by).length >= limits.sessionsOfOne)
      return no('limit', `One agent has at most ${limits.sessionsOfOne} sessions, running and resting.`, 'Look with no "session" to find yours, and end those you do not need.')
    if (known.size >= limits.sessions) return no('limit', `This server holds at most ${limits.sessions} sessions.`, 'Tell whoever runs the server.')
    const full = tooMany(from) ?? (from === undefined ? undefined : tooManyStarts(from))
    if (full !== undefined) return full
    const name = newName(), one = know(name, by), started = begin(one, who, found!)
    // No time passes in it until it is there, and nobody knows its name before.
    one.passing = true, one.from = from
    one.held = started.then(({ session }) => session!)
    const { answer, session } = await started.catch(failure => { known.delete(name); throw failure })
    if (session === undefined) known.delete(name)
    one.passing = false
    return answer
  }

  /** The session in memory. One that rests goes on from what was written: the same name, and whoever started it (78). */
  const heldOf = (one: Known, who: Proven, from: string | undefined): Promise<Session> => one.held ??= (async () => {
    one.from = from
    const { answer, session } = await begin(one, who, `session/${one.name}`)
    if (session === undefined) { one.held = undefined; throw new CannotGoOn(answer) }
    return session
  })().catch(failure => { one.held = undefined, one.from = undefined; throw failure })

  const toSession = async (who: Proven, sent: (LookMessage | RequestMessage) & { readonly session: string }, told: ((answer: Answer) => void) | undefined, until: AbortSignal | undefined, from: string | undefined): Promise<Answer> => {
    const one = known.get(sent.session)
    if (one === undefined) return no('name', `There is no session ${sent.session}.`, 'Look with no "session" to find your sessions.')
    if (one.held === undefined) { const full = tooMany(from); if (full !== undefined) return full }
    one.busy += 1, one.came = now()
    try {
      if (sent.open === true && until !== undefined && !until.aborted && !one.open.has(until)) {
        one.open.add(until)
        until.addEventListener('abort', () => { one.open.delete(until), one.came = now() }, { once: true })
      }
      return await (await heldOf(one, who, from)).send(toPackage(who), sent, told, until)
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
  const own = async (who: Proven): Promise<Answer> => {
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
  const takeAway = async (who: Proven, name: string): Promise<Answer> => {
    const mine = `agent/${keeperOf(who)}`, found = name.startsWith(`${mine}/`) ? definitions.find(name) : undefined
    if (found === undefined) return no('name', `There is no definition ${name} under your name.`, 'Look with no "session" to see what you kept.')
    for (const other of definitions.names(mine, true)) if ((await definitions.read(other))?.of === found)
      return no('name', `The definition ${other} under your name is of ${found}.`, `Take ${other} away first, or leave both.`)
    await definitions.takeAway(found)
    return { done: true, told: `The definition ${found} is taken away. It is not brought back.` }
  }

  const send: Sessions['send'] = async (who, message, told, until, from) => {
    if (stopping) return no('server', 'This server is stopping, and every session rests.', 'Send it again when the server is there again.')
    const { data: sent, faults } = checkMessage(message)
    if (sent === undefined) return no('message', `The message is not understood: ${faults!.map(fault => `${fault.in}: ${fault.why}`).join('; ')}.`, 'Send one of the four messages, as the guide writes them.')
    if ('open' in sent && sent.open && told === undefined) return no('message', 'What stays open is sent over a socket, and this came as one request.', 'Open a socket at the same path, or leave "open" out and send "since".')
    const over = sent.do === 'request' ? undefined : tooManyLooks(who)
    if (over !== undefined) return over
    if (sent.do === 'look at definitions') return lookAtDefinitions(definitions, keeperOf(who), sent, limits.listed)
    if (sent.do === 'start') return start(who, sent.scenario, from)
    if (!('session' in sent)) return 'action' in sent ? takeAway(who, sent.name) : own(who)
    return sent.session === undefined ? own(who) : toSession(who, { ...sent, session: sent.session }, told, until, from)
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
  /** Real time passes in one session. Engines slower than the time make it run slower, and hold up no other session. */
  const passIn = async (one: Known, isWritten: boolean): Promise<void> => {
    const session = await one.held!, to = now(), alone = one.busy === 0 && one.open.size === 0 && to - one.came > limits.runsOnAlone
    if (session.is !== 'running') { one.passedTo = to; return settle(one, session) }
    if (alone) { await session.rest(); return settle(one, session) }
    const seconds = Math.min(to - one.passedTo, TURN)
    one.passedTo = to
    if (!(seconds > 0)) return
    await session.pass(seconds)
    if (isWritten && session.is === 'running') await write(one, session)
    await settle(one, session)
  }
  return {
    send,
    tick: async () => {
      const all = [...known.values()].filter(one => one.held !== undefined && !one.passing), due = toWrite(all)
      await Promise.all(all.map(async one => {
        one.passing = true
        try { await passIn(one, one === due) }
        catch (failure) { tell(`the session ${one.name} failed while its time ran: ${String(failure)}`) }
        finally { one.passing = false }
      }))
    },
    sweep: async () => {
      for (const [by, { since }] of looks) if (now() - since >= limits.looksIn) looks.delete(by)
      for (const [from, { since }] of starts) if (now() - since >= limits.startsIn) starts.delete(from)
      const last = new Map<string, number>()
      for (const full of definitions.names('session', true)) {
        const name = full.split('/')[1]!.split('#')[0]!
        last.set(name, Math.max(last.get(name) ?? 0, await definitions.writtenAt(full)))
      }
      for (const [name, at] of last) {
        const one = known.get(name)
        if (one?.held !== undefined || given.today() - at <= (one?.isOfOne ? limits.restsForOne : limits.restsFor) * 1000) continue
        known.delete(name)
        await definitions.takeAway(`session/${name}`)
      }
      await definitions.clear(limits.restsFor)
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
/** What was written of a session that rested does not start: its answer says why, and is passed on. */
class CannotGoOn extends Error { constructor(readonly answer: Answer) { super('a session that rested does not go on') } }
