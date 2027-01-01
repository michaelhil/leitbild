// A hand on a machine: the controls that are moved now, and the requests that stay open while they are. Whatever is moved, a key, a stick or a lever the
// page draws, comes in by the name of its control; what it is for on the machine in hand, `levers.ts` says.
import { type Answer, type Data, type Named, same } from '@leitbild/scenario'
import type { HeldRequest } from './client.ts'
import { type InHand, type Keys, type Moved, SHIPPED, controlOf, heldBy, pressOf, reachOf } from './levers.ts'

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
  let hand: InHand | undefined, sets: readonly Keys[] = SHIPPED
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
    by: next => { anew(), sets = next },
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
 *  is one with Ctrl, Alt or the command key, nor Enter on a button. A window that is left, or is not seen any more, lets go. `isHere`: whether the keys are for this hand now, where a page has several. */
export const keysWork = (page: Window, { moves, off }: Pick<Hand, 'moves' | 'off'>, isHere: () => boolean = () => true): (() => void) => {
  const down = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') return off()
    if (!isHere() || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || isWritten(event.target)) return
    if (event.code === 'Enter' && event.target instanceof Element && event.target.closest('button, a, summary') !== null) return
    // With Shift a lever goes only half of its way.
    if (moves(controlOf(event.code), event.shiftKey ? 0.5 : 1)) event.preventDefault()
  }
  const up = (event: KeyboardEvent): void => { moves(controlOf(event.code), 0) }, left = (event: Event): void => { if (event.target === page) off() }, hidden = (): void => { if (page.document.hidden) off() }
  page.addEventListener('keydown', down), page.addEventListener('keyup', up), page.addEventListener('blur', left), page.document.addEventListener('visibilitychange', hidden)
  return () => { page.removeEventListener('keydown', down), page.removeEventListener('keyup', up), page.removeEventListener('blur', left), page.document.removeEventListener('visibilitychange', hidden), off() }
}

/** What a browser that calls a controller "standard" says at each place: its buttons, and its sticks, to the right and back above nought. */
const BUTTONS = ['button a', 'button b', 'button x', 'button y', 'left bumper', 'right bumper', 'left trigger', 'right trigger', 'button view', 'button menu', , , 'cross up', 'cross down', 'cross left', 'cross right'] as const
const AXES = [['left stick left', 'left stick right'], ['left stick up', 'left stick down'], ['right stick left', 'right stick right'], ['right stick up', 'right stick down']] as const
/** A stick that nobody touches does not stand quite in the middle: below this share of its way it is at rest. And it is read in steps, so that a hand that only
 *  trembles sends nothing. ms: how often it is read. */
const LOOSE = 0.15, STEP = 0.05, EACH = 50
const share = (x: number): number => (x <= LOOSE ? 0 : Math.round(Math.min(1, (x - LOOSE) / (1 - LOOSE)) / STEP) * STEP)
/** How far each control of a controller is moved. Pure. */
export const padMoved = ({ buttons, axes }: { readonly buttons: readonly { readonly value: number; readonly pressed: boolean }[]; readonly axes: readonly number[] }): Moved => new Map([
  ...BUTTONS.flatMap((name, n) => { const button = buttons[n]; return name === undefined || button === undefined ? [] : [[name, name.endsWith('trigger') ? share(button.value) : button.pressed ? 1 : 0] as const] }),
  ...AXES.flatMap(([less, more], n) => [[less, share(-(axes[n] ?? 0))] as const, [more, share(axes[n] ?? 0)] as const]),
])
/** A game controller works a hand, as long as its page is in front. `found` is told when the first is there, and when the last is gone: a browser shows one
 *  only after a button of it was pressed. */
export const padsWork = (page: Window, { moves }: Pick<Hand, 'moves'>, found: (is: boolean) => void = () => undefined, isHere: () => boolean = () => true): (() => void) => {
  let last: Moved = new Map(), is = false
  const every = page.setInterval(() => {
    const pad = page.document.hasFocus() ? [...page.navigator.getGamepads()].find(one => one?.connected === true && one.mapping === 'standard') : undefined, now: Moved = pad == null || !isHere() ? new Map() : padMoved(pad)
    if ((pad != null) !== is) found(is = pad != null)
    for (const control of new Set([...last.keys(), ...now.keys()])) { const far = now.get(control) ?? 0; if (far !== (last.get(control) ?? 0)) moves(control, far) }
    last = now
  }, EACH)
  return () => { page.clearInterval(every); for (const [control, far] of last) if (far > 0) moves(control, 0) }
}

const KEPT = 'keys'
/** One's own keys, as this browser keeps them for every page of this address. What cannot be read is left out, and says so once in the console. */
export const ownKeys = (store: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): { read(): readonly Keys[]; write(own: readonly Keys[]): void } => ({
  read: () => {
    try { const all: unknown = JSON.parse(store().getItem(KEPT) ?? '[]'); if (Array.isArray(all) && all.every(isKeys)) return all; throw new Error('it is no list of keys') }
    catch (error) { console.warn(`Your own keys cannot be read, so ours are used: ${String(error)}`); return [] }
  },
  write: own => { try { if (own.length === 0) store().removeItem(KEPT); else store().setItem(KEPT, JSON.stringify(own)) } catch { /* They hold in this page alone. */ } },
})
const isKeys = (x: unknown): x is Keys => {
  const one = x as Partial<Keys> | null, isWords = (y: unknown): boolean => Array.isArray(y) && y.every(word => typeof word === 'string')
  return typeof one === 'object' && one !== null && typeof one.label === 'string' && (one.for === undefined || isWords(one.for)) && typeof one.called === 'object' && typeof one.works === 'object' && one.works !== null && Object.values(one.works).every(isWords)
}
