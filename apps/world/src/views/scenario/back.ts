// Setting a session back, as a page offers it (76): which of the times it kept itself a button takes, and when the page is told an
// earlier time than before. No page and no session in it.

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
/** The latest of the times after now: they are there from when a session was set back until it next keeps itself. */
export const forward = (goesBackTo: readonly number[] = [], now: number): number | undefined => goesBackTo.findLast(time => time > now)

/** Hears what `forward` gives and the time, and says whether going forward again was offered and is over: until the time comes to where it led,
 *  or everything starts again. */
export const hearsOver = (): ((later: number | undefined, time: number) => boolean) => {
  let last: number | undefined, was = 0
  return (later, time) => {
    if (later !== undefined) last = later
    else if (last !== undefined && (time >= last || time < was)) last = undefined
    was = time
    return later === undefined && last !== undefined
  }
}

/** Hears the time each time it is told, and gives what it was where it is earlier now. Undefined: nothing is told now. */
export const hearsEarlier = (): ((time: number | undefined) => number | undefined) => {
  let last: number | undefined
  return time => { const was = last; last = time; return time !== undefined && was !== undefined && time < was ? was : undefined }
}
/** After so many milliseconds a page looks at "/" again: it tells every role the day and the speed (58), and is not held open by all. */
export const LOOKS_AGAIN = 60_000
