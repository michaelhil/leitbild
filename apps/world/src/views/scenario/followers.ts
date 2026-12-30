// Which alarms stand under which in a list: what each says itself by `follows from`, and nothing concluded from when it came; and which are the same
// alarm in several units. Pure.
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

/** The same alarm in several units, one line for all of them: each with its unit, and with what follows from it there. */
export type Same<T> = { readonly key: string; readonly each: readonly Folded<T>[] }
const lastOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1), listOf = (name: string): string => lastOf(name.slice(0, name.lastIndexOf('/')))
/** It is the same alarm where its definition, its list and its own name in it, and what it is called are the same, in units that are called otherwise. */
export const together = <T extends { readonly alarm: Held; readonly unit: string }>(list: readonly Folded<T>[]): readonly Same<T>[] => {
  const out = new Map<string, Folded<T>[]>()
  for (const its of list) {
    const { alarm, unit } = its.one, same = [alarm.of, listOf(alarm.name), lastOf(alarm.name), alarm.parameters?.label].join(' | ')
    const key = out.get(same)?.some(({ one }) => one.unit === unit) ? alarm.name : same
    out.set(key, [...out.get(key) ?? [], its])
  }
  return [...out].map(([key, each]) => ({ key, each: each.toSorted((a, b) => a.one.unit.localeCompare(b.one.unit, 'en', { numeric: true })) }))
}

const andThen = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)
const manyOf = (word: string): string => (/[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`)
/** Several units as a person names them: "Halden Units 1 to 4", "Halden Units 1 and 3", and where they are not counted, each by its name. */
export const unitsInWords = (units: readonly string[]): string => {
  const parts = units.map(unit => /^(.*[a-z]) (\d+)$/i.exec(unit)), called = parts[0]?.[1]
  if (units.length < 2 || called === undefined || parts.some(part => part?.[1] !== called)) return andThen(units)
  const numbers = parts.map(part => Number(part![2])).toSorted((a, b) => a - b), isRow = numbers.length > 2 && numbers.every((one, at) => at === 0 || one === numbers[at - 1]! + 1)
  return `${manyOf(called)} ${isRow ? `${numbers[0]} to ${numbers.at(-1)}` : andThen(numbers.map(String))}`
}

const stands = ({ alarm }: { readonly alarm: Held }): boolean => alarm.variables?.standing === true, isUnseen = ({ alarm }: { readonly alarm: Held }): boolean => alarm.variables?.acknowledged === false
const PRIORITIES = ['notice', 'caution', 'warning', 'alarm', 'emergency']
/** How much an alarm presses, the least first. */
export const rankOf = (alarm: Held): number => PRIORITIES.indexOf(String(alarm.parameters?.priority))
/** The order of a list of alarms: first those that nobody has seen, and of these the ones that still stand before the ones that are gone, however much those pressed;
 *  then the most pressing first, and of these the latest. */
export const inOrder = <T extends { readonly alarm: Held }>(all: readonly T[]): readonly T[] =>
  all.toSorted((a, b) => Number(isUnseen(b)) - Number(isUnseen(a)) || Number(stands(b)) - Number(stands(a)) || rankOf(b.alarm) - rankOf(a.alarm) || Number(b.alarm.variables?.since) - Number(a.alarm.variables?.since))
/** What is folded under an alarm, so that closed it hides nothing that asks: how many its engine expects by its own rule, how many still stand, how many
 *  nobody has seen, and the worst of them where it presses more than the alarm they follow from. */
export const expectedInWords = (one: { readonly alarm: Held }, follow: readonly { readonly alarm: Held }[]): string => {
  const still = follow.filter(stands).length, gone = follow.length - still, unseen = follow.filter(isUnseen).length
  const worst = follow.reduce((a, b) => (rankOf(b.alarm) > rankOf(a.alarm) ? b : a)).alarm
  return `${follow.length} expected after this: ${gone === 0 ? 'all still standing' : still === 0 ? 'all gone' : `${still} still standing, ${gone} gone`}${unseen > 0 ? `, ${unseen} not acknowledged` : ''}${rankOf(worst) > rankOf(one.alarm) ? `, the worst: ${String(worst.parameters?.priority)}` : ''}`
}
/** For how long alarms have stood that their engine expected after another, and not for so long: said of one, and of several at once. Nothing where none is so. */
export const lateInWords = (alarms: readonly Held[], time: number, units: readonly string[] = []): string | undefined => {
  const isLate = alarms.map(({ variables }) => variables?.standing === true && typeof variables['expected after'] === 'string'), late = alarms.filter((_, at) => isLate[at])
  if (late.length === 0) return undefined
  const seconds = late.map(({ variables }) => Math.max(0, time - Number(variables!.since))), inWords = (of: number): string => (of < 120 ? `${Math.floor(of)} s` : `${Math.floor(of / 60)} min`)
  const [least, most] = [inWords(Math.min(...seconds)), inWords(Math.max(...seconds))]
  return `Expected, but still standing after ${least === most ? most : `${least} to ${most}`}${late.length === alarms.length ? '' : ` in ${unitsInWords(units.filter((_, at) => isLate[at]))}`}.`
}
/** In the fold those that still stand come first, those that stand longest at the top. */
export const stillFirst = <T extends { readonly alarm: Held }>(follow: readonly T[]): readonly T[] =>
  follow.toSorted((a, b) => Number(stands(b)) - Number(stands(a)) || Number(a.alarm.variables?.since ?? 0) - Number(b.alarm.variables?.since ?? 0))
/** The same of several units: once where it is the same in each, else of all of them together. */
export const expectedInEach = (each: readonly Folded<{ readonly alarm: Held }>[]): string | undefined => {
  const said = new Set(each.map(({ one, follow }) => (follow.length === 0 ? '' : expectedInWords(one, follow))))
  if (said.size === 1) { const [one] = said; return one === '' ? undefined : `In each: ${one}` }
  return `In all: ${expectedInWords(each[0]!.one, each.flatMap(({ follow }) => follow))}`
}
/** Where it stands, if it has gone in some of the units and not in others; nothing where it is the same in all. */
export const differsInWords = (each: readonly Folded<{ readonly alarm: Held; readonly unit: string }>[]): string | undefined => {
  const gone = each.filter(({ one }) => !stands(one))
  return gone.length === 0 || gone.length === each.length ? undefined : `gone in ${unitsInWords(gone.map(({ one }) => one.unit))}, stands in ${unitsInWords(each.filter(({ one }) => stands(one)).map(({ one }) => one.unit))}`
}
