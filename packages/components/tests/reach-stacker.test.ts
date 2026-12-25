// The reach stacker (src/common): numbers that say the same thing twice agree, and it can do with a container what it says.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), of = (id: string) => (name: string) => resolve(lib, id, name).value as number, it = of('reach-stacker'), box = of('freight-container-40')

test('both axles together carry the machine, and with a load the machine and the load', () => {
  expect(it('axle-front-empty') + it('axle-rear-empty')).toBeCloseTo(it('mass'), 6); expect(it('axle-front-loaded') + it('axle-rear-loaded')).toBeCloseTo(it('mass') + it('load-limit'), 6)
})
test('what it lifts falls from row to row, and a full container goes into the first row at least', () => {
  expect(it('load-limit')).toBeGreaterThan(it('load-second-row')); expect(it('load-second-row')).toBeGreaterThan(it('load-third-row'))
  expect(it('reach-first-row')).toBeLessThan(it('reach-second-row')); expect(it('reach-second-row')).toBeLessThan(it('reach-third-row')); expect(box('gross-mass') / 1000).toBeLessThan(it('load-limit'))
})
test('a container in the first row is clear of the front tyres, and five of them are lower than the spreader lifts', () => {
  expect(it('reach-first-row') - box('width') / 2).toBeGreaterThan(0.5); expect(it('stack-first-row') * box('height')).toBeLessThan(it('lift-height'))
  expect(Math.abs(it('spreader-width') - box('length'))).toBeLessThan(0.01)
})
test('the driver sits lower than the boom, the machine is no higher with the boom level', () => {
  expect(it('eye-height') - it('seat-height')).toBeGreaterThan(0.7); expect(it('eye-height') - it('seat-height')).toBeLessThan(0.9); expect(it('eye-height')).toBeLessThan(it('height')); expect(it('height')).toBeLessThan(it('height-boom-up'))
})
