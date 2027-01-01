// Data, and what every check of the form is made of.
// A check takes unknown data and gives the checked data, or what is wrong with it in words, and where.

/** Data as it is written and sent. `null` stands only where the form says so: a use that is not there, no link, a parameter not set. */
export type Data = null | boolean | number | string | readonly Data[] | { readonly [name: string]: Data }
export type Named<T> = { readonly [name: string]: T }
export type Mutable<T> = { -readonly [name in keyof T]: T[name] }
/** `in` is the way through the data to what is wrong, as in `contains/plant.at`. */
export type Fault = { readonly in: string; readonly why: string }
export type Checked<T> = { readonly data: T; readonly faults?: undefined } | { readonly faults: readonly Fault[]; readonly data?: undefined }

/** One step of a check: it writes every fault it finds into `faults`. What it gives is used only where no fault was written. */
export type Check<T> = (x: unknown, here: string, faults: Fault[]) => T
/** A check of data with names, with the names it takes: one row of the table of names. */
export type Shape<T> = Check<T> & { readonly names: readonly string[] }

export const checked = <T>(check: Check<T>) => (x: unknown): Checked<T> => {
  const faults: Fault[] = [], data = check(x, '', faults)
  return faults.length > 0 ? { faults } : { data }
}
/** Only the first faults are written, each cut to what is told of it; of the others there is only that they are there, so that they are counted. */
export const wrong = (faults: Fault[], here: string, why: string): void =>
  void faults.push(faults.length < FAULTS_TOLD.faults ? { in: cut(here === '' ? '.' : here), why: cut(why) } : ONE_MORE)
const ONE_MORE: Fault = { in: '.', why: 'one more is wrong' }
/** How much is told of what is wrong: so many faults, and so many signs of each. A limit like the others, and told with them. */
export const FAULTS_TOLD = { faults: 20, signs: 300 } as const
/** How a page sends again what somebody holds, so that the server does not let go: so many `times` within the seconds it says ("held for"), so that one that
 *  is lost or late on the way lets go of nothing; and with at least so many real seconds between two, however few it says, so that no page floods it. */
export const SENT_AGAIN = { times: 5, least: 0.1 } as const
/** A long text without its middle: what it begins with is what was sent, and what it ends with says what is wrong with it. */
export const cut = (x: string, most: number = FAULTS_TOLD.signs): string =>
  (x.length <= most ? x : `${x.slice(0, Math.ceil(most / 2) - 1)}…${x.slice(x.length - Math.floor(most / 2))}`)
/** The first faults in one text, and how many more there are. Only of those that are told are words made. */
export const firstOf = <T>(faults: readonly T[], words: (fault: T) => string, between = '; '): string => {
  const told = faults.slice(0, FAULTS_TOLD.faults).map(fault => cut(words(fault))), more = faults.length - told.length
  return [...told, ...(more > 0 ? [`and ${more} more`] : [])].join(between)
}
/** The same of faults in data: where, and why. A long way to it leaves room for why. */
export const inOneText = (faults: readonly Fault[], between?: string): string =>
  firstOf(faults, fault => `${cut(fault.in, FAULTS_TOLD.signs / 3)}: ${fault.why}`, between)
/** The words a text is looked for by, each once. */
export const wordsIn = (text: string): readonly string[] => [...new Set(text.toLowerCase().split(/\s+/).filter(word => word !== ''))]
/** The way to a name inside `here`. */
export const under = (here: string, name: string): string => (here === '' ? name : `${here}.${name}`)

export const isNamed = (x: unknown): x is Named<unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
/** Data lies at most this deep in data: deeper, a check would fail and not refuse. */
const DEEP = 64
export const isData = (x: unknown, deep = 0): x is Data => {
  if (x === null || typeof x === 'boolean' || typeof x === 'string') return true
  if (typeof x === 'number') return isNumber(x)
  if (deep >= DEEP) return false
  return Array.isArray(x) ? x.every(item => isData(item, deep + 1)) : isNamed(x) && Object.values(x).every(item => isData(item, deep + 1))
}
/** Data as a file holds it: with no name under which nothing stands, and with one 0. */
export const asHeld = (x: unknown): unknown => (x === 0 ? 0 : Array.isArray(x) ? x.map(asHeld)
  : isNamed(x) ? Object.fromEntries(Object.entries(x).flatMap(([name, said]) => (said === undefined ? [] : [[name, asHeld(said)]]))) : x)
