// One file of what was kept that this release cannot read: every list tells the others, whoever names it is told so in plain words, the server
// starts, and the file stays as it is. Only a session that rests goes after its seven days, whether or not it can be read.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { rm, utimes } from 'node:fs/promises'
import { join } from 'node:path'
import type { Answer, Data, Definition, Done, Named } from '@leitbild/scenario'
import { type Running, one, start, temporary, two } from './room.ts'

let running: Running | undefined, place: Awaited<ReturnType<typeof temporary>>
const kept = (name: string, more: object = {}): Definition => ({ form: 'definition/1', name, means: 'A room that was kept.', kept: true, of: 'try/room#1', ...more } as Definition)
const fileOf = (full: string): string => join(place.folder, 'data', 'definitions', `${full}.json`)
/** It is written as another release may write it: whole, with a name in it that this one does not know. */
const FUTURE = JSON.stringify({ ...kept('agent/one/bad#1'), 'of a later release': 1 })
beforeEach(async () => {
  place = await temporary()
  const before = await start(place.folder)
  for (const name of ['a', 'bad', 'c']) await before.definitions.write(kept(`agent/one/${name}`))
  // The first is open to another person too.
  await before.rights.write('agent/one/a', [{ who: 'person one', may: 'in charge', by: 'one', at: '2027-01-02T09:00:00Z' }, { who: 'person two', may: 'use', by: 'one', at: '2027-01-02T09:00:00Z' }])
  await before.definitions.write(kept('agent/one/of bad', { of: 'agent/one/bad#1' }))
  await before.close()
  await Bun.write(fileOf('agent/one/bad#1'), FUTURE)
  running = await start(place.folder)
})
afterEach(async () => {
  expect(await Bun.file(fileOf('agent/one/bad#1')).text()).toBe(FUTURE)
  await running?.close(); running = undefined; await place.clean()
})
const namesOf = (answer: Answer): readonly string[] => { expect(answer).toMatchObject({ done: true }); return ((answer as Done).seen as unknown as { name: string }[]).map(({ name }) => name) }
const CANNOT = { done: false, because: 'server', why: 'The definition agent/one/bad#1 cannot be read by this release of the server.' }
const tells = (words: string): readonly string[] => running!.told.filter(said => said.includes(words))

