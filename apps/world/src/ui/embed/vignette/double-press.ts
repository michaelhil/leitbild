// A double press where one press is meant. What a first press opens may stand under the finger: another choice's
// confirm button goes, the rows below it move up, and the new confirm button lies where the choice was. The second
// press of a double press would then carry out what the first only chose. So a press that comes at once, at the same
// place, is taken only by the button the first one met.

/** Two presses closer than this are one double press: the usual limit of a desktop. */
export const DOUBLE_PRESS_MS = 500
/** A finger that presses twice without aiming again stays within this, in px. */
export const DOUBLE_PRESS_PX = 12

export interface Press {
  readonly x: number
  readonly y: number
  readonly atMs: number
  /** The button it met. */
  readonly button: unknown
}

/** Whether each press in turn is taken, or is the rest of a double press begun on another button. */
export const createDoublePressGuard = (): ((press: Press) => boolean) => {
  let last: Press | null = null
  return press => {
    const again = last !== null && press.atMs - last.atMs < DOUBLE_PRESS_MS && Math.hypot(press.x - last.x, press.y - last.y) <= DOUBLE_PRESS_PX
    if (again && press.button !== last!.button) {
      // A third press of the same burst is still judged by the button the first one met.
      last = { ...press, button: last!.button }
      return false
    }
    last = press
    return true
  }
}
