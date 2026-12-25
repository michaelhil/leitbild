// The shutdown rods in lead (src/common): masses, forces, spring, tube, stem and the times of the way in follow from one another.
import { expect, test } from 'bun:test'
import { COMMON, find, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'lead-shutdown-rods', G = 9.81
const value = (name: string, part?: string) => resolve(lib, part ? `${id}/${part}` : id, name).value as number
const near = (a: number, b: number, by: number) => expect(a, `${a} against ${b}`).toBeWithin(b - by, b + by + 1e-9)
/** Lead gets lighter by 1.2795 kg/m3 for each kelvin. */
const lead = (K: number) => 11441 - 1.2795 * K, hot = lead(value('hot-temperature'))
const push = value('core-loss') * 1000 * value('push-share') * value('rod-section')

test('the parts of each rod make its mass and its volume', () => {
  near(value('mass', 'heavy-rod') + value('mass', 'tungsten'), value('heavy-mass'), .01)
  near(value('ballast-mass'), value('mass', 'tungsten'), .01)
  near(value('mass', 'heavy-rod') / value('density', 'heavy-rod') * 1000 + value('ballast-volume'), value('heavy-volume'), .05)
  near(value('ballast-volume') / 1000 * value('density', 'tungsten'), value('ballast-mass'), .1)
  near(value('light-volume') / 1000 * value('density', 'light-rod'), value('light-mass'), .1)
  expect(value('density', 'heavy-rod')).toBe(value('absorber-density'))
})
test('in the lead the heavy rod keeps a little weight, without its tungsten no more than the pumps press, and the light one floats', () => {
  near((value('heavy-mass') - value('heavy-volume') / 1000 * hot) * G, value('heavy-force'), 2)
  const bare = (value('heavy-mass') - value('ballast-mass') - (value('heavy-volume') - value('ballast-volume')) / 1000 * hot) * G
  near(bare, value('bare-force'), 1); near(push, value('pump-push'), .5); expect(bare).toBeLessThan(push)
  near((value('light-volume') / 1000 * hot - value('light-mass')) * G, value('float-force'), 3)
})
test('the spring: 25 turns of 12 mm wire give both forces, fit in their room and are not overstressed', () => {
  const [wire, across, turns, room] = [.012, .225, 25, .385], each = 79e9 * wire ** 4 / (8 * across ** 3 * turns), lost = each * value('stroke')
  near(lost, value('spring-force') - value('spring-end-force'), 15)
  expect(wire * turns).toBeLessThan(room)
  const c = across / wire; expect(8 * value('spring-force') * across / (Math.PI * wire ** 3) * ((4 * c - 1) / (4 * c - 4) + .615 / c) / 1e6).toBeWithin(700, 720)
  expect(value('spring-end-force')).toBeGreaterThan(value('float-force') + push)
  near(turns * Math.PI * across * Math.PI / 4 * wire ** 2 * 7850, value('mass', 'spring'), .3)
})
test('the rod fills 29 % of its tube, and the absorber is as long as the core', () => {
  near(value('rod-section') / (Math.PI / 4 * (value('tube-bore') / 1000) ** 2), .29, .002)
  near(value('light-volume') / 1000 / value('rod-section'), value('stroke') - .1, .001)
})
test('the stem weighs little in the lead, one way or the other: the plant may leave it out', () => {
  const tube = Math.PI / 4 * (.024 ** 2 - .021 ** 2) * 7850 * 4.9, kg = tube + 3.9, aside = (metres: number) => Math.PI / 4 * .024 ** 2 * metres * hot
  near(kg, value('mass', 'heavy-stem'), .1); near((kg - aside(1.45)) * G, 12, 3); near((aside(2.85) - kg) * G, 53, 3)
})
test('the published calculation: by our equation the same rod takes longer, because it moves the lead beside it', () => {
  // 250 kg, 0.8 m, 10,259 kg/m3; 1,264.7 N of lift, as [2] gives it; rod 100 mm in a tube of 141.5
  const area = Math.PI / 4 * .01, share = (100 / 141.5) ** 2, float = 1264.7
  const time = (moved: number, drag: number) => { let x = 0, v = 0, t = 0; for (; x < .8; t += .001) { v += (250 * G - float - 10259 * area * drag * (v / (1 - share)) ** 2) / (250 + moved) * .001; x += v * .001 } return t }
  near(time(share / (1 - share) * float / G, 1), .8, .01); near(time(0, 0), value('published-fall'), .01)
})
test('the drive that is lifted off weighs what its pieces weigh', () => near(['heavy-drive', 'heavy-motor', 'heavy-screw', 'heavy-magnet'].reduce((a, p) => a + value('mass', p), 0), value('lift-mass'), 5))
test('order of the times: the light rod is in first, the heavy one a second later, both before the alarm', () => {
  near(value('heavy-fall') - value('light-fall'), 1, .15); expect(value('heavy-fall')).toBeLessThan(value('limit')); expect(find(lib, id)).toBeDefined()
})
