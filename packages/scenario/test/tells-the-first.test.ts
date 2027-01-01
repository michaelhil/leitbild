// A refusal tells the first faults and how many more there are; and what a role requests is held against what it sees with work that grows with
// how long the lists are. Counted here: signs and calls, and no time.
import { expect, spyOn, test } from 'bun:test'
import { type Data, FAULTS_TOLD, checkData, checkDefinition, checkMessage, inOneText, same, wordsIn } from '../src/index.ts'
import { tooLarge } from '../src/limits.ts'
import { atDesk, refused, scenario } from './town.ts'

const { faults: MOST, signs: SIGNS } = FAULTS_TOLD
const takeIn = (sent: object): object => ({ do: 'request', session: 'one', from: '/desk', component: '/', action: 'take in', with: { name: 'a', of: 'road/desk', ...sent } })
const faultsOf = (x: unknown): readonly { readonly in: string; readonly why: string }[] => checkMessage(x).faults ?? []
const times = <T>(many: number, make: (i: number) => T): T[] => Array.from({ length: many }, (_, i) => make(i))
/** How often a function of the language is called while something is done. */
const calls = <T extends object>(of: T, name: keyof T & string, does: () => void): number => {
  const spy = spyOn(of as never, name as never)
  try { does(); return spy.mock.calls.length } finally { spy.mockRestore() }
}

test('up to twenty faults are told as they are; of more the first twenty, and how many more there are', () => {
  const faults = times(MOST + 5, i => ({ in: `contains.${i}`, why: 'is not a text' }))
  expect(inOneText(faults.slice(0, 2))).toBe('contains.0: is not a text; contains.1: is not a text')
  expect(inOneText(faults.slice(0, MOST)).split('; ')).toHaveLength(MOST)
  expect(inOneText(faults).split('; ').slice(MOST - 1)).toEqual(['contains.19: is not a text', 'and 5 more'])
  expect(inOneText([])).toBe('')
})

test('a long fault is told without its middle: where it begins, and what is wrong at its end', () => {
  const told = inOneText([{ in: `with.contains/${'a'.repeat(1000)}.connected[7]`, why: `${JSON.stringify('b'.repeat(1000))} is not the name of a component` }])
  expect(told).toHaveLength(SIGNS)
  expect(told).toStartWith('with.contains/aaa')
  expect(told).toContain('.connected[7]: "bbb')
  expect(told).toEndWith('bbb" is not the name of a component')
  // One that just fits is told whole.
  const why = 'c'.repeat(SIGNS - '.: '.length)
  expect([inOneText([{ in: '.', why }]), inOneText([{ in: '.', why: `${why}c` }]).length]).toEqual([`.: ${why}`, SIGNS])
})

test('the text of a refusal is no longer for a longer message, and every fault is still counted', () => {
  const read = [50, 100, 200].map(many => faultsOf(takeIn({ contains: { ['A'.repeat(4 * many)]: { of: 'road/desk', connected: times(many, () => 1) } } })))
  expect(read.map(faults => faults.length)).toEqual([51, 101, 201])
  for (const faults of read) expect(inOneText(faults).length).toBeLessThan((MOST + 1) * (SIGNS + 2))
  expect(inOneText(read[2]!)).toEndWith('; and 181 more')
})

test('what holds only of sound data is not looked at where there are faults, however many are told', () => {
  // The lists do not fit, and that is not said: "for" is broken, forty times.
  const read = faultsOf(takeIn({ role: { for: times(40, () => 'nobody'), sees: ['/a'], requests: ['/b'] } }))
  expect([read.length, read.filter(({ why }) => why.includes('is not seen')).length]).toEqual([40, 0])
  expect(faultsOf(takeIn({ role: { sees: ['/a'], requests: ['/b'] } }))).toEqual([{ in: 'with.role.requests', why: '"/b" is not seen: every place in "requests" is also in "sees"' }])
})

test('a change that is refused names the first twenty components, and says how many more', async () => {
  const { tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })])
  const cars = (many: number, name = 'none'): object => ({ name: 'yard', of: 'road/town', contains: Object.fromEntries(times(many, i => [`car ${i + 10}`, { of: 'road/ambulance', parameters: { [name]: 1 } }])) })
  const few = refused(await tryTo('take in', '/', cars(3)), 'data', '/yard/car 10: it says "none"'), many = refused(await tryTo('take in', '/', cars(MOST + 7)), 'data', '/yard/car 10: it says "none"')
  expect([few.faults?.length, few.why.includes('more'), many.faults?.length]).toEqual([3, false, MOST])
  expect(many.why).toEndWith('; and 7 more')
})

