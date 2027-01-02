// The four choices for the mouse ("Set up controls", Mouse) on a map. The map has no choice of its own for which button turns it, nor for the way up and down or the
// wheel go: so a press that is another one by these choices is told to it as that one. Where everything is ours nothing is touched, and a click stays a click.
import type { MapLibreMap } from '@shared/map'
import { type Mouse, type OwnMouse, turnsBy, wheelBy } from '@leitbild/view'

/** The map's own: a level for so many pixels of a wheel, and of two fingers on a pad. */
const LEVELS = { wheel: 1 / 450, pad: 1 / 100 } as const
type Press = { readonly button: number; readonly buttons: number; readonly clientX: number; readonly clientY: number }
const swapped = (buttons: number): number => (buttons & ~3) | ((buttons & 1) << 1) | ((buttons & 2) >> 1)
/** A press and its way as the map should hear it, from where it began: as we have it the left button moves the map, and the right one turns it. */
export const heardAs = ({ button, buttons, clientX, clientY }: Press, from: Pick<Press, 'button' | 'clientX' | 'clientY'>, mouse: Mouse): Press => {
  const isOther = mouse.left === 'turns', turns = from.button === (isOther ? 0 : 2), [across, along] = turns ? turnsBy(mouse) : [1, 1]
  return { button: isOther && button < 3 && button !== 1 ? 2 - button : button, buttons: isOther ? swapped(buttons) : buttons, clientX: from.clientX + (clientX - from.clientX) * across, clientY: from.clientY + (clientY - from.clientY) * along }
}
/** Until what is given back is called. */
export const mouseOnMap = (map: MapLibreMap, own: OwnMouse): (() => void) => {
  const canvas = map.getCanvasContainer(), made = new WeakSet<Event>()
  let mouse = own.read(), from: Pick<Press, 'button' | 'clientX' | 'clientY'> | undefined
  /** A map that always has north up is not turned: there every drag moves it. */
  const canTurn = (): boolean => map.dragRotate.isEnabled()
  const isOurs = (): boolean => mouse.left !== 'turns' && !mouse.flips && mouse.speed === 1
  const instead = (event: MouseEvent, tell: MouseEvent): void => {
    made.add(tell), event.stopImmediatePropagation()
    if (!event.target?.dispatchEvent(tell)) event.preventDefault()
  }
  const pressed = (event: MouseEvent): void => {
    if (made.has(event)) return
    if (event.type === 'mousedown' && from === undefined && !isOurs() && canTurn() && !event.ctrlKey && (event.button === 0 || event.button === 2) && event.target instanceof Node && canvas.contains(event.target)) from = { button: event.button, clientX: event.clientX, clientY: event.clientY }
    if (from === undefined) return
    instead(event, new MouseEvent(event.type, { ...heardAs(event, from, mouse), bubbles: true, cancelable: true, composed: true, view: window, detail: event.detail, shiftKey: event.shiftKey, altKey: event.altKey, metaKey: event.metaKey }))
    if (event.type === 'mouseup' && event.button === from.button) from = undefined
  }
  const wheeled = (event: WheelEvent): void => {
    if (made.has(event) || !mouse.wheel || !(event.target instanceof Node) || !canvas.contains(event.target)) return
    instead(event, new WheelEvent('wheel', { deltaX: event.deltaX, deltaY: -event.deltaY, deltaMode: event.deltaMode, clientX: event.clientX, clientY: event.clientY, bubbles: true, cancelable: true, composed: true, view: window, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, altKey: event.altKey, metaKey: event.metaKey }))
  }
  const set = (): void => { mouse = own.read(); const by = Math.abs(wheelBy(mouse)); map.scrollZoom.setWheelZoomRate(LEVELS.wheel * by), map.scrollZoom.setZoomRate(LEVELS.pad * by) }
  const stops = own.heard(set), all = ['mousedown', 'mousemove', 'mouseup'] as const
  set()
  for (const one of all) window.addEventListener(one, pressed, true)
  window.addEventListener('wheel', wheeled, { capture: true, passive: false })
  return () => { stops(), window.removeEventListener('wheel', wheeled, true); for (const one of all) window.removeEventListener(one, pressed, true) }
}
