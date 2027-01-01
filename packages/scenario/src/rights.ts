// What a role may see, request and change (42 to 51), and what it may be told (48). One file says it: a look, an answer, a line, a
// fault and an open look all go through here.

import type { Copy, InCopy, Wrong } from './copy.ts'
import { type Data, type Named, isNamed, saidOf, tidy } from './data.ts'
import type { Answer, AnswerFault, Line, RoleForm, Use } from './form.ts'
import { from } from './near.ts'
import { fullName, isIn, readComponentName, scenarioOf, withNoVariable } from './names.ts'
import { type Spec, sortOf } from './spec.ts'

export type List = 'sees' | 'requests' | 'changes'
export type Sees = (component: string) => boolean
/** The places of one list of a role by their full names: they are read from where the role is (44). */
export const places = (role: InCopy | undefined, list: List): string[] => (role?.role?.[list] ?? []).flatMap(place => from(role!, place) ?? [])
/** Whether a role may request, or change, a component: with `one`, this one action or parameter of it; without, all of it. */
export type May = (component: string, one?: string) => boolean
/** What a role may, as it is now: a change is held to what the role that requests it had before (50). */
export type Rights = { readonly role: string; readonly sees: Sees; readonly requests: May; readonly changes: May }
export const rightsOf = (role: InCopy | undefined): Rights => {
  const [sees, requests, changes] = (['sees', 'requests', 'changes'] as const).map(list => {
    const all = places(role, list)
    // A place that names one action or parameter holds no component: nothing is inside it.
    return (component: string, one?: string): boolean => all.some(place => isIn(component, place) || (one !== undefined && place === `${component}.${one}`))
  })
  return { role: role?.name ?? '', sees: sees!, requests: requests!, changes: changes! }
}
export const hasTaken = (agent: string, role: InCopy | undefined): boolean => role?.role?.['taken by'].includes(agent) === true

/** The names in data, each with the full name it leads to, `.variable` with it: only what is of the sort `name`. */
export const namesIn = (specs: Named<Spec> | undefined, said: Named<Data>, scenario: string): { readonly under: string; readonly to: string }[] => {
  const all: { readonly under: string; readonly to: string }[] = []
  withNames(specs, said, (name, under) => { const to = fullName(scenario, name); if (to !== undefined) all.push({ under, to }); return name })
  return all
}
/** Data with every name in it written anew. `anew` gives undefined for a name that goes. */
export const withNames = (specs: Named<Spec> | undefined, said: Named<Data>, anew: (name: string, under: string) => string | undefined): Named<Data> =>
  Object.fromEntries(Object.entries(said).flatMap(([under, x]): [string, Data][] => {
    const spec = saidOf(specs, under), sort = spec && sortOf(spec)
    if (sort === 'name' && typeof x === 'string') { const now = anew(x, under); return now === undefined ? [] : [[under, now]] }
    if (Array.isArray(sort) && sort[0] === 'name' && Array.isArray(x))
      return [[under, x.flatMap(name => (typeof name === 'string' ? anew(name, under) ?? [] : [name]))]]
    return [[under, x]]
  }))
/** Data with full names, for an engine, which reads no name from somewhere. */
export const fullNames = (specs: Named<Spec> | undefined, said: Named<Data>, scenario: string): Named<Data> =>
  withNames(specs, said, name => fullName(scenario, name) ?? name)

/** What a role that sees so much is told of data: a name of what it may not see is left out. */
export const seenNames = (specs: Named<Spec> | undefined, said: Named<Data>, scenario: string, sees: Sees): Named<Data> =>
  withNames(specs, said, name => { const to = fullName(scenario, name); return to === undefined || sees(withNoVariable(to)) ? name : undefined })
export const seenRole = (role: RoleForm, scenario: string, sees: Sees): RoleForm => {
  const list = (all: readonly string[] | null | undefined): readonly string[] | undefined =>
    all?.filter(place => { const to = fullName(scenario, place); return to !== undefined && sees(withNoVariable(to)) })
  return tidy<RoleForm>({ ...role, sees: list(role.sees), requests: list(role.requests), changes: list(role.changes) })
}
/** A use that tells what a component was, without the names a role may not see: as a look at it leaves them out. What it contains is
 *  told so by itself. */
export const seenUse = ({ name, definition }: Pick<InCopy, 'name' | 'definition'>, use: Use, sees: Sees): Use => {
  const scenario = scenarioOf(name) ?? '/', isSeen = (written: string): boolean => sees(fullName(scenario, written) ?? '/')
  return tidy<Use>({
    ...use, parameters: use.parameters && seenNames(definition.parameters, use.parameters, scenario, sees),
    variables: use.variables && seenNames(definition.variables, use.variables, scenario, sees),
    connected: use.connected?.filter(isSeen), link: use.link && !isSeen(use.link.to) ? undefined : use.link,
    role: use.role && seenRole(use.role, scenario, sees),
  })
}
export const toldTo = (sees: Sees, faults: readonly Wrong[]): AnswerFault[] =>
  faults.filter(fault => sees(fault.component)).map(({ component, why, to, less }) =>
    ({ component, why: to !== undefined && less !== undefined && !sees(to) ? less : why }))

/** What lies in a request or an answer from another role, without the names this role may not see. Texts say names in any words, so of
 *  them only whether it was done is told. */
const without = (copy: Copy, x: Data, scenario: string, sees: Sees): Data | undefined => {
  if (typeof x === 'string') {
    const read = readComponentName(x), to = read && withNoVariable(fullName(scenario, x) ?? '/')
    return to === undefined || sees(to) || (!x.includes('/') && !copy.has(to)) ? x : undefined
  }
  if (Array.isArray(x)) return x.flatMap(item => without(copy, item, scenario, sees) ?? [])
  if (!isNamed(x)) return x
  return Object.fromEntries(Object.entries(x).flatMap(([name, item]) => {
    const now = without(copy, item as Data, scenario, sees)
    return now === undefined || (name === 'link' && isNamed(now) && now.to === undefined) ? [] : [[name, now]]
  }))
}
const answerTold = (copy: Copy, answer: Answer, scenario: string, sees: Sees): Answer => {
  if (!answer.done) return { done: false, why: 'It was refused.', instead: 'Look at the component from a role that sees more.',
    because: answer.because }
  const { told: _told, faults, now, was, tells, stays: _stays, ...rest } = answer
  const less = <T>(x: T): T | undefined => (x === undefined ? undefined : without(copy, x as Data, scenario, sees) as T | undefined)
  return tidy<Answer>({
    ...rest, told: 'It was done.', now: less(now), was: less(was), tells: less(tells), faults: faults && toldTo(sees, faults),
  } as Answer)
}
/** A line as a role is told it (63), or undefined. What was requested from a role it may not see is not told; what was requested from
 *  another that sees more than this one is told without the names this one may not see (48). */
export const lineTold = (copy: Copy, line: Line, role: InCopy, sees: Sees, said: string | undefined = line.from): Line | undefined => {
  if (!sees(line.component) || (said !== undefined && said !== role.name && !sees(said))) return undefined
  const other = said === undefined || said === role.name ? undefined : copy.get(said)
  if (said === undefined || said === role.name || (other !== undefined && places(other, 'sees').every(sees))) return line
  const scenario = scenarioOf(line.component) ?? '/', { through, with: sent, answer, ...rest } = line
  return tidy<Line>({
    ...rest, through: through !== undefined && sees(through) ? through : undefined, answer: answer && answerTold(copy, answer, scenario, sees),
    with: sent && without(copy, sent, scenario, sees) as Named<Data>,
  })
}
