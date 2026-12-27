// What goes out on one socket. A look that cannot be sent as fast as it changes is sent less often: what waits is laid together into one
// answer with all that differs since the last that was sent, and every line in it. It is as right as the answers one after the other.

import type { Answer, Done, Seen } from '@leitbild/scenario'

type Tree = { readonly [name: string]: unknown; readonly contains?: { readonly [name: string]: Tree | null } }
const byName = (x: unknown): x is Readonly<Record<string, unknown>> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** What two answers tell one after the other of a component, told at once. Undefined where one answer cannot say it: something is gone
 *  and there again, and what it had before would stay with whoever is told only the second. */
const treeOfBoth = (a: Tree, b: Tree): Tree | undefined => {
  const both: Record<string, unknown> = { ...a }
  for (const [name, now] of Object.entries(b)) {
    const was = a[name]
    if (name === 'contains') {
      const all: Record<string, Tree | null> = { ...a.contains }
      for (const [inner, told] of Object.entries(b.contains!)) {
        const before = all[inner], laid = told === null || before === undefined ? told : before === null ? undefined : treeOfBoth(before, told)
        if (laid === undefined) return undefined
        all[inner] = laid
      }
      both.contains = all
    } else if ((name === 'parameters' || name === 'variables') && byName(now)) {
      if (was === null) return undefined
      both[name] = byName(was) ? { ...was, ...now } : now
    } else both[name] = now
  }
  return both
}
const isTree = (seen: Done['seen']): seen is Seen => byName(seen)
/** Two later answers of one open look as one, or undefined where they stay two. */
export const together = (a: Answer, b: Answer): Answer | undefined => {
  if (!a.done || !b.done || a.cut !== undefined || b.cut !== undefined || !isTree(a.seen) || !isTree(b.seen)) return undefined
  const seen = treeOfBoth(a.seen as Tree, b.seen as Tree)
  return seen && { ...a, ...b, seen: seen as unknown as Seen, ...(a.written && b.written ? { written: [...a.written, ...b.written] } : {}) }
}

export type SendsGiven = {
  /** Whether what was sent last is on its way, so that more can go. */
  readonly isFree: () => boolean
  readonly send: (text: string) => void
  /** How many signs one answer has at most, and how many may wait. Where more wait, the socket is closed. */
  readonly answer: number
  readonly behind: number
  readonly close: () => void
}
export type Sends = {
  /** `later`: a later answer of an open look, which may be laid together with those beside it. */
  readonly tell: (answer: Answer, later: boolean) => void
  /** The socket may be free again. */
  readonly goOn: () => void
}
export const sendsOn = ({ isFree, send, answer: most, behind, close }: SendsGiven): Sends => {
  type Waits = { answer: Answer; signs: number; readonly later: boolean }
  const waits: Waits[] = []
  return {
    tell: (answer, later) => {
      const text = JSON.stringify(answer)
      if (waits.length === 0 && isFree()) return send(text)
      const last = waits.at(-1), both = last?.later && later ? together(last.answer, answer) : undefined
      // The signs of both are more than those of both together: counted anew only where that matters.
      const sum = (last?.signs ?? 0) + text.length, signs = both !== undefined && sum > most ? JSON.stringify(both).length : sum
      if (both !== undefined && signs <= most) last!.answer = both, last!.signs = signs
      else waits.push({ answer, signs: text.length, later })
      if (waits.reduce((all, one) => all + one.signs, 0) > behind) close()
    },
    goOn: () => { while (waits.length > 0 && isFree()) send(JSON.stringify(waits.shift()!.answer)) },
  }
}
