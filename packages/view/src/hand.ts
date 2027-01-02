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
  /** Whether a control is for anything in hand. */
  isFor(control: string): boolean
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
  const isFor: Hand['isFor'] = control => hand !== undefined && reachOf(control, hand, sets) !== undefined
  return {
    isFor,
    takes: next => { anew(), hand = next },
    by: next => { anew(), sets = next },
    moves: (control, far) => {
      const isOurs = isFor(control), was = moved.get(control) ?? 0
      if (far <= 0) { silent.delete(control); if (moved.delete(control)) tell(); return isOurs }
      // What is down and for nothing stays so until it was let go, also when something it is for comes into hand meanwhile.
      if (!isOurs) silent.add(control)
      if (!isOurs || was === far || silent.has(control)) return isOurs
      moved.set(control, far)
      if (was === 0) { const press = pressOf(control, hand!, sets); if (press !== undefined) given.presses(press.component, press.action, press.sent) }
      tell()
      return true
    },
    off,
  }
}

/** The hands that work on this page now, each by itself. */
const atWork = new Set<{ readonly isHere: () => boolean; readonly takes: (control: string) => boolean }>()
/** Whether a machine in hand on this page has this control now: then no view moves by it. */
export const isTaken = (control: string): boolean => [...atWork].some(({ isHere, takes }) => isHere() && takes(control))
/** Whether the keys of this page work a machine in hand now. */
export const isInHand = (): boolean => [...atWork].some(({ isHere }) => isHere())

/** Whose the keys are where a page has several things in hand: of the one that was used last, and before any was, of the one that came first. */
export type Turn = { has(): boolean; takes(): void; ends(): void }
const turns: { readonly told: (has: boolean) => void }[] = []
/** `told` is told at once, and then whenever it has the keys and when it has them no more. */
export const turnOf = (told: (has: boolean) => void): Turn => {
  const one = { told }, passes = (does: () => void): void => { const was = turns[0]; does(); const now = turns[0]; if (was === now) return; if (was !== undefined && turns.includes(was)) was.told(false); now?.told(true) }
  const out = (): void => { const at = turns.indexOf(one); if (at >= 0) turns.splice(at, 1) }
  turns.push(one), told(turns[0] === one)
  return { has: () => turns[0] === one, takes: () => passes(() => { out(), turns.unshift(one) }), ends: () => passes(out) }
}

/** Somebody writes there, or chooses in a list. */
const isWritten = (at: EventTarget | null): boolean => at instanceof Element && at.closest('textarea, select, input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]), [contenteditable="true"]') !== null
/** What has the focus is worked by this key itself: a button by Enter and Space, a slider or a list by the arrows. Every other key goes on to what is in hand. */
const isItsOwn = (at: EventTarget | null, code: string): boolean => at instanceof Element && (
  /^(Enter|Space)$/.test(code) && at.closest('button, a, summary, input, [role="button"], [role="slider"], [role="menu"], [role="menubar"], [role="listbox"], [role="tablist"], [role="radiogroup"], [role="tree"], [role="grid"]') !== null ||
  /^(Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down))$/.test(code) && at.closest('input, [role="slider"], [role="separator"], [role="menu"], [role="menubar"], [role="listbox"], [role="tablist"], [role="radiogroup"], [role="tree"], [role="grid"]') !== null)
/** While a dialog is open, keys and devices are its own. */
const isAsked = ({ document }: Window): boolean => document.querySelector('dialog[open]') !== null
/** A "?" that asks for "Set up controls": by what is typed, as it lies on another key on every keyboard. */
export const asksSetUp = (page: Window, event: KeyboardEvent): boolean => event.key === '?' && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey && !isWritten(event.target) && !isAsked(page)
/** The keys of a page work a hand, until what is given back is called. Escape lets go of everything first, whatever else it does. What is written is no key, nor
 *  is one with Ctrl, Alt or the command key, nor Enter on a button. A window that is left, or is not seen any more, lets go. `isHere`: whether the keys are for this hand now, where a page has several. `isLeverOf`: whether what has the focus is a lever of this hand itself, which has no key of its own but Enter. */