/** Data anew, however far in: whoever is given it may write into it, and nothing else changes. */
export const copyOf = <T>(x: T): T => {
  if (typeof x !== 'object' || x === null) return x
  if (Array.isArray(x)) return x.map(copyOf) as T
  const out = { ...x } as { [name: string]: unknown }
  for (const name in out) { const said = out[name]; if (typeof said === 'object') out[name] = copyOf(said) }
  return out as T
}
const sameNamed = (a: Named<unknown>, b: Named<unknown>): boolean => {
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every(name => Object.hasOwn(b, name) && same(a[name], b[name]))
}
/** What is worked out from something: once, and again when `stamp` gives another. */
export const once = <K extends object, T>(make: (of: K) => T, stamp: (of: K) => unknown = () => undefined): ((of: K) => T) => {
  const all = new WeakMap<K, { readonly stamp: unknown; readonly is: T }>()
  return of => {
    const found = all.get(of), now = stamp(of)
    if (found !== undefined && found.stamp === now) return found.is
    const is = make(of)
    all.set(of, { stamp: now, is })
    return is
  }
}
/** The first of so many places where it is so, where it is so at every place after that one; else how many there are. */
export const firstPlace = (many: number, isSo: (place: number) => boolean): number => {
  let least = 0, most = many
  while (least < most) { const middle = (least + most) >> 1; if (isSo(middle)) most = middle; else least = middle + 1 }
  return least
}
/** Data as a text or a number that is the same for all data that say the same: to look it up among many. */
export const keyOf = (x: unknown): unknown => (typeof x === 'string' ? `text ${x}` : typeof x !== 'object' || x === null ? x : `data ${JSON.stringify(inOrder(x))}`)
const inOrder = (x: unknown): unknown => (Array.isArray(x) ? x.map(inOrder)
  : isNamed(x) ? Object.fromEntries(Object.keys(x).sort().map(name => [name, inOrder(x[name])])) : x)
/** Whether two data say the same; the order of names carries no meaning. */
export const same = (a: unknown, b: unknown): boolean => a === b
  || (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]))
    : isNamed(a) && isNamed(b) && sameNamed(a, b))
/** What stands under a name an author gave, and nothing the language put there: `constructor` is a name like any other. */
export const saidOf = <T>(named: Named<T> | undefined, name: string): T | undefined =>
  named !== undefined && Object.hasOwn(named, name) ? named[name] : undefined
/** Data with names, without these. */
export const without = <T>(named: Named<T>, names: readonly string[]): { [name: string]: T } =>
  Object.fromEntries(Object.entries(named).filter(([name]) => !names.includes(name)))
/** Data with names, without the names under which nothing stands. */
export const tidy = <T>(x: { [K in keyof T]: T[K] | undefined }): T =>
  Object.fromEntries(Object.entries(x).filter(([, said]) => said !== undefined)) as T

/** A check with one question and one fault. `instead`: what it gives with the fault, which nobody reads. */
export const held = <T>(is: (x: unknown) => boolean, why: string | ((x: unknown) => string), instead: T): Check<T> => (x, here, faults) =>
  (is(x) ? (x as T) : (wrong(faults, here, typeof why === 'string' ? why : why(x)), instead))