test('one broken among three good: every list tells the three, and the server says once which file it is and why', async () => {
  const good = ['agent/one/a#1', 'agent/one/c#1', 'agent/one/of bad#1']
  for (let i = 0; i < 2; i += 1) {
    expect(namesOf(await running!.send(one, { do: 'look' }))).toEqual(good)
    expect(namesOf(await running!.send(one, { do: 'look at definitions', name: 'agent/one' }))).toEqual(good)
    expect(namesOf(await running!.send(one, { do: 'look at definitions', word: 'kept' }))).toEqual(good)
    expect(namesOf(await running!.send(two, { do: 'look at definitions', name: 'agent/one' }))).toEqual(['agent/one/a#1'])
    expect(namesOf(await running!.send(two, { do: 'look at definitions' }))).toContain('try')
  }
  expect(running!.told).toEqual([expect.stringMatching(/bad#1\.json.*cannot be read.*of a later release/)])
})
test('whoever names their own is told that it cannot be read; anybody else learns nothing of it', async () => {
  for (const message of [{ do: 'look at definitions', name: 'agent/one/bad' }, { do: 'look at definitions', name: 'agent/one/bad#1' }, { do: 'start', scenario: 'agent/one/bad' }])
    expect(await running!.send(one, message)).toMatchObject(CANNOT)
  expect(await running!.send(one, { do: 'start', scenario: 'agent/one/of bad' })).toMatchObject({ done: false, because: 'name', why: expect.stringContaining('the definition agent/one/bad#1 cannot be read by this release of the server') })
  for (const message of [{ do: 'look at definitions', name: 'agent/one/bad' }, { do: 'start', scenario: 'agent/one/bad' }])
    expect(await running!.send(two, message)).toMatchObject({ done: false, because: 'name', why: expect.stringContaining('There is no definition agent/one/bad') })
  // It is not taken away: what cannot be read could not be brought back as it is. Another is, also one that is of it.
  const takeOut = (name: string): Promise<Answer> => running!.send(one, { do: 'request', action: 'take out', name })
  expect(await takeOut('agent/one/of bad')).toMatchObject({ done: true })
  expect(await takeOut('agent/one/bad')).toMatchObject(CANNOT)
  // Nothing of it was a fault of the server.
  expect(tells('failed')).toEqual([])
})
test('another of the same agent is taken away and cleared away, and whoever looks after the server is told which file was skipped, and why', async () => {
  expect(await running!.send(one, { do: 'request', action: 'take out', name: 'agent/one/c' })).toMatchObject({ done: true })
  for (let i = 0; i < 2; i += 1) await running!.definitions.clear(0)
  expect(tells('is cleared away')).toEqual([])
  expect(await running!.definitions.read('agent/one/c#1')).toBeUndefined()
  const everything = async () => (await running!.send({ name: 'two', sort: 'person', administers: 'always' }, { do: 'look', all: 'everything' }) as Done).tells
  expect(await everything()).toMatchObject({ 'cannot be read': 0, 'kept and skipped': 1, skipped: { 'agent/one/bad#1': 'cannot be read by this release of the server' } })
  expect(await running!.send(two, { do: 'look', all: 'everything' })).toMatchObject({ done: false, because: 'role' })
  // The program sweeps before it listens: with a broken file and something held it starts.
  await running!.close(); running = await start(place.folder)
  await running.sessions.sweep()
  expect(await running.send(one, { do: 'start', scenario: 'try/room' })).toMatchObject({ done: true })
})
test('a session that cannot be read is said to be so when it is named, and goes after as many days as any other has at rest and in the bin; one that does not use it wakes', async () => {
  const begun = await running!.send(one, { do: 'start', scenario: 'agent/one/a' }) as Done
  await running!.close()
  const file = fileOf('session/half#1'), young = fileOf('session/young#1')
  for (const each of [file, young]) await Bun.write(each, '{"form": "defin')
  running = await start(place.folder)
  expect(await running.send(one, { do: 'look', session: 'half', from: '/desk' })).toMatchObject({ done: false, because: 'server', why: 'The session half cannot be read by this release of the server.' })
  expect(await running.send(one, { do: 'request', session: begun.session!, component: '/desk', action: 'take' })).toMatchObject({ done: true })
  await running.definitions.write(kept('session/old'))
  const long = new Date(Date.now() - 15 * 24 * 3600 * 1000)
  for (const each of [file, fileOf('session/old#1')]) await utimes(each, long, long)
  // This server never knew the one written beside it either: it holds both for as long.
  await running.sessions.sweep()
  expect(await Promise.all([file, fileOf('session/old#1'), young].map(each => Bun.file(each).exists()))).toEqual([false, false, true])
  expect(await running.send(one, { do: 'look', session: 'half', from: '/desk' })).toMatchObject({ done: false, because: 'name', why: 'There is no session half.' })
  expect(tells('half#1.json')).toHaveLength(1)
})
test('a file whose name is none of a definition does not stop the start', async () => {
  await running!.close()
  const odd = fileOf('agent/one/no number')
  await Bun.write(odd, '{}')
  running = await start(place.folder)
  expect(namesOf(await running.send(one, { do: 'look' }))).toHaveLength(3)
  expect(tells('no number.json')).toHaveLength(1)
  expect(await Bun.file(odd).text()).toBe('{}')
  await rm(odd)
})
test('a file above the limit is not read: the server starts without it, says so once, and whoever names it is told how large it is; with a higher limit it is read again', async () => {
  const begun = await running!.send(one, { do: 'start', scenario: 'agent/one/a' }) as Done, session = begun.session!
  expect(await running!.send(one, { do: 'request', session, component: '/desk', action: 'take' })).toMatchObject({ done: true })
  for (let i = 0; i < 5; i += 1) await running!.send(one, { do: 'request', session, from: '/desk', component: '/lamp', action: 'no such', with: { a: 'x'.repeat(2_000) } })
  await running!.definitions.write(kept('agent/one/large', { means: 'x'.repeat(9_000) }))
  await running!.close()
  const full = running!.definitions.find(`session/${session}`)!, text = await Bun.file(fileOf(full)).text(), { size } = Bun.file(fileOf(full))
  expect(size).toBeGreaterThan(10_000)
  running = await start(place.folder, { fileBytes: 8_000 })
  const why = (what: string, bytes: number): object => ({ done: false, because: 'server', why: `The ${what} is too large to be read: it has ${bytes} bytes, and this server reads at most 8000.` })
  expect(await running.send(one, { do: 'look', session, from: '/desk' })).toMatchObject(why(`session ${session}`, size))
  expect(await running.send(one, { do: 'look at definitions', name: 'agent/one/large' })).toMatchObject(why('definition agent/one/large#1', Bun.file(fileOf('agent/one/large#1')).size))
  expect(await running.send(one, { do: 'start', scenario: 'agent/one/c' })).toMatchObject({ done: true })
  await running.sessions.sweep()
  expect(tells('is too large to be read').map(said => said.includes(session))).toEqual([true, false])
  expect(await Bun.file(fileOf(full)).text()).toBe(text)
  await running.close()
  running = await start(place.folder)
  expect(await running.send(one, { do: 'look', session, from: '/desk' })).toMatchObject({ done: true })
})
test('a session that is written larger than is read is let go of, and whoever names it is told so', async () => {
  await running!.close()
  running = await start(place.folder, { fileBytes: 8_000 })
  const { session } = await running.send(one, { do: 'start', scenario: 'agent/one/a' }) as Done
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  for (let i = 0; i < 5; i += 1) await running.send(one, { do: 'request', session: session!, from: '/desk', component: '/lamp', action: 'no such', with: { a: 'x'.repeat(2_000) } })
  for (let i = 0; i < 4; i += 1) await running.pass(3)
  expect(await running.send(one, { do: 'look', session: session!, from: '/desk' })).toMatchObject({ done: false, because: 'server', why: expect.stringContaining('is too large to be read') })
  expect(tells('is too large to be read')).toHaveLength(1)
  expect(tells('failed')).toEqual([])
  expect(await Bun.file(fileOf(running.definitions.find(`session/${session!}`)!)).exists()).toBe(true)
})
test('a session just under both limits rests, is read again and goes on with all its lines', async () => {
  const send = (action: string, with_?: Named<Data>): Promise<Answer> => running!.send(one, { do: 'request', session: session!, from: '/desk', component: '/lamp', action, ...(with_ && { with: with_ }) })
  const lines = async (): Promise<readonly object[]> => (await running!.send(one, { do: 'look', session: session!, from: '/desk', component: '/', since: 0 }) as Done).written ?? []
  const bytes = async (): Promise<number> => (await lines()).reduce((sum, line) => sum + Buffer.byteLength(JSON.stringify(line)), 0)
  const { session } = await running!.send(one, { do: 'start', scenario: 'try/room' }) as Done
  await running!.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  for (let i = 0; i < 4; i += 1) await send('no such', { a: `${i}${'ø'.repeat(1_500)}` })
  for (let i = 0; i < 3; i += 1) expect(await send('set', { parameters: { bright: 50 + i } })).toMatchObject({ done: true })
  const before = await lines(), has = await bytes()
  await running!.close()
  const file = fileOf(running!.definitions.find(`session/${session!}`)!), { size } = Bun.file(file)
  // One byte more than its lines have, and just as many as its file has.
  running = await start(place.folder, { linesBytes: has + 1, fileBytes: size })
  expect(await lines()).toEqual(before)
  expect(await send('set', { parameters: { bright: 70 } })).toMatchObject({ done: true, was: { parameters: { bright: 52 } } })
  expect(await send('set', { parameters: { bright: 71 } })).toMatchObject({ done: false, because: 'limit' })
  expect((await lines()).length).toBe(before.length + 1)
})

test('somebody with the address and no role sends until they are refused, and after it: the session is still kept, rests, and is read again', async () => {
  const LINES = 20_000
  await running!.close()
  running = await start(place.folder, { linesBytes: LINES, fileBytes: 60_000 })
  const { session } = await running.send(one, { do: 'start', scenario: 'try/room' }) as Done, asks = { do: 'request', session: session! }
  expect(await running.send(one, { ...asks, component: '/desk', action: 'take' })).toMatchObject({ done: true })
  const from = `/${Array(400).fill('xxxxxx').join('/')}`, because: string[] = []
  const sends = [{ component: '/lamp', from, action: 'no such' }, { component: '/', from, action: 'keep', with: { as: 'agent/two/a', means: 'x' } }, { component: from, action: 'leave' }, { component: '/', action: 'end' }]
  for (let i = 0; i < 80; i += 1) { const answer = await running.send(two, { ...asks, ...sends[i % 4] }); because.push(answer.done ? 'done' : answer.because) }
  expect([because.includes('done'), because.slice(-4)]).toEqual([false, ['limit', 'role', 'name', 'limit']])
  expect(await running.send(one, { ...asks, from: '/desk', component: '/', action: 'keep', with: { as: 'agent/one/left', means: 'As far as it went.' } })).toMatchObject({ done: true })
  for (let i = 0; i < 4; i += 1) await running.pass(3)
  await running.close()
  const { size } = Bun.file(fileOf(running.definitions.find(`session/${session!}`)!))
  expect([size > LINES, size < 60_000]).toEqual([true, true])
  running = await start(place.folder, { linesBytes: LINES, fileBytes: 60_000 })
  expect(await running.send(one, { ...asks, component: '/desk', action: 'take' })).toMatchObject({ done: true })
  expect(await running.send(one, { do: 'look', session: session!, from: '/desk', component: '/lamp' })).toMatchObject({ done: true })
  expect(await running.send(one, { do: 'start', scenario: 'agent/one/left' })).toMatchObject({ done: true })
})
