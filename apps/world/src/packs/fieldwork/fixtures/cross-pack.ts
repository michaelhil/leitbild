import type { Scene } from '@shared/components'
import { lonLat } from './scene-harness.ts'

/**
 * Test-only fixture for the Fieldwork link to another Pack
 * (`interactions/`): the weather of a scene whose ground and air slow road
 * units. Production code never imports this file.
 */

/**
 * The weather of a scene, in its words: dry, unfrozen ground (the weather's
 * conditions) under one area of 700 m visibility, uniform over the fixture
 * origin and far beyond it, so every Fieldwork unit near the origin stands in
 * fog.
 */
export const foggyWeather = {
  conditions: { gridResolution: 8, surface: { groundTemperatureC: 4, wetness: 0, standingWater: 0, snow: 0, ice: 0, frost: 0 } },
  parts: {
    'weather:fog': {
      is: 'weather-area', label: 'Fog bank', at: { lon: lonLat(0)[0], lat: lonLat(0)[1] },
      set: { semiMajorAxisM: 20_000, semiMinorAxisM: 20_000, falloff: 'uniform', atmosphere: { visibilityM: 700 } },
    },
  },
} satisfies Pick<Scene, 'conditions' | 'parts'>
