// Setting a session back, as a page offers it (76): which of the times it kept itself a button takes, and when the page is told an
// earlier time than before. No page and no session in it.

export type Offered = { readonly minutes: number; readonly to: number }
/** What the buttons take: the latest time that is at least so many minutes before now. Where two would take the same time there is one,
 *  that of the most minutes. */
export const offered = (goesBackTo: readonly number[] = [], now: number): readonly Offered[] => {
  const all = [1, 5, 10].flatMap(minutes => { const to = goesBackTo.findLast(time => time <= now - minutes * 60); return to === undefined ? [] : [{ minutes, to }] })
  return all.filter((one, i) => all[i + 1]?.to !== one.to)
}
/** The latest of the times after now: they are there from when a session was set back until it next keeps itself. */
export const forward = (goesBackTo: readonly number[] = [], now: number): number | undefined => goesBackTo.findLast(time => time > now)

/** Hears the time each time it is told, and says whether it is earlier than before. Undefined: nothing is told now. */
export const hearsEarlier = (): ((time: number | undefined) => boolean) => {
  let last: number | undefined
  return time => { const is = time !== undefined && last !== undefined && time < last; last = time; return is }
}
/** After so many milliseconds a page looks at "/" again: it tells every role the day and the speed (58), and is not held open by all. */
export const LOOKS_AGAIN = 60_000
