// How a number ran before a display was opened: from the logs the session keeps, each a component that writes down variables as they were.
// It is read once, when a display opens, and again when the session went back; from then on the display holds what it is told. Of what no
// log keeps nothing is known from before, and its line begins where the display was opened.
import { type Answer, type Line, fullName, scenarioOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { type Before, type Drawn, type Row, WINDOW, ranBefore } from './readings.ts'

/** One look at a component, from a role that sees it, with the lines above a number, or with the last ones. */
export type LooksAt = (component: string, since?: number) => Promise<Answer>
/** The logs that write of what a display shows, by their full names. */
export const logsOf = (shown: string, all: ReadonlyMap<string, Held>): readonly string[] => [...all.values()].flatMap(({ name, of, parameters }) => {
  if (of?.replace(/#\d+$/, '') !== 'tools/log') return []
  const writes = (parameters?.of ?? []) as readonly string[]
  return writes.some(each => { const its = fullName(scenarioOf(name) ?? '/', each); return its !== undefined && (its === '/' || its === shown || its.startsWith(`${shown}/`) || shown.startsWith(`${its}/`)) }) ? [name] : []
})

/** The lines of a session have one count, so where a time stands in it is guessed, and doubled where that was too near; so often at most. */
const GUESSES = 5
/** An answer that would be too long is cut: it is asked on from there, so many times at most. */
const PIECES = 6
/** The lines above a number, the oldest first; not `isWhole`: there are more after the last of them. Undefined: it was refused. */
export const linesAbove = async (looks: LooksAt, log: string, since: number): Promise<{ readonly lines: readonly Line[]; readonly isWhole: boolean } | undefined> => {
  const lines: Line[] = []
  let next = since
  for (let piece = 0; piece < PIECES; piece += 1) {
    const answer = await looks(log, next)
    if (!answer.done) return undefined
    lines.push(...answer.written ?? [])
    const cut = Number(answer.cut?.after)
    if (answer.cut === undefined || !(cut > next)) return { lines, isWhole: true }
    next = cut
  }
  return { lines, isWhole: false }
}
/** The lines a log wrote in the last so many seconds, the oldest first. A look that names no number tells the last few, and how close they
 *  lie says how far back to ask. What cannot be read is left out: the lines are then fewer. */
export const linesBack = async (looks: LooksAt, log: string, seconds: number): Promise<readonly Line[]> => {
  const last = await looks(log), few = last.done ? last.written ?? [] : [], first = few[0]
  if (!last.done || first === undefined) return []
  const time = last.time ?? few.at(-1)!.time, end = last.n ?? few.at(-1)!.n, from = time - seconds
  let had = few, back = from <= 0 ? end : Math.ceil(1.25 * (end - first.n + 1) * seconds / Math.max(1, time - first.time))
  for (let guess = 0; guess < GUESSES && had[0]!.time >= from; guess += 1, back *= 2) {
    const since = Math.max(0, end - back), lines = (await linesAbove(looks, log, since))?.lines
    // Refused, or nothing older is there: the log is younger than that, or let it go.
    if (lines === undefined || lines.length === 0 || (guess > 0 && lines[0]!.n === had[0]!.n)) break
    had = lines
    if (since === 0) break
  }
  return had.filter(line => line.time >= from && line.undone === undefined)
}
/** For one display: called with each time it is told, it reads what ran before when the display opens and when the time went back, lays it
 *  under what is held in `before`, and says so. What is still on its way when the time goes back again is not laid. */
export const opensEarlier = (before: Before, laid: () => void): (time: number, looks: LooksAt | undefined, drawn: Drawn | undefined, rows: readonly Row[], shown: string, all: ReadonlyMap<string, Held>) => void => {
  let was = Infinity, reads = 0
  return (time, looks, drawn, rows, shown, all) => {
    const isAnew = time < was
    was = time
    if (!isAnew || looks === undefined) return
    const its = reads += 1
    void Promise.all(logsOf(shown, all).map(log => linesBack(looks, log, WINDOW))).then(lines => {
      if (its !== reads || lines.every(one => one.length === 0)) return
      ranBefore(drawn, rows, shown, lines.flat(), before)
      laid()
    }).catch(() => { /* The lines then begin where the display was opened. */ })
  }
}
