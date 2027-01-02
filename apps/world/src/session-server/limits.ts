// The numbers of this server (68). They are the most: a scenario says less and never more, and no request raises them. What each is for, and who can
// change it, `limits-told.ts` says: a look at the limits tells all of them, so that none is hidden.

import type { Limits, Named } from '@leitbild/scenario'
import scenariosTake from './scenarios-take.json'

/** The limits of a session, by the names the forms give them (forms 6). The session holds them; the server says them at start.
 *  `carried`: 3 MB of bytes, written as text. `lines`: those of its logs among them, of which the oldest go; one of a whole plant has some 400 bytes, so that
 *  a session with as many still stays below the largest file that is read (`fileBytes`). */
export const SESSION_LIMITS = {
  components: 20_000, 'far in': 12, lines: 50_000, speed: 60, text: 10_000, request: 1_000_000, answer: 1_000_000, carried: 4_000_000, requests: 100, 'requests in': 10,
} satisfies Limits

/** The bytes a start counts with, of a scenario this server has not started since it began itself: for any, for each component, for each code
 *  of its engines that works in a worker of its own, and for each whose files are a list of which it reads as much as it wants. */
export type StartCounts = { readonly any: number; readonly component: number; readonly worker: number; readonly listed: number }
/** What the server holds itself to, outside any session. */
export type ServerLimits = {
  /** How many sessions the server holds, running and resting. */
  readonly sessions: number
  /** How many sessions may run at once. */
  readonly running: number
  /** The bytes of memory the server has in use, with the programs that engines hold, from which on it starts no session and wakes none. Beside
   *  others a session starts only where what it will take stays under it too (`what-a-start-takes.ts`); one alone may take more. */
  readonly memory: number
  readonly startCounts: StartCounts
  /** The highest a scenario was measured to bring the memory to, in bytes, by its name: it counts with that, also while it runs. Of any other
   *  `startCounts` says it. */
  readonly measured: Named<number>
  /** What the server has in use with no session in it. */
  readonly empty: number
  /** Companies of scenarios that were measured as they run beside each other, and stayed under `memory`: those start whatever their figures say
   *  together, with nothing else beside them. */
  readonly together: readonly (readonly string[])[]
  /** For how many real seconds after the server collected it does not collect again. */
  readonly collectsAgain: number
  /** After how many real seconds with no agent looking a session rests, whatever its scenario says; it says less, or this. By the clock: a
   *  session with slow engines counts its own seconds slower. An agent that holds a look open looks, a thinking AI in a role too. */
  readonly runsOnAlone: number
  /** After how many real seconds with no agent looking or requesting a session gives way to one that finds no room: it rests then, sooner than
   *  its scenario says, and nothing of it is lost. Long enough for a page that is opened anew. */
  readonly givesWay: number
  /** After how many real seconds at rest a session goes into the bin, and for how many what lies there can be brought back. */
  readonly restsFor: number
  readonly binsFor: number
  /** The bytes that are kept free on the disk: below them no session starts and nothing more is kept, and what runs is still written. */
  readonly diskFree: number
  /** The bytes that the lines of one session have together, those of its logs not counted: past it nothing more is requested in it. And the bytes of the largest kept
   *  file that is read, such as a session at rest: a larger one stays as it is, since the server reads all at its start, and reading takes much more memory. MEASURED on 31 December 2026, a
   *  server of its own with one session of ordinary lines, its start and the waking: with 4 MB 210 MB at the highest, with 20 MB 481, with 40 MB 752, with 100 MB 1,952. */
  readonly linesBytes: number
  /** For how many real seconds a request stays open that says no number itself, unless it is sent again: a lever springs back so long after the last word of
   *  whoever held it, also where the way to them fell silent and nothing closed it. A page sends it again five times within that. */
  readonly heldFor: number
  /** How many signs are written down of what was sent with a request that was refused: whoever has the address of a session may send one, also with no role. */
  readonly refusedSigns: number
  readonly fileBytes: number
  /** Who may come into a session: how many rights one session has, how many names came in by one of them, and how many real seconds from now one may begin. */
  readonly rights: number
  readonly cameByOne: number
  readonly beginsWithin: number
  /** How many groups of persons the server holds, those in the bin among them. */
  readonly groups: number
  /** After how many real seconds a session that runs is written: what ran since is lost when the server ends hard. */
  readonly writtenEvery: number
  /** A session keeps itself, to be set back to: once in so many seconds of its time, at most once in so many real seconds, and so many are held.
   *  The bytes all of them together, of all sessions, have on the disk: past it the oldest are let go, whosever they are, and no session is refused. */
  readonly keptEvery: number
  readonly keptApart: number
  readonly keptHeld: number
  readonly keptBytes: number
  /** How many real seconds an engine has to do what it is called for. Then it stands (37). */
  readonly engineHas: number
  /** The same for its start, when its session starts or wakes too: the traffic works out its roads there. One with a program has `engineHas` there. */
  readonly engineHasToBegin: number
  /** How many real seconds one message sent with POST has until it is answered. Whoever passes it on is told this number with each answer, and waits a little longer. */
  readonly answerTakes: number
  /** How many requests of engines are carried out in one turn of a session. Engines that request of each other have no end: the one whose request is one more stands. */
  readonly enginesRequest: number
  /** For so many real seconds a session begins alone. Where it needs longer, others begin beside it, and what it is to take counts as taken. */
  readonly beginsAlone: number
  /** For how many real seconds a start waits for one that begins beside it, where only what that one counts with is in the way. Then the memory
   *  it really took is read, and there is room or there is not. */
  readonly waitsForRoom: number
  /** What engines work out of their large files, in one worker for all sessions: real seconds for one answer, less than an engine has;
   *  how many things made of files are held at once; and after how many real seconds, with nobody asking, all of it is let go. */
  readonly filesHave: number
  readonly filesHeld: number
  readonly filesLetGo: number
  /** How many bytes a file that comes with a program may have for an engine to read it. It lies in the memory of the server, whole. */
  readonly programFileBytes: number
  /** The bytes a program counts with that was started and has not answered yet: what the system reads of it then is less than it will take. */
  readonly programStartingBytes: number
  /** The programs that the code of engines starts by itself (`own-programs.ts`): how many are at work at once over all sessions; for how many real
   *  seconds the place of one that waits is kept while it does not ask again; and the bytes each counts with at least. */
  readonly ownPrograms: number
  readonly ownProgramKeepsPlace: number
  readonly ownProgramBytes: number
  /** How many definitions one answer lists; and how many signs the words have together by which definitions, or the components of a session, are looked for: each word is looked for in every one. */
  readonly listed: number
  readonly wordSigns: number
  /** How many signs may wait to be sent on one socket. One that falls further behind is cut off, and is told everything anew when it comes back. */
  readonly behind: number
}
/** Only totals over the whole server. Nobody is counted, by address or by name: a class of thirty sits behind one address, a name costs nothing to
 *  get anew, and one page may hold 40 frames. How many sockets there may be is the Host's to say: every page comes through it.
 *  `memory`: for a server with 4 GB, of which the unit takes 1.6 at most. The unit counts files and what the system keeps for it too: on the server it stood
 *  50 to 110 MB above what is counted here, so some 300 are left. The largest session is four units of a power plant and the grid: a second one does not
 *  start beside it, nor another large one.
 *  `startCounts`: read on a PC, at their highest: a ferry took 50 MB, a quarry 125, a fire 25, two trains 45, a situation monitor 230; a plant in a
 *  worker 200; the grid, in a worker with 6,245 components, 390; four units and the grid, 9,959 components, 800. A town with
 *  traffic, which reads the roads of its area from a list, was read for 20 minutes at 60 times the speed: an area of 2,000 m took 725, of them 502
 *  while it started, and one of 900 m 525 and 289. The figure is the higher one and a tenth more, 800 in all, with what any start and its worker
 *  count. Both at once had the whole server at 1,246 in those 20 minutes on a PC, and 1,107 in ten on the server.
 *  `measured`, `empty`, `together`: from scenarios-take.json, which a script measures and writes. The highest at 60 times the speed is up to twice
 *  what is held right after a collection, so the memory in use when one starts does not say how high those that run will go: the sum of the highest does.
 *  Not all are at their highest at once: each of eight companies that were measured stayed 60 to 170 MB under its sum. Four with a sum of 1,104 to
 *  1,124 reached 938, 979, 986 and 1,007. That was on a PC. On the server Halden's emergency beside the one in the ports reached 1,107, where the PC
 *  had 982 and the sum is 1,120: so a company measured on a PC alone is no proof, and none stands under `together` now.
 *  Two grids went over their sum there: the northern grid beside its own copy at least 1,053 in 4 minutes, with a sum of 1,006, and beside the Nordic
 *  frequency event at least 1,003 in 41 seconds, with 993. So every figure counts with 1.06 times what the PC measured, `on the server`.
 *  `programFileBytes`: 25 times the largest an engine reads today, and four units that each read one, in a worker, take 64 MB of the 400 that are
 *  left above `memory`. A program itself is larger, and is there to be run.
 *  `programStartingBytes`: the program of one unit of a power plant took at most 67 MB while it loaded a kept state, and 63.4 without one, by Windows'
 *  own figure on a PC, where an MB is 2^20 bytes: 70.3 and 66.5 million bytes. It had 4.3 when it had begun, and 28 to 31 once it had answered.
 *  Three begun slowly and then all sped up do not fit: then the unit's own limit ends the program, which starts again.
 *  `ownPrograms`: a plan is worked out in 8 seconds at most, on a server with two processors, one of which computes every session.
 *  `ownProgramBytes`: the solver of a plan ends itself above 140 MB of its own, and the system said up to 151 of one, on a Mac. */