test('the words for what a list may hold are made once, however many of its items are none of them', () => {
  const options = times(30, i => `option ${i}`), spec = { means: 'm', sort: ['text'], 'one of': options } as const
  const made = (many: number): number => calls(JSON, 'stringify', () => { expect(checkData(spec as never, times(many, i => `none ${i}`)).faults).toHaveLength(many) })
  expect(made(200) - made(100)).toBe(100)
  expect(checkData(spec as never, ['option 1', 'x'] as Data).faults?.[0]?.why).toStartWith('"x" is none of "option 0", "option 1", ')
})

// As it was reckoned before: every place against every other. What is refused is held against it.
type Name = { readonly full: boolean; readonly up: number; readonly parts: readonly string[] }
const read = (x: string): Name => {
  const full = x.startsWith('/'), all = (full ? x.slice(1) : x).split('/').filter(part => part !== '' && part !== '.'), up = all.filter(part => part === '..').length
  return { full, up, parts: all.slice(up) }
}
const surelyNot = (seen: string, place: string): boolean => {
  const a = read(seen), b = read(place)
  if (a.full && a.parts.length === 0) return false
  if (a.full !== b.full || a.up !== b.up) return false
  return !a.parts.every((name, i) => b.parts[i] === name)
}
/** The same numbers at every run. */
const numbers = (seed: number) => (below: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % below }

test('what a role may request and change of what it sees is what it was, whichever names the lists hold', () => {
  const next = numbers(7), PARTS = ['a', 'b', 'a b', 'a-b', 'a1', 'ab'], STARTS = ['/', '/', '/', '', '../', '../../']
  const name = (starts: readonly string[]): string => {
    const start = starts[next(starts.length)]!, parts = times(next(4), () => PARTS[next(PARTS.length)]!).join('/')
    return parts === '' ? (start === '' ? '.' : start === '/' ? '/' : start.slice(0, -1)) : `${start}${parts}`
  }
  let may = 0, not = 0
  for (let i = 0; i < 4000; i += 1) {
    // Half of them of names that begin alike, where the answer is not always yes.
    const starts = i % 2 === 0 ? [STARTS[next(STARTS.length)]!] : STARTS, list = (most: number): string[] => times(next(most), () => name(starts))
    const sees = list(9).filter(one => i % 3 === 0 || one !== '/'), requests = list(6), changes = list(6)
    const were = [['requests', requests], ['changes', changes]] as const
    const expected = were.flatMap(([under, places]) => places.filter(place => sees.every(seen => surelyNot(seen, place)))
      .map(place => ({ in: `with.role.${under}`, why: `"${place}" is not seen: every place in "${under}" is also in "sees"` })))
    expect({ sees, requests, changes, faults: faultsOf(takeIn({ role: { sees, requests, changes } })) }).toEqual({ sees, requests, changes, faults: expected })
    not += expected.length, may += requests.length + changes.length - expected.length
  }
  // Both answers came often: else nothing was held against anything.
  expect([may > 2000, not > 2000]).toEqual([true, true])
})

test('twice as long lists of a role are read twice as often, and not four times', () => {
  const reads = (many: number): number => calls(String.prototype, 'split', () => {
    expect(faultsOf(takeIn({ role: { sees: times(many, i => `/a/seen ${i}`), requests: times(many, i => `/a/other ${i}`) } }))).toHaveLength(many)
  })
  const [one, two] = [reads(100), reads(200)]
  expect([one > 200, two < 2.2 * one]).toEqual([true, true])
})

test('of what is wrong beyond the first twenty it is only counted that it is', () => {
  const read = faultsOf(takeIn({ connected: times(MOST + 30, () => 1) }))
  expect([read.length, new Set(read.slice(0, MOST)).size, new Set(read.slice(MOST)).size]).toEqual([MOST + 30, MOST, 1])
})

