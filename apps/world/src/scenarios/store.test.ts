import { afterAll, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { CannotRead, type Definition, startSession } from '@leitbild/scenario'
import { definitionsOnDisk, ifReadable } from './store.ts'

const root = await mkdtemp(join(tmpdir(), 'definitions-'))
afterAll(() => rm(root, { recursive: true, force: true }))
let count = 0
/** A folder of people's with these files, and an empty data folder. */
const folders = async (files: Record<string, unknown>) => {
  const people = join(root, `${++count}`, 'people'), data = join(root, `${count}`, 'data')
  const writeAll = async (said: Record<string, unknown>) => {
    for (const [name, x] of Object.entries(said)) {
      const file = join(people, name.includes('.') ? name : `${name}.json`)
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, typeof x === 'string' ? x : JSON.stringify(x))
    }
  }
  await writeAll(files)
  return { writeAll, data, open: (tell?: (words: string) => void) => definitionsOnDisk(data, [people], tell) }
}
const pump = (means = 'A pump.'): Definition => ({ form: 'definition/1', name: 'pwr/pump', means })
const unit: Definition = { form: 'definition/1', name: 'pwr/unit', means: 'A unit with a pump.', contains: { a: { of: 'pwr/pump' } } }
const keptBy = (name: string, of: string): Definition => ({ form: 'definition/1', name, means: 'What was kept.', kept: true, of })

test('a definition is read by its name, from the place that is its name or the end of it', async () => {
  const { open } = await folders({ 'definitions/pwr/pump': pump(), 'waiting/definitions/unit': unit, 'one.toml': 'form = "definition/1"\nname = "one"\nmeans = "One, written as TOML."' })
  const store = await open()
  expect(await store.read('pwr/pump')).toEqual({ ...pump(), name: 'pwr/pump#1' })
  expect((await store.read('pwr/pump#1'))?.means).toBe('A pump.')
  expect(await store.read('pwr/pump#2')).toBeUndefined()
  expect(await store.read('pwr/valve')).toBeUndefined()
  expect(store.names('')).toEqual(['one#1', 'pwr/pump#1', 'pwr/unit#1'])
  expect(store.names('pwr')).toEqual(['pwr/pump#1', 'pwr/unit#1'])
  expect(store.find('pwr/pump')).toBe('pwr/pump#1')
})

test('every fault of the files is told at once, each with its file', async () => {
  const { open } = await folders({ 'pwr/pump': { form: 'definition/1', name: 'pwr/pump' }, 'pwr/valve': pump(), 'agent/one/x': keptBy('agent/one/x', 'pwr/pump'), broken: '{' })
  const why = await open().then(() => '', (failure: Error) => failure.message)
  expect(why).toContain('"means" is needed')
  expect(why).toContain('it says it is pwr/pump, and lies at pwr/valve')
  expect(why).toContain('lies under no "session" and no "agent"')
  expect(why.split('\n')).toHaveLength(5)
})

test('a display that says digits which are no whole number from 0 to 6 is refused, when it is written and when it is changed', async () => {
  const shows = { form: 'definition/1', name: 'tools/shows', means: 'A display.', visuals: { display: {} } }
  const flow = (decimals: number) => ({ form: 'definition/1', name: 'tools/flow', of: 'tools/shows', means: 'A flow.', properties: { values: { means: 'Its rows.', is: { list: [{ ref: 'pump.flow', unit: 'kg/s', decimals }] } } } })
  const { open, writeAll } = await folders({ 'tools/shows': shows, 'tools/flow': flow(1) })
  expect((await open()).names('tools')).toEqual(['tools/flow#1', 'tools/shows#1'])
  for (const decimals of [7, -1, 1.5]) {
    await writeAll({ 'tools/flow': flow(decimals) })
    expect(await open().then(() => '', (failure: Error) => failure.message)).toMatch(new RegExp(`flow\\.json: properties\\.values\\.is\\.list\\[0\\]: "decimals" is ${decimals}, and is a whole number from 0 to 6, or left out$`))
  }
})

test('a file that is written again gets the next number, and so does what contains it', async () => {
  const { open, writeAll } = await folders({ 'pwr/pump': pump(), 'pwr/unit': unit })
  await open()
  expect((await open()).names('')).toEqual(['pwr/pump#1', 'pwr/unit#1'])
  await writeAll({ 'pwr/pump': pump('A pump, said better.') })
  expect((await open()).names('')).toEqual(['pwr/pump#2', 'pwr/unit#2'])
})

