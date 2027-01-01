// Every limit of this server, with what it is for and who can change it, as whoever asks is told them; and those that whoever runs the server has set
// otherwise than the program, in <data>/limits.json:
//
//   {"restsFor": 2592000, "binsFor": null}       numbers as the table says them; null switches a limit off
//
// A test holds this table against the limits: one that is not in it does not pass.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Data, FAULTS_TOLD, type Limits, type ListedLimit, type Named, SENT_AGAIN } from '@leitbild/scenario'
import type { ServerLimits } from './limits.ts'

type Told = Pick<ListedLimit, 'in' | 'means' | 'changed by'>
const scenario = (its: Told['in'], means: string): Told => ({ in: its, means, 'changed by': 'a scenario' }), server = (its: Told['in'], means: string): Told => ({ in: its, means, 'changed by': 'whoever runs the server' })
const program = (its: Told['in'], means: string): Told => ({ in: its, means, 'changed by': 'the program' })

/** Of each session. A scenario may say less. */
const OF_A_SESSION: { readonly [L in keyof Limits]-?: Told } = {
  components: scenario('each', 'How many components one session holds.'),
  'far in': scenario('each', 'How far in one component lies in another.'),
  lines: scenario('each', 'How many lines one session holds: of what was done in it, and of its logs. With more, the oldest lines of the logs go first. It belongs together with how much the lines have, and with the size of a file that is read.'),
  speed: scenario('times', 'How many times as fast as it is the time of a session runs.'),
  text: scenario('signs', 'How long one text in a message is.'),
  request: scenario('signs', 'How long one message is.'),
  answer: scenario('signs', 'How long one answer is. A longer one is cut, and says how to ask for the rest.'),
  carried: scenario('signs', 'How much what one engine carries has, when the session is kept or rests.'),
  requests: scenario('each', 'How many requests one agent sends within "requests in". Looks are not counted.'),
  'requests in': program('seconds', 'The time within which "requests" are counted.'),
}
/** Of the whole server. What fits the machine, or the time an answer may take, is changed in the program with what was measured there. */
const OF_THE_SERVER: { readonly [L in Exclude<keyof ServerLimits, 'startCounts' | 'measured' | 'together'>]: Told } = {
  sessions: server('each', 'How many sessions the server holds, running and at rest. Those in the bin are not counted.'),
  running: server('each', 'How many sessions run at once.'),
  restsFor: server('seconds', 'How long a session rests, with nobody coming to it, before it goes into the bin.'),
  binsFor: server('seconds', 'How long what lies in the bin can be brought back. Then it is gone.'),
  diskFree: server('bytes', 'How much of the disk is kept free. With less, no session starts and nothing more is kept; what runs goes on, and clearing away works.'),
  linesBytes: server('bytes', 'How much the lines of what was done in one session have together. With more, nothing more is requested in it: it can be looked at, kept, left and ended. Whoever raises this raises the size of a file that is read too: else a session could grow so large that it is not read again.'),
  heldFor: server('seconds', 'How long a lever, or whatever else is held, stays as it is after the last word of whoever holds it. Then it springs back. Switched off, it stays until they let go or the way to them is closed.'),
  refusedSigns: server('signs', 'How much is written down of what was sent with a request that was refused. Of more only how it begins, and how much it was.'),
  fileBytes: server('bytes', 'How large a file of a session at rest, or of what somebody kept, may be to be read. A larger one is not read, and its session does not go on: it is cleared away like any other that nobody comes to. Hold it several times as large as what the lines of a session may have.'),
  runsOnAlone: server('seconds', 'How long a session runs on with nobody looking. Its scenario may say less. Then it rests, and goes on when somebody looks.'),
  givesWay: server('seconds', 'How long nobody has looked at a session before it rests to make room for one that starts. Nothing of it is lost.'),
  keptBytes: server('bytes', 'How much all sessions together have on the disk of what they keep by themselves to be set back to. The oldest of it goes first.'),
  keptHeld: server('each', 'To how many earlier times a session can be set back.'),
  rights: server('each', 'How many lines say who may come into one session.'),
  cameByOne: server('each', 'How many people come into a session by one link, or as one of everybody where places are counted.'),
  beginsWithin: server('seconds', 'How far ahead it can be said when a session opens.'),
  memory: program('bytes', 'How much memory the server has in use before no more sessions start.'),
  empty: program('bytes', 'How much memory the server has in use with no session.'),
  collectsAgain: program('seconds', 'How long the server waits before it frees memory again.'),
  listed: program('each', 'How many entries one answer lists. It says how to ask for the rest.'),
  writtenEvery: program('seconds', 'How often a session that runs is written to the disk: so much is lost at most when the server ends hard.'),
  keptEvery: program('seconds', 'How often, in its own time, a session keeps itself to be set back to.'),
  keptApart: program('seconds', 'How long, in real time, lies between two of them at least.'),
  engineHas: program('seconds', 'How long an engine may take for one step. Then it stands, and the session says so.'),
  engineHasToBegin: program('seconds', 'How long an engine may take to start.'),
  beginsAlone: program('seconds', 'How long a session starts alone before another starts beside it.'),
  waitsForRoom: program('seconds', 'How long a start waits for one that starts beside it, where room is short.'),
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
export const limitsTold = (limits: ServerLimits, session: Limits): readonly Named<Data>[] => {
  const told = (name: string, is: number, its: Told): ListedLimit => ({ name, is: is === offOf(name) ? 'off' : is, ...its })
  return [
    ...Object.entries(OF_THE_SERVER).map(([name, its]) => told(name, limits[name as keyof typeof OF_THE_SERVER], its)),
    ...Object.entries(OF_A_SESSION).flatMap(([name, its]) => { const is = session[name as keyof Limits]; return is === undefined ? [] : [told(name, is, its)] }),
    told('faults told', FAULTS_TOLD.faults, OF_A_REFUSAL['faults told']), told('signs told', FAULTS_TOLD.signs, OF_A_REFUSAL['signs told']), told('sent again', SENT_AGAIN.least, OF_A_PAGE['sent again']),
  ] as readonly Named<Data>[]
}

/** The limits as they hold: those of the program, and over them what whoever runs the server has set. With a name or a number that is wrong the server does not start:
 *  it would else hold to another limit than was said. */
export const limitsSet = async (data: string, limits: ServerLimits): Promise<ServerLimits> => {
  const file = join(data, 'limits.json'), text = await readFile(file, 'utf8').catch(failure => { if ((failure as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw failure })
  if (text === undefined) return limits
  const said = JSON.parse(text) as unknown
  if (typeof said !== 'object' || said === null || Array.isArray(said)) throw new Error(`${file}: it is no table of limits`)
  const set = Object.entries(said).map(([name, is]) => {
    const its = Object.hasOwn(OF_THE_SERVER, name) ? OF_THE_SERVER[name as keyof typeof OF_THE_SERVER] : undefined
    if (its?.['changed by'] !== 'whoever runs the server') throw new Error(`${file}: "${name}" is no limit that is set here. These are: ${Object.entries(OF_THE_SERVER).flatMap(([one, told]) => (told['changed by'] === 'whoever runs the server' ? [one] : [])).join(', ')}`)
    if (is !== null && !(typeof is === 'number' && Number.isFinite(is) && is > 0)) throw new Error(`${file}: "${name}" is ${JSON.stringify(is)}, and a limit is a number above 0, or null where it is switched off`)
    return [name, is ?? offOf(name)] as const
  })
  return { ...limits, ...Object.fromEntries(set) }
}
