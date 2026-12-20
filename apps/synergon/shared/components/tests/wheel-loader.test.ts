// The wheel loader (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), loader = 'wheel-loader', c = find(lib, loader)!
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(loader, name).value as number, list = (name: string) => at(loader, name).value as number[]
const parts = Object.entries(assembly(lib, c).parts).map(([id, p]) => [id, typeOf(lib, c, p)!] as const), sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const off = (got: number, want: number) => Math.abs(got / want - 1)
/** Square metres of a cylinder's piston, and of the ring round its rod. */
const piston = (name: string) => Math.PI / 4 * (value(`${name}-bore`) / 1000) ** 2, ring = (name: string) => piston(name) - Math.PI / 4 * (value(`${name}-rod`) / 1000) ** 2, stroke = (name: string) => value(`${name}-stroke`) / 1000

test('wheelbase, width and angle give the two turning radii', () => {
  expect(value('axle-to-joint') * 2).toBeCloseTo(value('wheelbase'), 6)
  const middle = value('axle-to-joint') / Math.tan(value('steering-angle') / 2 * Math.PI / 180), half = value('width-over-tyres') / 2
  expect(Math.abs(middle + half - value('turning-radius-outer'))).toBeLessThan(0.02)
  expect(Math.abs(middle - half - value('turning-radius-inner'))).toBeLessThan(0.02)
  expect(value('turning-circle') / 2).toBeGreaterThan(value('turning-radius-outer'))
})
test('the heights of the bucket hang together', () => {
  expect(value('hinge-height') - value('level-bucket-height')).toBeCloseTo(value('hinge-height-ground'), 6)
  expect(value('dump-height')).toBeLessThan(value('load-over-height'))
  expect(value('length-without-bucket')).toBeLessThan(value('length'))
})
test('the parts, the fluids, the operator and the rest are the whole weight', () => {
  const mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1)
  expect(Math.abs(sum(parts.map(([, t]) => mass(t))) + sum(list('mass-beside-parts')) - value('mass'))).toBeLessThan(5)
  expect(parts.filter(([, t]) => at(t, 'removable').value === true && at(t, 'mass').value === undefined).map(([id]) => id)).toEqual([])
})
test('both axles together carry the whole weight, the rear one more than the front one while the bucket is empty', () => {
  expect(value('front-axle-load') + value('rear-axle-load')).toBe(value('mass')); expect(value('rear-axle-load')).toBeGreaterThan(value('front-axle-load'))
})
test('the loads: the maker allows less than the rule of half the tipping load, a bucket of gravel stays below it, and bending costs load', () => {
  expect(value('payload')).toBeLessThan(value('tipping-load') / 2)
  expect(Math.abs(value('bucket-volume') * value('bucket-fill') / 100 * value('gravel-density') - value('bucket-load'))).toBeLessThan(50)
  expect(value('bucket-load')).toBeLessThan(value('payload'))
  // what it carries less when bent follows the cosine: the rear half swings round, the front half does not
  const turned = (deg: number) => 1 - Math.cos(deg * Math.PI / 180), lost = (name: string) => value('tipping-load-straight') - value(name)
  expect(off(lost('tipping-load-35') / turned(35), lost('tipping-load') / turned(value('steering-angle')))).toBeLessThan(0.02)
  // the load that lifts the rear wheels stands a little ahead of the bucket's pins, boom level
  const arm = value('rear-axle-load') * value('wheelbase') / value('tipping-load-straight'), pins = value('boom-length') - value('boom-pivot-behind-axle')
  expect(arm - pins).toBeGreaterThan(0.2); expect(arm - pins).toBeLessThan(0.4)
})
test('boom and pivot bring the pins of the bucket to the stated heights and the stated length', () => {
  const rad = (name: string) => value(name) * Math.PI / 180, up = (angle: number) => value('boom-pivot-height') + value('boom-length') * Math.sin(angle)
  expect(Math.abs(up(rad('boom-angle-highest')) - value('hinge-height'))).toBeLessThan(0.01)
  expect(Math.abs(up(-rad('boom-angle-lowest')) - (value('hinge-height-ground') - value('digging-depth')))).toBeLessThan(0.01)
  const ahead = value('boom-length') * Math.cos(rad('boom-angle-lowest')) - value('boom-pivot-behind-axle')
  expect(Math.abs(value('rear-overhang') + value('wheelbase') + ahead - value('length-without-bucket'))).toBeLessThan(0.01)
})
test('the torque curve has the stated top and gives the stated power', () => {
  const speeds = list('curve-speed'), torques = list('curve-torque'); expect(torques.length).toBe(speeds.length)
  expect(Math.max(...torques)).toBe(value('torque')); expect(speeds[torques.indexOf(value('torque'))]).toBe(value('torque-speed'))
  const power = speeds.map((n, i) => n * Math.PI / 30 * torques[i]! / 1000), top = Math.max(...power)
  expect(off(top, value('power'))).toBeLessThan(0.01)
  for (const n of list('power-speed')) expect(off(power[speeds.indexOf(n)]!, value('power'))).toBeLessThan(0.01)
})
test('the gears: one speed for each, rising, the last is the top speed', () => {
  for (const name of ['speeds-forward', 'speeds-reverse']) { const s = list(name); expect(s.length).toBe(value('gears')); expect([...s].sort((a, b) => a - b)).toEqual(s) }
  expect(list('speeds-forward').at(-1)).toBe(value('top-speed'))
})
test('the ratios give the top speeds at one engine speed, and the push is torque through converter and first gear', () => {
  const ratios = list('gear-ratios'); expect(ratios.length).toBe(value('gears'))
  for (const [i, v] of list('speeds-forward').entries()) expect(off(v / 3.6 * 60 / (value('tyre-circumference') / 1000) * ratios[i]!, 1900)).toBeLessThan(0.01)
  // below the greatest torque times stall ratio and gear, with the losses between
  const all = value('torque') * value('stall-ratio') * ratios[0]! / value('axle-height') / 1000
  expect(value('push')).toBeLessThan(all); expect(value('push')).toBeGreaterThan(all / 2)
})
test('the pumps can fill the cylinders in the stated times', () => {
  const perMinute = (m3: number, s: number) => m3 * 1000 / s * 60
  const lift = perMinute(2 * piston('lift-cylinder') * stroke('lift-cylinder'), value('lift-time')), working = value('pump-1-flow') + value('pump-2-flow')
  expect(lift).toBeLessThan(working); expect(lift).toBeGreaterThan(working / 2)
  expect(off((piston('steering-cylinder') + ring('steering-cylinder')) * stroke('steering-cylinder') * 1000 / value('pump-2-flow') * 60, value('steering-time'))).toBeLessThan(0.02)
  // dumping the raised bucket takes the same flow as lifting
  expect(off(perMinute(ring('tilt-cylinder') * value('tilt-dump-travel') / 1000, value('dump-time')), lift)).toBeLessThan(0.04)
  expect(value('tilt-dump-travel')).toBeLessThan(value('tilt-cylinder-stroke'))
  expect(value('lift-time') + value('dump-time') + value('lower-time')).toBeCloseTo(value('hydraulic-time'), 6)
})
test('the tyre: one turn rolls less than its free round and more than its pressed one', () => {
  expect(value('tyre-circumference')).toBeLessThan(Math.PI * value('tyre-diameter')); expect(value('tyre-circumference')).toBeGreaterThan(2 * Math.PI * value('tyre-loaded-radius'))
  expect(value('axle-height') * 1000).toBeGreaterThan(value('tyre-loaded-radius')); expect(value('axle-height') * 1000).toBeLessThan(value('tyre-diameter') / 2)
  expect(Math.abs(value('track') + value('tyre-width') / 1000 - value('width-over-tyres'))).toBeLessThan(0.03)
})
test('left and right are alike, but for their sides', () => {
  const told = (t: Comp) => ['mass', 'removable', 'holds-pressure', 'daily-check', 'material'].map(n => at(t, n).value)
  const of = new Map(parts); let pairs = 0
  for (const [id, t] of parts) if (id.endsWith('-left')) { expect(told(of.get(id.replace(/left$/, 'right'))!)).toEqual(told(t)); pairs++ }
  expect(pairs).toBe(4)
})