test('what was kept starts as it was kept, though people have changed their files since', async () => {
  const { open, writeAll } = await folders({ 'pwr/pump': pump(), 'pwr/unit': unit })
  expect(await (await open()).write(keptBy('agent/one/monday', 'pwr/unit#1'))).toBe('agent/one/monday#1')
  await writeAll({ 'pwr/pump': pump('Another pump.') })
  const store = await open(), held = await store.read((await store.read('agent/one/monday'))!.of!)
  expect(held?.contains).toEqual({ a: { of: 'pwr/pump#1' } })
  expect((await store.read('pwr/pump#1'))?.means).toBe('A pump.')
  expect((await store.read('pwr/pump'))?.means).toBe('Another pump.')
  expect(store.find('pwr/pump#1')).toBeUndefined()
  await store.clear(0)
  expect(await store.read('pwr/pump#1')).toBeDefined()
  await store.takeAway('agent/one/monday')
  await store.clear(3600)
  expect(await store.read('pwr/pump#1')).toBeDefined()
  await store.clear(0)
  expect(await store.read('pwr/pump#1')).toBeUndefined()
})

test('what is kept gets its numbers, and a number is never given twice', async () => {
  const { open } = await folders({ 'pwr/pump': pump() })
  let store = await open()
  expect(await Promise.all([1, 2, 3].map(() => store.write(keptBy('agent/one/monday', 'pwr/pump#1'))))).toEqual(['agent/one/monday#1', 'agent/one/monday#2', 'agent/one/monday#3'])
  await store.takeAway('agent/one/monday#3')
  expect(store.find('agent/one/monday')).toBe('agent/one/monday#2')
  expect(store.names('agent', true)).toEqual(['agent/one/monday#1', 'agent/one/monday#2'])
  expect((await store.read('agent/one/monday#3'))?.kept).toBe(true)
  store = await open()
  expect(await store.write(keptBy('agent/one/monday', 'pwr/pump#1'))).toBe('agent/one/monday#4')
  await store.takeAway('agent/one')
  expect(store.names('agent')).toEqual([])
  expect(await (await open()).write(keptBy('agent/one/monday', 'pwr/pump#1'))).toBe('agent/one/monday#5')
})

test('what an agent took away lies in its bin with its numbers, also in a store that was opened anew, and comes back with them', async () => {
  const { open } = await folders({ 'pwr/pump': pump() })
  let store = await open()
  for (const name of ['monday', 'monday', 'tuesday', 'monday/late']) await store.write(keptBy(`agent/one/${name}`, 'pwr/pump#1'))
  for (const full of ['agent/one/monday#1', 'agent/one/monday#2', 'agent/one/monday/late#1']) await store.takeAway(full)
  const all = ['agent/one/monday#1', 'agent/one/monday#2', 'agent/one/monday/late#1']
  expect([store.inBin('agent/one'), store.inBin('agent/two'), store.names('agent', true)]).toEqual([all, [], ['agent/one/tuesday#1']])
  store = await open()
  expect(store.inBin('agent/one')).toEqual(all)
  expect((await store.sizeOf(all)).bytes).toBeGreaterThan(200)
  expect((await store.sizeOf(['agent/one/nobody#1'])).bytes).toBe(0)
  await store.bringBack(['agent/one/monday#1', 'agent/one/monday#2', 'agent/one/nobody#1'])
  expect([store.inBin('agent/one'), store.names('agent', true)]).toEqual([['agent/one/monday/late#1'], ['agent/one/monday#1', 'agent/one/monday#2', 'agent/one/tuesday#1']])
  store = await open()
  expect(store.find('agent/one/monday')).toBe('agent/one/monday#2')
  expect(await store.write(keptBy('agent/one/monday', 'pwr/pump#1'))).toBe('agent/one/monday#3')
  await store.clear(0)
  expect([store.inBin('agent/one'), await store.read('agent/one/monday#1')]).toMatchObject([[], { kept: true }])
})

