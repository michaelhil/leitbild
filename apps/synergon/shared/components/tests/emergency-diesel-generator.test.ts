// The emergency diesel generator and its injector (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON])
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (ref: string, name: string) => at(ref, name).value as number
const near = (a: number, b: number, share = 0.01) => expect(Math.abs(a / b - 1)).toBeLessThan(share)
const partsKg = (id: string) => { const c = find(lib, id)!; return Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0) }

test('power, current, shaft power and mean pressure follow from each other', () => {
  const d = 'emergency-diesel-generator', kw = value(d, 'power')
  near(kw / (Math.sqrt(3) * value(d, 'voltage') * value(d, 'power-factor')), value(d, 'current'))
  near(kw / (value(d, 'generator-efficiency') / 100), value(d, 'shaft-power'))
  const swept = value(d, 'cylinder-count') * Math.PI / 4 * (value(d, 'bore') / 1000) ** 2 * value(d, 'stroke') / 1000   // m³
  near(value(d, 'shaft-power') * 1000 / (swept * value(d, 'speed') / 60 / 2) / 1e6, value(d, 'mean-pressure'))   // four strokes: one firing in two turns
  expect(value(d, 'overspeed-trip')).toBeGreaterThan(value(d, 'speed'))
})

test('the parts weigh what the set weighs, and the injector is the one described on its own', () => {
  near(partsKg('emergency-diesel-generator'), value('emergency-diesel-generator', 'mass'))
  near(partsKg('diesel-injector'), value('diesel-injector', 'mass'), 0.02)
  const c = find(lib, 'emergency-diesel-generator')!, parts = assembly(lib, c).parts, type = (p: string) => typeOf(lib, c, parts[p]!)!
  expect(at(type('injector'), 'mass').value).toBe(value('diesel-injector', 'mass'))
  expect(at(type('other-injectors'), 'mass').value).toBe(value('diesel-injector', 'mass'))
  expect(at(type('other-injection-pipes'), 'mass').value).toBe(at(type('injection-pipe'), 'mass').value)
  expect((at(type('other-injectors'), 'count').value as number) + 1).toBe(value('emergency-diesel-generator', 'cylinder-count'))
  expect(at(type('injection-pumps'), 'count').value).toBe(value('emergency-diesel-generator', 'cylinder-count'))
})

test('the drop test lies 20 kgf/cm² under the lowest opening pressure', () => {
  const opens = at('diesel-injector', 'opening-pressure').value as number[]
  near(opens[0]! - 20 * 0.0980665, value('diesel-injector', 'drop-test-pressure'), 0.005)
  expect(value('diesel-injector', 'closing-pressure')).toBeLessThan(opens[0]!)
})
