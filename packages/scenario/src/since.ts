// Whether a change can be taken back (98): not where a later line has set the same. The request says which line it reverses, and here every line
// since then is looked at. What nobody has set since goes back as ever.

import type { Line, Refused, Use } from './form.ts'
import type { RequestSent } from './given.ts'
import type { InCopy } from './copy.ts'
import type { Inside } from './inside.ts'
import { no } from './limits.ts'
import { toldOne } from './lines.ts'
import { fullName, inScenario, isIn, isSessionAction, scenarioOf } from './names.ts'
import { through } from './near.ts'
import type { Sees } from './rights.ts'
import { timeInWords } from './text.ts'
import { undoneBy } from './undone.ts'

/** What a line sets: one name of a component, such as its parameter `capacity`; or, with no `list`, the whole of it, with everything in it. */
type IsSet = { readonly component: string; readonly list?: 'at' | 'link' | 'connected' | 'parameters' | 'variables' | 'role' | 'session'; readonly name?: string }

/** The components that were connected with this one before and are not now, or the other way round: a connection is said at one of the two, and is of both. */
const otherEnds = (component: string, now: readonly string[], before: readonly string[]): readonly string[] => {
  const full = (names: readonly string[]): Set<string> => new Set(names.flatMap(name => fullName(scenarioOf(component) ?? '/', name) ?? [])), [a, b] = [full(now), full(before)]
  return [...[...a].filter(name => !b.has(name)), ...[...b].filter(name => !a.has(name))]
}
const setByUse = (component: string, use: Use, was: Use | null | undefined): readonly IsSet[] => {
  if (use.of !== undefined) return [{ component }]
  const { connected } = use
  return [
    ...(['at', 'link'] as const).flatMap(list => (use[list] === undefined ? [] : [{ component, list }])),
    ...(['parameters', 'variables', 'role', 'session'] as const).flatMap(list => Object.keys(use[list] ?? {}).map(name => ({ component, list, name }))),
    ...(connected === undefined ? [] : [component, ...otherEnds(component, connected, was?.connected ?? [])].map((one): IsSet => ({ component: one, list: 'connected' }))),
    ...Object.entries(use.contains ?? {}).flatMap(([inner, one]) => (one === null ? [{ component: inScenario(component, inner) }] : setByUse(inScenario(component, inner), one, was?.contains?.[inner]))),
  ]
}
/** Everything a line has set: nothing where it was refused or only tried. An action of a component's own has set the variables its answer tells, and
 *  through a link those of the component it was passed on to. */
const setBy = (on: Inside, { component, action, with: sent = {}, answer, tried, through: at = component }: Omit<Line, 'n' | 'time'>): readonly IsSet[] => {
  if (action === undefined || answer?.done !== true || tried) return []
  if (action === 'set') return setByUse(component, sent as Use, answer.was)
  if (action === 'take out') return [{ component }]
  if (action === 'take in') return [{ component: inScenario(component, sent.name as string) }, ...(typeof sent.component === 'string' ? [{ component: sent.component }] : [])]
  if (isSessionAction(action)) return []
  const here = at === component ? undefined : on.copy.get(component)
  return Object.keys(answer.now?.variables ?? {}).map(name => ({ component: at, list: 'variables', name: (here && through(on.copy, here, 'variables', name)?.name) ?? name }))
}
const isSame = (a: IsSet, b: IsSet): boolean => (a.list === undefined ? isIn(b.component, a.component) || (b.list === undefined && isIn(a.component, b.component))
  : b.list === undefined ? isIn(a.component, b.component) : a.component === b.component && a.list === b.list && a.name === b.name)

const named = ({ component, list, name }: IsSet): string => {
  if (list === undefined) return component
  return { at: `where ${component} is put`, link: `the link of ${component}`, connected: `what ${component} is connected with`, parameters: `the parameter "${name}" of ${component}`,
    variables: `the variable "${name}" of ${component}`, role: `"${name}" of the role ${component}`, session: `"${name}" of the session` }[list]
}
const did = ({ action }: Line, set: IsSet): string => (set.list !== undefined ? `has set ${named(set)}` : action === 'take in' ? `has taken ${set.component} in` : action === 'take out' ? `has taken ${set.component} out`
  : `has set what ${set.component} is of`)

/** Why a request does not take back the line it says it reverses; undefined: nothing is in the way. A role is told who has set what since as it is told
 *  their line, and else only that it was set. */
export const setSince = (on: Inside, by: string, role: InCopy, sees: Sees, sent: Pick<RequestSent, 'component' | 'action' | 'with' | 'reverses'>): Refused | undefined => {
  const { component, action, with: use = {}, reverses } = sent
  if (reverses === undefined) return undefined
  const at = on.lines.findIndex(line => line.n === reverses), line = on.lines[at]
  if (line === undefined || toldOne(on, line, role, sees) === undefined || setBy(on, line).length === 0)
    return no('data', `This cannot be taken back: line ${reverses} is no change that you are told of.`, 'Send as "reverses" the "n" of the answer to the change.')
  if (undoneBy(on.undone, reverses) !== undefined)
    return no('data', 'This cannot be taken back: the session was set to another time or scenario since, and the change does not count any more.', 'Look at what is so now.')
  const wants = setBy(on, { component, action, with: use, answer: { done: true, was: use as Use } })
  for (const later of on.lines.slice(at + 1).reverse()) {
    const set = undoneBy(on.undone, later.n) === undefined ? setBy(on, later).find(one => wants.some(want => isSame(want, one))) : undefined
    if (set === undefined) continue
    const told = toldOne(on, later, role, sees), when = `at ${timeInWords(later.time, on.says.date, on.time)}, in line ${later.n}`
    return no('data', told === undefined ? `This cannot be taken back: ${named(wants.find(want => isSame(want, set))!)} was set since, ${when}.`
      : `This cannot be taken back: ${told.by === by ? 'you' : told.by ?? 'somebody'} ${told.by === by ? did(later, set).replace(/^has /, 'have ') : did(later, set)} since, ${when}.`,
      'Look at what is so now. What you still want to change, request as a new change.')
  }
  return undefined
}
