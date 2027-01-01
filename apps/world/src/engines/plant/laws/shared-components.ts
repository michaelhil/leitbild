import { body } from '@shared/components'
import { processPlantPwrReferenceModelRef } from './plant-definitions.ts'
import { sharedLibrary } from './specs/reference-coolant-pump.ts'
import { statedIdMatches } from './specs/reference-setpoints.ts'

/**
 * Which shared component describes which parts of the reference PWR, as each component says itself
 * (packages/components/GUIDE.md, "What a component is in the plant"): a part leads to its component's page, and a test
 * holds the numbers both state against each other.
 */
export interface SharedNumber {
  /** The fact of the component, and the plant's number in that fact's unit. */
  readonly fact: string
  readonly plant: number
  /** The key of the plant's parts that states it, and what turns that number into the fact's unit: times, then less. */
  readonly key: string
  readonly times?: number
  readonly less?: number
  /** Why the two differ, where they do. */
  readonly why?: string
}
export interface SharedComponent {
  readonly component: string
  /** Ids of the plant's parts; `*` is anything. */
  readonly plant: ReadonlyArray<string>
  readonly values: ReadonlyArray<SharedNumber>
}

export const referenceSharedComponents: ReadonlyArray<SharedComponent> = [...sharedLibrary.comps.keys()].flatMap(component => {
  const said = body(sharedLibrary, component).carried.find(entry => entry.owner === 'leitbild')?.data as { plant?: ReadonlyArray<string>; values?: Record<string, Omit<SharedNumber, 'fact'>> } | undefined
  return said?.plant === undefined ? [] : [{ component, plant: said.plant, values: Object.entries(said.values ?? {}).map(([fact, number]) => ({ fact, ...number })) }]
})

const patterns = referenceSharedComponents.flatMap(({ component, plant }) => plant.map(pattern => ({ component, pattern })))
/** The shared component that describes a component of a Plant of this model, if one does. */
export const sharedComponentOf = (modelRef: string, id: string): string | undefined =>
  modelRef === processPlantPwrReferenceModelRef ? patterns.find(({ pattern }) => statedIdMatches(pattern, id))?.component : undefined
