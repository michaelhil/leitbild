// The layers of the map: which marks belong together, as the visual `map` of each says with `layer` (drawing.ts), and which of them somebody
// who looks has hidden on their own page. The session knows nothing of it. Pure: no page and no map in it.
import { fullName, scenarioOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import type { Shown } from '../drawing.ts'
import { type Definitions, calledIn, definitionOf } from './shown.ts'

/** `marks`: how many are on the map, hidden or not. `colour`: that of its marks, where all of them have one. */
export type Layer = { readonly name: string; readonly label: string; readonly marks: number; readonly colour?: string }
/** The layer a mark belongs to: the component it names, or a word of its own. Undefined: none, and it cannot be hidden. */
export const layerOf = ({ name, follows: { layer } }: Pick<Shown, 'name' | 'follows'>): string | undefined =>
  (typeof layer !== 'string' || layer === '' ? undefined : fullName(scenarioOf(name) ?? '/', layer) ?? layer)
const wordOf = (layer: string): string => layer.slice(layer.lastIndexOf('/') + 1)
/** The layers that have marks now, by what they are called. */
export const layersOn = (shown: readonly Shown[], all: ReadonlyMap<string, Held>, definitions: Definitions): readonly Layer[] => {
  const found = new Map<string, { marks: number; readonly colours: Set<unknown> }>()
  for (const one of shown) {
    const layer = layerOf(one)
    if (layer === undefined) continue
    const has = found.get(layer) ?? { marks: 0, colours: new Set() }
    has.marks += 1, has.colours.add(one.visual.colour), found.set(layer, has)
  }
  return [...found].map(([name, { marks, colours }]): Layer => {
    const held = all.get(name), [colour] = colours
    return { name, label: held === undefined ? wordOf(name) : calledIn(held, definitionOf(held, definitions)), marks, ...(colours.size === 1 && typeof colour === 'string' ? { colour } : {}) }
  }).sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
}
/** What is left on the map when these layers are hidden. What something on the page points at is seen all the same. */
export const seenOn = (shown: readonly Shown[], hidden: ReadonlySet<string>, pointed: ReadonlySet<string>): readonly Shown[] =>
  (hidden.size === 0 ? shown : shown.filter(one => { const layer = layerOf(one); return layer === undefined || !hidden.has(layer) || pointed.has(one.name) }))
