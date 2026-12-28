// The numbers of this server (68). They are the most: a scenario says less and never more, and no request raises them.

import type { Limits } from '@leitbild/scenario'

/** The limits of a session, by the names the forms give them (forms 6). The session holds them; the server says them at start. */
export const SESSION_LIMITS = {
  components: 20_000, 'far in': 12, lines: 100_000, speed: 60, text: 10_000, request: 1_000_000, answer: 1_000_000, requests: 100, 'requests in': 10,
} satisfies Limits

/** What the server holds itself to, outside any session. */
export type ServerLimits = {
  /** How many sessions one agent may have started that run or rest, and how many the server holds of all agents. */
  readonly sessionsOfOne: number
  readonly sessions: number
  /** How many sessions may run at once. */
  readonly running: number
  /** The bytes of memory the server has in use from which on it starts no session and wakes none. */
  readonly memory: number
  /** For how many real seconds a session runs on with nobody in it, and for how many a resting session is held. */
  readonly runsOnAlone: number
  readonly restsFor: number
  /** After how many real seconds a session that runs is written: what ran since is lost when the server ends hard. */
  readonly writtenEvery: number
  /** How many real seconds an engine has to do what it is called for. Then it stands (37). */
  readonly engineHas: number
  /** How many definitions one answer lists. */
  readonly listed: number
  /** How many looks of one agent are answered in so many real seconds, at sessions and definitions together; a start counts as one. A look
   *  that stays open is one, however much it is told. And how many sockets one agent may have open. */
  readonly looksOfOne: number
  readonly looksIn: number
  readonly socketsOfOne: number
  /** How many signs may wait to be sent to one agent. One that falls further behind is cut off, and is told everything anew when it comes back. */
  readonly behind: number
}
/** Nobody is counted by address: a class of thirty sits behind one. What is counted for one agent stops a program that runs wild, and is far above
 *  what two of the heaviest pages do (38 sockets, 420 looks as they open). `memory`: the unit has 2 GB. The largest session, four units of a power
 *  plant and the grid, begins with about 300 MB and takes about 650 at ten times the speed; so one started just below fits in too. Many
 *  begun slowly and then all sped up do not: then the unit's own limit ends the program, which starts again. */
export const SERVER_LIMITS: ServerLimits = {
  sessionsOfOne: 100, sessions: 5_000, running: 300, memory: 1_400_000_000, runsOnAlone: 600, restsFor: 7 * 24 * 3600, writtenEvery: 60, engineHas: 10, listed: 200, looksOfOne: 2_000, looksIn: 10, socketsOfOne: 200, behind: 16_000_000,
}
