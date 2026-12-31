// What a definition says of one property, parameter or variable, and of data sent with an action (5): the spec.
// And the check of data against it (6), which is used wherever data enters.

import { type Check, type Checked, type Data, type Fault, type Named, type Shape, byName, checked, dataWithNames, held, isData, isNamed, isNumber, keyOf, listOf, number,
  plain, same, shape, text, under, wrong } from './data.ts'
import { isPart, nameOrVariable } from './names.ts'

export const SORTS = ['number', 'text', 'true or false', 'name', 'data'] as const
export type Sort = (typeof SORTS)[number]
/** A sort, or a list of one of the first four, written `["number"]`. */
export type SortOf = Sort | readonly [Exclude<Sort, 'data'>]
export type Spec = {
  readonly means: string
  /** What it is unless a use says otherwise; for a variable, what it is when a session starts. Left out: not set. */
  readonly is?: Data
  /** Left out: the sort of `is`. */
  readonly sort?: SortOf
  readonly unit?: string
  /** Of a variable: only the engine that moves the component reads it, and no look tells it (39). */
  readonly for?: readonly ['engine']
  /** `[least, most]`, for a number. */
  readonly limits?: readonly [number, number]
  /** The only data it may be; of a list, what each item may be. */
  readonly 'one of'?: readonly Data[]
  /** How the data is known. It is carried and never read. */
  readonly known?: Named<Data>
}
export type ActionSpec = {
  readonly means: string; readonly with?: Named<Spec>; readonly tells?: Spec
  /** What is lost by it, for whoever is about to request it: a view may say it first, and request only once that is confirmed. It is told and never read by the session. */
  readonly loses?: string
}

const sort: Check<SortOf> = (x, here, faults) => {
  const one: unknown = Array.isArray(x) && x.length === 1 ? x[0] : x
  if ((SORTS as readonly unknown[]).includes(one) && !(Array.isArray(x) && one === 'data')) return x as SortOf
  return wrong(faults, here, `${JSON.stringify(x)} is no sort: a sort is number, text, true or false, name, a list of one of these as ["number"], or data`), 'data'
}
const sortOfData = (x: Data | undefined): SortOf | undefined => {
  if (Array.isArray(x)) { const inner = sortOfData(x[0]); return typeof inner === 'string' && inner !== 'data' ? [inner] : undefined }
  return typeof x === 'number' ? 'number' : typeof x === 'string' ? 'text' : typeof x === 'boolean' ? 'true or false' : isNamed(x) ? 'data'
    : undefined
}
/** The sort a spec says; where it says none, the sort of its `is`. */
export const sortOf = (spec: Spec): SortOf | undefined => spec.sort ?? sortOfData(spec.is)
/** What was said, and for each name that was not, what its spec says it is. */
export const withIs = (specs: Named<Spec> = {}, said: Named<Data> = {}): { [name: string]: Data } =>
  ({ ...Object.fromEntries(Object.entries(specs).flatMap(([name, { is }]) => (is === undefined ? [] : [[name, is]]))), ...said })

const show = (x: unknown): string => JSON.stringify(x) ?? 'nothing'
/** Up to so many are gone through for each item; more are laid out once, to be looked up. */
const FEW = 20
/** Writes every fault of data that does not fit its spec: its sort, its limits, `one of`; of a list, those of each item. Data with names
 *  are one of these as a whole. Null fits no sort. */
export const fits = (spec: Spec, x: unknown, here: string, faults: Fault[]): void => {
  const says = sortOf(spec), limits = spec.limits, only = spec['one of'], unit = spec.unit === undefined ? '' : ` ${spec.unit}`
  const ofSort = (s: Sort, item: unknown, at: string): void => {
    if (s === 'name') return void nameOrVariable(item, at, faults)
    const ok = s === 'number' ? isNumber(item) : s === 'text' ? typeof item === 'string'
      : s === 'true or false' ? typeof item === 'boolean' : isNamed(item) && isData(item)
    if (!ok) wrong(faults, at, `${show(item)} is not ${s === 'number' ? 'a number' : s === 'text' ? 'a text' : s === 'data' ? 'data with names' : s}`)
    else if (s === 'number' && limits !== undefined && ((item as number) < limits[0] || (item as number) > limits[1]))
      wrong(faults, at, `${show(item)} is outside its limits: it is at least ${limits[0]} and at most ${limits[1]}${unit}`)
  }
  let words: string | undefined, all: ReadonlySet<unknown> | undefined
  const isOne = (item: unknown): boolean => (only!.length <= FEW ? only!.some(o => same(o, item)) : (all ??= new Set(only!.map(keyOf))).has(keyOf(item)))
  const one = (s: Sort, item: unknown, at: string): void => {
    ofSort(s, item, at)
    if (only !== undefined && !isOne(item)) wrong(faults, at, `${show(item)} is none of ${words ??= only.map(show).join(', ')}`)
  }
  if (says === undefined) wrong(faults, here, 'has no sort to be held to')
  else if (typeof says === 'string') one(says, x, here)
  else if (Array.isArray(x)) x.forEach((item, i) => one(says[0], item, `${here}[${i}]`))
  else wrong(faults, here, `${show(x)} is not a list`)
}
/** For what an engine computed, when it gives it and when a session wrote it down: limits are for what agents say, and it may pass them. */
export const withoutLimits = ({ limits: _limits, ...more }: Spec): Spec => more
/** Data against what a definition says of it (6). */
export const checkData = (spec: Spec, x: unknown): Checked<Data> => checked((x, here, faults) => (fits(spec, x, here, faults), x as Data))(x)

const limits: Check<readonly [number, number]> = (x, here, faults) => {
  const read = listOf(number)(x, here, faults)
  if (read.length !== 2 || read[0]! > read[1]!) wrong(faults, here, 'limits are [least, most]')
  return [read[0] ?? 0, read[1] ?? 0]
}
const forEngine = held<readonly ['engine']>(x => same(x, ['engine']), 'is ["engine"]: a variable is for all, or for its engine alone', ['engine'])
// A unit is a text here: whoever writes definitions holds it to the table of units.
const specBy = (byEngine: boolean): Shape<Spec> => shape<Spec>({ means: text, is: plain, sort, unit: text, limits, 'one of': listOf(plain),
  known: dataWithNames, for: forEngine }, ['means'], (read, here, faults) => {
  const says = sortOf(read)
  if (says === undefined) return wrong(faults, here, 'says no "sort", and no "is" to take the sort from')
  if (read.limits !== undefined && says !== 'number' && says[0] !== 'number') wrong(faults, under(here, "limits"), 'limits are for a number')
  const { 'one of': all, ...alone } = read
  all?.forEach((item, i) => fits({ ...alone, sort: typeof says === 'string' ? says : says[0] }, item, under(here, `one of[${i}]`), faults))
  if (read.is !== undefined) fits(byEngine ? withoutLimits(read) : read, read.is, under(here, "is"), faults)
})
export const spec = specBy(false)
/** Of a variable in a definition that a session wrote. */
export const specKept = specBy(true)
/** Of a property, a parameter and what is sent with an action, which are for all. */
export const specForAll: Check<Spec> = (x, here, faults) => {
  const read = spec(x, here, faults)
  if (read.for !== undefined) wrong(faults, under(here, 'for'), 'only a variable is for the engine alone')
  return read
}
export const action: Shape<ActionSpec> = shape<ActionSpec>({ means: text, with: byName(specForAll, isPart), tells: specForAll, loses: text }, ['means'])
