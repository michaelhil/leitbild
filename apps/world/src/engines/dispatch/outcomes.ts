// How it went so far: for each priority how many calls came, how many a unit reached in time, late or not at all, and how long the first
// unit took. Worked out from what the calls say. Pure.
import { type Call, inClock, waitOf } from './seen.ts'

type Counted = { readonly calls: number; /** A first unit was there within the time it had, or it had none. */ readonly inTime: number; readonly late: number
  /** Nobody is there yet: of these, `overdue` are past their time already. */ readonly waits: number; readonly overdue: number
  /** Whether any of them had a time to be reached in. */ readonly timed: boolean
  /** Closed before any unit was there. */ readonly missed: number
  /** Seconds until the first unit was there, of those that were reached: on average, and the longest. */ readonly average?: number; readonly longest?: number }
export type Outcome = Counted & { readonly priority: string }
const count = (calls: readonly Call[], time: number): Counted => {
  const all = calls.map(call => ({ ...waitOf(call, time), reached: typeof call.is['reached at'] === 'number' })), reached = all.filter(one => one.reached), waits = all.filter(({ runs }) => runs), took = reached.map(({ seconds }) => seconds)
  return {
    calls: all.length, inTime: reached.filter(({ late }) => !late).length, late: reached.filter(({ late }) => late).length, waits: waits.length, overdue: waits.filter(({ late }) => late).length,
    missed: all.length - reached.length - waits.length, timed: calls.some(({ target }) => target !== undefined), ...(took.length === 0 ? {} : { average: Math.round(took.reduce((sum, one) => sum + one, 0) / took.length), longest: Math.max(...took) }),
  }
}
/** One for each priority of the calls that came, the most urgent first, and all together. */
export const outcomesOf = (calls: readonly Call[], time: number): { readonly each: readonly Outcome[]; readonly all: Counted } => ({
  each: [...new Set([...calls].sort((a, b) => a.rank - b.rank).map(({ priority }) => priority))].map(priority => ({ priority, ...count(calls.filter(call => call.priority === priority), time) })),
  all: count(calls, time),
})
/** "6 calls: 3 reached in time, 1 late, 1 still waits (overdue), 1 closed with no unit there; first unit there after 5:20 on average, 12:04 at most". */
export const outcomeInWords = ({ calls, inTime, late, waits, overdue, missed, timed, average, longest }: Counted): string => [
  [`${calls} ${calls === 1 ? 'call' : 'calls'}: ${inTime} reached${timed ? ' in time' : ''}`, ...(late === 0 ? [] : [`${late} late`]), ...(waits === 0 ? [] : [`${waits} still ${waits === 1 ? 'waits' : 'wait'}${overdue === 0 ? '' : overdue === waits ? ' (overdue)' : ` (${overdue} overdue)`}`]), ...(missed === 0 ? [] : [`${missed} closed with no unit there`])].join(', '),
  ...(average === undefined ? [] : [`first unit there after ${inClock(average)}${longest === undefined || calls - waits - missed === 1 ? '' : ` on average, ${inClock(longest)} at most`}`]),
].join('; ')
