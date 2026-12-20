import { electricGridPlugin } from '../../src/plugins/electric-grid/plugin.ts'
import { processPlantPlugin } from '../../src/plugins/process-plant/plugin.ts'
import { physicalLayoutPlugin } from '../../src/plugins/physical-layout/plugin.ts'
import { weatherPlugin } from '../../src/plugins/weather/plugin.ts'
import { fixturePlugin } from './fixture-plugin.ts'

/** The plugins every core test assembles: the test-only fixture plugin plus the
 * shipped plugins whose own behaviour core tests combine with it. */
export const testPlugins = [fixturePlugin, weatherPlugin, processPlantPlugin, physicalLayoutPlugin, electricGridPlugin] as const
