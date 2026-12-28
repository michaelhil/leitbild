import { COMMON, body, read } from '@shared/components'

/**
 * Which shared component describes which parts of LFR-01, as each component says itself in
 * `[carried.leitbild.lfr-1]` (packages/components/GUIDE.md, "What a component is in the plant"): a part leads to its component's page, and a test
 * holds the numbers both state against each other.
 */
export interface SharedNumber {
  /** The fact of the component, and this plant's number in that fact's unit. */
  readonly fact: string
  readonly plant: number
  /** The plant's value that states it (plant/values.ts), and what turns it into the fact's unit: times, then less. */
  readonly key: string
  readonly times?: number
  readonly less?: number
  /** Why the two differ, where they do. */
  readonly why?: string
}
export interface SharedComponent {
  readonly component: string
  /** Ids of the plant's parts, each written out. */
  readonly plant: ReadonlyArray<string>
  readonly values: ReadonlyArray<SharedNumber>
}
interface Said { readonly plant?: ReadonlyArray<string>; readonly values?: Readonly<Record<string, Omit<SharedNumber, 'fact'>>> }

const library = read([COMMON])
export const lfrSharedComponents: ReadonlyArray<SharedComponent> = [...library.comps.keys()].flatMap(component => {
  const said = body(library, component).carried.find(entry => entry.owner === 'leitbild')?.data['lfr-1'] as Said | undefined
  return said === undefined ? [] : [{ component, plant: said.plant ?? [], values: Object.entries(said.values ?? {}).map(([fact, number]) => ({ fact, ...number })) }]
})

const byPart = new Map(lfrSharedComponents.flatMap(({ component, plant }) => plant.map(id => [id, component] as const)))
/** The shared component that describes a part of the plant, if one does. */
export const sharedComponentOf = (id: string): string | undefined => byPart.get(id)
