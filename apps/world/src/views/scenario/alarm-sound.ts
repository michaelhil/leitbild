// The sound of the alarms: one calm tone for each urgency, again and again while an alarm of it is not acknowledged. The most pressing one
// that asks is heard, and no other beside it. `Silence` stops the sound of those that ask now, and changes nothing in the session: they
// still ask, and a new one, or one that is raised again, sounds. Whoever has no list of alarms hears none. Pure, but for `soundKept`.
import type { Held } from '@leitbild/view'
import { PRIORITIES, type Priority, rankOf } from '../at-a-glance.ts'
import { type Definitions, togetherWith } from './shown.ts'

/** An alarm that asks: `time` names this one raising of it. */
export type Asking = { readonly time: string; readonly priority: Priority }
/** What the page says while a browser lets nothing sound yet: beside the switch, and on a phone in the bar too. */
export const HELD = 'Your browser holds the sound back until you press something on this page.'
/** Whether this agent sees a list of alarms: only then is there a sound. */
export const hasAlarms = (all: ReadonlyMap<string, Held>, definitions: Definitions): boolean => togetherWith({ code: 'alarms' }, all, definitions).length > 0
/** Every alarm in the lists that nobody has acknowledged, also one whose cause is gone: the list says the same. */
export const askingIn = (all: ReadonlyMap<string, Held>, definitions: Definitions): readonly Asking[] =>
  togetherWith({ code: 'alarms' }, all, definitions).flatMap(list => list.contains).flatMap(name => {
    const alarm = all.get(name), priority = PRIORITIES[rankOf(alarm?.parameters?.priority)]
    return alarm?.variables?.acknowledged !== false || priority === undefined ? [] : [{ time: `${name} ${String(alarm.variables.times)} ${String(alarm.variables.since)}`, priority }]
  })
/** The urgency that is heard. `silenced`: what asked when the sound was stopped. */
export const heardOf = (asking: readonly Asking[], silenced: ReadonlySet<string>): Priority | undefined =>
  asking.filter(({ time }) => !silenced.has(time)).reduce<Priority | undefined>((worst, { priority }) => (rankOf(priority) > rankOf(worst) ? priority : worst), undefined)

/** How a tone sounds: so many pulses of one pitch, and then quiet until `again`, in seconds from where it began. More pressing is higher,
 *  has more pulses and comes sooner. None is louder than another, and none is twice as high as another, for those two are easily mixed up. */
export type Tone = { readonly hertz: number; readonly pulses: number; readonly every: number; readonly lasts: number; readonly again: number }
export const TONES: Readonly<Record<Priority, Tone>> = {
  notice: { hertz: 340, pulses: 1, every: 0.6, lasts: 0.4, again: 20 },
  caution: { hertz: 430, pulses: 2, every: 0.6, lasts: 0.35, again: 10 },
  warning: { hertz: 540, pulses: 3, every: 0.5, lasts: 0.3, again: 6 },
  alarm: { hertz: 700, pulses: 4, every: 0.35, lasts: 0.22, again: 4 },
  emergency: { hertz: 910, pulses: 6, every: 0.25, lasts: 0.17, again: 3 },
}
/** Seconds in which a pulse comes, so that nobody is startled and nothing clicks, and in which it goes. */
const COMES = 0.03, GOES = 0.08
/** Beside its pitch a tone has these, so that it is heard on a small loudspeaker too; and how loud it is at most, of 1. */
const OVER = [1, 0.4, 0.2, 0.1], LOUD = 0.25
/** One round of a tone, as a loudspeaker is given it: it begins and ends in quiet, so it can be repeated without a click. */
export const samplesOf = ({ hertz, pulses, every, lasts, again }: Tone, rate: number): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(Math.round(again * rate)), whole = OVER.reduce((sum, one) => sum + one, 0)
  for (let pulse = 0; pulse < pulses; pulse += 1) {
    const from = Math.round(pulse * every * rate), many = Math.round(lasts * rate)
    for (let i = 0; i < many; i += 1) {
      const t = i / rate, shape = Math.min(1, t / COMES, (lasts - t) / GOES)
      out[from + i] = LOUD * shape * OVER.reduce((sum, share, over) => sum + share * Math.sin(2 * Math.PI * hertz * (over + 1) * t), 0) / whole
    }
  }
  return out
}
/** Several notes at once, one time, as a horn sounds. No louder than an alarm. */
export const chordOf = (hertz: readonly number[], lasts: number, rate: number): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(Math.round(lasts * rate))
  for (const note of hertz) samplesOf({ hertz: note, pulses: 1, every: lasts, lasts, again: lasts }, rate).forEach((x, i) => { out[i] = out[i]! + x / hertz.length })
  return out
}

const KEY = 'leitbild.alarm-sound'
/** Whether whoever sits at this browser wants to hear it: until they say otherwise, yes. A browser that keeps nothing forgets it. */
export const soundKept = (storage: () => Pick<Storage, 'getItem' | 'setItem'>): { isOn(): boolean; keep(isOn: boolean): void } => ({
  isOn: () => { try { return storage().getItem(KEY) !== 'off' } catch { return true } },
  keep: isOn => { try { storage().setItem(KEY, isOn ? 'on' : 'off') } catch { /* It holds on this page alone. */ } },
})
