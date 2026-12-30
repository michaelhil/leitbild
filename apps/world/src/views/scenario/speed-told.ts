// Hears that the speed of the session was set by somebody else. A role that does not see "/" is told the time and never the speed: only a look at
// "/" says that. So the page watches how the time it is told passes on the clock on the wall, and looks again as soon as that cannot be the
// speed it knows. A line that says it was set does the same at once. No page and no session in it.
// And how fast the time really passes, by the same two clocks: the server says only how fast its last turn ran, a quarter of a second of it, and
// nothing of what is lost between two turns.
import type { Line } from '@leitbild/scenario'
import { GO_ON } from './going-on.ts'

export type Heard = {
  /** The time of the session, told last. */
  readonly time: number
  /** Seconds of the clock on the wall. */
  readonly real: number
  /** How fast the page believes it passes. Undefined: nothing told it yet. */
  readonly speed: number | undefined
  /** The newest first. */
  readonly lines: readonly Line[]
  /** Nothing is told now, for nobody looks or the way to the server is lost: that the time stands then says nothing. */
  readonly isSilent: boolean
}
/** So many real seconds a telling may come early or late, and so much of the time that passed an engine may be behind. */
const LATE = 1, SHARE = 0.1
/** Seconds: what passed longer ago says nothing of now; how long it waits after a look that found the same speed, and at most. */
const WINDOW = 10, WAITS = 3, LONGEST = 60

const setsIt = ({ component, action, with: sent, answer, tried }: Line): boolean =>
  answer?.done === true && tried !== true && (action === 'set speed' || action === GO_ON || (component === '/' && action === 'set' && sent?.session !== undefined))

/** Called each time something is told and once a second between: true, look at "/" now. */
export const hearsSpeed = (): ((now: Heard) => boolean) => {
  let from: { readonly time: number; readonly real: number } | undefined, known: number | undefined, heard: number | undefined, wait = WAITS, notBefore = 0
  return ({ time, real, speed, lines, isSilent }) => {
    const last = lines.find(setsIt)?.n ?? 0, isSet = heard !== undefined && last > heard
    heard = last
    if (speed !== known) known = speed, from = undefined, wait = WAITS, notBefore = 0
    if (isSet) { from = undefined; return true }
    if (isSilent || speed === undefined || from === undefined || time < from.time || real - from.real > WINDOW + LONGEST) { from = isSilent || speed === undefined ? undefined : { time, real }; return false }
    const passed = time - from.time, seconds = real - from.real, due = speed * seconds
    if (Math.abs(passed - due) > speed * LATE + 0.5 + SHARE * due) {
      from = undefined
      if (real < notBefore) return false
      notBefore = real + wait, wait = Math.min(LONGEST, wait * 2)
      return true
    }
    if (seconds >= WINDOW) from = { time, real }
    return false
  }
}

/** So many seconds without another time being told, and the clock on the page stands: then no speed is said beside it. */
export const STANDS = 1
/** Called as `hearsSpeed` is: how fast the time really passed over about the last ten seconds, in the figure a person is shown. Undefined where that is
 *  the speed that was set, but for the share an engine may be behind; until ten seconds were heard since that speed was set or the time was; and while
 *  the clock stands, whatever stopped it. */
export const heardSpeed = (): ((now: Omit<Heard, 'lines'>) => number | undefined) => {
  let told: { readonly time: number; readonly real: number }[] = [], known: number | undefined
  return ({ time, real, speed, isSilent }) => {
    const last = told.at(-1)
    // It was set back or forward, or was not listened to: what passed before says nothing of now.
    const isElsewhere = last !== undefined && (time < last.time || real - last.real > WINDOW + LONGEST || time - last.time > (speed ?? 0) * (real - last.real + LATE) + 1)
    if (speed !== known || isElsewhere) known = speed, told = []
    if (isSilent || speed === undefined || speed === 0) { told = []; return undefined }
    if (time !== told.at(-1)?.time) told.push({ time, real })
    // The oldest kept is the last one that is ten seconds old or more.
    while (told.length > 2 && real - told[1]!.real >= WINDOW) told.shift()
    const from = told[0]!, to = told.at(-1)!, seconds = to.real - from.real
    if (seconds < WINDOW - LATE || real - to.real >= STANDS) return undefined
    const runs = (to.time - from.time) / seconds
    return runs >= speed * (1 - SHARE) ? undefined : runs >= 10 ? Math.round(runs) : Math.round(runs * 10) / 10
  }
}
