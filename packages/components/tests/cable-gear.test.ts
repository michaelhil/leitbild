// Reel, turntable and turntable barge (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), at = (id: string, name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a - b) / b).toBeLessThan(share)
const SEA = 1.025, CABLE = [2.1, 2.75] as const   // t a cubic metre: sea water, and coiled power cable, light and heavy

test('a reel stands as high as its axis and half its flange, with a cradle under it', () => { expect(at('cable-reel', 'axis-height') + at('cable-reel', 'flange-diameter') / 2).toBeCloseTo(at('cable-reel', 'height'), 2); expect(at('cable-reel', 'axis-height')).toBeGreaterThan(at('cable-reel', 'flange-diameter') / 2); expect(at('cable-reel', 'width-over-all')).toBeGreaterThan(at('cable-reel', 'winding-width')) })
test('the turntable holds the class of load that it says, and more than what lies in it', () => {
  const t = 'cable-turntable', plan = Math.PI * ((at(t, 'diameter') / 2 - 0.5) ** 2 - at(t, 'core-radius') ** 2), full = plan * (at(t, 'wall-height') - at(t, 'deck-height'))
  expect(full * CABLE[0]).toBeLessThan(at(t, 'load-class')); near(full * CABLE[1], at(t, 'load-class'), 0.1); expect(at(t, 'cable-aboard')).toBeLessThan(at(t, 'load-class'))
  expect(at(t, 'wall-height')).toBeLessThan(at(t, 'column-height')); expect(at(t, 'arm-height')).toBeLessThan(at(t, 'crane-height'))
})
test('the barge floats as deep as what it carries makes it', () => {
  const b = 'turntable-barge', box = at(b, 'length') * at(b, 'width') * SEA
  // both ends rise, so the hull pushes aside a little less than a box as long: 0.90 to 0.95 of it
  for (const [draught, mass] of [[at(b, 'draught'), at(b, 'displacement')], [at(b, 'draught-loaded'), at(b, 'bare-mass') + at(b, 'deadweight')]] as const) { expect(mass / (box * draught)).toBeGreaterThan(0.88); expect(mass / (box * draught)).toBeLessThan(0.96) }
  near(at(b, 'bare-mass') + at(b, 'cable-aboard') + 600, at(b, 'displacement'), 0.01); expect(at(b, 'draught')).toBeLessThan(at(b, 'hull-depth')); expect(at(b, 'table-diameter')).toBeLessThan(at(b, 'width'))
})
test('a lorry passes under the cable way', () => { const w = 'cable-roller-way'; expect(at(w, 'clear-height')).toBeGreaterThan(5); expect(at(w, 'clear-height')).toBeLessThan(at(w, 'run-height')) })
