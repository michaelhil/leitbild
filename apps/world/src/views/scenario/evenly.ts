// A hand moves faster than there is any use in telling: of what it does within `ms` only the last is sent.
import type { Data, Named } from '@leitbild/scenario'
import type { HeldRequest } from '@leitbild/view'

export const evenly = (held: HeldRequest, ms = 80): HeldRequest => {
  let next: Named<Data> | undefined, waits: ReturnType<typeof setTimeout> | undefined
  const send = (): void => { waits = undefined; if (next !== undefined) held.change(next), next = undefined }
  return {
    change: sent => { next = sent; waits ??= setTimeout(send, ms) },
    // What came last is sent before it ends: that is what is written down (105).
    close: () => { clearTimeout(waits); send(); held.close() },
  }
}

/** Draws when it is told, and rests after each drawing for at least `ms`, and twice as long as the drawing took: what it is told meanwhile
 *  is drawn once, at the end of the rest. A server may tell more than a page can draw, and a page that draws all of it answers no hand. */
export const inTurn = (draw: () => Promise<void>, ms = 80): { told(): void; end(): void } => {
  let is: 'still' | 'rests' | 'waits' | 'over' = 'still'
  const draws = async (): Promise<void> => {
    is = 'rests'
    const from = performance.now()
    try { await draw() } finally { setTimeout(rested, Math.max(ms, 2 * (performance.now() - from))) }
  }
  const rested = (): void => { if (is === 'waits') void draws(); else if (is === 'rests') is = 'still' }
  return { told: () => { if (is === 'still') void draws(); else if (is === 'rests') is = 'waits' }, end: () => { is = 'over' } }
}
