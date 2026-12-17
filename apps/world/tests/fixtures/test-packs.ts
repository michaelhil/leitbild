import { electricGridPack } from '../../src/packs/electric-grid/pack.ts'
import { processPlantPack } from '../../src/packs/process-plant/pack.ts'
import { physicalLayoutPack } from '../../src/packs/physical-layout/pack.ts'
import { weatherPack } from '../../src/packs/weather/pack.ts'
import { fixturePack } from './fixture-pack.ts'
import { testDronePack } from './form-library.ts'

/** The Packs every core test assembles: the test-only fixture Pack plus the
 * shipped Packs whose own behaviour core tests combine with it, the Drone Pack as the tests use it. */
export const testPacks = [fixturePack, weatherPack, testDronePack, processPlantPack, physicalLayoutPack, electricGridPack] as const
