// The mobile harbour crane (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), crane = 'mobile-harbour-crane', c = find(lib, crane)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(crane, name).value as number
const parts = Object.values(assembly(lib, c).parts).map((p) => typeOf(lib, c, p)!), mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1), boom = parts.find((t) => t.id.endsWith('boom'))!
const TONNE = 1000, PAD = 5.5 * 1.3

test('the parts and what is not among them are the whole weight', () => {
  expect(Math.abs(parts.reduce((s, t) => s + mass(t), 0) + value('mass-beside-parts') * TONNE - value('mass') * TONNE)).toBeLessThan(50)
})
test('the pads carry the weight', () => expect(Math.abs(value('mass') / (value('pads') * PAD) - value('pad-load'))).toBeLessThan(0.1))
test('it does not tip over its pads with the load it may lift at the full reach', () => {
  const edge = Math.min(value('base-across'), value('base-along')) / 2, own = mass(boom) / TONNE, pulls = value('load-far') * (value('reach') - edge) + own * (value('reach') / 2 - edge), holds = (value('mass') - own) * edge
  expect(holds / pulls).toBeGreaterThan(1.1); expect(value('load-far')).toBeLessThan(value('load'))
})
test('the boom reaches what is told, near and far, and lifts as high as told', () => {
  expect(value('reach')).toBeLessThan(value('boom-length')); expect(value('reach-least')).toBeLessThan(value('reach') / 2)
  expect(value('lift-height')).toBeLessThan(value('height-raised') - 7); expect(value('eye-height')).toBeLessThan(value('height')); expect(value('height')).toBeLessThan(value('height-raised'))
})
