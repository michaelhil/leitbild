// One file of what was kept that this release cannot read: every list tells the others, whoever names it is told so in plain words, the server
// starts, and the file stays as it is. Only a session that rests goes after its seven days, whether or not it can be read.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { rm, utimes } from 'node:fs/promises'
import { join } from 'node:path'
import type { Answer, Definition, Done } from '@leitbild/scenario'
import { type Running, one, start, temporary, two } from './room.ts'

let running: Running | undefined, place: Awaited<ReturnType<typeof temporary>>
const kept = (name: string, more: object = {}): Definition => ({ form: 'definition/1', name, means: 'A room that was kept.', kept: true, of: 'try/room#1', ...more } as Definition)
const fileOf = (full: string): string => join(place.folder, 'data', 'definitions', `${full}.json`)
/** It is written as another release may write it: whole, with a name in it that this one does not know. */
const FUTURE = JSON.stringify({ ...kept('agent/one/bad#1', { for: ['two'] }), 'of a later release': 1 })
beforeEach(async () => {
  place = await temporary()
  const before = await start(place.folder)
  for (const name of ['a', 'bad', 'c']) await before.definitions.write(kept(`agent/one/${name}`, name === 'a' ? { for: ['two'] } : {}))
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
  // It is taken away no more than any other while one under the same name is of it, and then it is said to be unreadable.
  const takeOut = (name: string): Promise<Answer> => running!.send(one, { do: 'request', action: 'take out', name })
  expect(await takeOut('agent/one/bad')).toMatchObject({ done: false, because: 'name', why: 'The definition agent/one/of bad#1 under your name is of agent/one/bad#1.' })
  expect(await takeOut('agent/one/of bad')).toMatchObject({ done: true })
  expect(await takeOut('agent/one/bad')).toMatchObject(CANNOT)
  // Nothing of it was a fault of the server.
  expect(tells('failed')).toEqual([])
})
test('another of the same agent is taken away, and what the broken one may name is not cleared away', async () => {
  expect(await running!.send(one, { do: 'request', action: 'take out', name: 'agent/one/c' })).toMatchObject({ done: true })
  expect(tells('is cleared away')).toEqual([])
  for (let i = 0; i < 2; i += 1) await running!.definitions.clear(0)
  expect(tells('is cleared away')).toHaveLength(1)
  expect(await running!.definitions.read('agent/one/c#1')).toMatchObject({ kept: true })
  // The program sweeps before it listens: with a broken file and something held it starts.
  await running!.close(); running = await start(place.folder)
  await running.sessions.sweep()
  expect(await running.send(one, { do: 'start', scenario: 'try/room' })).toMatchObject({ done: true })
})
test('a session that cannot be read is said to be so when it is named, and goes after its seven days as any other; one that does not use it wakes', async () => {
  const begun = await running!.send(one, { do: 'start', scenario: 'agent/one/a' }) as Done
  await running!.close()
  const file = fileOf('session/half#1'), young = fileOf('session/young#1')
  for (const each of [file, young]) await Bun.write(each, '{"form": "defin')
  running = await start(place.folder)
  expect(await running.send(one, { do: 'look', session: 'half', from: '/desk' })).toMatchObject({ done: false, because: 'server', why: 'The session half cannot be read by this release of the server.' })
  expect(await running.send(one, { do: 'request', session: begun.session!, component: '/desk', action: 'take' })).toMatchObject({ done: true })
  await running.definitions.write(kept('session/old'))
  const long = new Date(Date.now() - 8 * 24 * 3600 * 1000)
  for (const each of [file, fileOf('session/old#1')]) await utimes(each, long, long)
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
