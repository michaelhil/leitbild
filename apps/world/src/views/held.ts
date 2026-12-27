// What a look that stays open has told, held as the one form: how one more answer is laid over it, and what came, went and
// changed by that. Pure: no session, no page. What did not change stays the same data, so that a view can tell by comparing.

import type { Named, Seen, Use } from '@leitbild/scenario'

const inside = (name: string, inner: string): string => (name === '/' ? `/${inner}` : `${name}/${inner}`)
/** Names laid over names: null takes one away. */
const over = <T>(before: Named<T> | undefined, said: Named<T | null>): Named<T> =>
  Object.fromEntries(Object.entries({ ...before, ...said }).filter((pair): pair is [string, T] => pair[1] !== null))

/** What an answer says that differs, laid over what was held (92). Lists are given whole. A component that says another `of` is a new
 *  copy: nothing of the one before stays (75). */
export const laidOver = (before: Use | undefined, said: Use): Use => {
  const { contains, ...own } = said
  if (before === undefined || (said.of !== undefined && said.of !== before.of)) before = {}
  const now: { [name: string]: unknown } = { ...before }
  for (const [name, x] of Object.entries(own)) {
    const names = name === 'parameters' || name === 'variables' || name === 'role' || name === 'engine' || name === 'session'
    if (x === null) delete now[name]
    else now[name] = names ? over(before[name] as Named<unknown> | undefined, x as Named<unknown>) : x
  }
  if (contains !== undefined) {
    const all: { [name: string]: Use } = { ...(before.contains as Named<Use> | undefined) }
    for (const [name, use] of Object.entries(contains)) if (use === null) delete all[name]; else all[name] = laidOver(all[name], use)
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