export const keysWork = (page: Window, { moves, off, isFor: isOfHand }: Pick<Hand, 'moves' | 'off' | 'isFor'>, isHere: () => boolean = () => true, isLeverOf: (at: Element) => boolean = () => false): (() => void) => {
  const one = { isHere, takes: isOfHand }
  atWork.add(one)
  let isLever = false
  const down = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') return off()
    if (!isHere() || isAsked(page) || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || isWritten(event.target)) return
    if (isItsOwn(event.target, event.code) && (event.code === 'Enter' || !isLeverOf(event.target as Element))) return
    const isShift = event.code.startsWith('Shift')
    // With Shift a lever goes only half of its way, where Shift itself is for nothing.
    const isFor = moves(controlOf(event.code), event.shiftKey && !isShift && !isLever ? 0.5 : 1)
    if (isShift) isLever = isFor
    if (isFor) event.preventDefault()
  }
  const up = (event: KeyboardEvent): void => { if (event.code.startsWith('Shift')) isLever = false; moves(controlOf(event.code), 0) }, left = (event: Event): void => { if (event.target === page) off() }, hidden = (): void => { if (page.document.hidden) off() }
  // Who begins to write lets go of the levers: the key that is down is the text's from then on.
  const writes = (event: Event): void => { if (isWritten(event.target)) off() }
  page.addEventListener('focusin', writes), page.addEventListener('keydown', down), page.addEventListener('keyup', up), page.addEventListener('blur', left), page.document.addEventListener('visibilitychange', hidden)
  return () => { atWork.delete(one), page.removeEventListener('focusin', writes), page.removeEventListener('keydown', down), page.removeEventListener('keyup', up), page.removeEventListener('blur', left), page.document.removeEventListener('visibilitychange', hidden), off() }
}

/** What a browser that calls a controller "standard" says at each place: its buttons, and its sticks, to the right and back above nought. */
const BUTTONS = ['button a', 'button b', 'button x', 'button y', 'left bumper', 'right bumper', 'left trigger', 'right trigger', 'button view', 'button menu', 'left stick in', 'right stick in', 'cross up', 'cross down', 'cross left', 'cross right'] as const
const AXES = [['left stick left', 'left stick right'], ['left stick up', 'left stick down'], ['right stick left', 'right stick right'], ['right stick up', 'right stick down']] as const
/** A stick that nobody touches does not stand quite in the middle: below this share of its way it is at rest. And it is read in steps, so that a hand that only
 *  trembles sends nothing. ms: how often it is read. */
const LOOSE = 0.15, STEP = 0.05, EACH = 50
const share = (x: number): number => (x <= LOOSE ? 0 : Math.round(Math.min(1, (x - LOOSE) / (1 - LOOSE)) / STEP) * STEP)
/** How far each control of a controller is moved. Pure. */
export const padMoved = ({ buttons, axes }: { readonly buttons: readonly { readonly value: number; readonly pressed: boolean }[]; readonly axes: readonly number[] }): Moved => new Map([
  ...BUTTONS.flatMap((name, n) => { const button = buttons[n]; return button === undefined ? [] : [[name, name.endsWith('trigger') ? share(button.value) : button.pressed ? 1 : 0] as const] }),
  ...AXES.flatMap(([less, more], n) => [[less, share(-(axes[n] ?? 0))] as const, [more, share(axes[n] ?? 0)] as const]),
])
/** A game controller, a stick or a panel, as the browser shows it. `id`: its numbers ("1234:abcd"), the same wherever it is plugged in; of a browser that
 *  tells none, its name. `known`: whether its buttons are in the order that the lists of controllers name. */
