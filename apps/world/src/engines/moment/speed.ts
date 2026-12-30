// The speed of the session, set for a role that may not change the session itself: it passes so many times as fast, or goes on to a time
// and stands there. The time it goes on to is a variable, so it is kept with the session and goes on after a rest.

import { type CarriedOut, type Data, type EngineRequest, type Named, type Read, type Refusal, type Requested, type Variables, timeInWords } from '@leitbild/scenario'
import { fromRole } from './requesting.ts'

const SPEED = 'tools/moments/speed', GOAL = 'goes on to'
/** Those that go on to a time, with the time. */
const goalsIn = (read: Read): readonly (readonly [name: string, goal: number])[] => read.moves.flatMap(name => {
  const here = read.component(name)!, goal = here.variables[GOAL]
  return here.ofs.includes(SPEED) && typeof goal === 'number' ? [[name, goal] as const] : []
})
const cleared = (read: Read): Variables => Object.fromEntries(goalsIn(read).map(([name]) => [name, { [GOAL]: null }]))
const setTo = (role: string, speed: Data): EngineRequest => ({ from: role, component: '/', action: 'set', with: { session: { speed } } })
const speedIn = (sent: Named<Data>): Data | undefined => (sent.session as Named<Data> | undefined)?.speed

/** What becomes of a time it goes on to: reached, the session is to stand. Where the speed was set at "/" by another since, or this one's
 *  own was refused, it goes on to none. What came of its own it hears at once; while the time stands, what another set is found when it next passes. */
export const goesOn = (to: number, read: Read, role: string): { readonly variables: Variables; readonly requests: readonly EngineRequest[] } => {
  const goals = goalsIn(read)
  if (goals.length === 0) return { variables: {}, requests: [] }
  const last = read.requested.filter(one => one.component === '/' && one.action === 'set' && speedIn(one.with) !== undefined && (one.done || one.from === role)).at(-1)
  if (last !== undefined && (last.from !== role || !last.done)) return { variables: cleared(read), requests: [] }
  return goals.some(([, goal]) => goal <= to + 1e-6) ? { variables: cleared(read), requests: [setTo(role, 0)] } : { variables: {}, requests: [] }
}

/** `set speed` and `go on to`: whoever takes part may let the time pass, and yet sees neither the whole session nor what is to come. It is
 *  requested from the engine's own role. */
export const speedSet = ({ component, action, with: { speed, time, by } }: Requested, read: Read, role: string): CarriedOut | Refusal => {
  if (action === 'set speed') return { done: true, told: speed === 0 ? 'The time is to stand.' : `The time is to pass ${speed} times as fast as it is.`,
    variables: cleared(read), requests: fromRole(read, role, [setTo(role, speed!)]) }
  if ((time === undefined) === (by === undefined)) return { done: false, why: time === undefined ? 'neither a time nor how much is to pass was sent' : 'a time was sent, and how much is to pass too', instead: 'Send "time" or "by".' }
  const now = read.computedTo, goal = time === undefined ? now + (by as number) : time as number, inWords = (at: number): string => timeInWords(at, read.date, now)
  if (goal <= now) return { done: false, why: `it is ${inWords(now)} now, and ${inWords(goal)} is not ahead`, instead: 'Send a time that is still to come.' }
  return { done: true, told: `It goes on to ${inWords(goal)} and stands there: ${speed} times as fast as it is, or as fast as the engines compute.`,
    variables: { ...cleared(read), [component]: { [GOAL]: goal } }, requests: fromRole(read, role, [setTo(role, speed!)]) }
}
