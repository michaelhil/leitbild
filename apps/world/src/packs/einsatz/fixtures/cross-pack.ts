import type { Scene } from '@shared/components'
import { nowIso, operationalObjectSchema, type ObjectAudience, type OperationalObject } from '../../../core/model/index.ts'
import { lonLat } from './run-harness.ts'

/**
 * Test-only fixtures for the Einsatz links to other Packs
 * (`interactions/`): an object of another Pack that observes, and the
 * weather of a scene whose ground and air slow road units.
 * Production code never imports this file.
 */

/** An object of another Pack, such as a Drone Pack drone, at a point east of the fixture origin. */
export const observerObject = (id: string, label: string, options: { readonly packId?: string; readonly east?: number; readonly audience?: ObjectAudience } = {}): OperationalObject => {
  const at = nowIso()
  return operationalObjectSchema.parse({
    id,
    kind: 'mobile_entity',
    packId: options.packId ?? 'drone',
    label,
    lifecycle: 'active',
    revision: 0,
    spatial: { frame: { kind: 'wgs84' }, position: { point: { type: 'Point', coordinates: lonLat(options.east ?? 0.01) }, observedAt: at } },
    operational: { status: 'airborne', mode: 'simulated' },
    alerts: [],
    provenance: { source: 'simulator' },
    timestamps: { createdAt: at, updatedAt: at },
    ...(options.audience === undefined ? {} : { audience: options.audience }),
  }) as OperationalObject
}

/**
 * The weather of a scene, in its words: dry, unfrozen ground (the weather's
 * conditions) under one area of 700 m visibility, uniform over the fixture
 * origin and far beyond it, so every Einsatz unit near the origin stands in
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
