import { DISTANT_LAMPS, DISTANT_SAYS, distantLamps, MAIN_LAMPS, MAIN_SAYS, mainLamps, type Lamp, type LampColour } from '../laws/run/lamps.ts'
import type { DriverView } from '../laws/run/views.ts'

/** What a hand asks of a train at its desk or in the picture from the cab: a step of the handle, or one of the buttons. */
export type Does = 'up' | 'down' | 'brake' | 'awake' | 'emergency' | 'release' | 'turn'
/**
 * The buttons that have a key, as the picture draws them too. Space brakes to a stand, as it does in every vehicle of the 3D
 * world: whoever comes from a car and wants to stop must not answer the vigilance device instead. That one has Q, beside
 * the handle's W and S; the emergency brake lies far from all of them.
 */
export const BUTTONS: ReadonlyArray<{ readonly id: Does; readonly label: string; readonly key: string }> = [
  { id: 'brake', label: 'Full brake', key: 'Space' }, { id: 'awake', label: 'Awake', key: 'KeyQ' }, { id: 'emergency', label: 'Emergency brake', key: 'Backspace' }, { id: 'release', label: 'Release brake', key: 'KeyR' }, { id: 'turn', label: 'Change ends', key: 'KeyT' },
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
const known: ReadonlySet<unknown> = new Set<Does | 'sound'>(['up', 'down', 'brake', 'awake', 'emergency', 'release', 'turn', 'sound'])
/** What the picture says a hand asks of this train, or that its sound be turned on or off; or nothing. */
export const askedIn = (said: unknown, train: string): Does | 'sound' | undefined => {
  const word = said as { readonly type?: unknown; readonly body?: unknown; readonly does?: unknown } | null | undefined
  return word?.type === 'hand' && word.body === train && known.has(word.does) ? word.does as Does | 'sound' : undefined
}

export interface Pressed { readonly code: string; readonly repeat: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly altKey: boolean }
/** ms from one step to the next while W or S is held. */
const EACH_MS = 220
/** ms a held key rests where the train rolls, so that who eases off the power does not brake. */
const REST_MS = 800
/** Reads the desk's keys: a step for each press, on and on while one is held, with a rest at rolling. `notch`: where the handle stands. `null`: the key is no key of the desk; `undefined`: it is one, and asks for nothing now. */
export const createDeskKeys = (notch: () => number, now: () => number = () => performance.now()): ((key: Pressed) => Does | null | undefined) => {
  let last = 0, rested = false
  return key => {
    if (key.ctrlKey || key.metaKey || key.altKey) return null
    const way = key.code === 'KeyW' ? 'up' : key.code === 'KeyS' ? 'down' : undefined
    if (way === undefined) { const button = BUTTONS.find(b => b.key === key.code); return button === undefined ? null : key.repeat ? undefined : button.id }
    if (!key.repeat) rested = notch() === 0
    else if (now() - last < EACH_MS) return undefined
    else if (notch() === 0 && !rested) { rested = true; last = now() + REST_MS - EACH_MS; return undefined }
    last = now(); return way
  }
}
/** M turns the sound of the picture on or off. */
export const soundKey = (key: Pressed): boolean => key.code === 'KeyM' && !key.repeat && !key.ctrlKey && !key.metaKey && !key.altKey
/** Somebody types there: a message, a name. */
export const typesIn = (at: EventTarget | null): boolean => at instanceof Element && at.closest('textarea, select, input:not([type="range"]), [contenteditable="true"]') !== null

/**
 * What the train stop holds the train to, for whoever sees the lamps and not the machine. It learns that a signal has
 * cleared only when the train has passed it, so that 130 may be allowed, the lamp green, and it still brakes at 35.
 */
export const holdsTo = ({ stop, lamps }: Pick<DriverView, 'stop' | 'lamps'>): string | undefined =>
  stop.shows === null ? undefined
    : stop.shows > 0 ? `at most ${stop.shows} km/h at the next signal`
      : lamps.main !== null && lamps.main.aspect !== 'stop' ? `at most ${stop.creepKmh} km/h until past ${lamps.main.label}` : 'expects a stop at the next signal'
/** Whether the train stands at the last station of its timetable. */
export const arrivedAt = ({ speedKmh, next, timetable }: Pick<DriverView, 'speedKmh' | 'next' | 'timetable'>): boolean =>
  speedKmh === 0 && next !== null && next.km < 0.1 && next.station === timetable.at(-1)?.station
/** What a train that stands waits for: nothing more at its last station, else the signal, or its driver. */
export const standingSays = ({ speedKmh, lamps, turn }: Pick<DriverView, 'speedKmh' | 'lamps' | 'turn'>, notch: number, arrived: boolean): string | undefined =>
  speedKmh !== 0 ? undefined : turn !== null && turn.leftS !== null ? `You walk to the other end: ${Math.floor(turn.leftS / 60)}:${String(turn.leftS % 60).padStart(2, '0')}` : arrived ? 'The trip is over: you have arrived' : turn !== null ? `The train goes on the other way from here: ${keyOf('turn')} to change ends` : lamps.main === null ? undefined : lamps.main.aspect === 'stop' ? 'The signal is at stop: wait here' : notch <= 0 ? 'The signal is clear: W to go' : undefined
/** What the panel of the train protection says in words. */
export const protectionSays = ({ stop, awake, speedKmh, notch }: Pick<DriverView, 'stop' | 'awake' | 'speedKmh' | 'notch'>): string => {
  const stands = speedKmh === 0, go = notch > 0 ? 'Take the handle out of power: S' : `Let the brake go: ${keyOf('release')}`
  return awake === 'brakes' ? stands ? `Nobody touched the controls. ${go}` : 'Nobody touched the controls: braking'
    : stop.state === 'brakes' ? stop.past ? stands ? `Passed at stop. Call the dispatcher. ${go}` : 'Passed at stop: braking. Call the dispatcher' : stands ? `The train was too fast for the signal. ${go}` : 'Too fast for the signal ahead: braking'
      : awake === 'warns' ? `Press Awake: ${keyOf('awake')}, or the train brakes`
        : stop.state === 'slows' ? 'Faster than allowed: slowing'
          : stop.state === 'warns' ? 'Brake now for the signal ahead'
            : stop.shows === 0 ? 'Expect stop' : stop.shows !== null ? `Expect ${stop.shows} km/h` : 'Nothing to report'
}

/** One row of a screen on the desk in the picture: a word, its figure, what goes with it, and a signal's lamps, one letter each. */
export interface ScreenRow { readonly says: string; readonly is: string; readonly more?: string; readonly lamps?: { readonly colours: ReadonlyArray<LampColour>; readonly lit: string }; readonly marked?: true }
/**
 * What stands on the two screens before the driver: how the train runs on the left, the signals and the next stop on the
 * right. All of it is what the desk page says too; how far off a signal is, a driver is not told.
 */
export const deskSays = (view: Pick<DriverView, 'speedKmh' | 'limitKmh' | 'board' | 'lamps' | 'stop' | 'next' | 'timetable'> & { readonly stations: Readonly<Record<string, string>>; readonly began: string }, notch: number, clock: (began: string, ms: number) => string): readonly [ReadonlyArray<ScreenRow>, ReadonlyArray<ScreenRow>] => {
  const { main, distant } = view.lamps, { board, next } = view, letters = (all: ReadonlyArray<Lamp>): string => all.map(lamp => lamp[0]).join(''), holds = holdsTo(view), over = view.speedKmh > view.limitKmh + 1
  return [[
    { says: 'Speed', is: `${Math.round(view.speedKmh)} km/h`, more: handleSays(notch), ...(over ? { marked: true as const } : {}) },
    { says: 'Allowed', is: `${view.limitKmh} km/h`, ...(board === null ? {} : { more: `${board.kmh} in ${board.km.toFixed(1)} km` }) },
    ...(holds === undefined ? [] : [{ says: 'Train stop', is: holds, marked: true as const }]),
  ], [
    { says: main === null ? 'Main signal' : `Main signal ${main.label}`, is: main === null ? 'None in sight' : MAIN_SAYS[main.aspect], lamps: { colours: MAIN_LAMPS, lit: main === null ? 'ddd' : letters(mainLamps(main.aspect, main.kind)) } },
    { says: distant === null ? 'Distant signal' : `Distant signal for ${distant.label}`, is: distant === null ? 'None in sight' : DISTANT_SAYS[distant.aspect], lamps: { colours: DISTANT_LAMPS, lit: distant === null ? 'dd' : letters(distantLamps(distant.aspect)) } },
    next === null ? { says: 'Next station', is: 'None' }
      : { says: `${arrivedAt(view) ? 'Arrived at' : next.stops ? 'Stop at' : 'Drive through'}${next.at === null ? '' : `, due ${clock(view.began, next.at * 1_000)}`}`, is: view.stations[next.station] ?? next.station, more: next.km < 0.1 ? 'here' : `${next.km.toFixed(1)} km` },
  ]]
}