test('no file of a definition lies in the folder of a list it names too, whichever names they have', () => {
  const next = numbers(11), FOLDERS = ['m/', 'm/a/', 'm/a/b/', 'n/', 'ma/', 'm a/'], FILES = ['x', 'y', 'a']
  const folderOf = (file: string): string => file.slice(0, file.lastIndexOf('/') + 1)
  let may = 0, not = 0
  for (let i = 0; i < 3000; i += 1) {
    const files = times(next(5) + 1, () => ({ file: `${FOLDERS[next(FOLDERS.length)]}${FILES[next(FILES.length)]}`, checksum: 'c', ...(next(3) === 0 ? { list: true } : {}) }))
    // As it was reckoned before: every file against every list.
    const wereWrong = files.some(one => one.list && files.some(other => other.file !== one.file && other.file.startsWith(folderOf(one.file))))
    const faults = checkDefinition({ form: 'definition/1', name: 'a/one', means: 'm', engine: { code: 'c', files } }).faults ?? []
    expect({ files, isWrong: faults.length > 0 }).toEqual({ files, isWrong: wereWrong })
    // What it says is so: the file lies in the folder of the list it names.
    for (const { why } of faults) { const [, file, list] = /^the file "(.+)" lies in the folder of the list "(.+)": /.exec(why)!; expect([file !== list, file!.startsWith(folderOf(list!))]).toEqual([true, true]) }
    if (wereWrong) not += 1; else may += 1
  }
  expect([may > 500, not > 500]).toEqual([true, true])
})

test('an item is one of a long list where it says the same as one in it, whatever sort they are', () => {
  const some: Data[] = [0, 1, '1', 'data [1]', true, 'true', [1], ['1'], [[1]], {}, [], { a: 1, b: 2 }, { b: 2, a: 1 }, { a: 1 }, { a: { c: [1], b: 0 } }, { a: { b: 0, c: [1] } }, { 2: 'x', 10: 'y' }, [['a', 1]]]
  for (const item of some) for (const other of some) {
    // Longer than what is gone through item by item.
    const isOne = checkData({ means: 'm', sort: 'data', 'one of': [...times(30, i => ({ none: i })), other] } as never, item).faults?.some(({ why }) => why.includes(' is none of ')) !== true
    expect([item, other, isOne]).toEqual([item, other, same(item, other)])
  }
})

test('what is sent brings no lines, however far in; what people write may', () => {
  const line = { n: 1, time: 0, component: '/', variables: { a: 1 } }, WHY = 'lines are written by the session only: send it with no "written"'
  const sent = (action: string, with_: object): unknown => ({ do: 'request', session: 'one', from: '/desk', component: '/', action, with: with_ })
  expect(faultsOf(sent('set', { written: [line] }))).toEqual([{ in: 'with.written', why: WHY }])
  expect(faultsOf(sent('set', { contains: { a: { contains: { b: { written: [] } } } } }))).toEqual([{ in: 'with.contains/a.contains/b.written', why: WHY }])
  expect(faultsOf(sent('take in', { name: 'a', of: 'road/desk', written: [line] }))).toEqual([{ in: 'with.written', why: WHY }])
  expect(checkDefinition({ form: 'definition/1', name: 'a/one', means: 'm', contains: { log: { of: 'tools/log', written: [line] } } }).faults).toBeUndefined()
})

test('the longest text in a very long list is found, and a word is looked for once', () => {
  expect(tooLarge({ text: 3 }, { a: times(200_000, () => 'abc') })).toBeUndefined()
  expect(tooLarge({ text: 3 }, { a: [...times(200_000, () => 'abc'), { b: 'abcd' }] })).toMatchObject({ because: 'limit' })
  expect(wordsIn('  Pump pump\tA pump\na ')).toEqual(['pump', 'a'])
})

test('a role that comes into a session is held against what it sees in as many steps as its lists are long', async () => {
  const steps = async (many: number): Promise<number> => {
    const { tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })]), spy = spyOn(String.prototype, 'startsWith')
    // The one place that holds them all stands last.
    const sees = [...times(many, i => `/street/other ${i}`), '/street/lane'], requests = times(many, i => `/street/lane/at ${i}`)
    try {
      expect(await tryTo('take in', '/', { name: 'two', of: 'road/cab', role: { sees, requests } })).toMatchObject({ done: true })
      return spy.mock.calls.length
    } finally { spy.mockRestore() }
  }
  const [one, two] = [await steps(200), await steps(400)]
  expect([one > 200, two < 2.5 * one]).toEqual([true, true])
  const { tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })])
  refused(await tryTo('take in', '/', { name: 'two', of: 'road/cab', role: { sees: ['/street/lane'], requests: ['street/lanes'] } }), 'data', 'is not seen from it')
})