test('what lies in the bin comes back with all it is of and contains, however long ago that was changed or taken away', async () => {
  const { open, writeAll, data } = await folders({ 'pwr/pump': pump() })
  let store = await open()
  await store.write(keptBy('agent/one/early', 'pwr/pump#1'))
  await store.write(keptBy('agent/one/late', 'agent/one/early#1'))
  await store.takeAway('agent/one/early')
  await writeAll({ 'pwr/pump': pump('Another pump.') })
  store = await open()
  const long = new Date(Date.now() - 100_000)
  for (const full of ['pwr/pump#1', 'agent/one/early#1']) await utimes(join(data, 'held', `${full}.json`), long, long)
  await store.takeAway('agent/one/late')
  await store.clear(50)
  await store.bringBack(['agent/one/late#1'])
  const back = await store.read('agent/one/late')
  expect((await store.read((await store.read(back!.of!))!.of!))?.means).toBe('A pump.')
  // It goes with it, too.
  await store.takeAway('agent/one/late')
  await utimes(join(data, 'held', 'agent/one/late#1.json'), long, long)
  await store.clear(50)
  expect(await Promise.all(['agent/one/late#1', 'agent/one/early#1', 'pwr/pump#1'].map(store.read))).toEqual([undefined, undefined, undefined])
})

test('one that lies in both places, as where the server ended while it was moved, is there and not in the bin', async () => {
  const { open, data } = await folders({ 'pwr/pump': pump() }), before = await open()
  await before.write(keptBy('agent/one/monday', 'pwr/pump#1'))
  await before.takeAway('agent/one/monday')
  await writeFile(join(data, 'definitions', 'agent', 'one', 'monday#1.json'), JSON.stringify({ ...keptBy('agent/one/monday#1', 'pwr/pump#1') }))
  const store = await open()
  expect([store.inBin('agent/one'), store.find('agent/one/monday')]).toEqual([[], 'agent/one/monday#1'])
})

test('one file that this release cannot read holds up no other: it is told once, and stays as it is', async () => {
  const { open, data, writeAll } = await folders({ 'pwr/pump': pump() }), before = await open()
  for (const name of ['a', 'bad', 'c', 'd']) await before.write(keptBy(`agent/one/${name}`, 'pwr/pump#1'))
  const file = join(data, 'definitions', 'agent', 'one', 'bad#1.json'), broken = JSON.stringify({ ...keptBy('agent/one/bad#1', 'pwr/pump#1'), later: 1 })
  await writeFile(file, broken)
  await writeAll({ 'pwr/pump': pump('Another pump.') })
  const told: string[] = [], store = await open(words => void told.push(words)), all = store.names('agent')
  expect(all).toHaveLength(4)
  expect([...store.skipped()]).toEqual([])
  for (let i = 0; i < 2; i += 1) expect((await Promise.all(all.map(name => ifReadable(store.read(name))))).map(one => one?.name)).toEqual(['agent/one/a#1', undefined, 'agent/one/c#1', 'agent/one/d#1'])
  expect(await Promise.resolve(store.read('agent/one/bad')).catch((failure: unknown) => failure)).toBeInstanceOf(CannotRead)
  // What it names stands in it by its name, and may be named by it alone: that is held for as long as it is there. All else is cleared away.
  for (const name of ['a', 'c', 'd']) await store.takeAway(`agent/one/${name}`)
  for (let i = 0; i < 2; i += 1) await store.clear(0)
  expect((await store.read('pwr/pump#1'))?.means).toBe('A pump.')
  expect(await Promise.all(['a', 'c', 'd'].map(name => store.read(`agent/one/${name}#1`)))).toEqual([undefined, undefined, undefined])
  expect([...store.skipped()]).toEqual([['agent/one/bad#1', 'cannot be read by this release of the server']])
  expect(told).toEqual([expect.stringContaining(`${file} cannot be read, and is left as it is: `)])
  expect(await readFile(file, 'utf8')).toBe(broken)
  // Once it is gone, so is what it alone named.
  await rm(file)
  const after = await open()
  await after.clear(0)
  expect([[...after.skipped()], await after.read('pwr/pump#1')]).toEqual([[], undefined])
})

