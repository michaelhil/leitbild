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
