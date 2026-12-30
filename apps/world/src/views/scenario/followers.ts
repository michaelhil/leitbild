// Which alarms stand under which in a list: what each says itself by `follows from`, and nothing concluded from when it came. Pure.
import type { PanelGiven } from '../panel.ts'
import { namesFrom } from './shown.ts'

type Held = PanelGiven['held']
/** How many alarms a list has: those that stand, those whose cause is gone and that nobody has acknowledged, and how many ask for it. */
export const countInWords = (stand: number, gone: number, unseen: number): string =>
  `${stand} ${stand === 1 ? 'stands' : 'stand'}${gone > 0 ? `, ${gone} ${gone === 1 ? 'has' : 'have'} gone` : ''}${unseen > 0 ? `; ${unseen} not acknowledged` : ''}`
/** An alarm of the list with those that follow from it, also through others that follow. */
export type Folded<T> = { readonly one: T; readonly follow: readonly T[] }
/** The list with followers under the alarm they follow from, both in the order they had. One whose cause does not stand any more, or is not
 *  in the list, stands by itself; and so do alarms that say they follow from each other. */
export const folded = <T extends { readonly alarm: Held }>(list: readonly T[]): readonly Folded<T>[] => {
  const named = new Map(list.map(one => [one.alarm.name, one]))
  const causeOf = (one: T): T | undefined => {
    const cause = named.get(namesFrom(one.alarm, one.alarm.variables?.['follows from'])[0] ?? '')
    return cause?.alarm.variables?.standing === true ? cause : undefined
  }
  const under = (one: T): T | undefined => {
    const passed = new Set([one])
    let at = one
    for (let next = causeOf(at); next !== undefined; next = causeOf(at)) { if (passed.has(next)) return undefined; passed.add(next); at = next }
    return at === one ? undefined : at
  }
  const follow = new Map<T, T[]>(), alone: T[] = []
  for (const one of list) { const cause = under(one); if (cause === undefined) alone.push(one); else follow.set(cause, [...follow.get(cause) ?? [], one]) }
  return alone.map(one => ({ one, follow: follow.get(one) ?? [] }))
}
