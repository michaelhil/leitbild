// What a step of a procedure checks, read from the components its checks are connected with, and whether each way on from it is met.
// A variable of the sort data is data with names, so what was read, a number or true or a text, stands under "is".
import type { Data, Named, Read, ReadComponent } from '@leitbild/scenario'

export type Here = ReadComponent & { readonly name: string }
type Met = 'yes' | 'not yet' | 'no' | 'unknown'
const COMPARE = ['at least', 'at most', 'above', 'below', 'is true', 'is text'] as const

export const inside = (read: Read, name: string): readonly Here[] => read.component(name)!.contains.map(one => ({ name: one, ...read.component(one)! }))
  .sort((a, b) => ((a.parameters.number as number | undefined) ?? 0) - ((b.parameters.number as number | undefined) ?? 0) || (a.name < b.name ? -1 : 1))

/** Several checks that count as one read nothing themselves: they say no variable, and may contain more. */
const isGroup = ({ ofs }: Here): boolean => ofs.includes('tools/procedure/checks')
/** Every check in this, and in several that count as one. */
export const allChecks = (read: Read, name: string): readonly Here[] => inside(read, name).flatMap(one => (isGroup(one) ? allChecks(read, one.name) : [one]))
/** What of this is not met, in words: of several that count as one and are met, nothing. */
export const openIn = (read: Read, name: string): readonly string[] => inside(read, name).flatMap(one =>
  (one.variables.met === 'yes' ? [] : isGroup(one) && one.parameters['one is enough'] !== true ? openIn(read, one.name) : [`${one.variables.met as string}: ${one.parameters.label as string}`]))

/** Why a check can never be met as it is written, or undefined. */
export const checkFault = ({ connected, parameters }: Here): string | undefined =>
  connected.length !== 1 ? 'it is connected with one component, the one it reads'
    : parameters.variable === undefined ? 'it says the variable it reads'
    : COMPARE.every(word => parameters[word] === undefined) ? `it says one of ${COMPARE.map(word => `"${word}"`).join(', ')}` : undefined

const isSo = (x: Data, { parameters: said }: Here): boolean =>
  (said['at least'] === undefined || (typeof x === 'number' && x >= (said['at least'] as number))) && (said['at most'] === undefined || (typeof x === 'number' && x <= (said['at most'] as number)))
  && (said.above === undefined || (typeof x === 'number' && x > (said.above as number))) && (said.below === undefined || (typeof x === 'number' && x < (said.below as number)))
  && (said['is true'] === undefined || x === said['is true']) && (said['is text'] === undefined || x === said['is text'])

/** What a check says at a time. It began to be so at the earliest when it was first read. */
const checked = (read: Read, check: Here, time: number, anew: boolean): Named<Data> & { readonly met: Met } => {
  const x = read.component(check.connected[0]!)?.variables[check.parameters.variable as string] ?? null
  if (x === null) return { reads: null, 'so since': null, met: 'unknown' }
  if (!isSo(x, check)) return { reads: { is: x }, 'so since': null, met: 'no' }
  const since = anew ? time : (check.variables['so since'] as number | null | undefined) ?? time
  return { reads: { is: x }, 'so since': since, met: time - since >= (check.parameters.for as number) ? 'yes' : 'not yet' }
}
/** Of all the checks of a way the least good one counts; where one is enough, the best. */
const together = (all: readonly Met[], oneIsEnough: boolean): Met => {
  const order: readonly Met[] = oneIsEnough ? ['yes', 'not yet', 'unknown', 'no'] : ['no', 'unknown', 'not yet', 'yes']
  return order.find(met => all.includes(met))!
}
type Gave = { [name: string]: Named<Data> }
/** Whether what is in this is met together, and the variables of each check in it into `gave`. */
const metIn = (read: Read, one: Here, time: number, anew: boolean, gave: Gave): Met | undefined => {
  const all = inside(read, one.name).map(check => {
    if (isGroup(check)) { const met = metIn(read, check, time, anew, gave) ?? 'unknown'; gave[check.name] = { met }; return met }
    const now = checked(read, check, time, anew)
    gave[check.name] = now
    return now.met
  })
  return all.length === 0 ? undefined : together(all, one.parameters['one is enough'] === true)
}
/** The variables of every way of a step and of every check in it. `anew`: the step begins, and what was read before counts no more. */
export const checksOf = (read: Read, step: string, time: number, anew = false): { readonly [name: string]: Named<Data> } => {
  const gave: Gave = {}
  for (const way of inside(read, step)) {
    const met = metIn(read, way, time, anew, gave)
    gave[way.name] = { met: met === undefined || (met === 'yes' && (way.parameters['to judge'] as readonly string[]).length > 0) ? 'not checked' : met }
  }
  return gave
}
