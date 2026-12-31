// What was kept, as a look at definitions tells it: without what is for an engine alone (39). Where it lies it stays whole.

import { type Named, tidy, without } from './data.ts'
import type { Definitions } from './definitions.ts'
import type { Definition, Use } from './form.ts'
import { forEngine } from './near.ts'
import { type Reader, containsOver, readerOf } from './whole.ts'

/** The components in one, as they are said there. `of`: that one whole, with all that is said of it. Of one whose definition is not there
 *  nobody knows what is for an engine: then none of its variables is told. */
const inside = async (reader: Reader, said: Named<Use | null>, of: Named<Use | null> | undefined): Promise<Named<Use | null>> => {
  const out: [string, Use | null][] = []
  for (const [name, use] of Object.entries(said)) {
    if (use === null) { out.push([name, null]); continue }
    const all = of?.[name], found = all?.of === undefined ? undefined : await reader.whole(all.of), whole = typeof found === 'object' ? found.definition : undefined
    const open = whole === undefined ? {} : without(use.variables ?? {}, forEngine(whole))
    out.push([name, tidy<Use>({
      ...use, variables: Object.keys(open).length === 0 ? undefined : open,
      contains: use.contains && await inside(reader, use.contains, containsOver(whole?.contains, all?.contains)),
    })])
  }
  return Object.fromEntries(out)
}
/** The same holds for the whole of it: where what it is of is not there or cannot be read, what its variables are is not told. */
export const toldKept = async (definitions: Definitions, kept: Definition): Promise<Definition> => {
  const reader = readerOf(definitions, ''), found = await reader.whole(kept), whole = typeof found === 'object' ? found.definition : kept, hidden = typeof found === 'object' ? forEngine(whole) : Object.keys(kept.variables ?? {})
  return tidy<Definition>({
    ...kept, contains: kept.contains && await inside(reader, kept.contains, whole.contains),
    variables: kept.variables && Object.fromEntries(Object.entries(kept.variables).map(([name, { is, ...spec }]) => [name, is === undefined || hidden.includes(name) ? spec : { ...spec, is }])),
  })
}
