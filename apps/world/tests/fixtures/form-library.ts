import { join } from 'node:path'
import type { WorldPack } from '../../src/core/packs/protocol.ts'
import { dronePack } from '../../src/packs/drone/pack.ts'

/**
 * The tests' library (`components/`), named only here. The components the test plugins play, each of a role the tests
 * declare there (library.toml): a unit, a site and a task of the fixture plugin (fixture-pack.ts), and a drone of the
 * drone plugin (`testDronePack`); a test scene names them like any library thing, and the plugin that plays its role
 * says what it calls it.
 */
export const testLibrary: ReadonlyArray<string> = [join(import.meta.dir, 'components')]

/**
 * These Packs as the tests use them: the Drone Pack brings the tests' library, whose drone is of the role it plays and
 * which World's own library has no component of yet.
 */
export const asTested = (packs: ReadonlyArray<WorldPack>): ReadonlyArray<WorldPack> => {
  // The same list each time, so that a scene's form is read once for it (formGiven).
  const known = tested.get(packs)
  if (known !== undefined) return known
  const made = packs.map(pack => pack.descriptor.id === dronePack.descriptor.id ? { ...pack, components: testLibrary } : pack)
  tested.set(packs, made)
  return made
}
const tested = new WeakMap<ReadonlyArray<WorldPack>, ReadonlyArray<WorldPack>>()

/** The Drone Pack as the tests use it (asTested). */
export const testDronePack: WorldPack = asTested([dronePack])[0]!
