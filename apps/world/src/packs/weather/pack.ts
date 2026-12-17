import { join } from 'node:path'
import type { WorldPack } from '../../core/packs/protocol.ts'
import { weatherPackView } from './ui-pack.ts'

/** The weather plugin on the server: its view (ui-pack.ts) and the components it brings (weather-library/: the weather
 *  area and the weather probe; a root's folder name is its own in the program's library). */
export const weatherPack: WorldPack = { ...weatherPackView, components: [join(import.meta.dir, 'weather-library')] }
