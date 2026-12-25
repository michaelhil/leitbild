// The portal slewing crane (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), crane = 'portal-slewing-crane', c = find(lib, crane)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(crane, name).value as number
const parts = Object.values(assembly(lib, c).parts).map((p) => typeOf(lib, c, p)!), mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1), boom = parts.find((t) => t.id.endsWith('boom'))!
const TONNE = 1000

test('the parts and what is not among them are the whole weight', () => {
  expect(Math.abs(parts.reduce((s, t) => s + mass(t), 0) + value('mass-beside-parts') * TONNE - value('mass') * TONNE)).toBeLessThan(50)
})
test('the wheels carry the weight, four corners alike', () => { expect(value('wheels') % 4).toBe(0); expect(Math.abs(value('mass') / value('wheels') - value('wheel-load'))).toBeLessThan(0.1) })
test('it does not tip over its rail with the full load at the full reach', () => {
  const edge = value('gauge') / 2, own = mass(boom) / TONNE, pulls = value('load') * (value('reach') - edge) + own * (value('reach') / 2 + 1 - edge), holds = (value('mass') - own) * edge
  expect(holds / pulls).toBeGreaterThan(1.4)
})
test('the boom reaches what is told, near and far, and its head the height', () => {
  expect(value('reach')).toBeLessThan(value('boom-length') + 2); expect(value('reach-least')).toBeLessThan(value('reach') / 2)
  expect(value('height-raised')).toBeGreaterThan(value('boom-length')); expect(value('height-raised')).toBeLessThan(value('boom-length') + value('height')); expect(value('eye-height')).toBeLessThan(value('height'))
})
