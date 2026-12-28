// How a view shows a component is said in its visuals, by the sort of view (109): this reads them, and says data as words.
// Every view uses it, a page as a text does.

import type { Data, Definition, Line, Spec, Visual } from '@leitbild/scenario'
import { type Held, asSentence } from '@leitbild/view'

/** The visual of a definition for one sort of view. Undefined: the view shows what the component means (110). */
export const visualOf = (definition: Definition | undefined, sort: string): Visual | undefined =>
  definition?.visuals !== undefined && Object.hasOwn(definition.visuals, sort) ? definition.visuals[sort] : undefined

/** The sorts of visuals that the page with the map shows itself, and `text`, which is for a view in words. */
const HERE: readonly string[] = ['map', 'panel', 'text']
/** The other views that a definition has a visual for: a visual has the name of the view it is for. */
export const otherViews = (definition: Definition | undefined): readonly string[] => Object.keys(definition?.visuals ?? {}).filter(sort => !HERE.includes(sort))

const OPENS: { readonly [view: string]: string } = { '3d': 'Open in 3D', map: 'Open on the map', display: 'Open as a display', panel: 'Open its panel alone' }
/** What the button says that opens a component in another view. */
export const opensInWords = (view: string): string => (Object.hasOwn(OPENS, view) ? OPENS[view]! : `Open in “${view}”`)

/** Data of a component by the name of a variable or a parameter; `at` is where it is now, or else where it is put (12). */
export const dataOf = (held: Held, name: string): Data | undefined =>
  held.variables?.[name] ?? held.parameters?.[name] ?? (name === 'at' ? (held.at as Data | undefined) : undefined)
/** What the picture follows now: each name in the picture with the data of the variable or parameter that `shows` names. */
export const followed = (visual: Visual, held: Held): { readonly [name: string]: Data } =>
  Object.fromEntries(Object.entries((visual.shows ?? {}) as { readonly [name: string]: string }).flatMap(([name, of]) => {
    const data = dataOf(held, of)
    return data === undefined || data === null ? [] : [[name, data]]
  }))
export const specOf = (definition: Definition | undefined, name: string): Spec | undefined => definition?.variables?.[name] ?? definition?.parameters?.[name]

/** The unit as a reader sees it. The scale of units calls a difference of two temperatures dK; a reader sees kelvin. */
const UNITS: { readonly [unit: string]: string } = { count: '', '1': '', dK: 'K' }
const written = (x: number): string => String(Number(Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(Math.abs(x) >= 10 ? 1 : 2)))
export type LonLat = { readonly lon: number; readonly lat: number }
export const isLonLat = (x: unknown): x is LonLat => typeof x === 'object' && x !== null && typeof (x as LonLat).lon === 'number' && typeof (x as LonLat).lat === 'number'
/** Data as words, with its unit. What is not set is said so, and never as 0 (forms 3). */
export const inWords = (data: Data | undefined, unit?: string): string => {
  if (data === undefined || data === null) return 'not set'
  if (typeof data === 'number') return unit === 'deg' ? `${written(data)}°` : `${written(data)} ${unit === undefined ? '' : UNITS[unit] ?? unit}`.trim()
  if (typeof data === 'boolean') return data ? 'yes' : 'no'
  if (typeof data === 'string') return data
  if (isLonLat(data)) return `${data.lat.toFixed(4)}° north, ${data.lon.toFixed(4)}° east`
  return JSON.stringify(data)
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
/** Seconds of the session's time; with the day the scenario says, the hour of that day in its own zone (forms 6). `now`: the time it is, for
 *  a time that is not now: one of another day then has its day before it, and one of another year that too. */
export const timeInWords = (time: number, date?: string, now?: number): string => {
  const [, zone = 'Z'] = /(Z|[+-]\d\d:\d\d)$/.exec(date ?? '') ?? [], [, sign, hours = '0', minutes = '0'] = /([+-])(\d\d):(\d\d)/.exec(zone) ?? []
  const day = 86_400, whole = Math.floor(time), start = date === undefined ? 0 : Date.parse(date) / 1000 + (sign === '-' ? -1 : 1) * (Number(hours) * 3600 + Number(minutes) * 60)
  const at = (((start + whole) % day) + day) % day, two = (x: number): string => String(Math.floor(x)).padStart(2, '0')
  if (date !== undefined && now !== undefined) {
    const then = new Date((start + whole) * 1000), today = new Date((start + Math.floor(now)) * 1000), year = then.getUTCFullYear()
    if (Math.floor((start + whole) / day) !== Math.floor((start + Math.floor(now)) / day))
      return `${then.getUTCDate()} ${MONTHS[then.getUTCMonth()]} ${year === today.getUTCFullYear() ? '' : `${year} `}${timeInWords(time, date)}`
  }
  return `${date === undefined && whole >= day ? `${Math.floor(whole / day)} d ` : ''}${two(at / 3600)}:${two((at % 3600) / 60)}:${two(at % 60)}`
}

/** One line as words (62, 67). What an agent sent stands as data. */
export const lineInWords = (line: Line): string => {
  const { by, from, action, with: sent = {}, answer } = line
  if (action === undefined) return `${line.component}: ${Object.entries(line.variables ?? {}).map(([name, data]) => `${name} ${inWords(data)}`).join(', ')}`
  const what = Object.keys(sent).length > 0 ? ` with ${JSON.stringify(sent)}` : '', who = [by, from === undefined ? undefined : `from ${from}`].filter(word => word !== undefined).join(' ')
  const how = answer === undefined ? '' : answer.done ? (line.tried ? ' It was tried: it would be done.' : '') : ` ${line.tried ? 'It was tried. ' : ''}Refused: ${asSentence(answer.why)}`
  return `${line.component}: ${action}${what}${who === '' ? '' : `, requested by ${who}`}.${how}`
}
