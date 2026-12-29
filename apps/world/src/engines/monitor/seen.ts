// What the panel of the monitor reads of what a role sees: its feeds, its reports in their order, and the numbers of a forecast. No page
// and no session in it, and no law: which report is of when, and of which event, the engine says.
import type { Data, Named } from '@leitbild/scenario'
import type { Course } from '../../views/course.ts'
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
/** What was measured again and again, quantity by quantity: what it was before, and what it is now. Only what was measured twice can be drawn. */
export const measuredOf = ({ is }: Found): readonly Course[] => {
  const { at = [], is: before = {} } = (is.earlier ?? {}) as unknown as { readonly at?: readonly string[]; readonly is?: Named<readonly (number | null)[]> }, now = Date.parse(textOf(is['measured at']))
  if (Number.isNaN(now)) return []
  return measuresIn(is.measures).map(([name, { is: number, unit }]) => ({
    name, unit, points: [...at.flatMap((time, i) => { const was = before[name]?.[i]; return typeof was === 'number' ? [{ at: Date.parse(time), is: was }] : [] }), { at: now, is: number }],
  })).filter(({ points }) => points.length > 1)
}
export type Link = { readonly url: string; readonly label: string }
const isWeb = (x: unknown): x is string => typeof x === 'string' && /^https?:\/\//i.test(x)
const MEDIA: Named<string> = { image: 'picture', youtube: 'film', video: 'film', audio: 'sound', hls: 'film as it runs' }
/** `url`: what a page shows; `link`: where it is, as its source wrote it. */
export type Medium = { readonly url: string; readonly link: string; readonly format: string; readonly what: string; readonly isThere: boolean }
type Written = { readonly url?: unknown; readonly format?: string; readonly available?: boolean }
const writtenIn = ({ is }: Found): readonly Written[] => (is.media as { readonly list?: readonly Written[] } | null | undefined)?.list ?? []
/** A film of YouTube is shown by the page that YouTube has for other pages, the one that sets no cookie before it plays. */
const embedded = (link: URL): string | undefined => {
  const id = link.hostname === 'youtu.be' ? link.pathname.slice(1)
    : ['www.youtube.com', 'youtube.com'].includes(link.hostname) ? link.searchParams.get('v') ?? /^\/(?:embed|live|shorts)\/([^/]+)/.exec(link.pathname)?.[1] : undefined
  return id !== undefined && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : undefined
}
const shownBy = ({ url: link, format = '', available }: Written): Medium | undefined => {
  const what = MEDIA[format]
  if (what === undefined || typeof link !== 'string' || !/^https:\/\//i.test(link) || !URL.canParse(link)) return undefined
  const url = format === 'youtube' ? embedded(new URL(link)) : link
  return url === undefined ? undefined : { url, link, format, what, isThere: available !== false }
}
/** The pictures, films and sounds of a report that a page can show, each once. */
export const mediaOf = (report: Found): readonly Medium[] => [...new Map(writtenIn(report).flatMap(one => { const shown = shownBy(one); return shown === undefined ? [] : [[`${shown.format} ${shown.url}`, shown] as const] })).values()]
/** Where the original is, and whatever of its pictures, films and sounds the page cannot show. Others wrote the addresses: only one of the web is a link. */
export const linksOf = (report: Found): readonly Link[] => [...(isWeb(report.is.link) ? [{ url: report.is.link, label: 'The original' }] : []),
  ...writtenIn(report).flatMap(one => (isWeb(one.url) && shownBy(one) === undefined ? [{ url: one.url, label: one.format === undefined || MEDIA[one.format] === undefined ? 'More' : `The ${MEDIA[one.format]}` }] : []))]
/** The day and hour outside now, to the second, in the zone of whoever reads. */
export const clockInWords = (now: number): string => new Date(now).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })
const apart = (ms: number): string => { const minutes = Math.round(ms / 60_000); return minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 60)} h` }
/** Whether a feed was read, and how long ago. */
export const howRead = ({ is }: Found, now: number): string => {
  const at = Date.parse(textOf(is['read at'])), ago = now - at < 60_000 ? 'just now' : `${apart(now - at)} ago`
  if (is.does === 'cannot read') return Number.isNaN(at) ? 'cannot be read' : `cannot be read now, last read ${ago}`
  return `${is.does === 'is off' ? 'is off, ' : ''}${Number.isNaN(at) ? 'not read yet' : `read ${ago}`}`
}
/** How long it is until then. */
export const untilInWords = (iso: Data | undefined, now: number): string => {
  const at = Date.parse(textOf(iso))
  return Number.isNaN(at) || at - now < 60_000 ? 'soon' : `in ${apart(at - now)}`
}
/** Whether the time of the session stands: then no feed is read. Undefined: this role is not told it. */
export const isStanding = ({ all }: Pick<Seen, 'all'>): boolean | undefined => { const speed = all.get('/')?.session?.speed; return speed === undefined ? undefined : speed === 0 }
/** A day and hour outside, in the zone of whoever reads. */
export const dayInWords = (iso: Data | undefined): string => {
  const at = Date.parse(textOf(iso))
  return Number.isNaN(at) ? 'no time said' : new Date(at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
