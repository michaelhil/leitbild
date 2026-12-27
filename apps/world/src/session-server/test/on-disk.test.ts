// What an agent sees of the definitions, the sessions that rest on disk, and the files of engines.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { utimes } from 'node:fs/promises'
import { join } from 'node:path'
import type { Definition } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { filesIn } from '../engine-code.ts'
import { lookAtDefinitions } from '../look-at-definitions.ts'
import { ada, one, start, temporary } from './room.ts'

let place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), await place.write('said/try/lamp.json', LAMP) })
afterEach(() => place.clean())
const LAMP = JSON.stringify({ form: 'definition/1', name: 'try/lamp', means: 'A lamp.' })
const kept = (name: string, more: object = {}): Definition => ({ form: 'definition/1', name, means: 'Kept.', of: 'try/lamp#1', kept: true, ...more })

test('an agent sees the definitions for all, its own, and those that are for it (70)', async () => {
  const definitions = await definitionsOnDisk(join(place.folder, 'data'), [join(place.folder, 'said')])
  for (const definition of [kept('agent/one/a'), kept('agent/one/b', { for: ['two'] }), kept('agent/one/c', { for: 'all' }), kept('session/abc/d')]) await definitions.write(definition)
  const names = async (keeper: string, sent: object): Promise<unknown> => {
    const answer = await lookAtDefinitions(definitions, keeper, { do: 'look at definitions', ...sent }, 2)
    return answer.done ? [(answer.seen as { name: string }[]).map(each => each.name), answer.cut?.after] : answer.because
  }
  expect(await names('two', {})).toEqual([['agent', 'try'], undefined])
  expect(await names('one', { name: 'agent' })).toEqual([['agent/one/a#1', 'agent/one/b#1'], 'agent/one/b'])
  expect(await names('one', { name: 'agent', after: 'agent/one/b' })).toEqual([['agent/one/c#1'], undefined])
  expect(await names('two', { name: 'agent' })).toEqual([['agent/one/b#1', 'agent/one/c#1'], undefined])
  expect(await names('six', { word: 'LAMP' })).toEqual([['agent/one/c#1', 'try/lamp#1'], undefined])
  // Each of several words is there; where nothing has them all, the answer says so (86).
  expect(await names('six', { word: ' a  lamp ' })).toEqual([['agent/one/c#1', 'try/lamp#1'], undefined])
  expect(await lookAtDefinitions(definitions, 'six', { do: 'look at definitions', word: 'lamp pump' }, 2)).toMatchObject({ done: true, seen: [], told: expect.stringContaining('No definition') })
  expect(await names('two', { name: 'agent/one/a' })).toBe('name')
  // A list says which of them are scenarios: what a session of it does, also where the definition it is of says so.
  await definitions.write(kept('agent/one/room', { session: { speed: 0 } })); await definitions.write(kept('agent/one/room two', { of: 'agent/one/room#1' }))
  expect(await lookAtDefinitions(definitions, 'one', { do: 'look at definitions', name: 'agent/one/room two', word: 'room' }, 9)).toMatchObject({ seen: [{ name: 'agent/one/room two#1', means: 'Kept.', session: { speed: 0 } }] })
  expect(await names('one', { name: 'session/abc/d' })).toBe('name')
})

test('every list says what a definition means, and what the whole one says of a session (86)', async () => {
  const say = (name: string, more: object): Promise<unknown> => place.write(`said/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: `${name}.`, ...more }))
  await say('crossing', { session: { time: 60, speed: 2 } }); await say('crossing/night', { of: 'crossing', session: { speed: 4 } })
  const definitions = await definitionsOnDisk(join(place.folder, 'data'), [join(place.folder, 'said')])
  const seen = async (sent: object): Promise<unknown> => (await lookAtDefinitions(definitions, 'one', { do: 'look at definitions', ...sent }, 9) as { seen?: unknown }).seen
  const crossing = { means: 'crossing.', session: { time: 60, speed: 2 } }, night = { name: 'crossing/night#1', means: 'crossing/night.', session: { time: 60, speed: 4 } }
  expect(await seen({})).toEqual([{ name: 'crossing', ...crossing }, { name: 'try' }])
  expect(await seen({ word: 'crossing' })).toEqual([{ name: 'crossing#1', ...crossing }, night])
  expect(await seen({ name: 'try' })).toEqual([{ name: 'try/lamp#1', means: 'A lamp.' }])
})

test('a session that rested for seven days is gone, with all under its name', async () => {
  const running = await start(join(place.folder, 'server'))
  for (const name of ['old', 'new']) { await running.definitions.write(kept(`session/${name}`)); await running.definitions.write(kept(`session/${name}/before`)) }
  const long = new Date(Date.now() - 8 * 24 * 3600 * 1000), at = join(place.folder, 'server', 'data', 'definitions', 'session')
  await utimes(join(at, 'old#1.json'), long, long), await utimes(join(at, 'old', 'before#1.json'), long, long)
  await running.sessions.sweep()
  expect(running.definitions.names('session')).toEqual(['session/new#1', 'session/new/before#1'])
  await running.close()
})

test('a session that rests is told to whoever started it or has a role in it, and is not woken for that (87)', async () => {
  const folder = join(place.folder, 'server'), before = await start(folder)
  const role = { role: { 'taken by': ['ai ada'] } }
  await before.definitions.write(kept('session/abc', { of: 'try/room#1', session: { 'started by': 'person one' }, contains: { chair: role } }))
  await before.close()
  const running = await start(folder)
  expect(await running.send(one, { do: 'look' })).toMatchObject({ seen: [{ name: 'abc', scenario: 'try/room#1', is: 'resting', roles: [] }] })
  expect(await running.send(ada, { do: 'look' })).toMatchObject({ seen: [{ name: 'abc', is: 'resting', roles: ['/chair'] }] })
  expect(await running.send({ name: 'two', sort: 'person' }, { do: 'look' })).toMatchObject({ seen: [] })
  await running.close()
})

test('a file is given only with the checksum that names it (112)', async () => {
  await place.write('files/sea/ground.csv', 'deep')
  const file = filesIn([join(place.folder, 'files')]), checksum = `sha256:${new Bun.CryptoHasher('sha256').update('deep').digest('hex')}`
  const said = (named: { file: string; checksum: string }): Promise<string> => file(named).then(bytes => new TextDecoder().decode(bytes), String)
  expect(await said({ file: 'sea/ground.csv', checksum })).toBe('deep')
  expect(await said({ file: 'sea/ground.csv', checksum: 'sha256:00' })).toContain('another checksum')
  expect(await said({ file: '../said/try/lamp.json', checksum })).toContain('leads out')
})
