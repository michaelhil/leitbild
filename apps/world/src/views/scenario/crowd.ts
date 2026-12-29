// Marks that are many and alike cover each other and all the rest: they are drawn as dots, and the few things among them stay as they
// are. Pure: no map in it.
import type { Visual } from '@leitbild/scenario'
import type { Shown } from '../drawing.ts'

/** So many marks in sight are drawn whole. */
export const MANY = 60
type Told = Pick<Shown, 'visual'>
const kinds = new WeakMap<Visual, string>()
/** Two marks are of one kind where their visuals say the same: they are drawn alike. */
export const kindOf = ({ visual }: Told): string => {
  const kind = kinds.get(visual) ?? JSON.stringify(visual)
  kinds.set(visual, kind)
  return kind
}
/** Its marks have no name of their own: who looks need not tell one from the other. */
export const isNameless = ({ label, shows }: Visual): boolean => label === undefined && (shows as { readonly label?: unknown } | undefined)?.label === undefined
/** The kinds that are dots, by what is in sight: with more than `most` marks those that have no name, the largest first, and only until
 *  the rest are few enough. What has a name is dots only where one kind alone is more than that. */
export const dotsAmong = (inSight: readonly Told[], most = MANY): ReadonlySet<string> => {
  const counts = new Map<string, { readonly nameless: boolean; count: number }>(), dots = new Set<string>()
  for (const one of inSight) {
    const kind = kindOf(one), has = counts.get(kind) ?? { nameless: isNameless(one.visual), count: 0 }
    has.count += 1, counts.set(kind, has)
  }
  let whole = inSight.length
  for (const [kind, { nameless, count }] of [...counts].sort(([, a], [, b]) => Number(b.nameless) - Number(a.nameless) || b.count - a.count))
    if (whole > most && (nameless || count > most)) dots.add(kind), whole -= count
  return dots
}
