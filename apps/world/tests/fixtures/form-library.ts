import { join } from 'node:path'

/**
 * The tests' library (`components/`), named only here. The components the fixture plugin (fixture-plugin.ts) plays, each
 * of a role the tests declare there (library.toml): a unit, a site and a task; a test scene names them like any library
 * thing, and the plugin that plays its role says what it calls it.
 */
export const testLibrary: ReadonlyArray<string> = [join(import.meta.dir, 'components')]
