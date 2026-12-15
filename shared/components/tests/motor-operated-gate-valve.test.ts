// The motor-operated gate valve (src/common): the push, the torque, the turns, the time and the force at the hand wheel follow from
// one another and from its actuator, and the parts weigh what the whole does.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'motor-operated-gate-valve', drive = 'valve-actuator'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string, of = id) => at(of, name).value as number
const near = (a: number, b: number, share = 0.01) => expect(Math.abs(a / b - 1)).toBeLessThan(share)

const lean = 5 * Math.PI / 180, flank = 14.5 * Math.PI / 180
const area = (mm: number) => Math.PI / 4 * (mm / 1000) ** 2
/** How far the thread turns a push into a torque, in metres. */
const arm = (friction: number) => {
  const mean = value('stem-diameter') - value('stem-pitch') / 2, rise = value('stem-lead') / (Math.PI * mean)
  return mean / 2000 * (Math.cos(flank) * rise + friction) / (Math.cos(flank) - friction * rise)
}
/** Friction of the wedge for one unit of force on it: shutting (+1) or opening (-1). */
const rub = (way: 1 | -1) => value('seat-friction') / (Math.cos(lean) + way * -value('seat-friction') * Math.sin(lean))
const wedge = value('design-difference') * 1000 * area(value('seat-diameter')), out = value('design-difference') * 1000 * area(value('stem-diameter'))

test('push, torque and force at the wheel', () => {
  const shut = rub(1) * wedge + out + value('packing-force'), open = rub(-1) * wedge - out + value('packing-force')
  near(shut, value('thrust-needed'), 0.02)
  near(shut * arm(value('stem-friction')) * 1000, value('torque-needed'), 0.02)
  expect(value('torque-needed')).toBeLessThan(value('torque-switch-setting', drive))
  expect(shut).toBeLessThan(value('highest-thrust', drive))
  const rim = (push: number) => push * 1000 * arm(value('stem-friction')) / (value('handwheel-ratio', drive) * value('handwheel-efficiency', drive)) / (value('handwheel-diameter', drive) / 2000)
  near(rim(open), value('hand-force-break'), 0.02)
  near(rim(shut), value('hand-force-shut'), 0.02)
  near(rim(value('packing-force')), value('hand-force-running'), 0.03)
})

test('travel, turns and time', () => {
  const turns = value('stroke') / value('stem-lead')
  near(turns / value('output-speed', drive) * 60, value('stroke-time'))
  near(turns * value('handwheel-ratio', drive), value('hand-turns'))
  near(value('hand-turns') / 30, value('hand-time'), 0.02)
  expect(value('stroke')).toBeGreaterThan(value('bore'))
  expect(value('hand-wheel-above-floor')).toBe(value('axis-above-floor') + 880 + 168)   // the actuator's base and its wheel above the middle of the pipe
})

test('weight', () => {
  const c = find(lib, id)!, kg = Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0)
  near(kg, value('mass'), 0.005)
  near(value('mass-valve') - 25 + value('mass', drive) + 6, value('mass'), 0.005)
})
