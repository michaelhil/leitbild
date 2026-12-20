// The electric actuator of a valve (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'valve-actuator'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number, list = (name: string) => at(id, name).value as number[]
const near = (a: number, b: number, share = 0.01) => expect(Math.abs(a / b - 1)).toBeLessThan(share)

test('gears, hand wheel and weight agree with themselves', () => {
  near(value('motor-speed') / value('gear-ratio'), value('output-speed'))
  near(0.2 * value('motor-start-torque'), value('motor-run-torque'))
  near(1152 / (value('handwheel-ratio') * value('handwheel-efficiency')), value('handwheel-torque-at-limit'))   // 1,152: what the gears may carry with this motor and ratio
  expect(value('torque-switch-setting')).toBeLessThan(1152)
  const c = find(lib, id)!, kg = Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0)
  near(kg, value('mass'))
})

test('the measured curves stand over one row of speeds, and fall with the voltage as stated', () => {
  const curves = ['100', '90', '80', '70', '60', 'current'].map(n => list(`motor-curve-${n}`))
  expect(curves.map(c => c.length)).toEqual(curves.map(() => list('motor-curve-speed').length))
  const steps = list('motor-curve-speed').slice(1).map((s, i) => s - list('motor-curve-speed')[i]!)
  expect(new Set(steps).size).toBe(1)
  const i = list('motor-curve-speed').indexOf(1000)
  expect(curves[0]![i]).toBe(value('motor-start-torque'))
  for (const [k, v] of [[1, 0.9], [2, 0.8], [3, 0.7], [4, 0.6]] as const) {
    const power = Math.log(curves[k]![i]! / curves[0]![i]!) / Math.log(v)
    expect(Math.abs(power - value('motor-voltage-exponent'))).toBeLessThanOrEqual(at(id, 'motor-voltage-exponent').range!)
  }
  expect(list('output-torque-measured').length).toBe(list('output-torque-voltage').length)
})
