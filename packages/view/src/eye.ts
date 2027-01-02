// The eye of a view as a thing in hand: what it can do stands in `input/eye.json` in the words of every definition, so one's keys, a controller and
// "Set up controls" work it as they work a machine. It is moved in each picture, as far as what is held says; a page with no session has it too.
import { type ActionSpec, type Definition, type Named } from '@leitbild/scenario'
import eyeIs from '../input/eye.json' with { type: 'json' }
import { asksSetUp, devicesMoved, devicesOf, isInHand, isTaken, sinceRest } from './hand.ts'
import { type InHand, type Keys, type Moved, controlOf, heldBy, pressOf, reachOf, worksOf } from './levers.ts'

const ACTIONS = (eyeIs as unknown as Definition).actions!, MOVES = ACTIONS.move!.with!
/** How each way of moving is held, from -1 to 1: to the left, ahead, up and nearer are above nought. */
export type EyeMove = 'ahead' | 'aside' | 'up' | 'turn' | 'tilt' | 'near' | 'lean'
export type EyeMoves = { readonly [move in EyeMove]: number } & { readonly faster: boolean }
/** What this view can do, as something in hand. `can`: of the movements and the actions of `input/eye.json` those that it has. `more`: what this page alone
 *  has. `isAlone`: nothing that could be driven is in hand beside it. */
export const eyeInHand = (can: readonly (EyeMove | 'faster' | 'show all' | 'next place' | 'place before' | 'other kind')[], isAlone = true, more: Named<ActionSpec> = {}): InHand => {
  const has = (name: string): boolean => (can as readonly string[]).includes(name), of = <T>(all: Named<T>): Named<T> => Object.fromEntries(Object.entries(all).filter(([name]) => has(name)))
  return { works: worksOf('view', { move: { ...ACTIONS.move!, with: of(MOVES) }, ...of(ACTIONS), ...more }, undefined, '', true), ofs: isAlone ? ['view', 'view alone'] : ['view'] }
}
export type EyeGiven = {
  /** What is in hand now; of it only what the eye does is done here. */
  hand(): InHand
  /** One's own keys before ours, as they are now. */
  sets(): readonly Keys[]
  /** Called for each picture while something is held: move the eye so far for so many seconds. */
  steers(moves: EyeMoves, seconds: number): void
  presses(action: string): void
  /** How far the controls of the devices are moved, for a page that reads them by itself; else they are read here. Undefined: they are not for this page now. */
  reads?(): Moved | undefined
  /** Opens "Set up controls": "?" and the Menu button of a controller ask for it, whatever one's keys are. */
  opens?(): void
  /** Whether this key, or what a device says, is for the view now. */
  isHere?(event?: KeyboardEvent): boolean
}
/** Where keys belong to what has the focus: somebody writes, chooses in a list or moves a slider, a border or a tab. */
const OWN = 'input, textarea, select, iframe, [contenteditable="true"], [role="slider"], [role="separator"], [role="menu"], [role="menubar"], [role="listbox"], [role="tablist"], [role="radiogroup"], [role="tree"], [role="grid"]'
/** Opens "Set up controls" where nothing can be paused. */
const MENU = 'button menu'
/** A button or a link has these two keys for itself. */
const PRESSES = /^(Enter|Space)$/

/** A device that nobody touches is looked at this often, ms, and no picture is asked for. And the first step of what was just pressed is as long as it is down by then, s, but at least
 *  one picture of an ordinary screen and at most `MOST`, as every step is. */
const LOOKS = 50, FIRST = 1 / 60, MOST = 0.05

/** Keys and devices work the eye, until what is given back is called. Pictures are asked for only while something is held: who has a controller plugged in and
 *  leaves it alone has a page that rests. A key that was let go before the next picture still moves the eye by one step. */
