// How a number ran, as every chart of the page draws it: where its points lie in a picture. The monitor draws the hours of a forecast and what a station measured with it, and
// the card of a log what it wrote (Course.svelte). Pure: no page in it.

/** One number over time. `at`: in the unit its chart says times in. `is`: null from where it was not set. */
export type Course = { readonly name: string; readonly unit: string; readonly points: readonly { readonly at: number; readonly is: number | null }[] }
/** What was written holds until it is written anew, but not longer than `for`: whoever writes does so at least that often. After that nobody knows, and nothing is drawn.
 *  `from` and `until`: the time the picture covers. */
export type Held = { readonly for: number; readonly from: number; readonly until: number }
/** `runs`: each a line with no gap in it, as its points "x,y x,y". */
export type Drawn = { readonly runs: readonly string[]; readonly low: number; readonly high: number; readonly zero: number | undefined }

/** "next_1_hours.precipitation_amount" as words. */
export const asWords = (name: string): string => name.replaceAll(/[._-]+/g, ' ')
/** Where the points of a course lie in a picture so wide and so high: a course that does not change lies in the middle. Undefined: nothing of it is in that time. */
export const drawnIn = ({ points }: Course, wide: number, high: number, held?: Held): Drawn | undefined => {
  const begins = held?.from ?? points[0]?.at ?? 0, ends = held?.until ?? points.at(-1)?.at ?? 0, span = ends - begins || 1
  // Each number with the time to which it holds.
  const all = points.flatMap(({ at, is }, i) => { const to = held === undefined ? at : Math.min(points[i + 1]?.at ?? ends, at + held.for, ends); return is === null || at > ends || to < begins ? [] : [{ at: Math.max(at, begins), to, is }] })
  if (all.length === 0) return undefined
  // Not `Math.min(...all)`: a log may have more numbers than a call takes.
  const low = all.reduce((least, { is }) => Math.min(least, is), Infinity), top = all.reduce((most, { is }) => Math.max(most, is), -Infinity)
  const x = (at: number): number => +(((at - begins) / span) * wide).toFixed(1), y = (is: number): number => +(top === low ? high / 2 : high - ((is - low) / (top - low)) * high).toFixed(1)
  const runs: string[][] = []
  let last: number | undefined
  for (const { at, to, is } of all) {
    if (last === undefined || (held !== undefined && at > last)) runs.push([])
    runs.at(-1)!.push(`${x(at)},${y(is)}`, ...(to > at ? [`${x(to)},${y(is)}`] : []))
    last = to
  }
  return { runs: runs.map(run => run.join(' ')), low, high: top, zero: low < 0 && top > 0 ? y(0) : undefined }
}
