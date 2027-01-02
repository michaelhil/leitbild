// Whether this is so: one variable compared with what is said of it. What a step waits for, a check of a procedure, what must be so
// before a task starts and a line of a checklist are all compared here, so that the same words mean the same everywhere.
import type { Data, Named } from './data.ts'

const NUMBER = { 'at least': (x: number, than: number): boolean => x >= than, 'at most': (x: number, than: number): boolean => x <= than,
  above: (x: number, than: number): boolean => x > than, below: (x: number, than: number): boolean => x < than }
/** The six words something is compared with. */
export const COMPARES = ['at least', 'at most', 'above', 'below', 'is true', 'is text'] as const
type Compare = (typeof COMPARES)[number]
/** The sort of what a word compares; a name is a text too. */
export const sortOfCompare = (word: Compare): 'number' | 'true or false' | 'text' => (word === 'is true' ? 'true or false' : word === 'is text' ? 'text' : 'number')
const TYPES = { number: 'number', 'true or false': 'boolean', text: 'string' } as const
/** Those of the six words that are said. */
export const comparesIn = (said: Named<Data>): readonly Compare[] => COMPARES.filter(word => (said[word] ?? null) !== null)
/** Whether anything is said to compare with. Where nothing is, whoever reads the definition refuses it. */
export const compares = (said: Named<Data>): boolean => comparesIn(said).length > 0

/** Whether all that is said of this holds. Null: it is not known, because nothing stands there, or what stands there is of another sort than the word. */
export const isSo = (x: Data | undefined, said: Named<Data>): boolean | null => {
  const words = comparesIn(said)
  if (words.length === 0 || !words.every(word => typeof x === TYPES[sortOfCompare(word)])) return null
  return words.every(word => (word === 'is true' || word === 'is text' ? x === said[word] : NUMBER[word](x as number, said[word] as number)))
}
