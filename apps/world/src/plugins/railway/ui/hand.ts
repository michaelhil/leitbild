import type { DriverView } from '../run/views.ts'

/** What a hand asks of a train at its desk or in the picture from the cab: a step of the handle, or one of the buttons. */
export type Does = 'up' | 'down' | 'brake' | 'awake' | 'emergency' | 'release'
/**
 * The buttons that have a key, as the picture draws them too. Space brakes to a stand, as it does in every vehicle of the 3D
 * world: whoever comes from a car and wants to stop must not answer the vigilance device instead. That one has Q, beside
 * the handle's W and S; the emergency brake lies far from all of them.
 */
export const BUTTONS: ReadonlyArray<{ readonly id: Does; readonly label: string; readonly key: string }> = [
  { id: 'brake', label: 'Full brake', key: 'Space' }, { id: 'awake', label: 'Awake', key: 'KeyQ' }, { id: 'emergency', label: 'Emergency brake', key: 'Backspace' }, { id: 'release', label: 'Release brake', key: 'KeyR' },
]
export const MOST = 5, FULL_BRAKE = -5, EMERGENCY = -6
export const handleSays = (notch: number): string => notch > 0 ? `Power ${notch}` : notch === 0 ? 'Rolling' : notch === EMERGENCY ? 'Emergency brake' : `Brake ${-notch}`
/** Where a step puts the handle. Braking step by step ends at full brake: the emergency brake has its own key. */
export const stepped = (notch: number, does: 'up' | 'down'): number => does === 'up' ? Math.min(MOST, notch + 1) : notch === EMERGENCY ? notch : Math.max(FULL_BRAKE, notch - 1)
/** Where the full brake puts it: it never lets an emergency brake go. */
export const braked = (notch: number): number => Math.min(notch, FULL_BRAKE)
/** What stands on a button's key. */
export const keyOf = (id: Does): string => BUTTONS.find(b => b.id === id)?.key.replace('Key', '') ?? ''
/** The handle as the picture draws it: 1 full power, 0 rolling, -1 the emergency brake. */
export const handleAt = (notch: number): number => notch > 0 ? notch / MOST : notch / -EMERGENCY
/** The horn has a key in the picture only, which is where it is heard. */
export const HORN = { id: 'horn', label: 'Horn', key: 'KeyH', sounds: 'horn' } as const
const known: ReadonlySet<unknown> = new Set<Does | 'sound'>(['up', 'down', 'brake', 'awake', 'emergency', 'release', 'sound'])
/** What the picture says a hand asks of this train, or that its sound be turned on or off; or nothing. */
export const askedIn = (said: unknown, train: string): Does | 'sound' | undefined => {
  const word = said as { readonly type?: unknown; readonly body?: unknown; readonly does?: unknown } | null | undefined
  return word?.type === 'hand' && word.body === train && known.has(word.does) ? word.does as Does | 'sound' : undefined
}

export interface Pressed { readonly code: string; readonly repeat: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly altKey: boolean }
/** ms from one step to the next while W or S is held. */
const EACH_MS = 220
/** Reads the desk's keys: a step for each press, on and on while one is held. `null`: the key is no key of the desk; `undefined`: it is one, and asks for nothing now. */
export const createDeskKeys = (now: () => number = () => performance.now()): ((key: Pressed) => Does | null | undefined) => {
  let last = 0
  return key => {
    if (key.ctrlKey || key.metaKey || key.altKey) return null
    const way = key.code === 'KeyW' ? 'up' : key.code === 'KeyS' ? 'down' : undefined
    if (way === undefined) { const button = BUTTONS.find(b => b.key === key.code); return button === undefined ? null : key.repeat ? undefined : button.id }
    if (key.repeat && now() - last < EACH_MS) return undefined
    last = now(); return way
  }
}
/** M turns the sound of the picture on or off. */
export const soundKey = (key: Pressed): boolean => key.code === 'KeyM' && !key.repeat && !key.ctrlKey && !key.metaKey && !key.altKey
/** Somebody types there: a message, a name. */
export const typesIn = (at: EventTarget | null): boolean => at instanceof Element && at.closest('textarea, select, input:not([type="range"]), [contenteditable="true"]') !== null

/** What the panel of the train protection says in words. */
export const protectionSays = ({ stop, awake }: Pick<DriverView, 'stop' | 'awake'>): string =>
  awake === 'brakes' ? 'Nobody touched the controls: braking'
    : stop.state === 'brakes' ? stop.past ? 'Passed at stop: braking. Call the dispatcher' : 'Too fast: braking'
      : awake === 'warns' ? `Press Awake: ${keyOf('awake')}`
        : stop.state === 'slows' ? 'Faster than allowed: slowing'
          : stop.state === 'warns' ? 'Brake now'
            : stop.shows === 0 ? 'Expect stop' : stop.shows !== null ? `Expect ${stop.shows} km/h` : 'Nothing to report'
