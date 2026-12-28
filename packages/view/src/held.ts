// What a look that stays open has told, held as the one form: how one more answer is laid over it, and what came, went and
// changed by that. Pure: no session, no page. What did not change stays the same data, so that a view can tell by comparing.

import { type At, NOTHING_SAID, type Named, type Seen, type SoFar, type Use, atOf, further, same, saysWhere, told } from '@leitbild/scenario'

const inside = (name: string, inner: string): string => (name === '/' ? `/${inner}` : `${name}/${inner}`)
/** What an answer says that differs, laid over what was held (92). It is not how a use is laid over another: a component that says
 *  another `of` is told only as far as it differs too. Parameters and variables are told by name, all else whole, and null is what is
 *  not there any more; of a parameter or a variable it is "not set". */
export const laidOver = (before: Use | undefined, said: Use): Use => {
  const now: { [name: string]: unknown } = { ...before }
  for (const [name, x] of Object.entries(said)) {
    if (name === 'contains') continue
    if (x === null) delete now[name]
    else now[name] = name === 'parameters' || name === 'variables' ? { ...before?.[name], ...x as object } : x
  }
  if (said.contains !== undefined) {
    const all: { [name: string]: Use | null } = { ...before?.contains }
    for (const [name, use] of Object.entries(said.contains)) if (use === null) delete all[name]; else all[name] = laidOver(all[name] ?? undefined, use)
    now.contains = all
  }
  return now as Use
}

/** A component as a view holds it: as the look told it, with its full name, and with `where` it is, also of what is inside. */
export type Held = Omit<Seen, 'contains'> & { readonly contains: readonly string[] }
/** Where a component is (12): as its engine says it on the earth, or else counted from "/". No look tells both, so whoever reads
 *  `where` alone loses all that is moved. It may be a place in metres. */
export const placeOf = ({ variables, where }: Pick<Held, 'variables' | 'where'>): At | undefined => {
  const at = variables?.at as unknown
  return typeof at === 'object' && at !== null && 'lon' in at ? at as At : where ?? undefined
}
/** Of a component: what a view holds of it, the place around it, and its own, from which what it contains is counted on. */
type Made = { readonly held: Held; readonly around: SoFar | undefined; readonly so: SoFar }
/** What was made of a use once is given again while the use is the same data and the place around it is the same. */
const made = new WeakMap<Use, Made>()
const make = (name: string, use: Use, around: SoFar | undefined): Made => {
  const { contains = {}, ...own } = use, held = { ...own, name, contains: Object.keys(contains).map(inner => inside(name, inner)) }
  // The component looked at says where it is: counted from "/" already, or on the earth.
  if (around === undefined) return { held, around, so: further(NOTHING_SAID, placeOf(held)) }
  const so = further(around, atOf(use))
  return { held: so.said && !saysWhere(use) ? { ...held, where: told(so) } : held, around, so }
}
/** Every component in what is held, by its full name, the one looked at first. A look says `where` of that one alone; of what is inside
 *  it is worked out here, as the session does it. The sum is carried down as it is, not as it is told, so nothing is rounded twice. */
export const allIn = (name: string, use: Use, all = new Map<string, Held>(), around?: SoFar): Map<string, Held> => {
  const before = made.get(use), now = before?.held.name === name && same(before.around, around) ? before : make(name, use, around)
  made.set(use, now), all.set(name, now.held)
  for (const [inner, its] of Object.entries(use.contains ?? {})) if (its !== null) allIn(inside(name, inner), its, all, now.so)
  return all
}

export type Changes = { readonly came: readonly string[]; readonly went: readonly string[]; readonly changed: readonly string[] }
/** What came, went and changed between two holdings, by full names. A scenario that takes in or loses a component has changed too. */
export const between = (before: ReadonlyMap<string, Held>, after: ReadonlyMap<string, Held>): Changes => ({
  came: [...after.keys()].filter(name => !before.has(name)),
  went: [...before.keys()].filter(name => !after.has(name)),
  changed: [...after].filter(([name, now]) => { const was = before.get(name); return was !== undefined && !same(was, now) }).map(([name]) => name),
})
