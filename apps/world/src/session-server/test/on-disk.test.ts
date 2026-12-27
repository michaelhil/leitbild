// Definitions on disk, the files of engines, and the proof of who an agent is.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { utimes } from 'node:fs/promises'
import { join } from 'node:path'
import type { Definition } from '@leitbild/scenario'
import { type DefinitionsHeld, definitionsOnDisk } from '../definitions.ts'
import { filesIn } from '../engine-code.ts'
import { checkingKey, whoIs } from '../let-in.ts'
import { lookAtDefinitions } from '../look-at-definitions.ts'
import { CHECKING, ada, one, proofOf, start, temporary } from './room.ts'

let place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), await place.write('said/lamp.json', lamp('A lamp.')) })
afterEach(() => place.clean())
const lamp = (means: string): string => JSON.stringify({ form: 'definition/1', name: 'try/lamp', means })
const held = (): Promise<DefinitionsHeld> => definitionsOnDisk(join(place.folder, 'data'), [join(place.folder, 'said')])
const kept = (name: string, more: object = {}): Definition => ({ form: 'definition/1', name, means: 'Kept.', of: 'try/lamp#1', kept: true, ...more })

test('a definition written again gets the next number, and the earlier one stays (8)', async () => {
  expect((await held()).names('')).toEqual(['try/lamp#1'])
  expect((await held()).names('')).toEqual(['try/lamp#1'])
  await place.write('said/lamp.json', lamp('A better lamp.'))
  const definitions = await held()
  expect(await definitions.read('try/lamp')).toMatchObject({ name: 'try/lamp#2', means: 'A better lamp.' })
  expect(await definitions.read('try/lamp#1')).toMatchObject({ means: 'A lamp.' })
  expect(await definitions.read('try/lamp#3')).toBeUndefined()
})

test('files with faults are refused all at once, each by name', async () => {
  await place.write('said/a.json', '{"form": "definition/1", "name": "try/a"}')
  await place.write('said/b.json', '{"form": "definition/1", "name": "try/b#2", "means": "It says a number."}')
  await place.write('said/c.toml', 'form = "definition/1"\nname = "try/c"\nmeans = "Fine."')
  const why = await held().then(() => '', String)
  for (const words of ['"means" is needed', 'b.json: a file that people write']) expect(why).toContain(words)
  expect(why).not.toContain('c.toml')
})

test('what an agent takes away is found no more, and is held while something kept names it (74, 88)', async () => {
  const before = await held()
  for (const definition of [kept('agent/one/x'), kept('agent/one/x'), kept('agent/one/y', { contains: { x: { of: 'agent/one/x#2' } } })]) await before.write(definition)
  await before.takeAway('agent/one/x#2'), await before.takeAway('agent/one/x#1')
  expect(before.find('agent/one/x')).toBeUndefined()
  await before.clear(-1)
  const after = await held()
  expect(after.names('agent')).toEqual(['agent/one/y#1'])
  expect(await after.read('agent/one/x#2')).toMatchObject({ name: 'agent/one/x#2' })
  expect(await after.read('agent/one/x#1')).toBeUndefined()
  expect(await after.write(kept('agent/one/x'))).toBe('agent/one/x#3')
})

test('an agent sees the definitions for all, its own, and those that are for it (70)', async () => {
  const definitions = await held()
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
  expect(await names('two', { name: 'agent/one/a' })).toBe('name')
  expect(await names('one', { name: 'session/abc/d' })).toBe('name')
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
  expect(await said({ file: '../said/lamp.json', checksum })).toContain('leads out')
})

test('a proof says who and until when, and is made with the right key', async () => {
  const key = await checkingKey(CHECKING), by = (authorization: string): unknown => whoIs(new Request('http://x', { headers: { authorization } }), key)
  expect(await by(await proofOf(ada))).toEqual(ada)
  expect(await by(await proofOf(one, 1))).toMatchObject({ done: false })
  expect(await by(await proofOf({ name: 'ada', sort: 'ai' }))).toMatchObject({ done: false })
  expect(await by((await proofOf(one)).replace(/^Bearer ./, 'Bearer f'))).toMatchObject({ done: false })
})
