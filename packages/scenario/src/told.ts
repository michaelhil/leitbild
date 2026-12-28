// What a change was, in words (97): "Now: capacity 60. It was 40." The same is in the answer as data. What an agent wrote stands
// in marks of quotation (93).

import { type Data, isNamed } from './data.ts'
import type { Use } from './form.ts'
import { timeInWords } from './text.ts'

const NOT_SET = 'not set'
const word = (x: Data): string => (x === null ? NOT_SET : typeof x === 'string' ? JSON.stringify(x) : typeof x !== 'object' ? String(x)
  : Array.isArray(x) ? (x.length === 0 ? 'none' : x.map(word).join(', ')) : JSON.stringify(x))
type Said = Map<string, string>
/** Everything a use says, each by a name: of a component in it, after that component's name. */
const saidIn = (use: Use, hour: (time: number) => string, inside = '', out: Said = new Map()): Said => {
  for (const [name, x] of Object.entries(use)) {
    if (name === 'contains') for (const [inner, one] of Object.entries(use.contains!)) {
      if (one === null) out.set(`${inside}${inner}`, 'not there')
      else saidIn(one, hour, `${inside}${inner} `, out)
    } else if (name === 'written') continue
    else if (name !== 'at' && name !== 'link' && isNamed(x)) for (const [own, y] of Object.entries(x))
      out.set(`${inside}${own}`, name === 'session' && own === 'time' ? hour(y as number) : word(y as Data))
    else out.set(`${inside}${name}`, name === 'of' ? x as string : x === null ? 'none' : word(x as Data))
  }
  return out
}
const MOST = 12
/** `is`: the word that begins it, "Now" or "It would be". `date`: the day the scenario says; the time of the session is written as an hour. */
export const inWords = (is: string, now: Use, was: Use, date?: string): string => {
  const own = was.session?.date, said = [...saidIn(now, time => timeInWords(time, date))],
    before = saidIn(was, time => timeInWords(time, own, own === date ? now.session?.time : undefined)), one = said.length === 1 ? before.get(said[0]![0]) : undefined
  if (one !== undefined) return `${is}: ${said[0]!.join(' ')}. It was ${one}.`
  const all = (what: readonly (readonly string[])[]): string =>
    `${what.slice(0, MOST).map(([name, x]) => `${name} ${x}`).join(', ')}${what.length > MOST ? ` and ${what.length - MOST} more` : ''}`
  return `${is}: ${all(said) || 'as it was'}.${before.size > 0 ? ` It was: ${all([...before])}.` : ''}`
}
