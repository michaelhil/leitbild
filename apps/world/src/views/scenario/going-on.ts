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
const DAY = 86_400
/** The time of the session at which its clock says this hour next: on the day it is now, or on the next where that hour is over or is now. */
export const timeAt = (clock: string, now: number, date?: string): number | undefined => {
  const then = secondsIn(clock), today = secondsIn(timeInWords(now, date))
  if (then === undefined || today === undefined) return undefined
  const at = Math.floor(now) - today + then
  return at > now ? at : at + DAY
}
/** Whether that is on another day than it is now. */
export const isNextDay = (at: number, now: number, date?: string): boolean => at >= Math.floor(now) - (secondsIn(timeInWords(now, date)) ?? 0) + DAY
/** How long it is until then, so that nobody lets a day pass who meant a minute. */
export const howLong = (seconds: number): string => {
  const minutes = Math.max(1, Math.round(seconds / 60)), hours = Math.floor(minutes / 60)
  return hours === 0 ? `${minutes} min` : `${hours} h${minutes % 60 === 0 ? '' : ` ${minutes % 60} min`}`
}
/** Tells whether the time it goes on to is another than when this was last called: the speed is another then too, and who does not see the
 *  whole session is told that only by a look. */
export const hearsGoal = (): ((goal: number | undefined) => boolean) => {
  let last: number | undefined
  return goal => { const isOther = goal !== last; last = goal; return isOther }
}
