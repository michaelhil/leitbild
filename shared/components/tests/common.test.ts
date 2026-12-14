// The shared components (src/common): every one reads clean, every value has a plain name, and what must be off first names
// things that are there. No component is named here. Numbers of one component that say the same thing twice are held together in
// a test of its own, tests/<component>.test.ts.
import { describe, expect, test } from 'bun:test'
import { assembly, check, COMMON, find, lineage, read, release, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), ids = [...lib.comps.keys()]
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name)
/** A component's parts with their types, those of its bases included. */
const parts = (c: Comp) => lineage(lib, c).flatMap(x => Object.entries(assembly(lib, x).parts).map(([n, p]) => [n, typeOf(lib, x, p)!] as const))

test('the shared folder reads clean', () => {
  expect(ids.length).toBeGreaterThan(0)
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
  test('a value from a document says which of the stated sources it is from', () => {
    const listed = c.props.sources ? at(c, 'sources').value as string[] : undefined
    if (!listed) return
    expect(listed.filter((x, i) => !new RegExp(`^\\[${i + 1}\\] .+, https://\\S+, (read|extract)$`).test(x))).toEqual([])
    const loose = [c, ...Object.values(c.types)].flatMap(x => Object.entries(x.props).flatMap(([n, p]) => p.stmts.filter(s => s.class === 'document' && !listed[Number(/^\[(\d+)\] /.exec(String(s.evidence))?.[1]) - 1]).map(() => `${x.id} ${n}`)))
    expect(loose).toEqual([])
  })
  test('what must be off first is there, and never waits for itself', () => {
    const first = new Map(parts(c).map(([n, t]) => [n, (at(t, 'off-first').value ?? []) as string[]]))
    for (const [n, list] of first) for (const x of list) expect(first.has(x) ? '' : `${n} waits for ${x}, which is no part`).toBe('')
    const visit = (n: string, path: string[]): void => { if (path.includes(n)) throw new Error([...path, n].join(' > ')); for (const x of first.get(n)!) visit(x, [...path, n]) }
    for (const n of first.keys()) visit(n, [])
  })
})
