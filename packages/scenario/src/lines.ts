// What is written down: the lines of a session in one count, and those of its logs (62 to 65, 67).

import type { InCopy } from './copy.ts'
import { saidOf, tidy } from './data.ts'
import type { Requested } from './engine.ts'
import type { Line } from './form.ts'
import type { Inside } from './inside.ts'
import { isIn, scenarioOf } from './names.ts'
import { type Sees, fullNames, lineTold } from './rights.ts'
import { withIs } from './spec.ts'
import { marked, thatCount, undoneBy } from './undone.ts'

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
 *  in a look at a scenario it is in, its lines would hide all else. With no `since` the last that count (76); with `undone`, those that do
 *  not count and were written among them too. */
export const linesTold = (on: Inside, role: InCopy, sees: Sees, at: string, since?: number, undone = false): Line[] => {
  const read = sees(at) ? on.logs.read(at, since) : [], own = since === undefined ? thatCount(on.undone, on.lines) : on.lines.slice(after(on.lines, since)),
    logs = since === undefined ? thatCount(on.undone, read) : read
  const told = own.flatMap(line => (isIn(line.component, at) ? toldOne(on, line, role, sees) ?? [] : []))
  const all = logs.length === 0 ? told : [...told, ...(since === undefined ? logs.slice(-LAST) : logs).map(line => marked(on.undone, line))].sort((a, b) => a.n - b.n)
  if (since !== undefined) return all
  return undone && on.undone.length > 0 ? linesTold(on, role, sees, at, all.length < LAST ? -1 : all[all.length - LAST]!.n - 1) : all.slice(-LAST)
}
/** How many lines a look at a component tells where it names none. */
export const LAST = 20
/** A later refusal is told to whoever is told the line it refuses (100). */
export const toldOne = (on: Inside, line: Line, role: InCopy, sees: Sees): Line | undefined => {
  const told = lineTold(on.copy, line, role, sees, line.refuses === undefined ? line.from : on.lines.find(one => one.n === line.refuses)?.from)
  return told && marked(on.undone, told)
}

/** How much of what was written a keep of "/" takes along (72): all, the undone ones as undone; or the last so many seconds of those that count. */
export const chosen = ({ undone, time }: Inside, lines: readonly Line[], how: 'all' | 'none' | number): readonly Line[] =>
  how === 'all' ? lines : how === 'none' ? [] : lines.filter(line => line.time >= time - how && undoneBy(undone, line.n) === undefined)

/** Writes one line of the session, with the next number. */
export const addLine = (on: Inside, line: Omit<Line, 'n' | 'time'>, time = on.time): Line => {
  const whole = tidy<Line>({ n: next(on), time, ...line } as Line)
  on.lines.push(whole)
  cutLogs(on)
  return whole
}
/** What engines read of a line, with full names in what was sent. A request that a link passed on they read of both components. */
export const heardOf = (on: Inside, line: Line, more: { readonly carriedBy?: string; readonly request?: Requested }): void => {
  if (line.tried || line.action === undefined || line.answer === undefined) return
  const here = on.copy.get(line.component), answer = line.answer, tells = answer.done ? answer.tells : undefined,
    specs = saidOf(here?.definition.actions, line.action)?.with
  const one = {
    n: line.n, action: line.action, done: answer.done, component: line.component,
    with: more.request?.component === line.component ? more.request.with : fullNames(specs, withIs(specs, line.with),
      scenarioOf(line.component) ?? '/'),
    ...(line.from === undefined ? {} : { from: line.from }), ...(tells === undefined ? {} : { tells }),
      ...(more.carriedBy === undefined ? {} : { carriedBy: more.carriedBy }),
  }
  on.heard.push(one)
  const { request } = more
  if (request !== undefined && request.component !== line.component)
    on.heard.push({ ...one, component: request.component, action: request.action, with: request.with })
  if (request !== undefined && answer.done && (answer.time ?? 0) > line.time)
    on.carriedOut.push({ n: line.n, action: request.action, with: request.with })
}