const { takes, empty, together, 'on the server': more } = scenariosTake as { readonly takes: Named<number>; readonly empty: number; readonly 'on the server': number; readonly together: readonly { readonly scenarios: readonly string[]; readonly reached: number }[] }, inBytes = (mb: number): number => mb * 1e6
export const SERVER_LIMITS: ServerLimits = {
  sessions: 5_000, groups: 5_000, running: 300, memory: 1_200_000_000, startCounts: { any: 100_000_000, component: 30_000, worker: 100_000_000, listed: 600_000_000 }, measured: Object.fromEntries(Object.entries(takes).map(([name, mb]) => [name, inBytes(mb * more)])), empty: inBytes(empty), together: together.map(({ scenarios }) => scenarios), collectsAgain: 5, runsOnAlone: 60, givesWay: 10, restsFor: 7 * 24 * 3600, binsFor: 7 * 24 * 3600, diskFree: 2_000_000_000, linesBytes: 10_000_000, heldFor: 5, refusedSigns: 2_000, fileBytes: 40_000_000, rights: 1_000, cameByOne: 10_000, beginsWithin: 90 * 24 * 3600, writtenEvery: 60, keptEvery: 60, keptApart: 10, keptHeld: 11, keptBytes: 2_000_000_000, engineHas: 10, engineHasToBegin: 30, answerTakes: 60, enginesRequest: 100, beginsAlone: 2, waitsForRoom: 15, filesHave: 8, filesHeld: 2, filesLetGo: 600, programFileBytes: 8_000_000, programStartingBytes: 80_000_000, ownPrograms: 1, ownProgramKeepsPlace: 10, ownProgramBytes: 150_000_000, listed: 200, wordSigns: 200, behind: 16_000_000,
}
