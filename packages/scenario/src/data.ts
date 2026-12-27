// Data, and what every check of the form is made of.
// A check takes unknown data and gives the checked data, or every fault with words: what is wrong, and where.

/** Data as it is written and sent. `null` stands only where the form says so: a use that is not there, no link, a parameter not set. */
export type Data = null | boolean | number | string | readonly Data[] | { readonly [name: string]: Data }
export type Named<T> = { readonly [name: string]: T }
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
export const wrong = (faults: Fault[], here: string, why: string): void => void faults.push({ in: here === '' ? '.' : here, why })
/** The way to a name inside `here`. */
export const under = (here: string, name: string): string => (here === '' ? name : `${here}.${name}`)

export const isNamed = (x: unknown): x is Named<unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
/** Data lies at most this deep in data: deeper, a check would fail and not refuse. */
const DEEP = 64
const isDataAt = (x: unknown, deep: number): boolean => {
  if (x === null || typeof x === 'boolean' || typeof x === 'string') return true
  if (typeof x === 'number') return Number.isFinite(x)
  if (deep >= DEEP) return false
  return Array.isArray(x) ? x.every(item => isDataAt(item, deep + 1)) : isNamed(x) && Object.values(x).every(item => isDataAt(item, deep + 1))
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
export const isData = (x: unknown): x is Data => isDataAt(x, 0)
const sameNamed = (a: Named<unknown>, b: Named<unknown>): boolean => {
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every(name => Object.hasOwn(b, name) && same(a[name], b[name]))
}
/** Whether two data say the same; the order of names carries no meaning. */
export const same = (a: unknown, b: unknown): boolean => a === b
  || (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]))
    : isNamed(a) && isNamed(b) && sameNamed(a, b))
/** What stands under a name an author gave, and nothing the language put there: `constructor` is a name like any other. */
export const saidOf = <T>(named: Named<T> | undefined, name: string): T | undefined =>
  named !== undefined && Object.hasOwn(named, name) ? named[name] : undefined
/** Data with names, without the names under which nothing stands. */
export const tidy = <T>(x: { [K in keyof T]: T[K] | undefined }): T =>
  Object.fromEntries(Object.entries(x).filter(([, said]) => said !== undefined)) as T

export const text: Check<string> = (x, here, faults) => (typeof x === 'string' && x !== '' ? x : (wrong(faults, here, 'is not a text'), ''))
export const number: Check<number> = (x, here, faults) => (typeof x === 'number' && Number.isFinite(x) ? x
  : (wrong(faults, here, 'is not a number'), 0))
export const notBelow0: Check<number> = (x, here, faults) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x
  : (wrong(faults, here, 'is not a number of 0 or more'), 0))
/** The number of a line, or a count: 0, 1, 2 and so on. */
export const whole: Check<number> = (x, here, faults) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x
  : (wrong(faults, here, 'is not a whole number of 0 or more'), 0))
/** A name of the form that may not stand here, with the reason. */
export const refuse = (why: string): Check<never> => (_x, here, faults) => wrong(faults, here, why) as never
export const yes: Check<true> = (x, here, faults) => (x === true || wrong(faults, here, 'is true, or left out'), true)
export const data: Check<Data> = (x, here, faults) => (isData(x) ? x : (wrong(faults, here, 'is not data'), null))
/** Data but not null: where the form lets no null stand. */
export const plain: Check<Data> = (x, here, faults) => (x !== null && isData(x) ? x : (wrong(faults, here, 'is not data'), 0))
export const dataWithNames: Check<Named<Data>> = (x, here, faults) => (isNamed(x) && isData(x) ? (x as Named<Data>)
  : (wrong(faults, here, 'is not data with names'), {}))
export const oneOf = <T extends string | number | boolean>(...words: readonly T[]): Check<T> => (x, here, faults) =>
  (words as readonly unknown[]).includes(x) ? (x as T)
    : (wrong(faults, here, `is ${JSON.stringify(x)}, and may be ${words.map(w => JSON.stringify(w)).join(', ')}`), words[0] as T)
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
    out[n] = each(item, here === '' ? n : `${here}${sep}${n}`, faults)
  }
  return out
}
/** Data with the names of the form: each name with its check. Any other name is refused, and a needed one that is left out. */
export const shape = <T>(table: Named<Check<unknown>>, needed: readonly string[] = [], also?: (read: T, here: string, faults: Fault[]) =>
  void): Shape<T> =>
  Object.assign((x: unknown, here: string, faults: Fault[]): T => {
    const out: { [name: string]: unknown } = {}
    if (!isNamed(x)) return wrong(faults, here, 'is not data with names'), out as T
    const before = faults.length
    for (const name of Object.keys(x)) if (!Object.hasOwn(table, name))
      wrong(faults, here, `the name "${name}" is not known here; known are: ${Object.keys(table).join(', ')}`)
    for (const [name, check] of Object.entries(table)) {
      if (x[name] !== undefined) out[name] = check(x[name], under(here, name), faults)
      else if (needed.includes(name)) wrong(faults, here, `"${name}" is needed`)
    }
    if (also !== undefined && faults.length === before) also(out as T, here, faults)
    return out as T
  }, { names: Object.keys(table) })
