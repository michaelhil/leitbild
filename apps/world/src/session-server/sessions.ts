// Whoever holds the sessions: many at once, each started with the package's `startSession`. It gives a session its name, hands it its
// messages, lets real seconds pass in it, lets go of it when it rests and brings it back when an agent comes, and clears it away.
// What a session does is the package's: its answers are passed on unchanged.

import { randomBytes } from 'node:crypto'
import {
  type Answer, type Data, type Definition, type Definitions, type EngineCode, type FileForm, type Given, type Limits, type Listed, type LogLines, type LookMessage, type Named, type Proven, type RealTime,
  type Refused, type RequestMessage, type Seen, type Session, type Use, CannotRead, checkMessage, isOfItself, keptTime, listedFrom, no, readDefinitionName, startSession,
} from '@leitbild/scenario'
import { type DefinitionsHeld, ifReadable } from '../scenarios/store.ts'
import { canRun, insideOf } from './can-run.ts'
import { forOneSession } from './in-worker.ts'
import type { ServerLimits } from './limits.ts'
import { noProgram, oneLine } from './programs.ts'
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
  readonly sessionLimits: Limits
  readonly limits: ServerLimits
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
  /** Told what whoever runs the server should read. */
  readonly tell: (words: string) => void
}
export type Sessions = {
  /** One of the four messages, from an agent that was let in. `told` is given each later answer of what stays open, until `until`. */
  send(who: Proven, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer>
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
}
/** The name an agent keeps under: its own, and for an AI that of the person it comes for (84). */
const keeperOf = (who: Proven): string => who.for ?? who.name
/** An agent as the forms write one, and as the package is told one (84). */
const written = (who: Proven): string => `${who.sort} ${who.name}`
const toPackage = (who: Proven): Given['by'] => (who.for === undefined ? written(who) : { agent: written(who), for: who.for })
/** Whether a message sets a session back to what it kept of itself, or forward again. */
const isBack = (sent: LookMessage | RequestMessage): boolean => {
  const of = sent.do === 'request' && sent.component === '/' && sent.action === 'set' && sent.tried !== true ? sent.with?.of : undefined
  return typeof of === 'string' && keptTime(of) !== undefined
}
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

export const holdSessions = async (given: SessionsGiven): Promise<Sessions> => {
  const { definitions, limits, now, tell } = given, known = new Map<string, Known>()
  const inside = insideOf(definitions), whyNot = canRun(inside, given.programs?.hasNot ?? (async ({ file }) => noProgram(file)))
  let stopping = false
  const know = (name: string): Known => {
    const one: Known = { name, busy: 0, open: new Set(), writtenAt: now(), keptAt: now(), came: now(), passedTo: now(), passing: false, starting: 0, took: 0, long: { took: 0, at: 0 }, willTake: 0, counts: 0 }
    known.set(name, one)
    return one
  }
  /** The sessions that this release cannot read. */
  const unread = new Set<string>()
  for (const full of definitions.names('session')) {
    const name = readDefinitionName(full)!.name.split('/')
    if (name.length !== 2) continue
    // One that cannot be read holds up no other, and no server. It stays where it is for as long as any that rests.
    try {
      const rested = restedAs((await definitions.read(full))!)
      know(name[1]!).rested = rested
    } catch (failure) {
      unread.add(name[1]!)
      // Of a file that is not as this release reads it the store has told.
      if (!(failure instanceof CannotRead)) tell(`the session ${name[1]} cannot be read, and does not go on: ${String(failure)}`)
    }
  }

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
  const full = (): Refused => no('limit', 'What runs on this server now leaves no room for this scenario.', 'Leave a session that you do not need, or try again in a while.')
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
      if (!await isRoomFor(one, many)) return full()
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
  const tooMany = async (one: Known, scenario: string): Promise<{ readonly full: Refused; readonly onlyCounted: boolean } | undefined> => {
    // One that still waits for its turn to begin has no place yet: else two that come at once would each be refused for the other.
    const besides = held().filter(other => other !== one && other.hasTurn === true), others = besides.length
    if (others >= limits.running) return { full: full(), onlyCounted: false }
    // One that wakes takes what the scenario takes that it was started from.
    const of = one.rested?.of ?? scenario, name = await countsAs(definitions.find(of) ?? of), isRead = collect(), counted = countedBeside(one), stands = await inUse(one), will = await takes.of(name, besides.some(other => other.runs === name))
    const running = besides.map(other => other.runs ?? ''), isMeasured = others > 0 && isMeasuredTogether([...running, name])
    // No waiting for those that begin helps where all that run and it are too much.
    if (others > 0 && !isMeasured && atTheirHighest(running, will) >= limits.memory) return { full: full(), onlyCounted: false }
    const takesAll = stands + (others === 0 || isMeasured ? 0 : will)
    if (takesAll >= limits.memory) return { full: full(), onlyCounted: counted > 0 && takesAll - counted < limits.memory }
    one.runs = name, one.willTake = will
    if (isRead && (others === 0 || besides.some(other => other.runs === name))) takes.watch(one.name, name, stands, besides.map(other => other.name))
    return undefined
  }
  /** One begins after the other: only then does the memory say whether there is room for the next. */
  let lastBegan: Promise<unknown> = Promise.resolve()
  /** Whether nobody has looked at it or requested anything in it for so long that it gives way. One that still waits for its turn to begin does
   *  not: whoever begins now would wait for it, and it for them. */
  const isLeft = (one: Known): boolean => one.held !== undefined && one.isThere === true && one.busy === 0 && one.open.size === 0 && now() - one.came >= limits.givesWay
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
  /** `until`: up to when it waits for others that begin. */
  const begin = (one: Known, who: Proven, scenario: string, isNew = false, until = now() + limits.waitsForRoom): ReturnType<typeof startSession> => {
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
        return begin(one, who, scenario, isNew, until)
      }
      const not = full !== undefined && await giveWay(one, isNew) ? await tooMany(one, scenario) : full
      if (not !== undefined) return { answer: not.full }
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
      definitions: writingFor(one), code: forOneSession(given.code), files: given.files, ...(given.stamps && { stamps: given.stamps }), ...(given.programs && { programs: programsFor(one, given.programs.start), 'room for programs': roomIn(one), 'program files': given.programs.read, tells: (words: string) => tell(oneLine(words)) }), logs, name, by: toPackage(who), scenario, limits: given.sessionLimits, 'real time': realTimeFor(one), 'has begun': hasBegun,
    })
    if (started.session === undefined) logs.drop()
    one.stuck = started.session?.goesOn === false ? started.session : undefined
    one.writtenAt = one.keptAt = one.passedTo = one.came = now(), one.isThere = one.hasTurn = started.session !== undefined
    return started
  }

  const forget = async (one: Known): Promise<void> => { known.delete(one.name), isToCollect = true; await definitions.takeAway(`session/${one.name}`) }
  /** After anything was done in a session: one that ended is gone with all it kept for itself, one that rests is let go of once it is on disk. */
  const settle = async (one: Known, session: Session): Promise<void> => {
    if (known.get(one.name) !== one) return
    if (session.is === 'ended') return forget(one)
    if (session.is !== 'resting') return
    const rested = await definitions.read(`session/${one.name}`)
    if (rested !== undefined && one.busy === 0 && session.is === 'resting') one.rested = restedAs(rested), one.held = one.stuck = undefined, isToCollect = true
  }

  const start = async (who: Proven, scenario: string): Promise<Answer> => {
    const found = definitions.find(scenario), definition = found === undefined ? undefined : await oneFor(definitions, keeperOf(who), found)
    if (definition === undefined) return noDefinition(scenario)
    const not = await whyNot(found!)
    if (not !== undefined) return no('server', not, 'Start another: a look at the definitions lists the scenarios this server can run.')
    if (known.size >= limits.sessions) return no('limit', `This server holds no more sessions: ${limits.sessions} run or rest.`, 'Go on with one you have, end those you do not need, or tell whoever runs the server.')
    const name = newName(), one = know(name), started = begin(one, who, found!, true)
    // No time passes in it until it is there, and nobody knows its name before.
    one.passing = true
    one.held = started.then(({ session }) => session!)
    const { answer, session } = await started.catch(failure => { known.delete(name); throw failure })
    if (session === undefined) known.delete(name)
    one.passing = false
    return answer
  }

  /** The session in memory. One that rests goes on from what was written: the same name, and whoever started it (78). */
  const heldOf = (one: Known, who: Proven): Promise<Session> => one.held ??= (async () => {
    const { answer, session } = await begin(one, who, `session/${one.name}`)
    if (session === undefined) { one.held = undefined; throw new CannotGoOn(answer) }
    return session
  })().catch(failure => { one.held = undefined; throw failure })

  const toSession = async (who: Proven, sent: (LookMessage | RequestMessage) & { readonly session: string }, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer> => {
    const one = known.get(sent.session)
    if (one === undefined && unread.has(sent.session)) return cannotRead(`session ${sent.session}`)
    if (one === undefined) return no('name', `There is no session ${sent.session}.`, 'Look with no "session" to find your sessions.')
    one.busy += 1, one.came = now()
    try {
      if (sent.open === true && until !== undefined && !until.aborted && !one.open.has(until)) {
        one.open.add(until)
        until.addEventListener('abort', () => { one.open.delete(until), one.came = now() }, { once: true })
      }
      const session = await heldOf(one, who)
      await itsTurn(one)
      if (isBack(sent)) await keepWhereItIs(one, session, who, sent.from)
      const answer = await session.send(toPackage(who), sent, told, until)
      // From then on the later times stay for `keptApart` real seconds: at any speed a person has those to go forward again (76).
      if (answer.done && isBack(sent)) one.keptAt = now()
      return answer
    } catch (failure) {
      if (failure instanceof CannotGoOn) return failure.answer
      throw failure
    } finally {
      one.busy -= 1, one.came = now()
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
    for (const other of definitions.names(mine, true)) if ((await ifReadable(definitions.read(other)))?.of === found)
      return no('name', `The definition ${other} under your name is of ${found}.`, `Take ${other} away first, or leave both.`)
    await definitions.takeAway(found)
    return { done: true, told: `The definition ${found} is taken away. It is not brought back.` }
  }

  const answerTo: Sessions['send'] = async (who, message, told, until) => {
    if (stopping) return no('server', 'This server is stopping, and every session rests.', 'Send it again when the server is there again.')
    const { data: sent, faults } = checkMessage(message)
    if (sent === undefined) return no('message', `The message is not understood: ${faults!.map(fault => `${fault.in}: ${fault.why}`).join('; ')}.`, 'Send one of the four messages, as the guide writes them.')
    if ('open' in sent && sent.open && told === undefined) return no('message', 'What stays open is sent over a socket, and this came as one request.', 'Open a socket at the same path, or leave "open" out and send "since".')
    if (sent.do === 'look at definitions') return lookAtDefinitions(definitions, keeperOf(who), sent, limits.listed, whyNot)
    if (sent.do === 'start') return start(who, sent.scenario)
    if (!('session' in sent)) return 'action' in sent ? takeAway(who, sent.name) : own(who)
    return sent.session === undefined ? own(who) : toSession(who, { ...sent, session: sent.session }, told, until)
  }

  /** Whoever names what this release cannot read is told that, and it is no fault of the server. */
  const send: Sessions['send'] = async (...sent) => {
    try { return await answerTo(...sent) } catch (failure) { if (failure instanceof CannotRead) return cannotRead(`definition ${failure.definition}`); throw failure }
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
      const last = new Map<string, number>()
      for (const full of definitions.names('session', true)) {
        const name = full.split('/')[1]!.split('#')[0]!
        // One that runs stays, and what it wrote may be let go of meanwhile.
        if (known.get(name)?.held !== undefined) continue
        last.set(name, Math.max(last.get(name) ?? 0, await definitions.writtenAt(full).catch(() => Date.now())))
      }
      for (const [name, at] of last) {
        if (known.get(name)?.held !== undefined || Date.now() - at <= limits.restsFor * 1000) continue
        known.delete(name), unread.delete(name)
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
