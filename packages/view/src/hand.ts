// A hand on a machine: the controls that are moved now, and the requests that stay open while they are. Whatever is moved, a key, a stick or a lever the
// page draws, comes in by the name of its control; what it is for on the machine in hand, `levers.ts` says.
import { type Answer, type Data, type Named, same } from '@leitbild/scenario'
import type { HeldRequest } from './client.ts'
import { DRAWN, type InHand, type Keys, type Moved, SHIPPED, controlOf, heldBy, pressOf, reachOf } from './levers.ts'

export type HandGiven = {
  /** Opens a request that stays open. `hears` is told its answers. */
  opens(component: string, action: string, sent: Named<Data>, hears: (answer: Answer) => void): HeldRequest
  /** One press: a request that ends at once. */
  presses(component: string, action: string, sent: Named<Data> | undefined): void
  refused(answer: Answer): void
  /** What is moved is otherwise now, for whoever draws it. */
  changed?(moved: Moved): void
}
export type Hand = {
  /** Another thing is in hand, or nothing. All levers are let go; a control that is moved now does nothing until it was let go once. */
  takes(hand: InHand | undefined): void
  /** Other key sets, one's own before ours. */
  by(sets: readonly Keys[]): void
  /** A control is moved so far, 0 to 1. Whether it is for anything here: then the page leaves it alone. */
  moves(control: string, far: number): boolean
  /** Everything is let go. */
  off(): void
}
export const createHand = (given: HandGiven): Hand => {
  let hand: InHand | undefined, sets: readonly Keys[] = [DRAWN, ...SHIPPED]
  const moved = new Map<string, number>(), silent = new Set<string>(), open = new Map<string, { readonly request: HeldRequest; sent: Named<Data> }>()
  const tell = (): void => {
    const now = new Map((hand === undefined ? [] : heldBy(new Map([...moved].filter(([control]) => !silent.has(control))), hand, sets)).map(one => [`${one.component}\n${one.action}`, one]))
    for (const [key, { request }] of [...open]) if (!now.has(key)) open.delete(key), request.close()
    for (const [key, { component, action, sent }] of now) {
      const before = open.get(key)
      if (before !== undefined) { if (!same(before.sent, sent)) before.sent = sent, before.request.change(sent); continue }
      let isOver = false
      const request = given.opens(component, action, sent, answer => {
        if (answer.done || isOver) return
        isOver = true
        // The next move opens another.
        if (open.get(key)?.request === request) open.delete(key), request.close()
        given.refused(answer)
      })
      if (isOver) request.close(); else open.set(key, { request, sent })
    }
    given.changed?.(moved)
  }
  const off = (): void => { moved.clear(), silent.clear(), tell() }
  /** What is down when the hand changes is silent until it is up. */
  const anew = (): void => { for (const control of moved.keys()) silent.add(control); tell() }
  return {
    takes: next => { anew(), hand = next },
    by: next => { anew(), sets = [DRAWN, ...next] },
    moves: (control, far) => {
      const isFor = hand !== undefined && reachOf(control, hand, sets) !== undefined, was = moved.get(control) ?? 0
      if (far <= 0) { silent.delete(control); if (moved.delete(control)) tell(); return isFor }
      if (!isFor || was === far) return isFor
      moved.set(control, far)
      if (was === 0) { const press = pressOf(control, hand!, sets); if (press !== undefined) given.presses(press.component, press.action, press.sent) }
      tell()
      return true
    },
    off,
  }
}

/** Somebody writes there. */
const isWritten = (at: EventTarget | null): boolean => at instanceof Element && at.closest('textarea, select, input:not([type="range"]), [contenteditable="true"]') !== null
/** The keys of a page work a hand, until what is given back is called. Escape lets go of everything first, whatever else it does. What is written is no key, nor
 *  is one with Ctrl, Alt or the command key, nor Enter on a button. A window that is left, or is not seen any more, lets go. */
export const keysWork = (page: Window, { moves, off }: Pick<Hand, 'moves' | 'off'>): (() => void) => {
  const down = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') return off()
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || isWritten(event.target)) return
    if (event.code === 'Enter' && event.target instanceof Element && event.target.closest('button, a, summary') !== null) return
    if (moves(controlOf(event.code), 1)) event.preventDefault()
  }
  const up = (event: KeyboardEvent): void => { moves(controlOf(event.code), 0) }, left = (event: Event): void => { if (event.target === page) off() }, hidden = (): void => { if (page.document.hidden) off() }
  page.addEventListener('keydown', down), page.addEventListener('keyup', up), page.addEventListener('blur', left), page.document.addEventListener('visibilitychange', hidden)
  return () => { page.removeEventListener('keydown', down), page.removeEventListener('keyup', up), page.removeEventListener('blur', left), page.document.removeEventListener('visibilitychange', hidden), off() }
}
