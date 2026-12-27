// What is written down: the lines of a session in one count, and those of its logs (62 to 65, 67).

import type { InCopy } from './copy.ts'
import type { Line } from './form.ts'
import type { Inside } from './inside.ts'
import { isIn } from './names.ts'
import { type Sees, lineTold } from './rights.ts'

/** Where the lines of the logs of one session lie: a port, so that a server can hold them outside memory. Lines are only added at
 *  the end and cut from the front. */
export type LogLines = {
  add(log: string, lines: readonly Line[]): void
  /** The lines of a log, in order: all, or those with a number above `since`. */
  read(log: string, since?: number): readonly Line[]
  /** Lines from before this time go. */
  cut(log: string, before: number): void
  /** So many lines of all logs together stay: the oldest go, by their numbers. */
  cutTo(most: number): void
  count(): number
  /** All of a log goes; with no name, of every log. */
  drop(log?: string): void
}
/** The first line with a number above `n`, in a list in the order of numbers. */
const after = (lines: readonly Line[], n: number): number => {
  let least = 0, most = lines.length
  while (least < most) { const middle = (least + most) >> 1; if (lines[middle]!.n > n) most = middle; else least = middle + 1 }
  return least
}
/** The lines of logs in memory. What is added and cut is carried out when the log is read next: so a list that was read holds
 *  until then, and is never copied. */
export const logLinesInMemory = (): LogLines => {
  const logs = new Map<string, { readonly lines: Line[]; more: Line[]; cut: number }>()
  const settled = (log: string): Line[] => {
    const held = logs.get(log)
    if (held === undefined) return []
    for (const line of held.more) held.lines.push(line)
    held.more = []
    let goes = 0
    while (goes < held.lines.length && held.lines[goes]!.time < held.cut) goes += 1
    if (goes > 0) held.lines.splice(0, goes)
    held.cut = -Infinity
    return held.lines
  }
  return {
    add: (log, lines) => { const held = logs.get(log) ?? { lines: [], more: [], cut: -Infinity }; logs.set(log, held); held.more.push(...lines) },
    read: (log, since) => { const all = settled(log); return since === undefined ? all : all.slice(after(all, since)) },
    cut: (log, before) => { const held = logs.get(log); if (held === undefined) return;
    if (held.more.some(line => line.time < before)) settled(log); held.cut = before },
    cutTo: most => {
      const all = [...logs.keys()].map(log => ({ lines: settled(log), goes: 0 }))
      for (let over = all.reduce((sum, { lines }) => sum + lines.length, 0) - most; over > 0; over -= 1) {
        let oldest: (typeof all)[number] | undefined
        for (const one of all) if (one.goes < one.lines.length && (oldest === undefined
          || one.lines[one.goes]!.n < oldest.lines[oldest.goes]!.n)) oldest = one
        oldest!.goes += 1
      }
      for (const { lines, goes } of all) if (goes > 0) lines.splice(0, goes)
    },
    count: () => [...logs.values()].reduce((sum, held) => sum + held.lines.length + held.more.length, 0),
    drop: log => { if (log === undefined) logs.clear(); else logs.delete(log) },
  }
}

export const lastLine = (lines: readonly Line[], is: (line: Line) => boolean): Line | undefined => {
  for (let i = lines.length - 1; i >= 0; i -= 1) if (is(lines[i]!)) return lines[i]
  return undefined
}
export const next = (on: Inside): number => (on.count += 1)
/** The lines of logs count against what the session holds: at the limit the oldest of them go, and never the session's own (68). */
export const cutLogs = (on: Inside): void => {
  const most = on.limits.lines
  if (most !== undefined && on.lines.length + on.logs.count() > most) on.logs.cutTo(Math.max(0, most - on.lines.length))
}
/** The lines of a component and of what is in it, as far as a role sees them (63). What a log wrote only a look at that log tells:
 *  in a look at a scenario it is in, its lines would hide all else. */
export const linesTold = (on: Inside, role: InCopy, sees: Sees, at: string, since?: number): Line[] => {
  const own = since === undefined ? on.lines : on.lines.slice(after(on.lines, since)), logs = sees(at) ? on.logs.read(at, since) : []
  const told = own.flatMap(line => (isIn(line.component, at) ? toldOne(on, line, role, sees) ?? [] : []))
  const all = logs.length === 0 ? told : [...told, ...(since === undefined ? logs.slice(-LAST) : logs)].sort((a, b) => a.n - b.n)
  return since === undefined ? all.slice(-LAST) : all
}
/** How many lines a look at a component tells where it names none. */
const LAST = 20
/** A later refusal is told to whoever is told the line it refuses (100). */
export const toldOne = (on: Inside, line: Line, role: InCopy, sees: Sees): Line | undefined =>
  lineTold(on.copy, line, role, sees, line.refuses === undefined ? line.from : on.lines.find(one => one.n === line.refuses)?.from)

/** How much of what was written a keep of "/" takes along (72). */
export const chosen = (lines: readonly Line[], how: 'all' | 'none' | number, time: number): readonly Line[] =>
  how === 'all' ? lines : how === 'none' ? [] : lines.filter(line => line.time >= time - how)
