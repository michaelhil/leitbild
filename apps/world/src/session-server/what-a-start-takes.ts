// What starting a scenario will take of the server's memory, before it is started. The server learns it: it keeps, for each scenario, the
// largest rise a start of it caused, in memory only. A scenario that comes with the server was measured before, and counts at least with that, the
// first of it and any other. Of any other scenario that it has not started since it began itself, it counts a careful figure from what the
// definitions say: how many components there are, and which engines.
//
// A rise is read of a session that is the only one held, and of one that starts where one of the same scenario runs: such a second one takes less,
// for part of what the first took is there already. What the others take more meanwhile is counted to it, so its figure is too high rather than too low.
// Once another comes or goes, nobody can tell any more whose a rise is.

import { type EngineCode, type Named, readDefinitionName } from '@leitbild/scenario'
import type { InsideOf } from './can-run.ts'
import { isForAll, isInWorker } from './in-worker.ts'
import type { StartCounts } from './limits.ts'

/** The careful figure, in bytes. An engine whose files are a list, such as the squares of a map, reads as much of them as it wants: that can
 *  be a great deal, and nobody can say it before. `isThere`: a session of the same scenario runs. Then what such an engine worked out of that list
 *  for all sessions is there already, and counts nothing; and so is what any start brings with it, which counts only as the least that one takes. */
export const carefulFigure = (inside: InsideOf, code: Named<EngineCode>, counts: StartCounts) => async (scenario: string, isThere = false): Promise<number> => {
  const { components, engines } = await inside(scenario), codes = (which: (one: (typeof engines)[number]) => boolean): number => new Set(engines.filter(which).map(one => one.code)).size
  /** In a worker that is for it alone. The one that several kinds of code have between them took 20 to 60 MB for all sessions together, measured with five of them. */
  const hasOwn = (one: EngineCode | undefined): boolean => isInWorker(one) && one.room === undefined
  const its = components * counts.component + codes(one => one.code !== undefined && hasOwn(code[one.code])) * counts.worker + codes(one => one.files?.some(file => file.list) === true && !(isThere && one.code !== undefined && isForAll(code[one.code]))) * counts.listed
  return isThere ? Math.max(counts.any, its) : counts.any + its
}

/** A session knows its scenario by the name with the number of its version; it was measured under the plain one. */
export const measuredAs = (scenario: string): string => readDefinitionName(scenario)?.name ?? scenario

/** `careful`: the figure of a scenario neither learned yet nor measured. `measured`: the bytes of those that were. `memory`: the bytes in use. `now`: real time, in seconds. */
export const whatStartsTake = ({ careful, measured = {}, memory, now }: { readonly measured?: Named<number>; readonly careful: (scenario: string, isThere?: boolean) => Promise<number>; readonly memory: () => Promise<number>; readonly now: () => number }) => {
  type Learned = Map<string, number>
  /** Of one that was alone, and of one that started where one like it ran; `starting`: of the first, before it was there. */
  const alone: Learned = new Map(), second: Learned = new Map(), starting: Learned = new Map()
  const wasMeasured = (scenario: string): number | undefined => { const name = measuredAs(scenario); return Object.hasOwn(measured, name) ? measured[name] : undefined }
  let isReading = false, watched: { readonly session: string; readonly scenario: string; readonly beside: readonly string[]; readonly before: number; readonly into: Learned; begunAt?: number; readAt: number; highest: number } | undefined
  return {
    /** The highest that one of this scenario was seen at, measured before or learned here; 0 where nobody knows. */
    highest: (scenario: string): number => Math.max(wasMeasured(scenario) ?? 0, alone.get(scenario) ?? 0),
    /** What was learned is that of one that runs alone, with all it needs. Where one like it runs, that of a second one counts; and until one was
     *  learned, the careful figure without what is there already, or what the first took until it was there, or half of what it took in all, both without that,
     *  whichever is most: on a PC a second grid took 208 MB where the first had taken 402. */
    of: async (scenario: string, isThere = false): Promise<number> => {
      const least = wasMeasured(scenario)
      if (least !== undefined) return Math.max(least, (isThere ? second : alone).get(scenario) ?? 0)
      const its = isThere ? second.get(scenario) : undefined
      if (its !== undefined) return its
      const first = await careful(scenario), took = alone.get(scenario)
      if (!isThere) return took ?? first
      const more = await careful(scenario, true)
      return took === undefined ? more : Math.max(more, (starting.get(scenario) ?? 0) - (first - more), (took - (first - more)) / 2)
    },
    /** From now on the rise is read of this session. `before`: what was in use, right after a collection. `beside`: the others that are held, one of them
     *  of the same scenario; nobody, where it is the only one. */
    watch: (session: string, scenario: string, before: number, beside: readonly string[] = []): void => { watched = { session, scenario, beside, before, into: beside.length === 0 ? alone : second, readAt: now(), highest: 0 } },
    /** Its start is over: it is there, or it was refused. */
    hasBegun: (session: string): void => { if (watched?.session !== session) return; watched.begunAt = now(); if (watched.into === alone) starting.set(watched.scenario, Math.max(starting.get(watched.scenario) ?? 0, watched.highest)) },
    /** Called at every tick. While it starts it is read each time: what a start takes for a moment only, such as what the roads of a town are
     *  worked out from, is often its highest. Then once in a second. Never twice at once: with programs it can take long, where another program is
     *  asked for it. This goes on for as long as the same are in `held`: one that is started with its time standing still rises only later.
     *  The highest counts, once it has been there for SOON seconds. */
    read: async (held: readonly string[]): Promise<void> => {
      const one = watched
      if (one === undefined) return
      if (held.length !== one.beside.length + 1 || !held.every(name => name === one.session || one.beside.includes(name))) { watched = undefined; return }
      if (isReading || (one.begunAt !== undefined && now() - one.readAt < 1)) return
      one.readAt = now(), isReading = true
      try { one.highest = Math.max(one.highest, await memory() - one.before) } finally { isReading = false }
      // Another may have begun while it was read.
      if (watched === one && one.begunAt !== undefined && now() - one.begunAt >= SOON) one.into.set(one.scenario, Math.max(one.into.get(one.scenario) ?? 0, one.highest))
    },
  }
}
const SOON = 10