export type Device = { readonly id: string; readonly called: string; readonly known: boolean; readonly buttons: readonly { readonly value: number; readonly pressed: boolean }[]; readonly axes: readonly number[] }
export const devicesOf = (pads: readonly (Gamepad | null)[]): readonly Device[] => pads.flatMap(pad => {
  if (pad?.connected !== true) return []
  const [, maker, model] = /Vendor: (\w{4}) Product: (\w{4})/.exec(pad.id) ?? /^(\w{4})-(\w{4})-/.exec(pad.id) ?? []
  const called = pad.id.replace(/\s*\((?:STANDARD GAMEPAD )?Vendor:.*\)$/, '').replace(/^\w{4}-\w{4}-/, '').trim()
  return [{ id: maker === undefined ? called : `${maker}:${model}`.toLowerCase(), called, known: pad.mapping === 'standard', buttons: pad.buttons, axes: pad.axes }]
})
/** The control that a button of a device is which no list names, its buttons counted from 1. */
export const buttonOf = ({ id }: Pick<Device, 'id'>, n: number): string => `${id} button ${n + 1}`
/** The control that the button at this place is. Undefined: the lists name none there. */
export const controlOn = (one: Pick<Device, 'id' | 'known'>, n: number): string | undefined => (one.known ? BUTTONS[n] : buttonOf(one, n))
/** How far every control of these devices is moved: of the first controller that the lists name its sticks and buttons, of all others their buttons. Of those
 *  no list says what an axis is, nor where it rests, so they work nothing. */
export const devicesMoved = (devices: readonly Device[]): Moved => {
  const first = devices.find(({ known }) => known)
  return new Map([...(first === undefined ? [] : padMoved(first)), ...devices.filter(one => !one.known && /^[0-9a-f]{4}:[0-9a-f]{4}$/.test(one.id)).flatMap(one => one.buttons.map(({ pressed }, n) => [buttonOf(one, n), pressed ? 1 : 0] as const))])
}
/** What was let go at least once since it began to read, of what is moved: a stick that is held and a switch that stands on when a page comes to the front move
 *  nothing until they were let go. A device that is gone begins anew, as the press that wakes it does nothing else. */
export const sinceRest = (): { of(now: Moved): Moved; anew(): void } => {
  const rested = new Set<string>()
  return { of: now => { for (const control of rested) if (!now.has(control)) rested.delete(control); return new Map([...now].map(([control, far]) => { if (far <= 0) rested.add(control); return [control, rested.has(control) ? far : 0] })) }, anew: () => rested.clear() }
}
/** Controllers and other devices work a hand, as long as their page is in front, no frame in it has the focus and no dialog is open. `found` is told when the
 *  first controller is there, and when the last is gone: a browser shows one only after a button of it was pressed. */
export const padsWork = (page: Window, { moves }: Pick<Hand, 'moves'>, found: (is: boolean) => void = () => undefined, isHere: () => boolean = () => true): (() => void) => {
  let last: Moved = new Map(), is = false
  const rest = sinceRest(), every = page.setInterval(() => {
    const { document } = page, devices = document.hasFocus() && document.activeElement?.tagName !== 'IFRAME' ? devicesOf([...page.navigator.getGamepads()]) : undefined, isThere = devices === undefined ? is : devices.some(({ known }) => known)
    if (isThere !== is) found(is = isThere)
    const isFor = devices !== undefined && !isAsked(page) && isHere(), now: Moved = isFor ? rest.of(devicesMoved(devices)) : new Map()
    if (!isFor) rest.anew()
    for (const control of new Set([...last.keys(), ...now.keys()])) { const far = now.get(control) ?? 0; if (far !== (last.get(control) ?? 0)) moves(control, far) }
    last = now
  }, EACH)
  return () => { page.clearInterval(every); for (const [control, far] of last) if (far > 0) moves(control, 0) }
}

