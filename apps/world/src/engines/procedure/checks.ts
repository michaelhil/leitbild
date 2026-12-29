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
/** Which variable a check could not read, and why where that is told, in words; undefined: it read one. */
const unreadOf = ({ variables }: Here): string | undefined =>
  typeof variables['cannot read'] !== 'string' ? undefined : `${variables['cannot read']} is not set${typeof variables.because === 'string' ? `: ${variables.because.trim().replace(/\.$/, '')}` : ''}`
/** The same behind the label of what is unknown: of several of which one is enough, for each check in them that read nothing. */
const unreadIn = (read: Read, one: Here): string => {
  if (one.variables.met !== 'unknown') return ''
  if (!isGroup(one)) { const why = unreadOf(one); return why === undefined ? '' : ` (${why})` }
  const all = allChecks(read, one.name).filter(check => unreadOf(check) !== undefined)
  return all.length === 0 ? '' : ` (${all.map(check => `${check.parameters.label as string}, ${unreadOf(check)}`).join('; ')})`
}
/** What the refusal of a confirming begins with where something is open; the page knows it by these words. */
export const OPEN = 'something is open: '
/** What of this is not met, in words: of several that count as one and are met, nothing. */
export const openIn = (read: Read, name: string): readonly string[] => inside(read, name).flatMap(one =>
  (one.variables.met === 'yes' ? [] : isGroup(one) && one.parameters['one is enough'] !== true ? openIn(read, one.name) : [`${one.variables.met as string}: ${one.parameters.label as string}${unreadIn(read, one)}`]))

/** Why a check can never be met as it is written, or undefined. */
export const checkFault = (read: Read, { connected, parameters }: Here): string | undefined => {
  const { variable, why } = parameters as { readonly variable?: string; readonly why?: string | null }, there = connected.length === 1 ? read.component(connected[0]!) : undefined
  const sortOf = (name: string): unknown => (there !== undefined && Object.hasOwn(there.sorts, name) ? there.sorts[name] : undefined)
  return connected.length !== 1 ? 'it is connected with one component, the one it reads'
    : variable === undefined ? 'it says the variable it reads'
    : COMPARE.every(word => parameters[word] === undefined) ? `it says one of ${COMPARE.map(word => `"${word}"`).join(', ')}`
    : there === undefined ? undefined
    : sortOf(variable) === undefined ? `it reads "${variable}", and ${connected[0]} has no variable of that name`
    : why !== undefined && why !== null && sortOf(why) !== 'text' ? `its "why" names "${why}", and ${connected[0]} has ${sortOf(why) === undefined ? 'no variable of that name' : 'that variable not as a text'}` : undefined
}

const isSo = (x: Data, { parameters: said }: Here): boolean =>
  (said['at least'] === undefined || (typeof x === 'number' && x >= (said['at least'] as number))) && (said['at most'] === undefined || (typeof x === 'number' && x <= (said['at most'] as number)))
  && (said.above === undefined || (typeof x === 'number' && x > (said.above as number))) && (said.below === undefined || (typeof x === 'number' && x < (said.below as number)))
  && (said['is true'] === undefined || x === said['is true']) && (said['is text'] === undefined || x === said['is text'])

/** What a check says at a time. It began to be so at the earliest when it was first read. */
const checked = (read: Read, check: Here, time: number, anew: boolean): Named<Data> & { readonly met: Met } => {
  const from = read.component(check.connected[0]!)?.variables ?? {}, variable = check.parameters.variable as string, x = from[variable] ?? null
  if (x === null) return { reads: null, 'so since': null, met: 'unknown', 'cannot read': variable, because: from[check.parameters.why as string] ?? null }
  // What could not be read before is told as read now; a check that always read something says nothing of it.
  const readable = typeof check.variables['cannot read'] === 'string' ? { 'cannot read': null, because: null } : {}
  if (!isSo(x, check)) return { reads: { is: x }, 'so since': null, met: 'no', ...readable }
  const since = anew ? time : (check.variables['so since'] as number | null | undefined) ?? time
  return { reads: { is: x }, 'so since': since, met: time - since >= (check.parameters.for as number) ? 'yes' : 'not yet', ...readable }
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
