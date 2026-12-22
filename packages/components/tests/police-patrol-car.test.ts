// The police patrol car (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), car = 'police-patrol-car', c = find(lib, car)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(car, name).value as number, G = 9.81
const parts = Object.values(assembly(lib, c).parts).map((p) => typeOf(lib, c, p)!), mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1), patrol = value('mass') + 200

test('the parts are the whole weight, and two officers with their gear may come along', () => { expect(parts.reduce((s, t) => s + mass(t), 0)).toBeCloseTo(value('mass'), 6); expect(patrol).toBeLessThan(value('gross-limit')) })
test('the turning circle leaves the front wheels an angle that wheels have', () => {
  const middle = Math.sqrt((value('turning-circle') / 2) ** 2 - value('wheelbase') ** 2) - value('track') / 2 - value('tyre-width') / 2, inner = Math.atan(value('wheelbase') / (middle - value('track') / 2)) * 180 / Math.PI
  expect(inner).toBeGreaterThan(35); expect(inner).toBeLessThan(45)
})
test('the way it stops in is what the grip gives', () => { const least = (100 / 3.6) ** 2 / (2 * value('grip-along') * G); expect(value('stops-in')).toBeGreaterThan(least); expect(value('stops-in')).toBeLessThan(least + 4) })
test('the engine cannot do it faster than its power allows', () => { const least = patrol * (100 / 3.6) ** 2 / 2 / (value('power') * 1000 * 0.9); expect(value('speeds-up')).toBeGreaterThan(least * 1.1); expect(value('speeds-up')).toBeLessThan(least * 1.6) })
test('its outline fits its axles, and it says that it is no real police car', () => { expect(value('wheelbase') + value('front-overhang')).toBeLessThan(value('length')); expect(at(car, 'marking').value as unknown as string).toContain('No emblem') })
