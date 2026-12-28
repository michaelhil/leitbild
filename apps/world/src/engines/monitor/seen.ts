// What the panel of the monitor reads of what a role sees: its feeds, its reports in their order, and the numbers of a forecast. No page
// and no session in it, and no law: which report is of when, and of which event, the engine says.
import type { Data, Named } from '@leitbild/scenario'
import type { PanelGiven } from '../../views/panel.ts'

type Seen = Pick<PanelGiven, 'held' | 'all' | 'definitions'>
export type Found = { readonly name: string; readonly is: Named<Data> }
const lastOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
export const textOf = (x: Data | undefined): string => (typeof x === 'string' ? x : '')
export const labelIn = ({ name, is }: Found): string => textOf(is.label) || lastOf(name)

/** The feeds this monitor reads. */
export const feedsIn = ({ held, all, definitions }: Seen): readonly Found[] => [...all.values()]
  .filter(one => one['moved by'] === held.name && definitions.get(one.of ?? '')?.actions?.['read now'] !== undefined)
  .map(({ name, parameters, variables }) => ({ name, is: { ...parameters, ...variables } }))
/** The reports in it, the newest first; those whose source says no time come last. */
export const reportsIn = ({ held, all }: Pick<Seen, 'held' | 'all'>): readonly Found[] => held.contains
  .flatMap((name): Found[] => { const one = all.get(name); return one?.parameters?.feed === undefined ? [] : [{ name, is: { ...one.parameters, ...one.variables } }] })
  .sort((a, b) => { const [x, y] = [textOf(a.is.time), textOf(b.is.time)]; return x === y ? (a.name < b.name ? -1 : 1) : x < y ? 1 : -1 })
export const feedOf = ({ all }: Pick<Seen, 'all'>, report: Found): string => { const name = textOf(report.is.feed); return textOf(all.get(name)?.parameters?.label) || lastOf(name) }

/** Reports of one event together, where the newest of them stands. */
export const byEvent = (reports: readonly Found[]): readonly (readonly [Found, ...Found[]])[] => {
  const events = new Map<string, [Found, ...Found[]]>()
  for (const one of reports) {
    const key = textOf(one.is.event) === '' ? one.name : JSON.stringify([one.is.feed, one.is.event]), has = events.get(key)
    if (has === undefined) events.set(key, [one]); else has.push(one)
  }
  return [...events.values()]
}

type Measure = { readonly is: number; readonly unit: string }
const measuresIn = (x: unknown): readonly (readonly [string, Measure])[] =>
  Object.entries((x ?? {}) as Named<Measure>).filter(([, one]) => typeof one?.is === 'number')
export const measuresOf = ({ is }: Found): readonly (readonly [string, Measure])[] => measuresIn(is.measures)
/** "next_1_hours.precipitation_amount" as words. */
export const asWords = (name: string): string => name.replaceAll(/[._-]+/g, ' ')

export type Course = { readonly name: string; readonly unit: string; readonly points: readonly { readonly at: number; readonly is: number }[] }
/** What a forecast says of the hours, quantity by quantity: only those with more than one hour can be drawn. */
export const coursesOf = ({ is }: Found): readonly Course[] => {
  const later = (is.later as { readonly samples?: readonly Named<unknown>[] } | null | undefined)?.samples ?? []
  if (later.length === 0) return []
  const courses = new Map<string, { name: string; unit: string; points: { at: number; is: number }[] }>()
  for (const hour of [is as Named<unknown>, ...later]) {
    const at = Date.parse(String(hour['valid at']))
    if (Number.isNaN(at)) continue
    for (const [name, { is: number, unit }] of measuresIn(hour.measures)) {
      const key = JSON.stringify([name, unit]), course = courses.get(key) ?? { name, unit, points: [] }
      course.points.push({ at, is: number }), courses.set(key, course)
    }
  }
  return [...courses.values()].filter(({ points }) => points.length > 1)
}
/** Where the points of a course lie in a picture so wide and so high: a course that does not change lies in the middle. */
export const drawnIn = ({ points }: Course, wide: number, high: number): { readonly line: string; readonly low: number; readonly high: number; readonly zero: number | undefined } => {
  const all = points.map(one => one.is), low = Math.min(...all), top = Math.max(...all), from = points[0]!.at, span = points.at(-1)!.at - from || 1
  const y = (is: number): number => +(top === low ? high / 2 : high - ((is - low) / (top - low)) * high).toFixed(1)
  return { line: points.map(one => `${+(((one.at - from) / span) * wide).toFixed(1)},${y(one.is)}`).join(' '), low, high: top, zero: low < 0 && top > 0 ? y(0) : undefined }
}

export type Link = { readonly url: string; readonly label: string }
const isWeb = (x: unknown): x is string => typeof x === 'string' && /^https?:\/\//i.test(x)
const MEDIA: Named<string> = { image: 'Picture', youtube: 'Film', video: 'Film', audio: 'Sound', hls: 'Film as it runs' }
/** Where the original and its pictures, films and sounds are. Others wrote the addresses: only one of the web is a link. */
export const linksOf = ({ is }: Found): readonly Link[] => {
  const media = (is.media as { readonly list?: readonly { readonly url?: unknown; readonly format?: string; readonly available?: boolean }[] } | null | undefined)?.list ?? []
  return [...(isWeb(is.link) ? [{ url: is.link, label: 'The original' }] : []),
    ...media.flatMap(({ url, format = '', available }) => (isWeb(url) ? [{ url, label: `${MEDIA[format] ?? 'More'}${available === false ? ', which its source says is not there now' : ''}` }] : []))]
}
/** A day and hour outside, in the zone of whoever reads. */
export const dayInWords = (iso: Data | undefined): string => {
  const at = Date.parse(textOf(iso))
  return Number.isNaN(at) ? 'no time said' : new Date(at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
