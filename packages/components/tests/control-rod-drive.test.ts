// The control rod drive (src/common): steps, travel, indicator, pace and weight agree with one another, and with the reactor vessel it stands on.
import { expect, test } from 'bun:test'
import { COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'control-rod-drive', vessel = 'reactor-pressure-vessel'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string, of = id) => at(of, name).value as number
const part = (of: string, name: string) => { const c = find(lib, of)!, t = lib.comps.get(`${of}/${name}`) ?? typeOf(lib, c, { is: `./${name}` } as never); return t! }

test('steps make the travel, and six of them the distance of the indicator\'s coils', () => {
  expect(value('step') / 1000 * value('travel-steps')).toBeCloseTo(value('travel'), 2)
  expect(value('indicator-spacing') / value('step')).toBeCloseTo(6, 6)
  expect(value('travel-steps') % 6).toBe(0)
  expect(value('difference-alarm')).toBeGreaterThan(2 * value('indicator-error'))      // no alarm while all is well
})
test('a step ends before the next is ordered, at the fastest pace too', () => {
  expect(value('step-time') / 1000).toBeLessThan(60 / 72); expect(60 / value('step-interval')).toBe(48)      // steps a minute
})
test('the currents: more to pull than to hold, and the holding coil stays cooler', () => {
  expect(value('lift-hold-current')).toBeLessThan(value('lift-pull-current')); expect(value('holding-current')).toBeLessThan(value('gripper-current'))
  expect(value('gripper-current') * value('coil-resistance')).toBeGreaterThan(105); expect(value('gripper-current') * value('coil-resistance')).toBeLessThan(135)      // 125 V
})
test('the fall: the weight in water is less than in air, and the published times lie under the limit', () => {
  const pull = value('weight-in-water') * 1000 / value('falling-mass'); expect(pull).toBeGreaterThan(8); expect(pull).toBeLessThan(9.81)
  for (const s of [value('measured-fall'), ...(at(id, 'second-fall').value as unknown as number[])]) expect(s).toBeLessThan(value('longest-fall'))
  expect(value('brake-steps') / value('travel-steps')).toBeLessThan(.18)
})
test('the stack goes over the housing cold, not hot, and leaves room for the air', () => {
  expect(Math.abs(value('stack-bore') - value('housing-width'))).toBeLessThan(.13)
  expect(value('drive-pitch') - value('stack-width')).toBe(32)
  expect(value('assembly-pitch', vessel) * Math.SQRT2).toBeCloseTo(value('drive-pitch'), 0)
})
test('it says what the reactor vessel says', () => {
  expect(value('drives')).toBe(value('rod-clusters', vessel)); expect(value('travel')).toBe(value('rod-travel', vessel)); expect(value('longest-fall')).toBe(value('rod-fall-time', vessel))
  expect(value('design-pressure')).toBe(value('design-pressure', vessel))
  expect(Math.abs(value('falling-mass') - (at(part(id, 'drive-rod'), 'mass').value as number) - (at(part(vessel, 'control-rods'), 'mass').value as number))).toBeLessThan(5)      // the two clusters are of two plants
})
