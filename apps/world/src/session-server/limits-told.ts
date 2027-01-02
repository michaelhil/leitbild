// Every limit of this server, with what it is for and who can change it, as whoever asks is told them; and those that whoever runs the server has set
// otherwise than the program, in <data>/limits.json:
//
//   {"restsFor": 2592000, "lines": 20000, "binsFor": null}       numbers as the table says them; null switches a limit off
//
// It is read when the server starts, and `check-limits.ts` says before that whether it holds. Whoever looks after the server sets them while it runs too:
//
//   {"do": "request", "name": "limits", "action": "set", "with": {"restsFor": 2592000, "binsFor": "off", "lines": "as built"}}
//
// That is written into the same file, with what stands there, and holds from when the table says: at once, or once the server has started again.
// A test holds this table against the limits: one that is not in it does not pass.

import { readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { FAULTS_TOLD, HELD_BACK, type Limits, type LimitSaid, type ListedLimit, type Named, SENT_AGAIN } from '@leitbild/scenario'
import type { ServerLimits } from './limits.ts'

type Told = Pick<ListedLimit, 'in' | 'means' | 'changed by'>
const scenario = (its: Told['in'], means: string): Told => ({ in: its, means, 'changed by': 'a scenario' }), server = (its: Told['in'], means: string): Told => ({ in: its, means, 'changed by': 'whoever runs the server' })
const program = (its: Told['in'], means: string): Told => ({ in: its, means, 'changed by': 'the program' })

/** Of each session. Whoever runs the server sets them too, and a scenario may say less. */
const OF_A_SESSION: { readonly [L in keyof Limits]-?: Told } = {
  components: scenario('each', 'How many components one session holds.'),
  'far in': scenario('each', 'How far in one component lies in another.'),
  lines: scenario('each', 'How many lines one session holds: of what was done in it, and of its logs. With more, the oldest lines of the logs go first. It belongs together with how much the lines have, and with the size of a file that is read.'),
  speed: scenario('times', 'How many times as fast as it is the time of a session runs.'),
  text: scenario('signs', 'How long one text in a message is.'),
  request: scenario('signs', 'How long one message is. Whatever stands here, one of more than 128 MB is not read.'),
  answer: scenario('signs', 'How long one answer is. A longer one is cut, and says how to ask for the rest.'),
  carried: scenario('signs', 'How much what one engine carries has, when the session is kept or rests.'),
  requests: scenario('each', 'How many requests one agent sends within "requests in". Looks are not counted.'),
  'requests in': server('seconds', 'The time within which "requests" are counted. It is switched off together with them.'),
}
/** Of the whole server. What fits the machine, or the time an answer may take, is changed in the program with what was measured there. */
const OF_THE_SERVER: { readonly [L in Exclude<keyof ServerLimits, 'startCounts' | 'measured' | 'together'>]: Told } = {
  sessions: server('each', 'How many sessions the server holds, running and at rest. Those in the bin are not counted.'),
  running: server('each', 'How many sessions run at once.'),
  restsFor: server('seconds', 'How long a session rests, with nobody coming to it, before it goes into the bin.'),
  binsFor: server('seconds', 'How long what lies in the bin can be brought back. Then it is gone.'),
  diskFree: server('bytes', 'How much of the disk is kept free. With less, no session starts and nothing more is kept; what runs goes on, and clearing away works.'),
  linesBytes: server('bytes', 'How much the lines of what was done in one session have together. With more, nothing more is requested in it: it can be looked at and ended, kept and left until they have half as much again, and a role taken until a quarter more. So it is with "lines" too. Whoever raises this raises the size of a file that is read too: else a session could grow so large that it is not read again.'),
  heldFor: server('seconds', 'How long a lever, or whatever else is held, stays as it is after the last word of whoever holds it. Then it springs back. Switched off, it stays until they let go or the way to them is closed.'),
  refusedSigns: server('signs', 'How much is written down of what was sent with a request that was refused. Of more only how it begins, and how much it was.'),
  fileBytes: server('bytes', 'How large a file of a session at rest, or of what somebody kept, may be to be read. A larger one is not read, and its session does not go on: it is cleared away like any other that nobody comes to. The server does not start with one that is smaller than what the lines of a session and of its logs may have.'),
  runsOnAlone: server('seconds', 'How long a session runs on with nobody looking. Its scenario may say less. Then it rests, and goes on when somebody looks.'),
  givesWay: server('seconds', 'How long nobody has looked at a session before it rests to make room for one that starts. Nothing of it is lost.'),
  keptBytes: server('bytes', 'How much all sessions together have on the disk of what they keep by themselves to be set back to. The oldest of it goes first.'),
  keptHeld: server('each', 'To how many earlier times a session can be set back.'),
  rights: server('each', 'How many lines say who may come into one session or one group, or use what was kept under one name.'),
  cameByOne: server('each', 'How many people come into a session or a group by one link, or as one of everybody where places are counted.'),
  groups: server('each', 'How many groups of people this server holds, those in the bin among them.'),
  beginsWithin: server('seconds', 'How far ahead it can be said when a session opens.'),
  memory: server('bytes', 'How much memory the server has in use before no more sessions start or go on after a rest. Whoever is refused for it is told how much was missing. Where the system ends the program above some number, it is set below that.'),
  empty: program('bytes', 'How much memory the server has in use with no session.'),
  collectsAgain: program('seconds', 'How long the server waits before it frees memory again.'),
  listed: server('each', 'How many entries one answer lists. It says how to ask for the rest.'),
  writtenEvery: program('seconds', 'How often a session that runs is written to the disk: so much is lost at most when the server ends hard.'),
  keptEvery: program('seconds', 'How often, in its own time, a session keeps itself to be set back to.'),
  keptApart: program('seconds', 'How long, in real time, lies between two of them at least.'),
  engineHas: server('seconds', 'How long an engine may take for one step; where it shares a worker with those of other sessions, four fifths of that. Then it stands, and the session says so and what to do. It is less than the time for one answer, and is not switched off.'),
  engineHasToBegin: server('seconds', 'How long an engine may take to start; one with a program of its own has the time for one step. Then it stands, and the session says so and what to do. It is less than the time for one answer, and is not switched off.'),
  answerTakes: server('seconds', 'How long the answer to one message may take. After that whoever sent it is told so; what was requested may still be carried out. It is 240 at most and is not switched off: a browser gives up by itself after some 5 minutes, and says nothing.'),
  enginesRequest: server('each', 'How many requests of engines one session carries out at a stretch. The engine whose request is one more stands, and the session says so and what to do. It is not switched off: engines that request of each other would hold the session for good.'),
  beginsAlone: program('seconds', 'How long a session starts alone before another starts beside it.'),
  waitsForRoom: server('seconds', 'How long a start waits for one that starts beside it, where room is short. Then it is refused, and says so. It is less than the time for one answer, and is not switched off.'),
  filesHave: program('seconds', 'How long the reading of large files may take for one answer.'),
  filesHeld: program('each', 'How many things made of large files are held ready.'),
  filesLetGo: program('seconds', 'After how long unused they are let go.'),
  programFileBytes: program('bytes', 'How large a file is that comes with a program and is read whole.'),
  programStartingBytes: program('bytes', 'How much memory is kept for a program that starts.'),
  ownPrograms: program('each', 'How many programs that engines start by themselves are at work at once.'),
  ownProgramKeepsPlace: program('seconds', 'How long the place of one that waits is kept.'),
  ownProgramBytes: program('bytes', 'How much memory is kept for each of them.'),
  wordSigns: server('signs', 'How long the words are together by which definitions, or the components of a session, are looked for.'),
  behind: program('signs', 'How much waits to be sent to one page. One that falls further behind is told everything anew.'),
}
/** Of a refusal, wherever it is made. */
const OF_A_REFUSAL: { readonly [L in keyof typeof FAULTS_TOLD as `${L} told`]: Told } = {
  'faults told': program('each', 'How many faults one refusal tells. It says how many more there are.'),
  'signs told': program('signs', 'How long one fault in a refusal is. A longer one is told without its middle.'),
}
/** Of a page, whichever it is. */
const OF_A_PAGE: { readonly 'sent again': Told } = {
  'sent again': program('seconds', `How long a page waits at least before it sends again that a lever, or whatever else, is held. It sends it ${SENT_AGAIN.times} times within "heldFor", and never sooner than this, however short "heldFor" is: a page would else flood the server.`),
}
export const LIMITS_TOLD = { ...OF_THE_SERVER, ...OF_A_SESSION, ...OF_A_REFUSAL, ...OF_A_PAGE }

/** Room that is kept is switched off with none; what may be had at most, with no end. */
const offOf = (name: string): number => (name === 'diskFree' ? 0 : Infinity)
/** `session`: a limit that is left out there is switched off. */
export const limitsTold = (limits: ServerLimits, session: Limits): readonly ListedLimit[] => {
  const told = (name: string, is: number, its: Told): ListedLimit => ({ name, is: is === offOf(name) ? 'off' : is, ...its })
  return [
    ...Object.entries(OF_THE_SERVER).map(([name, its]) => told(name, limits[name as keyof typeof OF_THE_SERVER], its)),
    ...Object.entries(OF_A_SESSION).map(([name, its]) => told(name, session[name as keyof Limits] ?? Infinity, its)),
    told('faults told', FAULTS_TOLD.faults, OF_A_REFUSAL['faults told']), told('signs told', FAULTS_TOLD.signs, OF_A_REFUSAL['signs told']), told('sent again', SENT_AGAIN.least, OF_A_PAGE['sent again']),
  ]
}

/** From when on one holds that is set while the server runs. These are read each time they are needed. */
const AT_ONCE: readonly string[] = ['sessions', 'running', 'restsFor', 'binsFor', 'diskFree', 'runsOnAlone', 'givesWay', 'keptBytes', 'keptHeld', 'rights', 'groups', 'cameByOne', 'beginsWithin', 'memory', 'listed', 'wordSigns'] satisfies readonly (keyof ServerLimits)[]
/** These a session is given when it starts or goes on. All others hold from the next start of the server: what reads them is made once, or they go together with one of those. */
const FOR_SESSIONS: readonly string[] = [...['heldFor', 'refusedSigns', 'enginesRequest'] satisfies readonly (keyof ServerLimits)[], ...['components', 'far in', 'speed', 'text', 'carried', 'requests', 'requests in'] satisfies readonly (keyof Limits)[]]
const holdsFrom = (name: string): NonNullable<ListedLimit['holds']> => (AT_ONCE.includes(name) ? 'at once' : FOR_SESSIONS.includes(name) ? 'for sessions that start or go on from then' : 'once the server has started again')

/** Those that are set in limits.json. */
const SET_HERE = Object.entries({ ...OF_THE_SERVER, ...OF_A_SESSION }).filter(([, its]) => its['changed by'] !== 'the program').map(([name]) => name)
/** The bytes of one line of a log, counted from the largest that is written often: the log of a whole plant. */
const LOG_LINE = 400
/** Why these are not switched off. */
const STAYS_ON: { readonly [name: string]: string } = {
  'requests in': 'switch off "requests"', engineHas: 'an engine that never ends would hold its session for good, and nobody would be told why', engineHasToBegin: 'an engine that never starts would hold its session for good, and nobody would be told why',
  waitsForRoom: 'whoever starts a session would wait and not be told why', answerTakes: 'a browser gives up by itself after some 5 minutes, and nobody would be told why',
  enginesRequest: 'engines that request of each other would hold their session for good, and nobody would be told why',
}
/** The most `answerTakes` may be: below it a browser still waits, and so does what passes the answer on. */
const ANSWER_AT_MOST = 240
/** The bytes that the system counts for the program beside what the program counts itself (`limits.ts`). */
const BESIDE = 110_000_000
/** What else is wrong with the limits as they would hold. Each of these would keep something from somebody who is not told why. */
const wouldBeSilent = (is: ServerLimits, set: readonly string[], unitHas: number): readonly string[] => [
  ...(is.answerTakes > ANSWER_AT_MOST ? [`"answerTakes" is ${is.answerTakes}, and ${ANSWER_AT_MOST} is the most: a browser gives up by itself after some 5 minutes, and nobody would be told why`] : []),
  ...(['engineHas', 'engineHasToBegin', 'waitsForRoom'] as const).filter(name => is[name] >= is.answerTakes)
    .map(name => `"${name}" is ${is[name]}, and has to be less than "answerTakes", which is ${is.answerTakes}: else whoever waits is told that no answer came, and not why`),
  ...(is.engineHas < 6 ? [`"engineHas" is ${is.engineHas}, and 6 is the least: an engine in a worker for all sessions is seen to be late in no less`] : []),
  ...(is.memory <= is.empty ? [`"memory" is ${is.memory}, and the server has ${is.empty} in use with no session: none would start`] : []),
  ...(set.includes('memory') && is.memory > unitHas - BESIDE ? [`"memory" is ${is.memory === Infinity ? 'switched off' : is.memory}, and ${unitHas - BESIDE} is the most here: the system ends the program at ${unitHas}, and every session would stop with it. Whoever sets it higher raises "MemoryMax" of the service first`] : []),
]
/** Why limits do not go together, or undefined. What a session may write down has to fit into a file that is read: else it grows, rests, and never goes on. */
const notTogether = ({ linesBytes, fileBytes }: ServerLimits, { lines = Infinity }: Limits): string | undefined => {
  const grows = HELD_BACK.keep * linesBytes + LOG_LINE * lines, number = (x: number): string => (x === Infinity ? 'switched off' : String(x))
  return grows <= fileBytes ? undefined
    : `"linesBytes" (${number(linesBytes)}) and "lines" (${number(lines)}) let the file of a session grow ${grows === Infinity ? 'without end' : `to ${grows} bytes`}, and "fileBytes" (${number(fileBytes)}) is the largest that is read: such a session would not go on after it rested. ${
      grows === Infinity ? 'Switch "fileBytes" off too, or leave the others on' : `Set "fileBytes" to ${grows} at least, or one of the others lower`}`
}
export type LimitsHeld = { readonly limits: ServerLimits; readonly sessionLimits: Limits }
type Table = { readonly [name: string]: unknown }
/** What is wrong with a table of limits, all at once. */
class Wrong extends Error { constructor(readonly faults: readonly string[]) { super(`${faults.join('. ')}.`) } }
const fileIn = (data: string): string => join(data, 'limits.json')
/** What stands in the file. Undefined: there is none. */
const readSet = async (data: string): Promise<Table | undefined> => {
  const text = await readFile(fileIn(data), 'utf8').catch(failure => { if ((failure as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw failure })
  if (text === undefined) return undefined
  let said: unknown
  try { said = JSON.parse(text) } catch (failure) { throw new Wrong([`it is not JSON: ${failure instanceof Error ? failure.message : String(failure)}`]) }
  if (typeof said !== 'object' || said === null || Array.isArray(said)) throw new Wrong(['it is no table of limits'])
  return said as Table
}
/** The limits of the program, and over them those of the table. */
const heldBy = (said: Table, limits: ServerLimits, session: Limits, unitHas: number): LimitsHeld => {
  const wrong = (faults: readonly string[]): Error => new Wrong(faults), all = Object.entries(said), not = all.flatMap(([name, is]) => {
    if (!SET_HERE.includes(name)) return [`"${name}" is no limit that is set here`]
    if (is === null && Object.hasOwn(STAYS_ON, name)) return [`"${name}" is not switched off: ${STAYS_ON[name]}`]
    if (is !== null && !(typeof is === 'number' && Number.isFinite(is) && is > 0)) return [`"${name}" is ${JSON.stringify(is)}, and a limit is a number above 0, or null where it is switched off`]
    return is !== null && !Number.isInteger(is) && LIMITS_TOLD[name as keyof typeof LIMITS_TOLD].in === 'each' ? [`"${name}" is ${is}, and it counts whole ones`] : []
  })
  if (not.length > 0) throw wrong(all.every(([name]) => SET_HERE.includes(name)) ? not : [...not, `These are set here: ${SET_HERE.join(', ')}`])
  const set = all.map(([name, is]) => [name, is === null ? offOf(name) : is as number] as const), isOfSession = ([name]: readonly [string, number]): boolean => Object.hasOwn(OF_A_SESSION, name)
  const held: LimitsHeld = { limits: { ...limits, ...Object.fromEntries(set.filter(one => !isOfSession(one))) },
    // One that is switched off is left out: a look at "/" tells those that hold.
    sessionLimits: Object.fromEntries(Object.entries({ ...session, ...Object.fromEntries(set.filter(isOfSession)) }).filter(([, is]) => is !== Infinity)) }
  const why = notTogether(held.limits, held.sessionLimits), faults = [...(why === undefined ? [] : [why]), ...wouldBeSilent(held.limits, Object.keys(said), unitHas)]
  if (faults.length > 0) throw wrong(faults)
  // What an engine works out of its files is part of its step: it is told in time where that takes too long.
  return { ...held, limits: { ...held.limits, filesHave: Math.min(held.limits.filesHave, held.limits.engineHas * 0.8) } }
}
/** The limits as they hold: those of the program, and over them what whoever runs the server has set. With a name or a number that is wrong the server does not start:
 *  it would else hold to another limit than was said. All that is wrong is told at once. `unitHas`: the bytes at which the system ends the program (`unit.ts`). */
export const limitsSet = async (data: string, limits: ServerLimits, session: Limits, unitHas = Infinity): Promise<LimitsHeld> => {
  try { const said = await readSet(data); return said === undefined ? { limits, sessionLimits: session } : heldBy(said, limits, session, unitHas) }
  catch (failure) { throw failure instanceof Wrong ? new Error(`${fileIn(data)}: ${failure.message}`) : failure }
}

/** The limits of a server that runs. `limits` and `sessionLimits` stay the same two tables, and what is set at once changes in them. */
export type LimitsHere = LimitsHeld & {
  /** All of them, with what the program has and what holds from the next start where that is another. */
  readonly told: () => readonly ListedLimit[]
  /** Sets some of them, one table after the other. What comes back: why not, in words, or from when on they hold. */
  readonly set: (said: Named<LimitSaid>, tried?: true) => Promise<{ readonly wrong: string } | { readonly holds: readonly NonNullable<ListedLimit['holds']>[] }>
}
export const limitsHere = async (data: string, limits: ServerLimits, session: Limits, unitHas = Infinity): Promise<LimitsHere> => {
  const first = await limitsSet(data, limits, session, unitHas), now: LimitsHeld = { limits: { ...first.limits }, sessionLimits: { ...first.sessionLimits } }
  const built = new Map(limitsTold(limits, session).map(({ name, is }) => [name, is]))
  let next = first, last: Promise<unknown> = Promise.resolve()
  const becomes = (of: object, from: object): void => {
    for (const name of [...AT_ONCE, ...FOR_SESSIONS]) if (name in from) Object.assign(of, { [name]: from[name as keyof typeof from] }); else if (name in of) delete of[name as keyof typeof of]
  }
  const sets = async (said: Named<LimitSaid>, tried?: true): ReturnType<LimitsHere['set']> => {
    try {
      const before = await readSet(data) ?? {}, table = Object.fromEntries(Object.entries({ ...before, ...Object.fromEntries(Object.entries(said).map(([name, is]) => [name, is === 'off' ? null : is])) })
        .filter(([name, is]) => is !== 'as built' || !SET_HERE.includes(name)))
      const held = heldBy(table, limits, session, unitHas)
      if (tried !== true) {
        if (Object.keys(table).length === 0) await rm(fileIn(data), { force: true })
        else await Bun.write(`${fileIn(data)}.new`, `${JSON.stringify(table, null, 2)}\n`), await rename(`${fileIn(data)}.new`, fileIn(data))
        next = held
        becomes(now.limits, held.limits), becomes(now.sessionLimits, held.sessionLimits)
      }
      return { holds: [...new Set(Object.keys(said).map(holdsFrom))] }
    } catch (failure) { if (failure instanceof Wrong) return { wrong: failure.message }; throw failure }
  }
  return {
    ...now,
    told: () => {
      const later = new Map(limitsTold(next.limits, next.sessionLimits).map(({ name, is }) => [name, is]))
      return limitsTold(now.limits, now.sessionLimits).map(one => {
        const as = built.get(one.name)!, then = later.get(one.name)!
        // What follows from another limit is no setting of its own.
        return !SET_HERE.includes(one.name) ? one : { ...one, holds: holdsFrom(one.name), ...(as === one.is && as === then ? {} : { 'as built': as }), ...(then === one.is ? {} : { 'next start': then }) }
      })
    },
    set: (said, tried) => { const does = last.then(() => sets(said, tried)); last = does.catch(() => undefined); return does },
  }
}
