// What a look that stays open has told, held as the one form: how one more answer is laid over it, and what came, went and
// changed by that. Pure: no session, no page. What did not change stays the same data, so that a view can tell by comparing.

import type { Named, Seen, Use } from '@leitbild/scenario'

// GOES WITH 4p: the package gives out `same`; then this one goes, and who reads it here reads it there.
/** Whether two data say the same: the order of names carries no meaning. */
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every(name => Object.hasOwn(b, name) && same(a[name as keyof typeof a], b[name as keyof typeof b]))
}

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

/** A component as a view holds it: as the look told it, with its full name. */
export type Held = Omit<Seen, 'contains'> & { readonly contains: readonly string[] }
/** What was made of a use once is given again while the use is the same data. */
const made = new WeakMap<Use, Held>()
/** Every component in what is held, by its full name, the one looked at first. */
export const allIn = (name: string, use: Use, all = new Map<string, Held>()): Map<string, Held> => {
  const { contains = {}, ...own } = use, before = made.get(use)
  const held = before?.name === name ? before : { ...own, name, contains: Object.keys(contains).map(inner => inside(name, inner)) }
  made.set(use, held), all.set(name, held)
  for (const [inner, its] of Object.entries(contains)) if (its !== null) allIn(inside(name, inner), its, all)
  return all
}

export type Changes = { readonly came: readonly string[]; readonly went: readonly string[]; readonly changed: readonly string[] }
/** What came, went and changed between two holdings, by full names. A scenario that takes in or loses a component has changed too. */
export const between = (before: ReadonlyMap<string, Held>, after: ReadonlyMap<string, Held>): Changes => ({
  came: [...after.keys()].filter(name => !before.has(name)),
  went: [...before.keys()].filter(name => !after.has(name)),
  changed: [...after].filter(([name, now]) => { const was = before.get(name); return was !== undefined && was !== now && JSON.stringify(was) !== JSON.stringify(now) }).map(([name]) => name),
})
