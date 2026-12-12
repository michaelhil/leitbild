// The shared components (src/common): every one reads clean, every value has a plain name, what must be off first names
// things that are there, and numbers that say the same thing twice agree.
import { describe, expect, test } from 'bun:test'
import { assembly, check, COMMON, find, lineage, read, release, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), ids = [...lib.comps.keys()]
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (ref: string | Comp, name: string) => at(ref, name).value as number
/** A component's parts with their types, those of its bases included. */
const parts = (c: Comp) => lineage(lib, c).flatMap(x => Object.entries(assembly(lib, x).parts).map(([n, p]) => [n, typeOf(lib, x, p)!] as const))

test('the shared folder holds its four components and reads clean', () => {
  expect(ids).toEqual(['machine-part', 'motor', 'reactor-coolant-pump', 'seal-package'])
  expect(lib.findings).toEqual([])
})
for (const id of ids) describe(id, () => {
  const c = find(lib, id)!
  test('has no fault, and can be released', () => {
    expect(check(lib, id)).toEqual([])
    expect(Array.isArray(release(lib, id))).toBe(false)
  })
  test('every value has a plain name', () => {
    expect(Object.entries(c.props).filter(([, p]) => !p.decl.label).map(([n]) => n)).toEqual([])
    expect(parts(c).filter(([, t]) => !t.label).map(([n]) => n)).toEqual([])
  })
  test('what must be off first is there, and never waits for itself', () => {
    const first = new Map(parts(c).map(([n, t]) => [n, (at(t, 'off-first').value ?? []) as string[]]))
    for (const [n, list] of first) for (const x of list) expect(first.has(x) ? '' : `${n} waits for ${x}, which is no part`).toBe('')
    const visit = (n: string, path: string[]): void => { if (path.includes(n)) throw new Error([...path, n].join(' > ')); for (const x of first.get(n)!) visit(x, [...path, n]) }
    for (const n of first.keys()) visit(n, [])
  })
})
test('the pump agrees with itself', () => {
  const pump = 'reactor-coolant-pump', speed = value(pump, 'rated-speed') * Math.PI / 30
  const shaft = value(pump, 'rated-flow') / value(pump, 'rated-density') * value(pump, 'rated-pressure-rise') * 1000 / value(pump, 'efficiency') + value(pump, 'friction-power') * 1000
  expect(value(pump, 'rotor-inertia') * speed ** 2 / shaft).toBeCloseTo(value(pump, 'coastdown-time'), 0)
  expect(value(pump, 'shutoff-pressure-rise') / value(pump, 'rated-pressure-rise')).toBeCloseTo(1.73, 2)
  const masses = parts(find(lib, pump)!).map(([, t]) => at(t, 'mass')).filter(a => a.status === 'value'), kg = masses.reduce((sum, a) => sum + (a.value as number) * (a.unit === 't' ? 1000 : 1), 0)
  expect(Math.abs(kg / 1000 - value(pump, 'mass'))).toBeLessThan(at(pump, 'mass').range!)
  const points = ['characteristic-angle', 'characteristic-head', 'characteristic-torque'].map(n => (at(pump, n).value as number[]).length)
  expect(points).toEqual([25, 25, 25])
})
