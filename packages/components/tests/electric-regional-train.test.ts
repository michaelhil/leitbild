// The regional train (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), train = 'electric-regional-train', c = find(lib, train)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(train, name).value as number
const list = (name: string) => (at(train, name).value as unknown[]).map((v) => parseFloat(String(v)))
const parts = Object.entries(assembly(lib, c).parts), kinds = (id: string) => parts.filter(([p]) => p.replace(/-\d$/, '') === id).length

test('cars and gaps add up to the length', () => {
  expect(2 * value('end-car') + 2 * value('middle-car') + value('short-car') + 3 * value('gap') + value('wide-gap')).toBeCloseTo(value('length'), 6)
})
test('the bogies: a shared one stands under each narrow gap, and cars 2 and 3 have one each where they meet', () => {
  const b = list('bogie-places'), one = value('end-car'), two = one + value('gap') + value('middle-car'), three = two + value('wide-gap') + value('middle-car'), four = three + value('gap') + value('short-car')
  expect(b.length).toBe(kinds('bogie')); expect(parts.filter(([, p]) => p.is === './driven-bogie').length).toBe(value('driven-bogies'))
  for (const [bogie, gap] of [[1, one], [4, three], [5, four]] as const) expect(Math.abs(b[bogie]! - gap - value('gap') / 2)).toBeLessThan(0.01)
  expect(b[2]!).toBeLessThan(two); expect(b[3]!).toBeGreaterThan(two + value('wide-gap'))
  expect(value('length') - b[6]!).toBeCloseTo(b[0]!, 6)
})
test('two doors in each car, none over a bogie or a gap', () => {
  const d = list('door-places'), e = [0, value('end-car') + value('gap') / 2, value('end-car') + value('gap') + value('middle-car') + value('wide-gap') / 2]
  e.push(e[2]! + value('wide-gap') / 2 + value('middle-car') + value('gap') / 2); e.push(e[3]! + value('gap') + value('short-car')); e.push(value('length'))
  expect(d.length).toBe(value('doors')); expect(kinds('car')).toBe(value('cars'))
  for (let i = 0; i < 5; i++) expect(d.filter((x) => x > e[i]! && x < e[i + 1]!).length).toBe(2)
  for (const x of d) for (const b of list('bogie-places')) expect(Math.abs(x - b)).toBeGreaterThan(value('other-wheelbase') / 2 + value('door-width') / 2)
})
test('the parts and what is beside them give the weight, and people the rest', () => {
  const weight = parts.reduce((s, [, p]) => s + (at(typeOf(lib, c, p)!, 'mass').value as number), 0)
  expect(Math.abs(weight + value('mass-beside-parts') - value('mass'))).toBeLessThan(5)
  expect(value('mass') + 80 * (value('seats') + value('standing'))).toBeCloseTo(value('full-mass'), -3)
  expect(list('seats-by-car').reduce((a, b) => a + b, 0)).toBe(value('seats'))
})
test('it starts on a dry rail, and slips on a wet one if it pulls in full', () => {
  const grip = value('pull') * 1000 / (value('driven-weight') * 9.81)
  expect(grip).toBeLessThan(0.3); expect(grip).toBeGreaterThan(0.15)
  expect(value('driven-weight') / value('mass')).toBeGreaterThan(6 / 14)
})
test('level, it could go faster than its top speed: that is a rule, not its strength', () => {
  const v = value('top-speed'), drag = value('standing-drag') + value('rolling-drag') * v + value('air-drag') * v * v
  expect(drag).toBeGreaterThan(18); expect(drag).toBeLessThan(21); expect(drag).toBeLessThan(value('lasting-power') / (v / 3.6))
})
