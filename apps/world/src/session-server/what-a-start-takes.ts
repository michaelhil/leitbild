// What starting a scenario will take of the server's memory, before it is started. The server learns it: it keeps, for each scenario, the
// largest rise a start of it caused, in memory only. No list says it, so none has to be kept true. Of a scenario it has not started since it
// began itself, it counts a careful figure from what the definitions say: how many components there are, and which engines.
//
// A rise is read only of a session that is the only one held: beside another nobody can tell whose it is.

import type { EngineCode, Named } from '@leitbild/scenario'
import type { InsideOf } from './can-run.ts'
import { isForAll, isInWorker } from './in-worker.ts'
import type { StartCounts } from './limits.ts'

/** The careful figure, in bytes. An engine whose files are a list, such as the squares of a map, reads as much of them as it wants: that can
 *  be a great deal, and nobody can say it before. `isThere`: a session of the same scenario runs. Then what such an engine worked out of that list
 *  for all sessions is there already, and counts nothing. */
export const carefulFigure = (inside: InsideOf, code: Named<EngineCode>, counts: StartCounts) => async (scenario: string, isThere = false): Promise<number> => {
  const { components, engines } = await inside(scenario), codes = (which: (one: (typeof engines)[number]) => boolean): number => new Set(engines.filter(which).map(one => one.code)).size
  return counts.any + components * counts.component + codes(one => one.code !== undefined && isInWorker(code[one.code])) * counts.worker + codes(one => one.files?.some(file => file.list) === true && !(isThere && one.code !== undefined && isForAll(code[one.code]))) * counts.listed
}

/** `careful`: the figure of a scenario not learned yet. `memory`: the bytes in use. `now`: real time, in seconds. */
export const whatStartsTake = ({ careful, memory, now }: { readonly careful: (scenario: string, isThere?: boolean) => Promise<number>; readonly memory: () => Promise<number>; readonly now: () => number }) => {
  const learned = new Map<string, number>()
  let isReading = false, watched: { readonly session: string; readonly scenario: string; readonly before: number; begunAt?: number; readAt: number; highest: number } | undefined
  return {
    /** What was learned is that of one that runs alone, with all it needs. Where one like it runs and part of that is there already, the careful figure without that part counts. */
    of: async (scenario: string, isThere = false): Promise<number> => {
      const first = await careful(scenario), more = isThere ? await careful(scenario, true) : first
      return more < first ? more : learned.get(scenario) ?? first
    },
    /** From now on the rise is read of this session, which nobody is beside. `before`: what was in use, right after a collection. */
    watch: (session: string, scenario: string, before: number): void => { watched = { session, scenario, before, readAt: now(), highest: 0 } },
    /** Its start is over: it is there, or it was refused. */
    hasBegun: (session: string): void => { if (watched?.session === session) watched.begunAt = now() },
    /** Called at every tick. While it starts it is read each time: what a start takes for a moment only, such as what the roads of a town are
     *  worked out from, is often its highest. Then once in a second. Never twice at once: with programs it can take long, where another program is
     *  asked for it. This goes on for as long as it is the only one in `held`: one that is started with its time standing still rises only later.
     *  The highest counts, once it has been there for SOON seconds. */
    read: async (held: readonly string[]): Promise<void> => {
      const one = watched
      if (one === undefined) return
      if (held.length !== 1 || held[0] !== one.session) { watched = undefined; return }
      if (isReading || (one.begunAt !== undefined && now() - one.readAt < 1)) return
      one.readAt = now(), isReading = true
      try { one.highest = Math.max(one.highest, await memory() - one.before) } finally { isReading = false }
      // Another may have begun while it was read.
      if (watched === one && one.begunAt !== undefined && now() - one.begunAt >= SOON) learned.set(one.scenario, Math.max(learned.get(one.scenario) ?? 0, one.highest))
    },
  }
}
const SOON = 10
