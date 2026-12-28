// Setting a session back, as a page offers it (76): which of the times it kept itself a button takes, and when the page is told an
// earlier time than before. No page and no session in it.
import type { Line, SessionForm } from '@leitbild/scenario'
import { wentTo } from '../visuals.ts'

/** What the buttons take, the latest first: of each of 1, 5 and 10 minutes, the latest time that is at least so far before now. */
export const offered = (goesBackTo: readonly number[] = [], now: number): readonly number[] =>
  [...new Set([1, 5, 10].flatMap(minutes => goesBackTo.findLast(time => time <= now - minutes * 60) ?? []))]
/** How far apart two times of the session are, in round words: true, and not what a button was for. By the session's time, and not by the
 *  clock on the wall: so "earlier", and not "ago". */
export const apartInWords = (a: number, b: number): string => {
  const seconds = Math.round(Math.abs(a - b)), minutes = Math.round(seconds / 60), hours = Math.floor(minutes / 60), rest = minutes % 60
  const many = (x: number, one: string): string => `${x} ${one}${x === 1 ? '' : 's'}`
  return seconds < 60 ? many(seconds, 'second') : minutes < 60 ? many(minutes, 'minute') : rest === 0 ? many(hours, 'hour') : `${many(hours, 'hour')} ${many(rest, 'minute')}`
}
/** Hears the time each time it is told, and gives what it was where it is earlier now. Undefined: nothing is told now. */
export const hearsEarlier = (): ((time: number | undefined) => number | undefined) => {
  let last: number | undefined
  return time => { const was = last; last = time; return time !== undefined && was !== undefined && time < was ? was : undefined }
}
/** What the page shows of going back and forward: which times the buttons take; the time it went to last, and the time it was; and whether going
 *  forward again was offered and is over, since the session kept itself. */
export type Goes = {
  readonly back: readonly number[]; readonly later: number | undefined; readonly isOver: boolean
  readonly went: { readonly to: number; readonly was: number } | undefined
  /** Only now it was told that it went: "/" is looked at again. */
  readonly isNew: boolean
}
export type ToldNow = {
  /** Whether a role is watched: without one nothing is told. */
  readonly isTold: boolean; readonly time: number; readonly session: SessionForm | undefined
  /** The newest first. */
  readonly lines: readonly Line[]
  /** The seconds of the clock on the wall: so long, and no longer, each sentence stands. */
  readonly real: number
}
export const WENT_FOR = 60, OVER_FOR = 20
/** Reads what a page is told, each time it is told something. */
export const readsGoes = (): ((now: ToldNow) => Goes) => {
  const earlier = hearsEarlier()
  let heard: number | undefined, went: Goes['went'], wentAt = 0, offeredAfter: { readonly went: Goes['went'] } | undefined, goneAt: number | undefined
  return ({ isTold, time, session, lines, real }) => {
    const was = earlier(isTold ? time : undefined)
    let isNew = was !== undefined
    if (was !== undefined) went = { to: time, was }
    // Who sees "/" is told the line that did it, which says it of going forward again too; of one that was there when the page was opened nothing is said.
    if (isTold) {
      const last = lines.find(line => wentTo(line) !== undefined)
      if (heard !== undefined && last !== undefined && last.n > heard) went = wentTo(last), isNew = true
      heard = last?.n ?? 0
    }
    if (isNew) wentAt = real
    const later = session?.['goes forward to']
    if (later !== undefined) offeredAfter = { went }, goneAt = undefined
    // It went again, forward or further back or to a beginning: nothing is over.
    else if (offeredAfter !== undefined && offeredAfter.went !== went) offeredAfter = undefined
    else if (offeredAfter !== undefined && session !== undefined) goneAt ??= real
    return {
      back: offered(session?.['goes back to'], time), later, went: real - wentAt < WENT_FOR ? went : undefined, isNew,
      isOver: later === undefined && offeredAfter !== undefined && goneAt !== undefined && real - goneAt < OVER_FOR,
    }
  }
}

/** After so many milliseconds a page looks at "/" again: it tells every role the day and the speed (58), and is not held open by all. */
export const LOOKS_AGAIN = 60_000
