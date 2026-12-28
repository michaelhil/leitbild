// Another program that does the work of one engine (32). The definition names it, whoever runs the server has it, and the session
// holds it: it starts when the engine's code first calls for it, and it ends with that engine, whichever way that ends.

import type { Read } from './engine.ts'
import type { FileForm } from './form.ts'
import type { Given } from './given.ts'

export type HeldProgram = {
  readonly start: NonNullable<Read['program']>
  /** Why nothing more can come from it: it ended, and the session had not ended it. */
  readonly over: () => string | undefined
  /** Why it did not start, in words that are told as they are: they are no fault of the engine's code. */
  readonly notStarted: () => string | undefined
  /** Whether the engine's code waits for what it says next. */
  readonly isWaitedFor: () => boolean
  readonly end: () => Promise<void>
}
export const holdProgram = (named: FileForm, starts: Given['programs']): HeldProgram => {
  let runs: ReturnType<NonNullable<Given['programs']>> | undefined, over: string | undefined, not: string | undefined, hasEnded = false, waits = 0
  const begin: NonNullable<Given['programs']> = async (...one) => {
    if (starts === undefined) throw new Error(not = `This server has no program "${named.file}".`)
    const own = await starts(...one).catch((failure: unknown) => { throw new Error(not = failure instanceof Error ? failure.message : String(failure)) })
    void own.ended.then(last => { if (!hasEnded) over = `Its program ended by itself: ${last}` })
    return own
  }
  return {
    over: () => over,
    notStarted: () => not,
    isWaitedFor: () => waits > 0,
    start: Object.assign(async (which?: string, sent: readonly string[] = []) => {
      if (hasEnded) throw new Error('Its engine has ended, and so has its program.')
      const own = await (runs ??= begin(named, which, sent))
      return { file: named.file, send: own.send, next: async () => { waits += 1; try { return await own.next() } finally { waits -= 1 } } }
    }, { file: named.file }),
    // One that is just being started is waited for: nothing of it stays behind.
    end: async () => { hasEnded = true; await (await runs?.catch(() => undefined))?.end() },
  }
}
