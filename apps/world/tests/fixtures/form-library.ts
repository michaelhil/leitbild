import { join } from 'node:path'
import type { Library } from '@shared/components'
import type { WorldPack } from '../../src/core/packs/protocol.ts'
import { componentLibrary } from '../../src/core/scenes/components.ts'
import { dronePack } from '../../src/packs/drone/pack.ts'
import { dispatchLibraryRoot } from '../../src/packs/einsatz/library.ts'
import { einsatzPack } from '../../src/packs/einsatz/pack.ts'

/**
 * The tests' library (`components/`), named only here. The components the test plugins play, each of a role the tests
 * declare there (library.toml): a unit, a site and a task of the fixture plugin (fixture-pack.ts), and a drone of the
 * drone plugin (`testDronePack`); a test scene names them like any library thing, and the plugin that plays its role
 * says what it calls it. And the unit types of the sided Einsatz fixture (src/packs/einsatz/fixtures/sided-run.ts), each
 * declared in full as a dispatch library type, so the wire side-leak tests' scenes name them with `is` like any library
 * type; each is named after its type (test-…). A Pack brings it with World's dispatch library, whose base (dispatch-unit)
 * those types are made from.
 */
export const testLibrary: ReadonlyArray<string> = [dispatchLibraryRoot, join(import.meta.dir, 'components')]
const TEST_COMPONENT: Readonly<Record<string, string>> = {
  carrier: 'test-carrier', flyer: 'test-flyer', runner: 'test-runner', hauler: 'test-hauler', guard: 'test-guard',
  clinic: 'test-clinic', camp: 'test-camp', store: 'test-store', 'escout-type': 'test-scout', 'egun-type': 'test-shooter',
}

/** The tests' library, read. */
export const testDispatchLibrary = (): Library => componentLibrary([...testLibrary])

/**
 * These Packs as the tests use them: the Drone Pack plays the tests' drone role, which World's own does not yet, and
 * each brings the tests' library.
 */
export const asTested = (packs: ReadonlyArray<WorldPack>): ReadonlyArray<WorldPack> => packs.map(pack =>
  pack.descriptor.id === dronePack.descriptor.id ? { ...pack, components: testLibrary, plays: { drone: { as: 'drone' } } }
  : pack.descriptor.id === einsatzPack.descriptor.id ? { ...pack, components: testLibrary }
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
 * type holds no value for, a table (the type's own properties, a standing order on a lost step), the use sets in full,
 * as the dispatch configuration's schema has it (the base offers each as a table).
 */
export const ofTestComponents = <S extends { readonly config: { readonly unitTypes: ReadonlyArray<SidedUnitType> } }>(selection: S): S => ({
  ...selection,
  config: {
    ...selection.config,
    unitTypes: selection.config.unitTypes.map(({ id, properties, standingOrders }) => {
      const is = TEST_COMPONENT[id]
      if (is === undefined) throw new Error(`${id}: no test component`)
      const set = { ...(properties !== undefined && { properties }), ...(standingOrders?.onStepLost !== undefined && { onStepLost: standingOrders.onStepLost }) }
      return { id, is, ...(Object.keys(set).length > 0 && { set }) }
    }),
  },
})

/** A definition whose Einsatz unit types are named as their test components (ofTestComponents). */
export const withTestComponents = <D extends { readonly packs: ReadonlyArray<{ readonly id: string }> }>(definition: D): D => ({
  ...definition,
  packs: definition.packs.map(selection => selection.id === einsatzPack.descriptor.id ? ofTestComponents(selection as never) : selection),
})
