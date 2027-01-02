// A map, or the 3D view that stands on one, is moved by keys and by a controller, and its cog opens "Set up controls". What a key is for, `@leitbild/view` says,
// the same on every page; a machine in hand on the same page is asked first. Nothing of it is sent.
import type { MapLibreMap } from '@shared/map'
import { type EyeMoves, type InHand, SHIPPED, deviceNames, eyeWorks, isInHand, ownKeys, ownMouse } from '@leitbild/view'
import { openSetUp } from '@leitbild/view/set-up'
import { mouseOnMap } from './mouse-on-map.ts'

/** An event of the map that our own moves make: a person moved it, as by the mouse, and it goes on with the next picture. */
export const STEERED = { steered: true } as const
export const isSteered = (event: object): boolean => 'steered' in event
/** Each second: a share of the picture's height along and across it, degrees round, levels nearer, and how many times as fast. */
export const PACE = { move: 0.75, turn: 80, tilt: 45, near: 1.6, faster: 2.5 } as const

type OnMap = {
  readonly map: MapLibreMap
  /** What can be done now: with the view, or with a machine and the view beside it. */
  hand(): InHand
  /** What the thing in hand is called, where there is one. */
  called?(): string | undefined
  steers(moves: EyeMoves, seconds: number): void
  presses(action: string): void
  /** Whether the keys are for the map now. */
  isHere(event?: KeyboardEvent): boolean
}
const COG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#333" stroke-width="2" stroke-linejoin="round" style="display:block;margin:auto" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M10.1 5.3L10.4 2.5L13.6 2.5L13.9 5.3L15.5 5.9L17.5 4.2L19.8 6.5L18.1 8.5L18.7 10.1L21.5 10.4L21.5 13.6L18.7 13.9L18.1 15.5L19.8 17.5L17.5 19.8L15.5 18.1L13.9 18.7L13.6 21.5L10.4 21.5L10.1 18.7L8.5 18.1L6.5 19.8L4.2 17.5L5.9 15.5L5.3 13.9L2.5 13.6L2.5 10.4L5.3 10.1L5.9 8.5L4.2 6.5L6.5 4.2L8.5 5.9Z"/></svg>'

/** Until what is given back is called. */
export const eyeOnMap = ({ map, hand, called, steers, presses, isHere }: OnMap): (() => void) => {
  const own = ownKeys(window), mouse = ownMouse(window), lets = mouseOnMap(map, mouse)
  let sets = [...own.read(), ...SHIPPED], closes: (() => void) | undefined
  const stops = own.heard(() => { sets = [...own.read(), ...SHIPPED] })
  const setUp = (): void => { closes ??= openSetUp({ page: window, hand, called: called?.() ?? 'The view', ...(called === undefined && isInHand() ? { note: 'You have a machine in hand: a key that it has too works the machine, not the view.' } : {}), own, names: deviceNames(window), mouse: { own: mouse, ...(map.dragRotate.isEnabled() ? { left: 'moves' as const } : {}) }, besides: [{ does: 'Set up controls', controls: ['?', 'button menu'] }], closesOn: 'button menu', closed: () => { closes = undefined } }) }
  // The map's own keys would move it a second time.
  map.keyboard.disable()
  const ends = eyeWorks(window, { hand, sets: () => sets, steers, presses, opens: setUp, isHere })
  const box = document.createElement('div'), button = document.createElement('button')
  box.className = 'maplibregl-ctrl maplibregl-ctrl-group', button.type = 'button', button.title = 'Set up controls: what every key and button does, and your devices. Key: ?', button.innerHTML = COG
  button.setAttribute('aria-label', 'Set up controls'), button.addEventListener('click', setUp), box.append(button)
  const cog = { onAdd: () => box, onRemove: () => box.remove() }
  map.addControl(cog, 'bottom-right')
  return () => { stops(), ends(), lets(), closes?.(); if (map.hasControl(cog)) map.removeControl(cog) }
}
