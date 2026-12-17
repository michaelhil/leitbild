import { join } from 'node:path'
import type { Library } from '@shared/components'
import type { WorldPack } from '../../src/core/packs/protocol.ts'
import { componentLibrary } from '../../src/core/scenes/components.ts'
import { dronePack } from '../../src/packs/drone/pack.ts'
import { dispatchLibraryRoot } from '../../src/packs/einsatz/library.ts'
import { einsatzPack } from '../../src/packs/einsatz/pack.ts'

/**
 * The components the test plugins play (`test-played/`), each of a role the tests declare there (library.toml): a unit,
 * a site and a task of the fixture plugin (fixture-pack.ts), and a drone of the drone plugin (`testDronePack`). A test
 * scene names them like any library thing; the plugin that plays its role says what it calls it.
 */
export const testPlayedRoot = join(import.meta.dir, 'test-played')


/**
 * The test components (`test-components/`): the unit types of the sided Einsatz fixture
 * (src/packs/einsatz/fixtures/sided-run.ts), each declared in full as a dispatch library type, so the wire side-leak
 * tests' scenes name them with `is` like any library type. Each test component is named after its type.
 */
export const testComponentsRoot = join(import.meta.dir, 'test-components')
const TEST_COMPONENT: Readonly<Record<string, string>> = {
  carrier: 'test-carrier', flyer: 'test-flyer', runner: 'test-runner', hauler: 'test-hauler', guard: 'test-guard',
  clinic: 'test-clinic', camp: 'test-camp', store: 'test-store', 'escout-type': 'test-scout', 'egun-type': 'test-shooter',
}

/** World's dispatch library and the test components. */
export const testDispatchLibrary = (): Library => componentLibrary([dispatchLibraryRoot, testComponentsRoot])

/**
 * These Packs as the tests use them: the Drone Pack plays the tests' drone role, which World's own does not yet, and
 * the Einsatz Pack brings the test components beside World's dispatch library.
 */
export const asTested = (packs: ReadonlyArray<WorldPack>): ReadonlyArray<WorldPack> => packs.map(pack =>
  pack.descriptor.id === dronePack.descriptor.id ? { ...pack, components: [testPlayedRoot], plays: { drone: { as: 'drone' } } }
  : pack.descriptor.id === einsatzPack.descriptor.id ? { ...pack, components: [dispatchLibraryRoot, testComponentsRoot] }
  : pack)

/** The Drone Pack and the Einsatz Pack as the tests use them (asTested). */
export const testDronePack: WorldPack = asTested([dronePack])[0]!
export const testEinsatzPack: WorldPack = asTested([einsatzPack])[0]!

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

/** A definition whose Einsatz unit types are named as their test components (ofTestComponents). */
export const withTestComponents = <D extends { readonly packs: ReadonlyArray<{ readonly id: string }> }>(definition: D): D => ({
  ...definition,
  packs: definition.packs.map(selection => selection.id === einsatzPack.descriptor.id ? ofTestComponents(selection as never) : selection),
})
