// The service water pump (src/common) and its three parts that are components: lengths, weights, power and torque follow from
// one another, and the parts of each weigh what the whole does.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'service-water-pump', bowls = `${id}-bowls`, column = `${id}-column`, motor = `${id}-motor`
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string, of = id) => at(of, name).value as number, list = (name: string, of = id) => at(of, name).value as number[]
const near = (a: number, b: number, share = 0.01) => expect(Math.abs(a / b - 1)).toBeLessThan(share)
/** What the parts of a component weigh together, each part's mass times its count. */
const parts = (of: string) => {
  const c = find(lib, of)!
  return Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!)
    .reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0)
}
/** The mass of one part of a component. */
const part = (of: string, name: string) => { const c = find(lib, of)!; return at(typeOf(lib, c, assembly(lib, c).parts[name]!)!, 'mass').value as number }
const strainer = 730   // mm, the length of the strainer below the bowls ([1] PDF p. 18), stated nowhere as a value of its own

test('the parts of each weigh what the whole does', () => {
  near(parts(id), value('mass'), 0.005)
  near(parts(bowls), value('mass', bowls), 0.005)
  near(parts(column), value('mass', column), 0.005)
  near(parts(motor), value('mass', motor), 0.005)
})

test('what hangs on the hook once motor, coupling, bearing and stuffing box are off', () => {
  near(part(id, 'discharge-head') + part(id, 'top-column') + part(id, 'top-star') + part(id, 'top-shaft') + 4 * value('mass', column) + value('mass', bowls), value('mass-on-hook'), 0.005)
  near(value('mass-bowls', bowls) + part(bowls, 'strainer'), value('mass', bowls), 0.005)
})

test('lengths and heights', () => {
  expect(value('length-bowls', bowls) + strainer).toBe(value('length', bowls))
  expect(900 + 4 * value('length', column) + value('length', bowls)).toBe(value('depth'))
  near(value('head-height') + value('height', motor) - 210, value('height-above-floor'), 0.001)   // less the motor's shaft end, inside the head
  near(value('depth') + value('height-above-floor'), value('height'), 0.001)
  expect(value('bowl-diameter')).toBe(value('diameter', bowls))
  expect(value('opening')).toBeGreaterThan(value('bowl-diameter'))
  expect(value('lowest-water')).toBe(value('depth') - strainer - value('lowest-cover', bowls))
})

test('power, torque and speed', () => {
  const flow = value('rated-flow') / 3600, water = flow * 1000 * 9.81 * list('curve-head')[2]! / 1000   // kW
  near(water / value('efficiency'), value('shaft-power'), 0.03)
  expect(value('shaft-power')).toBeLessThan(value('rated-power', motor))
  expect(value('shaft-power')).toBeLessThan(value('shaft-power-limit'))
  near(value('rated-power', motor) * 1000 / (value('rated-speed', motor) * 2 * Math.PI / 60), value('rated-torque', motor), 0.002)
  expect(value('rated-speed')).toBe(value('rated-speed', motor))
  near(value('shaft-power') / value('efficiency', motor) * (1 - value('efficiency', motor)), value('heat-to-room', motor), 0.05)
  expect(list('curve-flow')[2]).toBe(value('rated-flow'))
})