export const eyeWorks = (page: Window, { hand, sets, steers, presses, reads, opens, isHere = () => true }: EyeGiven): (() => void) => {
  const { document } = page, keys = new Map<string, number>(), /** Pressed since the last picture, and those of them that are up again. */ fresh = new Set<string>(), over = new Set<string>(), rest = sinceRest()
  let frame = 0, timer = 0, at = 0, isFirst = true, was = new Set<string>()
  const isAsked = (): boolean => document.querySelector('dialog[open]') !== null, isOfEye = (control: string): boolean => !isTaken(control) && reachOf(control, hand(), sets())?.work.component === 'view'
  const devices = (): Moved | undefined => (reads !== undefined ? reads() : !isHere() || !document.hasFocus() || document.activeElement?.tagName === 'IFRAME' ? undefined : devicesMoved(devicesOf([...page.navigator.getGamepads()])))
  const isThere = (): boolean => [...page.navigator.getGamepads()].some(one => one?.connected === true)
  const pressed = (control: string): void => { if (isTaken(control)) return; if (opens !== undefined && control === MENU) return opens(); const press = pressOf(control, hand(), sets()); if (press?.component === 'view') presses(press.action) }
  const movedNow = (): Moved => { const read = devices(); if (read === undefined || isAsked()) { rest.anew(); return new Map() } return rest.of(read) }
  const isAny = (moved: Moved): boolean => [...moved.values()].some(far => far > 0)
  const rests = (): void => { timer = isThere() ? page.setTimeout(looks, LOOKS) : 0 }
  const looks = (): void => { timer = 0; if (isAny(movedNow())) starts(); else rests() }
  const tick = (now: number): void => {
    const moved = movedNow()
    // A stick is pushed through half of its way before it counts as a press.
    const down = new Set([...moved].filter(([, far]) => far > 0.5).map(([control]) => control))
    for (const control of down) if (!was.has(control)) pressed(control)
    was = down
    const held = heldBy(new Map([...moved, ...keys].filter(([control]) => !isTaken(control))), hand(), sets()).find(({ component, action }) => component === 'view' && action === 'move')?.sent
    const seconds = Math.min(MOST, Math.max(isFirst ? FIRST : 0, (now - at) / 1000))
    at = now, isFirst = false
    if (held !== undefined && seconds > 0) { const far = (name: EyeMove): number => Number(held[name] ?? 0); steers({ ahead: far('ahead'), aside: far('aside'), up: far('up'), turn: far('turn'), tilt: far('tilt'), near: far('near'), lean: far('lean'), faster: held.faster === true }, seconds) }
    fresh.clear()
    for (const control of over) keys.delete(control)
    over.clear()
    if (keys.size > 0 || isAny(moved)) frame = page.requestAnimationFrame(tick); else frame = 0, rests()
  }
  const starts = (): void => { if (frame !== 0) return; page.clearTimeout(timer), timer = 0, at = page.performance.now(), isFirst = true, frame = page.requestAnimationFrame(tick) }
  const off = (): void => { keys.clear(), fresh.clear(), over.clear() }
  const down = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') return off()
    // With a machine in hand its own panel opens, which has the keys of the view beside it.
    if (opens !== undefined && !isInHand() && isHere(event) && asksSetUp(page, event)) return event.preventDefault(), off(), opens()
    const target = event.target as Element | null, control = controlOf(event.code)
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || isAsked() || !isHere(event) || typeof target?.closest === 'function' && (target.closest(OWN) !== null || (PRESSES.test(event.code) && target.closest('button, a, summary') !== null))) return
    if (!isOfEye(control)) return
    event.preventDefault()
    if (event.repeat || (keys.has(control) && !over.delete(control))) return
    pressed(control), keys.set(control, 1), fresh.add(control), starts()
  }
  const up = (event: KeyboardEvent): void => { const control = controlOf(event.code); if (fresh.has(control)) over.add(control); else keys.delete(control) }, left = (event: Event): void => { if (event.target === page) off() }, hidden = (): void => { if (document.hidden) off() }
  page.addEventListener('keydown', down), page.addEventListener('keyup', up), page.addEventListener('blur', left), document.addEventListener('visibilitychange', hidden), page.addEventListener('gamepadconnected', starts)
  starts()
  return () => { page.removeEventListener('gamepadconnected', starts), page.cancelAnimationFrame(frame), page.clearTimeout(timer), page.removeEventListener('keydown', down), page.removeEventListener('keyup', up), page.removeEventListener('blur', left), document.removeEventListener('visibilitychange', hidden), off() }
}