const KEPT = 'keys', NAMES = 'device names'
type Kept = Pick<Window, 'localStorage' | 'addEventListener' | 'removeEventListener'>
export type OwnKeys = {
  read(): readonly Keys[]
  /** A change, made on what is kept at this moment: another window may have changed it since. What is given back takes back this change and no other. */
  change(how: (own: readonly Keys[]) => readonly Keys[]): () => void
  /** Whether the browser keeps what was changed last. Where it keeps nothing, it holds in this page alone. */
  isKept(): boolean
  /** Told after every change, in this window or in another one. */
  heard(told: () => void): () => void
}
const hears = new Set<() => void>()
/** One's own keys, as this browser keeps them for every page of this address. What this page cannot read is left out and kept: a later edition wrote it. */
export const ownKeys = (page: Kept): OwnKeys => {
  let strange: readonly unknown[] = [], here: readonly Keys[] = [], isKept = true
  const read = (): readonly Keys[] => {
    try {
      const all: unknown = JSON.parse(page.localStorage.getItem(KEPT) ?? '[]')
      if (!Array.isArray(all)) throw new Error('it is no list of keys')
      strange = all.filter(one => !isKeys(one)), here = all.filter(isKeys)
    } catch (error) { console.warn(`Your own keys cannot be read, so those of this page are used: ${String(error)}`) }
    return here
  }
  const write = (own: readonly Keys[]): void => {
    here = own, isKept = true
    try { if (own.length + strange.length === 0) page.localStorage.removeItem(KEPT); else page.localStorage.setItem(KEPT, JSON.stringify([...own, ...strange])) } catch { isKept = false /* They hold in this page alone. */ }
    for (const told of [...hears]) told()
  }
  const kindOf = (one: Keys): string => one.for?.join('\n') ?? '', ofKind = (own: readonly Keys[], kind: string): readonly Keys[] => own.filter(one => kindOf(one) === kind)
  return {
    read, isKept: () => isKept,
    change: how => {
      const before = read(), after = how(before), changed = new Set([...before, ...after].map(kindOf).filter(kind => JSON.stringify(ofKind(before, kind)) !== JSON.stringify(ofKind(after, kind))))
      write(after)
      return () => { const now = read(), were = before.filter(one => changed.has(kindOf(one))); write([...were.filter(one => one.for !== undefined), ...now.filter(one => !changed.has(kindOf(one))), ...were.filter(one => one.for === undefined)]) }
    },
    heard: told => {
      const other = (event: StorageEvent): void => { if (event.key === KEPT || event.key === null) told() }
      hears.add(told), page.addEventListener('storage', other)
      return () => { hears.delete(told), page.removeEventListener('storage', other) }
    },
  }
}
/** What a word means is asked where it is used: one that this page does not know does nothing. */
const isKeys = (x: unknown): x is Keys => {
  const one = x as Partial<Keys> | null
  return typeof one === 'object' && one !== null && typeof one.label === 'string' && (one.for === undefined || Array.isArray(one.for)) && typeof one.called === 'object' && one.called !== null && typeof one.works === 'object' && one.works !== null && Object.values(one.works).every(Array.isArray)
}
export type DeviceNames = { read(): Readonly<Record<string, string>>; write(id: string, name: string): void; /** All of them at once. */ all(names: Readonly<Record<string, string>>): void }
/** What somebody calls a device, by its numbers, in this browser alone. An empty name is none. */
export const deviceNames = (page: Pick<Window, 'localStorage'>): DeviceNames => {
  const read = (): Readonly<Record<string, string>> => { try { const all: unknown = JSON.parse(page.localStorage.getItem(NAMES) ?? '{}'); return typeof all === 'object' && all !== null ? all as Record<string, string> : {} } catch { return {} } }
  const all = (names: Readonly<Record<string, string>>): void => { try { page.localStorage.setItem(NAMES, JSON.stringify(names)) } catch { /* They are not kept. */ } }
  return { read, all, write: (id, name) => { const { [id]: _, ...others } = read(); all(name.trim() === '' ? others : { ...others, [id]: name.trim() }) } }
}
