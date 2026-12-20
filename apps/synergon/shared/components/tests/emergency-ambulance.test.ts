// The emergency ambulance (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), ambulance = 'emergency-ambulance'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(ambulance, name).value as number, list = (name: string) => at(ambulance, name).value as number[]
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const c = find(lib, ambulance)!, parts = Object.entries(assembly(lib, c).parts).map(([id, p]) => [id, typeOf(lib, c, p)!] as const)
const mass = (id: string) => at(parts.find(([n]) => n === id)![1], 'mass').value as number

test('lengths and weights add up', () => {
  expect(value('front-overhang') + value('wheelbase') + value('rear-overhang')).toBeCloseTo(value('length'), 6)
  expect(Math.abs(sum(list('mass-made-of')) - value('mass'))).toBeLessThan(5)
  expect(value('gross-mass') - value('mass') - value('people') * value('person-mass')).toBe(value('spare-mass'))
  expect(value('platform-load') - mass('stretcher')).toBe(value('patient-mass'))
  // what is listed here is most of the allowance for equipment, never more than it; radios, linen and what is used up are the rest
  const listed = sum(parts.map(([, t]) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1)))
  expect(listed).toBeLessThan(list('mass-made-of')[2]!)
  expect(listed).toBeGreaterThan(list('mass-made-of')[2]! / 2)
})
test('the seats are the seats there are, and everybody has a place', () => {
  expect(parts.filter(([id]) => id.startsWith('attendant-seat-')).length).toBe(value('seats-with-patient'))
  expect(value('seats') - value('seats-with-patient')).toBe(value('crew'))
  expect(value('seats') + value('patient-places')).toBe(value('people'))
})
test('the tank gives the range, and the cylinders the litres and the minutes', () => {
  expect(Math.abs(value('fuel-tank') / value('fuel-use') * 100 - value('driving-range'))).toBeLessThan(10)
  const [main, portable] = list('oxygen-cylinder-volume')
  expect(main! * value('oxygen-pressure') * value('oxygen-cylinders')).toBe(value('oxygen-main'))
  expect(portable! * value('oxygen-pressure')).toBe(value('oxygen-portable'))
  for (const name of ['oxygen-main', 'oxygen-portable']) expect(list(`${name}-time`)).toEqual([value('oxygen-flow'), 10].map(flow => Math.round(value(name) / flow)))
})
