// Programs that an engine's code starts by itself. The server starts the programs of engines (32), and code starts none: the solver of
// `packages/schedule` is the one named exception, until it is started as the others are. The server holds such programs to a number at once
// over all sessions, counts their memory, and ends them with the worker of their engine (`session-server/own-programs.ts`). An engine
// asks for a turn before it lets one start. With no server, as in a test, it is always its turn.

import type { Later, Read, Refusal } from '@leitbild/scenario'

/** Where a server hangs this on what an engine reads. */
export const OWN_PROGRAMS = Symbol.for('leitbild: programs of its own')
export type OwnPrograms = {
  /** 0: it is its turn, which lasts until `over`. Else it is that many-th of those that wait: its place is kept for some seconds, and is found when it asks again. */
  turn(): number
  /** The number the system gives the program that was just started. The one before it in this turn has ended. */
  began(process: number): void
  over(): void
}
export type MayStart = { readonly [OWN_PROGRAMS]?: OwnPrograms }

/** Does what starts programs, in a turn; or gives what `waits` makes of its place, and starts none. Nothing waits here: a session stands still while its
 *  engine carries out a request, and an engine has only so many seconds for one. */
export const inTurn = async <T extends object>(read: Read, waits: (place: number) => Refusal, does: (began: (process: number) => void) => Later<T>): Promise<T | Refusal> => {
  const own = (read as MayStart)[OWN_PROGRAMS]
  if (own === undefined) return does(() => {})
  const place = own.turn()
  if (place > 0) return waits(place)
  try { return await does(process => own.began(process)) } finally { own.over() }
}
