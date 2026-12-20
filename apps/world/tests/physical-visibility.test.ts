import { expect, test } from 'bun:test'
import { overlapsPhysicalFootprint, physicalHeightFootprint } from '../src/ui/map/physical-scene/visibility.ts'
import type { PhysicalSceneBounds } from '../src/core/plugins/scene.ts'
const bounds = (min: [number, number, number], max: [number, number, number]): PhysicalSceneBounds => ({ min, max })

test('height-aware exclusion retains a visible tower top whose ground base is offscreen', () => {
  const tower = bounds([2.1, -.1, 0], [2.3, .1, 1])
  const ground = bounds([-1, -1, 0], [1, 1, 0]), eye = [4, 0, 2] as const
  expect(overlapsPhysicalFootprint(tower, physicalHeightFootprint(ground, eye, 0, 1))).toBe(true)
  expect(overlapsPhysicalFootprint(tower, physicalHeightFootprint(ground, eye, 0, .1))).toBe(false)
  expect(overlapsPhysicalFootprint(bounds([-100, -100, 0], [100, 100, 1]), physicalHeightFootprint(ground, eye, 0, 1))).toBe(true)
})

test('horizon, eye-height crossing and invalid camera bounds cannot falsely prove exclusion', () => {
  const ground = bounds([-1, -1, 0], [1, 1, 0]), far = bounds([1000, 1000, 0], [1001, 1001, 10])
  for (const eye of [[0, 0, 0], [0, 0, 5], [0, 0, NaN]] as const) expect(overlapsPhysicalFootprint(far, physicalHeightFootprint(ground, eye, 0, 10))).toBe(true)
})
