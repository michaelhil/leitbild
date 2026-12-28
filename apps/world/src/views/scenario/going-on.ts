// The session goes on to a time and stands there: what is sent for it, and what the page hears of it. No page in it.
import { type ActionSpec, type Data, type Named, timeInWords } from '@leitbild/scenario'

export const GO_ON = 'go on to'
/** A speed, where the session allows less than the action takes by itself: the engine cannot read that limit. */
const slower = (spec: ActionSpec, limit: number | undefined): Named<Data> => {
  const usual = spec.with?.speed?.is
  return typeof usual === 'number' && limit !== undefined && limit < usual ? { speed: limit } : {}
}
export const goesOnBy = (spec: ActionSpec, seconds: number, limit?: number): Named<Data> => ({ by: seconds, ...slower(spec, limit) })
export const goesOnTo = (spec: ActionSpec, time: number, limit?: number): Named<Data> => ({ time, ...slower(spec, limit) })

const secondsIn = (clock: string): number | undefined => {
  const [, hours, minutes, seconds = '0'] = /(\d\d):(\d\d)(?::(\d\d))?$/.exec(clock) ?? []
  return hours === undefined ? undefined : Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)
}
/** The time of the session at which its clock says this hour on the day it is now; before now, where that hour is over. */
export const timeAt = (clock: string, now: number, date?: string): number | undefined => {
  const then = secondsIn(clock), today = secondsIn(timeInWords(now, date))
  return then === undefined || today === undefined ? undefined : Math.floor(now) - today + then
}
/** Tells whether the time it goes on to is another than when this was last called: the speed is another then too, and who does not see the
 *  whole session is told that only by a look. */
export const hearsGoal = (): ((goal: number | undefined) => boolean) => {
  let last: number | undefined
  return goal => { const isOther = goal !== last; last = goal; return isOther }
}
