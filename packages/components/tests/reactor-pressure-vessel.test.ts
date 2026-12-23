// The reactor vessel (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'reactor-pressure-vessel'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number
const c = find(lib, id)!, parts = Object.entries(assembly(lib, c).parts).map(([name, p]) => [name, typeOf(lib, c, p)!] as const)
const part = (name: string) => parts.find(([n]) => n === name)![1], count = (name: string) => at(part(name), 'count').value as number, mass = (name: string) => at(part(name), 'mass').value as number

test('the core adds up: assemblies, rods, metal and room for water', () => {
  expect(count('fuel') + 1).toBe(value('fuel-assemblies'))
  const each = (value('fuel-mass') + value('cladding-mass')) * 1000 / value('fuel-assemblies')
  expect(Math.abs(mass('fuel') - each - 25)).toBeLessThan(5); expect(mass('fuel-assembly')).toBe(mass('fuel'))
  // the oxide inside the tubes has the density such pellets have, a little under 11 t a cubic metre
  const bore = value('fuel-rod-diameter') / 1000 - 2 * .00057, inside = value('fuel-assemblies') * value('rods-per-assembly') * Math.PI / 4 * bore ** 2 * value('heated-length')
  expect(value('fuel-mass') / inside).toBeGreaterThan(9.5); expect(value('fuel-mass') / inside).toBeLessThan(10.96)
  const square = value('fuel-assemblies') * (value('assembly-pitch') / 1000) ** 2, rods = value('fuel-assemblies') * (value('rods-per-assembly') * Math.PI / 4 * (value('fuel-rod-diameter') / 1000) ** 2 + 25 * Math.PI / 4 * .0122 ** 2)
  expect(Math.abs(square - rods - value('core-flow-area'))).toBeLessThan(.1)
  // the squares of the core go into the vessel, and leave room for the water that goes down
  expect(2 * Math.sqrt(square / Math.PI)).toBeLessThan(.8 * value('inside-diameter'))
})

test('the water takes up the heat it is said to: 35 K at full power', () => {
  const rise = value('thermal-power') * 1000 / (value('coolant-flow') * 5.6)   // kJ for a kilogram and a kelvin near 580 K
  expect(rise).toBeGreaterThan(33); expect(rise).toBeLessThan(38)
})

test('the studs hold the head against the design pressure, and the pull suits their thickness', () => {
  const each = value('design-pressure') * 1000 * Math.PI / 4 * 4.4 ** 2 / count('head-studs')
  expect(value('stud-tension') / each).toBeGreaterThan(1.25)
  const stress = value('stud-tension') / (Math.PI / 4 * 178 ** 2) * 1000   // N/mm²: well under what such a steel yields at, some 900
  expect(stress).toBeLessThan(450)
})

test('the walls are as thick as the pressure asks for, and the parts weigh what the vessel weighs', () => {
  const hoop = value('design-pressure') * value('inside-diameter') / 2 / (value('wall-thickness') / 1000)   // MPa; such steel is allowed some 184
  expect(hoop).toBeGreaterThan(150); expect(hoop).toBeLessThan(184)
  const kg = mass('vessel') + mass('closure-head') + mass('head-studs') * count('head-studs')
  expect(value('mass') - kg / 1000).toBeGreaterThan(0); expect(value('mass') - kg / 1000).toBeLessThan(at(id, 'mass').range as number)
})

test('each cluster has a drive and a shaft, and travels 228 steps', () => {
  for (const name of ['control-rods', 'drives', 'drive-shafts']) expect(count(name)).toBe(value('rod-clusters'))
  expect(value('rod-travel')).toBeCloseTo(228 * .015875, 2); expect(value('nozzle-height')).toBeLessThan(value('full-height'))
})
