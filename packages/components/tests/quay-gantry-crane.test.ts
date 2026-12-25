// The quay gantry crane (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), crane = 'quay-gantry-crane', c = find(lib, crane)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(crane, name).value as number
const parts = Object.values(assembly(lib, c).parts).map((p) => typeOf(lib, c, p)!), mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1)
const TONNE = 1000, G40 = 12.19, G45 = 13.72

test('the parts and what is not among them are the whole weight', () => {
  expect(Math.abs(parts.reduce((s, t) => s + mass(t), 0) + value('mass-beside-parts') * TONNE - value('mass') * TONNE)).toBeLessThan(50)
})
test('the wheels carry the weight, four corners alike', () => {
  expect(value('wheels') % 4).toBe(0); expect(Math.abs(value('mass') / value('wheels') - value('wheel-load'))).toBeLessThan(0.1)
})
test('from the rear to the boom\'s tip it is what stands behind the rails, between them and over the water', () => {
  const behind = 29, tip = value('length') - behind - value('gauge')
  expect(tip).toBeCloseTo(41, 6); expect(value('reach')).toBeLessThan(tip); expect(tip - value('reach')).toBeLessThan(2)
})
test('a container of 40 and one of 45 feet pass between the legs lengthwise', () => { expect(value('clear-legs')).toBeGreaterThan(G45 + 0.5); expect(value('width')).toBeGreaterThan(value('clear-legs')); expect(G45).toBeGreaterThan(G40) })
test('the heights stand in their order, and the spreader has room under the girder', () => {
  for (const [a, b] of [['clear-under', 'lift-height'], ['lift-height', 'eye-height'], ['eye-height', 'girder-height'], ['girder-height', 'height'], ['height', 'height-raised']] as const) expect(value(a)).toBeLessThan(value(b))
  expect(value('girder-height') - value('lift-height')).toBeGreaterThan(3)
})
test('its speeds allow the containers an hour that the port tells', () => {
  const trolley = (2 * 35) / value('trolley-speed'), loaded = (2 * 15) / value('hoist-speed'), empty = (2 * 15) / value('hoist-speed-empty'), cycle = 3600 / value('per-hour')
  expect(trolley).toBeLessThan(cycle); expect(trolley + loaded + empty + 25).toBeGreaterThan(cycle); expect(Math.max(trolley, loaded + empty) + 25).toBeLessThan(cycle)
})
