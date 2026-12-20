import { electricGridPlugin } from '../../src/packs/electric-grid/plugin.ts'
import { processPlantPlugin } from '../../src/packs/process-plant/plugin.ts'
import { physicalLayoutPlugin } from '../../src/packs/physical-layout/plugin.ts'
import { weatherPlugin } from '../../src/packs/weather/plugin.ts'
import { fixturePlugin } from './fixture-plugin.ts'

/** The plugins every core test assembles: the test-only fixture plugin plus the
 * shipped plugins whose own behaviour core tests combine with it. */
export const testPlugins = [fixturePlugin, weatherPlugin, processPlantPlugin, physicalLayoutPlugin, electricGridPlugin] as const
