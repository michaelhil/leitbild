// The cooling water pump, its rotor and its motor (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), pump = 'cooling-water-pump', rotor = 'cooling-water-pump-rotor', motor = 'cooling-water-pump-motor'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (ref: string | Comp, name: string) => at(ref, name).value as number
// kg of each part of a component, one piece times how many
const parts = (id: string) => {
  const c = find(lib, id)!
  return Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([name, p]) => {
    const t = typeOf(lib, c, p)!, n = at(t, 'count')
    return [name, value(t, 'mass') * (n.status === 'value' ? n.value as number : 1)]
  })) as Record<string, number>
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

test('the rotor weighs what its pieces weigh', () => {
  expect(Math.abs(sum(Object.values(parts(rotor))) - value(rotor, 'mass'))).toBeLessThan(1)
})

test('the bare pump, and the set with motor and frame, weigh what their pieces weigh', () => {
  const p = parts(pump), outside = ['motor', 'base-frame', 'coupling-guard', 'coupling-motor-half']
  // the published bare pump has no coupling: the rotor's half is taken off it
  const bare = sum(Object.entries(p).filter(([n]) => !outside.includes(n)).map(([, kg]) => kg)) - parts(rotor)['coupling-half']!
  expect(Math.abs(bare - value(pump, 'mass'))).toBeLessThan(2)
  expect(Math.abs(sum(Object.values(p)) - value(pump, 'mass-set'))).toBeLessThan(5)
})

test('power, torque and current agree', () => {
  const water = 995 * 9.81 * value(pump, 'rated-flow') / 3600 * value(pump, 'rated-head') / 1000   // kW
  expect(water / value(pump, 'efficiency')).toBeCloseTo(value(pump, 'shaft-power'), -1)
  expect(value(motor, 'rated-power') * 1000 / (value(motor, 'rated-speed') * Math.PI / 30)).toBeCloseTo(value(motor, 'rated-torque'), -1)
  expect(value(motor, 'rated-power') / (Math.sqrt(3) * value(motor, 'voltage') * value(motor, 'efficiency') * value(motor, 'power-factor'))).toBeCloseTo(value(motor, 'rated-current'), 0)
  expect(value(pump, 'shaft-power') * (1 / value(motor, 'efficiency') - 1)).toBeCloseTo(value(motor, 'heat-to-room'), 0)
  expect(value(pump, 'shaft-power')).toBeLessThan(value(motor, 'rated-power'))
})

test('sizes stated in two places agree', () => {
  expect(value(pump, 'impeller-diameter')).toBe(value(rotor, 'impeller-diameter'))
  expect(value(pump, 'shaft-height') - value(motor, 'shaft-height') + value(motor, 'height')).toBe(value(pump, 'height-motor'))
  const head = at(pump, 'curve-head').value as number[], flow = at(pump, 'curve-flow').value as number[]
  expect(head[flow.indexOf(value(pump, 'rated-flow'))]).toBe(value(pump, 'rated-head'))
})
