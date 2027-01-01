// What is connected with what, as the copy keeps it while a change is made: the same as when all of it is worked out anew; and one request that connects
// many components goes through the whole session no more often than one that connects few.
import { expect, spyOn, test } from 'bun:test'
import { type InCopy, copyWith } from '../src/copy.ts'
import { nearIn } from '../src/near.ts'
import { atDesk, scenario } from './town.ts'

const times = <T>(many: number, make: (i: number) => T): T[] => Array.from({ length: many }, (_, i) => make(i))
const numbers = (seed: number) => (below: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % below }
const here = (name: string, connected: readonly string[]): InCopy => ({ name, connected, contains: [], ofs: [], definition: {}, variables: {}, parameters: {} }) as unknown as InCopy

test('what a component is connected with is the same as worked out anew, however components come, change, go and are given back', () => {
  const next = numbers(5), NAMES = ['/', '/a', '/b', '/a b', '/a/a', '/a/b', '/a/a/a', '/b/a'], WRITTEN = ['a', 'b', '/a', '/b', '/a/a', '../a', '../b', '..', '.', '../..', '/a/b', '/', 'none', '/b/a']
  const copy = copyWith(), some = (): string[] => times(next(5), () => WRITTEN[next(WRITTEN.length)]!), journals: ReturnType<typeof copy.begin>[] = []
  let connected = 0
  for (let i = 0; i < 4000; i += 1) {
    const name = NAMES[next(NAMES.length)]!, what = next(12), was = copy.get(name)
    if (what < 6) copy.put(here(name, some()))
    // One more at the end of what it said, or one less somewhere in it.
    else if (what < 7 && was !== undefined) copy.put({ ...was, connected: [...was.connected, WRITTEN[next(WRITTEN.length)]!] })
    else if (what < 8 && was !== undefined) { const out = next(was.connected.length + 1); copy.put({ ...was, connected: was.connected.filter((_, place) => place !== out) }) }
    else if (what < 9) copy.drop(name)
    else if (what < 10 && journals.length < 3) journals.push(copy.begin())
    else if (what < 11) journals.pop()?.back()
    else journals.pop()?.stay()
    const near = nearIn(copy).connected
    for (const one of NAMES) {
      const all = [...copy.connected(one)].sort()
      expect({ i, one, all }).toEqual({ i, one, all: [...near.get(one) ?? []].sort() })
      connected += all.length
    }
  }
  expect(connected).toBeGreaterThan(20_000)
})

const streets = (many: number): Promise<Awaited<ReturnType<typeof atDesk>>> => atDesk('a/many', [scenario('a/many', Object.fromEntries(times(many, i => [`s${i}`, { of: 'road/street' }])))])
test('one request that connects many goes through the session as often as one that connects few', async () => {
  const passes = async (many: number): Promise<number> => {
    const { tryTo } = await streets(many), contains = (connected: (i: number) => readonly string[]): object => ({ contains: Object.fromEntries(times(many, i => [`s${i}`, { connected: connected(i) }])) })
    const spy = spyOn(Map.prototype, 'values')
    try {
      for (const connected of [(i: number) => [`s${(i + 1) % many}`], () => [], () => ['s0'], () => []]) expect(await tryTo('set', '/', contains(connected))).toMatchObject({ done: true })
      return spy.mock.calls.length
    } finally { spy.mockRestore() }
  }
  const few = await passes(20), more = await passes(80)
  expect(more - few).toBeLessThan(20)
})

test('what a component was connected with is told, and set back, whichever of the two said it', async () => {
  const { tryTo, look } = await atDesk('a/three', [scenario('a/three', { a: { of: 'road/street', connected: ['c'] }, b: { of: 'road/street', connected: ['a'] }, c: { of: 'road/street' } })])
  const now = async (name: string): Promise<unknown> => { const answer = await look(name); return answer.done && [...(answer.seen as { connected?: string[] }).connected ?? []].sort() }
  const cut = await tryTo('set', '/', { contains: { a: { connected: [] }, c: { connected: ['b'] } } })
  expect(cut).toMatchObject({ done: true })
  const was = cut.done ? (cut.was as { contains: { a: { connected: string[] }; c: { connected: string[] } } }).contains : undefined
  // The second of the two is asked once the first was cut.
  expect([[...was!.a.connected].sort(), was!.c.connected]).toEqual([['b', 'c'], []])
  expect([await now('/a'), await now('/b'), await now('/c')]).toEqual([[], ['c'], ['b']])
  expect(await tryTo('set', '/a', was!.a)).toMatchObject({ done: true })
  expect(await now('/a')).toEqual(['b', 'c'])
})

test('a set of a component that is connected with many, and one of a role with many places, looks for none of them in the list it had', async () => {
  const looksFor = async (many: number): Promise<number> => {
    const { tryTo } = await atDesk('a/hub', [scenario('a/hub', { a: { of: 'road/street' }, two: { of: 'road/cab' } })]), sees = times(many, i => `/z${i}`)
    expect(await tryTo('set', '/a', { connected: times(many, i => `z${i}`) })).toMatchObject({ done: true })
    expect(await tryTo('set', '/two', { role: { sees, requests: [] } })).toMatchObject({ done: true })
    const spy = spyOn(Array.prototype, 'includes')
    try {
      expect(await tryTo('set', '/a', { at: { pos: [1, 0, 0] } })).toMatchObject({ done: true })
      expect(await tryTo('set', '/two', { role: { sees: [...sees, '/a'] } })).toMatchObject({ done: true })
      return spy.mock.calls.length
    } finally { spy.mockRestore() }
  }
  const few = await looksFor(20), more = await looksFor(80)
  expect(more - few).toBeLessThan(20)
})

test('what was is told in the order in which it was said, also after a change that was only tried', async () => {
  const { tryTo } = await atDesk('a/order', [scenario('a/order', { a: { of: 'road/street', connected: ['b', 'c', 'd'] }, b: { of: 'road/street' }, c: { of: 'road/street' }, d: { of: 'road/street' } })])
  expect(await tryTo('set', '/a', { connected: ['c', 'd'] }, { tried: true })).toMatchObject({ done: true })
  expect(await tryTo('set', '/a', { connected: [] })).toMatchObject({ done: true, was: { connected: ['b', 'c', 'd'] } })
})

test('first asked in the middle of a change, what is connected is right once the change is given back', () => {
  const copy = copyWith([here('/', []), here('/a', ['b']), here('/b', []), here('/c', ['a'])]), outer = copy.begin()
  copy.put(here('/a', ['c', 'c'])), copy.drop('/c')
  const inner = copy.begin()
  expect([...copy.connected('/a')]).toEqual(['/c'])
  copy.put(here('/c', ['b'])), copy.drop('/a'), inner.stay(), outer.back()
  for (const name of ['/', '/a', '/b', '/c']) expect([...copy.connected(name)].sort()).toEqual([...nearIn(copy).connected.get(name) ?? []].sort())
})
