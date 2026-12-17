import { join } from 'node:path'
import type { Library } from '@shared/components'
import type { WorldPack } from '../../src/core/packs/protocol.ts'
import { WORLD_THINGS, type ThingLibrary } from '../../src/core/scenes/form.ts'
import { dispatchLibraryRoot, publishEinsatzConfig, readDispatchLibrary } from '../../src/packs/einsatz/library.ts'
import { einsatzPack } from '../../src/packs/einsatz/pack.ts'

/**
 * The thing types World's tests know: World's own, and the plugins of the test scenes (tests/fixtures/scenarios.ts) as
 * test things of their own, each item a part { is: "<plugin>.<item type>", at, set } that comes back as it was. In the
 * step that makes the 17 things components, these become test components of the component library.
 */
export const TEST_THINGS: ThingLibrary = { plugins: [...WORLD_THINGS.plugins, 'fixture', 'drone'] }

/**
 * The test components (`test-components/`): the unit types of the sided Einsatz fixture
 * (src/packs/einsatz/fixtures/sided-run.ts), each declared in full as a dispatch library type, so the wire side-leak
 * tests' scenes name them with `is` like any library type. Each test component is named after its type.
 */
const TEST_COMPONENT: Readonly<Record<string, string>> = {
  carrier: 'test-carrier', flyer: 'test-flyer', runner: 'test-runner', hauler: 'test-hauler', guard: 'test-guard',
  clinic: 'test-clinic', camp: 'test-camp', store: 'test-store', 'escout-type': 'test-scout', 'egun-type': 'test-shooter',
}

let testLibrary: Library | undefined
/** World's dispatch library and the test components. */
export const testDispatchLibrary = (): Library => testLibrary ??= readDispatchLibrary([dispatchLibraryRoot, join(import.meta.dir, 'test-components')])

/** The Einsatz Pack, publishing with the test library. */
export const testEinsatzPack: WorldPack = { ...einsatzPack, publishScenarioConfig: config => publishEinsatzConfig(config, testDispatchLibrary) }

interface SidedUnitType {
  readonly id: string
  readonly properties?: unknown
  readonly standingOrders?: Readonly<Record<string, unknown>>
}

/**
 * An Einsatz selection of the sided fixture with each unit type named as its test component. What a dispatch library
 * type holds no value for, a table (the type's own properties, a standing order on a lost step), the use states in full.
 */
export const ofTestComponents = <S extends { readonly config: { readonly unitTypes: ReadonlyArray<SidedUnitType> } }>(selection: S): S => ({
  ...selection,
  config: {
    ...selection.config,
    unitTypes: selection.config.unitTypes.map(({ id, properties, standingOrders }) => {
      const is = TEST_COMPONENT[id]
      if (is === undefined) throw new Error(`${id}: no test component`)
      return { id, is, ...(properties !== undefined && { properties }), ...(standingOrders?.onStepLost !== undefined && { standingOrders: { onStepLost: standingOrders.onStepLost } }) }
    }),
  },
})
