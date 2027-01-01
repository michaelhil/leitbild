// What is written down: the lines of a session in one count, and those of its logs (62 to 65, 67).

import type { InCopy } from './copy.ts'
import { type Data, type Named, firstPlace, saidOf, tidy } from './data.ts'
import type { Line, UnderRelease } from './form.ts'
import type { Given, RequestSent } from './given.ts'
import type { CarriedOut, Heard, Inside } from './inside.ts'
import { bytesOf } from './limits.ts'
import { isIn, scenarioOf } from './names.ts'
import { type Sees, fullNames, lineTold } from './rights.ts'
import { withIs } from './spec.ts'
import { listed, marked, thatCount, undoneBy } from './undone.ts'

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
const after = (lines: readonly Line[], n: number): number => firstPlace(lines.length, place => lines[place]!.n > n)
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
/** From the line `first` on they are written under this release: what was said so far, and that where it is another. A server that does not know its own
 *  says so too, where another was named before. */
export const releasesFrom = (before: readonly UnderRelease[], first: number, stamps: Given['stamps']): readonly UnderRelease[] => {
  if (stamps === undefined) return before
  const stay = before.filter(one => one['first line'] < first)
  return stay.at(-1)?.release === stamps.release ? stay : [...stay, tidy<UnderRelease>({ 'first line': first, release: stamps.release })]
}
const bare = new WeakMap<Line, Line>()
/** A line as an engine reads it: with no word of the real time. The same line is the same one each time it is read. */
const withNoStamp = (line: Line): Line => {
  if (line['written at'] === undefined) return line
  const has = bare.get(line)
  if (has !== undefined) return has
  const { 'written at': _at, ...rest } = line
  bare.set(line, rest)
  return rest
}
/** The lines of a log that count, as its engine reads them: each only when it is asked for. */
export const linesForEngine = (on: Inside, engine: string): readonly Line[] => {
  const lines = thatCount(on.undone, on.logs.read(engine))
  return lines.length === 0 ? lines : listed(lines.length, place => withNoStamp(lines[place]!))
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

/** What is written down of what was sent with a request that was refused: all of it, or of much how it begins and how many signs it had. */
export const keptOfRefused = (on: Inside, sent: Named<Data> = {}): Named<Data> => {
  const most = on.given['a refusal keeps'] ?? Infinity, text = most === Infinity ? '' : JSON.stringify(sent)
  return text.length <= most ? sent : { 'begins with': text.slice(0, most), 'signs in all': text.length }
}
/** A line of the session itself, and what it has counts from then on: only so do its bytes stay counted. */
export const holdLine = (on: Inside, line: Line): void => { on.lines.push(line), on.linesHave += bytesOf(line) }
/** Writes a request and its answer as one line of the session, with the next number. Engines read of it, with full names in what was sent; a
 *  request that a link passed on they read of both components. */
export const addLine = (on: Inside, by: string, sent: RequestSent, { answer, through, request, carriedBy }: CarriedOut, time = on.time): Line => {
  const { component, from, action, once, tried } = sent, specs = saidOf(on.copy.get(component)?.definition.actions, action)?.with
  const said = answer.done ? sent.with ?? {} : keptOfRefused(on, sent.with), line = tidy<Line>({ n: next(on), time, component, by, from, action, with: said, answer, once, tried, through, 'written at': on.given.stamps?.now() })
  holdLine(on, line)
  cutLogs(on)
  if (tried) return line
  const one = tidy<Heard>({
    n: line.n, action, done: answer.done, component, from, tells: answer.done ? answer.tells : undefined, carriedBy,
    refused: answer.done ? undefined : { by, why: answer.why },
    with: request?.component === component ? request.with : fullNames(specs, withIs(specs, said), scenarioOf(component) ?? '/'),
  })
  on.heard.push(one)
  if (request === undefined) return line
  const { component: at, action: does, with: sentOn } = request
  if (at !== component) on.heard.push({ ...one, component: at, action: does, with: sentOn })
  if (answer.done && (answer.time ?? 0) > time) on.carriedOut.push({ n: line.n, action: does, with: sentOn })
  return line
}
