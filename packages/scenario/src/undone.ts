// Which lines do not count now (76): those the session was set back over. What was written stays as it is; the session holds from which
// number to which, and which line did it, and says it with each line it tells.

import type { Line } from './form.ts'

/** From one number to another, in their order and none over another: the lines a `set` made undone. `by`: the number of its line. */
export type Undone = readonly { readonly first: number; readonly last: number; readonly by: number }[]

export const undoneBy = (undone: Undone, n: number): number | undefined => {
  let least = 0, most = undone.length
  while (least < most) { const middle = (least + most) >> 1; if (undone[middle]!.last < n) least = middle + 1; else most = middle }
  const one = undone[least]
  return one !== undefined && one.first <= n ? one.by : undefined
}
/** As a line is told and written: with the number of the line that made it undone, and with none where it counts. */
export const marked = (undone: Undone, line: Line): Line => {
  const by = undoneBy(undone, line.n)
  return by === undefined ? line : { ...line, undone: by }
}
export const allMarked = (undone: Undone, lines: readonly Line[]): readonly Line[] => (undone.length === 0 ? lines : lines.map(line => marked(undone, line)))
/** Lines as they were written, and what they said of being undone: so a session that rested has it again. */
export const readUndone = (lines: readonly Line[]): Undone => {
  const out: { first: number; last: number; by: number }[] = []
  let goesOn = false
  for (const { n, undone: by } of [...lines].sort((a, b) => a.n - b.n)) {
    const last = out[out.length - 1]
    if (by === undefined) goesOn = false
    else if (goesOn && last!.by === by) last!.last = n
    else out.push({ first: n, last: n, by }), goesOn = true
  }
  return out
}
export const unmarked = (lines: readonly Line[]): Line[] => lines.map(({ undone: _undone, ...line }) => line)

/** Whether a line is of "/" set to a definition: such a line always counts. */
const setsAnew = ({ component, action, with: sent, answer, tried }: Line): boolean =>
  component === '/' && action === 'set' && sent?.of !== undefined && answer?.done === true && tried === undefined
/** What a `set` goes back over. `was`: what was undone before; `kept`: the last line when that was kept to which it is set. */
export type Over = { readonly was: Undone; readonly kept: number }
/** Up to `kept` a line counts as it did then: one made undone by a later line counts again. After it, up to `till`, none counts. */
export const wentOver = ({ was, kept }: Over, lines: readonly Line[], till: number, by: number): Undone => {
  const stay = was.flatMap(one => (one.by <= kept ? [one] : one.last <= kept ? [] : [{ ...one, first: Math.max(one.first, kept + 1) }]))
  const taken = [...stay, ...lines.filter(line => line.n > kept && line.n <= till && setsAnew(line)).map(({ n }) => ({ first: n, last: n, by: undefined }))]
    .sort((a, b) => a.first - b.first)
  const out: { first: number; last: number; by: number }[] = []
  let next = kept + 1
  for (const one of [...taken, { first: till + 1, last: till + 1, by: undefined }]) {
    if (one.first > next) out.push({ first: next, last: one.first - 1, by })
    if (one.by !== undefined) out.push({ ...one, by: one.by })
    next = Math.max(next, one.last + 1)
  }
  return out
}

/** A list that reads each line when it is asked for: a log may lie on disk, and an engine looks at its first and its last at each step. */
const listed = (length: number, at: (place: number) => Line): readonly Line[] => {
  const isPlace = (name: string | symbol): name is string => typeof name === 'string' && /^\d+$/.test(name)
  return new Proxy<Line[]>([], {
    get: (list, name) => (name === 'length' ? length : !isPlace(name) ? Reflect.get(list, name) : Number(name) < length ? at(Number(name)) : undefined),
    has: (list, name) => (isPlace(name) ? Number(name) < length : Reflect.has(list, name)),
  })
}
/** The lines that count, of a list in the order of numbers. */
export const thatCount = (undone: Undone, lines: readonly Line[]): readonly Line[] => {
  if (undone.length === 0 || lines.length === 0) return lines
  /** The place of the first line with this number or a later one. */
  const from = (n: number): number => {
    let least = 0, most = lines.length
    while (least < most) { const middle = (least + most) >> 1; if (lines[middle]!.n >= n) most = middle; else least = middle + 1 }
    return least
  }
  const parts: { readonly start: number; readonly end: number; readonly at: number }[] = []
  let start = 0, length = 0
  const add = (end: number): void => { if (end > start) parts.push({ start, end, at: length }), length += end - start }
  for (const { first, last } of undone) add(from(first)), start = from(last + 1)
  add(lines.length)
  return length === lines.length ? lines : listed(length, place => {
    let i = parts.length - 1
    while (parts[i]!.at > place) i -= 1
    return lines[parts[i]!.start + place - parts[i]!.at]!
  })
}
