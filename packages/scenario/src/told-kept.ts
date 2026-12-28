// What was kept, as a look at definitions tells it: without what is for an engine alone (39). Where it lies it stays whole.

import { type Named, tidy } from './data.ts'
import type { Definitions } from './definitions.ts'
import type { Definition, Use } from './form.ts'
import { forEngine } from './near.ts'
import { type Reader, containsOver, readerOf } from './whole.ts'

const without = <T>(all: Named<T>, hidden: readonly string[]): Named<T> | undefined => {
  const open = Object.entries(all).filter(([name]) => !hidden.includes(name))
  return open.length === 0 ? undefined : Object.fromEntries(open)
}
/** The components in one, as they are said there. `of`: that one whole, with all that is said of it. Of one whose definition is not there
 *  nobody knows what is for an engine: then none of its variables is told. */
const inside = async (reader: Reader, said: Named<Use | null>, of: Named<Use | null> | undefined): Promise<Named<Use | null>> => {
  const out: [string, Use | null][] = []
  for (const [name, use] of Object.entries(said)) {
    if (use === null) { out.push([name, null]); continue }
    const all = of?.[name], found = all?.of === undefined ? undefined : await reader.whole(all.of), whole = typeof found === 'object' ? found.definition : undefined
    out.push([name, tidy<Use>({
      ...use, variables: use.variables && without(use.variables, whole === undefined ? Object.keys(use.variables) : forEngine(whole)),
      contains: use.contains && await inside(reader, use.contains, containsOver(whole?.contains, all?.contains)),
    })])
  }
  return Object.fromEntries(out)
}
export const toldKept = async (definitions: Definitions, kept: Definition): Promise<Definition> => {
  const reader = readerOf(definitions, ''), found = await reader.whole(kept), whole = typeof found === 'object' ? found.definition : kept, hidden = forEngine(whole)
  return tidy<Definition>({
    ...kept, contains: kept.contains && await inside(reader, kept.contains, whole.contains),
    variables: kept.variables && Object.fromEntries(Object.entries(kept.variables).map(([name, { is, ...spec }]) => [name, is === undefined || hidden.includes(name) ? spec : { ...spec, is }])),
  })
}