export const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
export const text = held(x => typeof x === 'string' && x !== '', 'is not a text', '')
export const number = held(isNumber, 'is not a number', 0)
export const notBelow0 = held(x => isNumber(x) && x >= 0, 'is not a number of 0 or more', 0)
export const above0 = held(x => isNumber(x) && x > 0, 'is not a number above 0', 1)
/** Seconds from the beginning of a session. So far, about 31 years, a time and the next step after it are two numbers in every engine. */
const LATEST = 1_000_000_000
export const seconds = held(x => isNumber(x) && x >= 0 && x <= LATEST, `is not a number of 0 or more, and ${LATEST} at most`, 0)
/** The number of a line, or a count: 0, 1, 2 and so on. */
export const whole = held(x => Number.isInteger(x) && (x as number) >= 0, 'is not a whole number of 0 or more', 0)
/** A name of the form that may not stand here, with the reason. */
export const refuse = (why: string): Check<never> => (_x, here, faults) => wrong(faults, here, why) as never
export const yes = held<true>(x => x === true, 'is true, or left out', true)
export const data = held<Data>(x => isData(x), 'is not data', null)
/** Data but not null: where the form lets no null stand. */
export const plain = held<Data>(x => x !== null && isData(x), 'is not data', 0)
export const dataWithNames = held<Named<Data>>(x => isNamed(x) && isData(x), 'is not data with names', {})
export const oneOf = <T extends string | number | boolean>(...words: readonly T[]): Check<T> => held<T>(x => (words as readonly unknown[]).includes(x),
  x => `is ${JSON.stringify(x)}, and may be ${words.map(w => JSON.stringify(w)).join(', ')}`, words[0]!)
export const orNull = <T>(check: Check<T>): Check<T | null> => (x, here, faults) => (x === null ? null : check(x, here, faults))
export const either = <A, B>(first: (x: unknown) => boolean, a: Check<A>, b: Check<B>): Check<A | B> => (x, here, faults) =>
  (first(x) ? a(x, here, faults) : b(x, here, faults))
/** A check that is written further down the file, or that contains itself: found when it is first used. */
export const lazy = <T>(check: () => Check<T>): Check<T> => (x, here, faults) => check()(x, here, faults)
export const listOf = <T>(each: Check<T>): Check<T[]> => (x, here, faults) =>
  Array.isArray(x) ? x.map((item, i) => each(item, `${here}[${i}]`, faults)) : (wrong(faults, here, 'is not a list'), [])
/** Data by names an author gives: every name is held to `name`, and what stands under it to `each`. */
export const byName = <T>(each: Check<T>, name: (x: string) => boolean, sep = '.'): Check<Named<T>> => (x, here, faults) => {
  const out: { [name: string]: T } = {}
  if (!isNamed(x)) return wrong(faults, here, 'is not data with names'), out
  for (const [n, item] of Object.entries(x)) {
    if (!name(n)) wrong(faults, here, `"${n}" is not a name: a name has small letters, digits, and inside it single spaces and hyphens`)
    // The way to what is wrong stays short, however long the names are that lead to it.
    const step = cut(n, 100)
    out[n] = each(item, here === '' ? step : `${here}${sep}${step}`, faults)
  }
  return out
}
/** Data with the names of the form: each name with its check. Any other name is refused, and a needed one that is left out. */
export const shape = <T>(table: Named<Check<unknown>>, needed: readonly string[] = [], also?: (read: T, here: string, faults: Fault[]) =>
  void): Shape<T> => {
  const names = Object.keys(table), known = names.join(', ')
  return Object.assign((x: unknown, here: string, faults: Fault[]): T => {
    const out: { [name: string]: unknown } = {}
    if (!isNamed(x)) return wrong(faults, here, 'is not data with names'), out as T
    const before = faults.length
    for (const name of Object.keys(x)) if (!Object.hasOwn(table, name))
      wrong(faults, here, `the name "${name}" is not known here; known are: ${known}`)
    for (const [name, check] of Object.entries(table)) {
      if (x[name] !== undefined) out[name] = check(x[name], under(here, name), faults)
      else if (needed.includes(name)) wrong(faults, here, `"${name}" is needed`)
    }
    if (also !== undefined && faults.length === before) also(out as T, here, faults)
    return out as T
  }, { names })
}