test('a file that cannot be read keeps what it names also where it is larger than is read, and where the name lies across two pieces of it; one in the bin goes when its time is over', async () => {
  const { open, data } = await folders({ 'pwr/pump': pump() }), before = await open(), fileOf = (where: string, name: string): string => join(data, where, 'agent', 'one', `${name}.json`)
  for (const name of ['part', 'other', 'large', 'old']) await before.write(keptBy(`agent/one/${name}`, 'pwr/pump#1'))
  for (const name of ['part', 'other', 'old']) await before.takeAway(`agent/one/${name}`)
  // The file is read in pieces of 65536 bytes.
  const start = '{"form": "another", "means": "', text = `${start}${'x'.repeat(65_536 - start.length - 20)}", "of": "agent/one/part#1", "more": "${'y'.repeat(70_000)}"}`
  expect(text.indexOf('agent/one/part#1') < 65_536 && text.indexOf('agent/one/part#1') + 16 > 65_536).toBe(true)
  await writeFile(fileOf('definitions', 'large#1'), text)
  await writeFile(fileOf('held', 'old#1'), '{"form": "another", "name": "agent/one/old#1"}')
  const store = await definitionsOnDisk(data, [], () => {}, 10_000)
  await store.clear(0)
  expect((await store.read('agent/one/part#1'))?.kept).toBe(true)
  expect(await Promise.all(['agent/one/other#1', 'agent/one/old#1'].map(store.read))).toEqual([undefined, undefined])
  expect([...store.skipped()]).toEqual([['agent/one/large#1', expect.stringContaining('is too large to be read')]])
  expect(await readFile(fileOf('definitions', 'large#1'), 'utf8')).toBe(text)
})

test('what was begun from a number is written only where nothing newer stands, also where two are written at once', async () => {
  const { open } = await folders({ 'pwr/pump': pump() }), monday = keptBy('agent/one/monday', 'pwr/pump#1')
  let store = await open()
  const before = Date.now(), first = await Promise.all([1, 2, 3].map(() => store.writeAfter(monday, undefined)))
  expect(first.filter(one => typeof one === 'string')).toEqual(['agent/one/monday#1'])
  for (const not of first.filter(one => typeof one !== 'string')) expect(not).toMatchObject({ newest: 'agent/one/monday#1', at: expect.any(Number) })
  const [next, not] = await Promise.all([store.writeAfter(monday, 1), store.writeAfter({ ...monday, means: 'Another.' }, 1)])
  expect([next, not]).toMatchObject(['agent/one/monday#2', { newest: 'agent/one/monday#2' }])
  // Since when it stands is told (a second's room for the disk's own clock), also by a server that has just begun.
  expect((not as { at: number }).at).toBeGreaterThan(before - 1_000)
  store = await open()
  expect(await store.notAfter('agent/one/monday', 1)).toMatchObject({ newest: 'agent/one/monday#2' })
  expect([await store.notAfter('agent/one/monday', 2), await store.notAfter('agent/one/tuesday', undefined)]).toEqual([undefined, undefined])
  expect(await store.notAfter('agent/one/monday', 3)).toEqual({ never: true })
  expect(store.names('agent', true)).toEqual(['agent/one/monday#1', 'agent/one/monday#2'])
  await store.takeAway('agent/one/monday')
  expect(await store.writeAfter(monday, undefined)).toBe('agent/one/monday#3')
})

test('a session that ends leaves nothing, and what people wrote is not written or taken away', async () => {
  const { open } = await folders({ 'pwr/pump': pump() })
  const store = await open()
  const before = Date.now()
  await store.write(keptBy('session/s1', 'pwr/pump#1'))
  expect(await store.write(keptBy('session/s1', 'pwr/pump#1'))).toBe('session/s1#2')
  await store.write(keptBy('session/s1/before', 'pwr/pump#1'))
  expect(store.names('session', true)).toEqual(['session/s1#2', 'session/s1/before#1'])
  // When it was written is told: not before this test began (a second's room for the disk's own clock).
  expect(await store.writtenAt('session/s1#2')).toBeGreaterThan(before - 1_000)
  await store.takeAway('session/s1')
  expect((await open()).names('session')).toEqual([])
  expect(await store.read('session/s1/before#1')).toBeUndefined()
  expect(async () => await store.write(pump())).toThrow('people write it')
  expect(async () => await store.takeAway('pwr/pump')).toThrow('no definition that a session or an agent kept')
})

test('a session starts on the store', async () => {
  const { open } = await folders({ 'pwr/pump': pump(), 'pwr/unit': unit })
  const { answer } = await startSession({ definitions: await open(), name: 's1', by: 'person one', scenario: 'pwr/unit' })
  expect(answer).toMatchObject({ done: true, seen: { of: 'pwr/unit#1' } })
})
