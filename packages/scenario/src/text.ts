// What a look gave, as a text for whoever reads: made from the data and from nothing else, so that a text can do what a page can (108).

import { type Data, isNamed } from './data.ts'

const plain = (x: Data): boolean => !isNamed(x) && !Array.isArray(x)
const one = (x: Data): string => (x === null ? 'not set' : x === true ? 'yes' : x === false ? 'no' : typeof x === 'string'
  && /[\n:]|^$|^\s|\s$/.test(x) ? JSON.stringify(x) : String(x))
const lines = (x: Data, far: string): string[] => {
  if (Array.isArray(x)) return x.every(plain) ? [far + (x.map(one).join(', ') || 'none')] : x.flatMap(item => (plain(item) ? [`${far}- ${one(item)}`]
    : lines(item, `${far}  `).map((line, i) => (i === 0 ? `${far}- ${line.trimStart()}` : line))))
  if (!isNamed(x)) return [far + one(x)]
  return Object.entries(x as { readonly [name: string]: Data }).flatMap(([name, item]) => {
    if (plain(item)) return [`${far}${name}: ${one(item)}`]
    if (Array.isArray(item) && item.every(plain)) return [`${far}${name}: ${item.map(one).join(', ') || 'none'}`]
    return Object.keys(item as object).length === 0 ? [] : [`${far}${name}:`, ...lines(item, `${far}  `)]
  })
}
export const asText = (seen: unknown): string => (typeof seen === 'string' ? seen : lines(seen as Data, '').join('\n'))

const dayInWords = (then: string): string => { const month = 3 * Number(then.slice(5, 7)); return `${Number(then.slice(8, 10))} ${'JanFebMarAprMayJunJulAugSepOctNovDec'.slice(month - 3, month)}` }
/** Seconds of the session's time; with the day the scenario says, the hour of that day in its own zone (forms 6). `now`: the time it is, for
 *  a time that is not now: one of another day then has its day before it, and one of another year that too. */
export const timeInWords = (time: number, date?: string, now = time): string => {
  const [, sign, hours, minutes] = /([+-])(\d\d):(\d\d)$/.exec(date ?? '') ?? ['', '+', '0', '0'], zone = Number(`${sign}1`) * (Number(hours) * 60 + Number(minutes))
  const start = date === undefined ? 0 : Date.parse(date) + zone * 60_000, at = (seconds: number): string => new Date(start + Math.floor(seconds) * 1000).toISOString()
  const then = at(time), today = at(now), hour = then.slice(11, 19)
  if (date === undefined) return time >= 86_400 ? `${Math.floor(time / 86_400)} d ${hour}` : hour
  if (then.slice(0, 10) === today.slice(0, 10)) return hour
  return `${dayInWords(then)} ${then.slice(0, 4) === today.slice(0, 4) ? '' : `${then.slice(0, 4)} `}${hour}`
}
/** Real time, in milliseconds since 1970 or as it was written, for whoever reads: `31 Dec 2026 09:12:05 UTC`. */
export const realTimeInWords = (at: number | string): string => { const then = new Date(at).toISOString(); return `${dayInWords(then)} ${then.slice(0, 4)} ${then.slice(11, 19)} UTC` }
