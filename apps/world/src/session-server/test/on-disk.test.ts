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
  for (const definition of [kept('agent/one/a'), kept('agent/one/b'), kept('agent/one/c'), kept('session/abc/d')]) await definitions.write(definition)
  const isFor = (keeper: string) => (name: string): boolean => name.startsWith('try/') || (keeper === 'one' && name.startsWith('agent/')) || name.startsWith('agent/one/c') || (keeper === 'two' && name.startsWith('agent/one/b'))
  const names = async (keeper: string, sent: object): Promise<unknown> => {
    const answer = await lookAtDefinitions(definitions, isFor(keeper), { do: 'look at definitions', ...sent }, 2)
    return answer.done ? [(answer.seen as { name: string }[]).map(each => each.name), answer.cut?.after] : answer.because
  }
  expect(await names('two', {})).toEqual([['agent', 'try'], undefined])
  expect(await names('one', { name: 'agent' })).toEqual([['agent/one/a#1', 'agent/one/b#1'], 'agent/one/b'])
  expect(await names('one', { name: 'agent', after: 'agent/one/b' })).toEqual([['agent/one/c#1'], undefined])
  expect(await names('two', { name: 'agent' })).toEqual([['agent/one/b#1', 'agent/one/c#1'], undefined])
  expect(await names('six', { word: 'LAMP' })).toEqual([['agent/one/c#1', 'try/lamp#1'], undefined])
  // Each of several words is there; where nothing has them all, the answer says so (86).
  expect(await names('six', { word: ' a  lamp ' })).toEqual([['agent/one/c#1', 'try/lamp#1'], undefined])
  expect(await lookAtDefinitions(definitions, isFor('six'), { do: 'look at definitions', word: 'lamp pump' }, 2)).toMatchObject({ done: true, seen: [], told: expect.stringContaining('No definition') })
  expect(await names('two', { name: 'agent/one/a' })).toBe('name')
  // A list says which of them are scenarios: what a session of it does, also where the definition it is of says so.
  await definitions.write(kept('agent/one/room', { session: { speed: 0 } })); await definitions.write(kept('agent/one/room two', { of: 'agent/one/room#1' }))
  expect(await lookAtDefinitions(definitions, () => true, { do: 'look at definitions', name: 'agent/one/room two', word: 'room' }, 9)).toMatchObject({ seen: [{ name: 'agent/one/room two#1', means: 'Kept.', session: { speed: 0 } }] })
  expect(await names('one', { name: 'session/abc/d' })).toBe('name')
})

test('what a kept session is of is told by its number also after people wrote it anew, so that its page draws it as before (74)', async () => {
  const at = (): ReturnType<typeof definitionsOnDisk> => definitionsOnDisk(join(place.folder, 'data'), [join(place.folder, 'said')])
  await (await at()).write(kept('session/abc'))
  await place.write('said/try/lamp.json', JSON.stringify({ ...JSON.parse(LAMP), means: 'A lamp that dims.' }))
  const definitions = await at(), look = (name: string) => lookAtDefinitions(definitions, () => true, { do: 'look at definitions', name }, 9)
  expect([await look('try/lamp#1'), await look('try/lamp')]).toMatchObject([{ done: true, seen: { name: 'try/lamp#1', means: 'A lamp.' } }, { done: true, seen: { name: 'try/lamp#2', means: 'A lamp that dims.' } }])
  // A list names those of today alone, and a number that nothing holds is none.
  expect(await look('try')).toMatchObject({ seen: [{ name: 'try/lamp#2' }] })
  expect(await look('try/lamp#7')).toMatchObject({ done: false, because: 'name' })
})

test('a look at what one kept leaves out what is for an engine alone, however far in, and says so; a start has it all the same (39)', async () => {
  const say = (name: string, more: object): Promise<unknown> => place.write(`said/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: `${name}.`, ...more }))
  await say('try/unit', { variables: { flow: { is: 0, means: 'm' }, carried: { sort: 'data', for: ['engine'], means: 'm' } } })
  await say('try/hall', { contains: { unit: { of: 'try/unit' } } }); await say('try/site', { contains: { hall: { of: 'try/hall' } } })
  const definitions = await definitionsOnDisk(join(place.folder, 'data'), [join(place.folder, 'said')]), carried = { all: 'x'.repeat(1000) }, inside = { variables: { flow: 3, carried } }
  await definitions.write(kept('agent/one/site', { of: 'try/site#1', contains: { hall: { contains: { unit: inside, more: { of: 'try/unit#1', ...inside }, gone: null } } } }))
  await definitions.write(kept('agent/one/unit', { of: 'try/unit#1', variables: { flow: { is: 3, means: 'm' }, carried: { sort: 'data', for: ['engine'], means: 'm', is: carried } } }))
  await definitions.write(kept('agent/one/again', { of: 'agent/one/site#1', contains: { hall: { contains: { unit: { variables: { carried } } } } } }))
  const seen = async (name: string) => await lookAtDefinitions(definitions, () => true, { do: 'look at definitions', name }, 9) as { seen: Definition; told?: string }
  const [site, unit, again, lamp] = [await seen('agent/one/site'), await seen('agent/one/unit'), await seen('agent/one/again'), await seen('try/lamp')]
  expect(JSON.stringify([site, unit, again])).not.toContain('xxx')
  expect(site.seen.contains).toEqual({ hall: { contains: { unit: { variables: { flow: 3 } }, more: { of: 'try/unit#1', variables: { flow: 3 } }, gone: null } } })
  expect(unit.seen.variables).toEqual({ flow: { is: 3, means: 'm' }, carried: { sort: 'data', for: ['engine'], means: 'm' } })
  expect([site.told, unit.told, again.told, lamp.told]).toEqual([...Array(3).fill('What is for an engine alone is left out.'), undefined])
  expect(JSON.stringify(await definitions.read('agent/one/site'))).toContain('xxx')
})

test('every list says what a definition means, and what the whole one says of a session (86)', async () => {
  const say = (name: string, more: object): Promise<unknown> => place.write(`said/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: `${name}.`, ...more }))
  await say('crossing', { session: { time: 60, speed: 2 } }); await say('crossing/night', { of: 'crossing', session: { speed: 4 } })
  const definitions = await definitionsOnDisk(join(place.folder, 'data'), [join(place.folder, 'said')])
  const seen = async (sent: object): Promise<unknown> => (await lookAtDefinitions(definitions, () => true, { do: 'look at definitions', ...sent }, 9) as { seen?: unknown }).seen
  const crossing = { means: 'crossing.', session: { time: 60, speed: 2 } }, night = { name: 'crossing/night#1', means: 'crossing/night.', session: { time: 60, speed: 4 } }
  expect(await seen({})).toEqual([{ name: 'crossing', ...crossing }, { name: 'try' }])
  expect(await seen({ word: 'crossing' })).toEqual([{ name: 'crossing#1', ...crossing }, night])
  expect(await seen({ name: 'try' })).toEqual([{ name: 'try/lamp#1', means: 'A lamp.' }])
})

test('every list says what a definition is called where it is shown: its own label, else that of what it is of, else none', async () => {
  const say = (name: string, more: object): Promise<unknown> => place.write(`said/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: `${name}.`, session: { speed: 1 }, ...more }))
  const label = (is: string): object => ({ parameters: { label: { means: 'What it is called.', is } } })
  await say('crossing', label('The crossing')); await say('crossing-fog', { of: 'crossing', ...label('The crossing in fog') }); await say('crossing-night', { of: 'crossing' }); await say('harbour', {})
  const definitions = await definitionsOnDisk(join(place.folder, 'data'), [join(place.folder, 'said')])
  const { seen } = await lookAtDefinitions(definitions, () => true, { do: 'look at definitions' }, 9) as unknown as { seen: { name: string; label?: string }[] }
  expect(seen.map(each => [each.name, each.label])).toEqual([['crossing', 'The crossing'], ['crossing-fog', 'The crossing in fog'], ['crossing-night', 'The crossing'], ['harbour', undefined], ['try', undefined]])
  expect(seen.filter(each => 'label' in each).length).toBe(3)
})

test('every list says the tags of a definition in the same way, a word finds them, and what is no list of words is no tag', async () => {
  const say = (name: string, more: object, tags?: unknown): Promise<unknown> => place.write(`tagged/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: `${name}.`, session: { speed: 1 }, ...more, ...(tags === undefined ? {} : { parameters: { tags: { means: 'What it is about.', is: tags } } }) }))
  await say('crossing', {}, ['Sea', 'Driving']); await say('crossing-night', { of: 'crossing' }); await say('harbour', { of: 'crossing' }, ['Dispatch']); await say('quay', {}, 'Sea')
  const definitions = await definitionsOnDisk(join(place.folder, 'tagged-data'), [join(place.folder, 'tagged')])
  const told = async (more: object): Promise<unknown> => (await lookAtDefinitions(definitions, () => true, { do: 'look at definitions', ...more }, 9) as unknown as { seen: { name: string; tags?: readonly string[] }[] }).seen.map(({ name, tags }) => [name, tags])
  expect(await told({})).toEqual([['crossing', ['Sea', 'Driving']], ['crossing-night', ['Sea', 'Driving']], ['harbour', ['Dispatch']], ['quay', undefined]])
  expect(await told({ word: 'dispatch' })).toEqual([['harbour#1', ['Dispatch']]])
})

test('a list says where a definition says that it stands, as a number of its own and never that of what it is of', async () => {
  const say = (name: string, more: object, order?: unknown): Promise<unknown> => place.write(`ordered/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: `${name}.`, session: { speed: 1 }, ...more, ...(order === undefined ? {} : { parameters: { order: { means: 'Where it stands.', is: order } } }) }))
  await say('crossing', {}, 2); await say('crossing-night', { of: 'crossing' }); await say('harbour', { of: 'crossing' }, 1); await say('quay', {}, 'first')
  const definitions = await definitionsOnDisk(join(place.folder, 'ordered-data'), [join(place.folder, 'ordered')])
  const { seen } = await lookAtDefinitions(definitions, () => true, { do: 'look at definitions' }, 9) as unknown as { readonly seen: readonly { readonly name: string; readonly order?: number }[] }
  expect(seen.map(({ name, order }) => [name, order])).toEqual([['crossing', 2], ['crossing-night', undefined], ['harbour', 1], ['quay', undefined]])
})

test('a session that was at rest and in the bin for seven days each is gone, with all under its name', async () => {
  const running = await start(join(place.folder, 'server'))
  for (const name of ['old', 'new']) { await running.definitions.write(kept(`session/${name}`)); await running.definitions.write(kept(`session/${name}/before`)) }
  const long = new Date(Date.now() - 8 * 24 * 3600 * 1000), at = join(place.folder, 'server', 'data', 'definitions', 'session')
  await utimes(join(at, 'old#1.json'), long, long), await utimes(join(at, 'old', 'before#1.json'), long, long)
  await running.sessions.sweep()
  expect(running.definitions.names('session')).toHaveLength(4)
  running.later(6.5 * 24 * 3600)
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

test('a part of a file is given once the whole is held to its checksum, and a list says the files of its folder (29, 112)', async () => {
  const hash = (words: string): string => new Bun.CryptoHasher('sha256').update(words).digest('hex'), text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
  const file = filesIn([join(place.folder, 'files')]), said = async (...sent: Parameters<typeof file>): Promise<string> => { try { return text(await file(...sent)) } catch (failure) { return String(failure) } }
  await place.write('files/map/a.facts', '0123456789')
  const named = { file: 'map/a.facts', checksum: `sha256:${hash('0123456789')}` }
  expect(await Promise.all([said(named, { from: 2, to: 5 }), said(named, { from: 8 }), said(named, { to: 0 }), said(named, {})])).toEqual(['234', '89', '', '0123456789'])
  // A part carries nothing else along when it is sent to a worker.
  expect((await file(named, { from: 2, to: 5 })).buffer.byteLength).toBe(3)
  expect(await said(named, { from: 8, to: 11 })).toContain('has 10 bytes, and none from 8 to 11')
  expect(await said({ ...named, checksum: 'sha256:00' }, { from: 2, to: 5 })).toContain('another checksum')

  const list = async (name: string, files: object): Promise<{ file: string; checksum: string; list: true }> => {
    const words = JSON.stringify({ edition: 7, files })
    await place.write(`files/${name}`, words)
    return { file: name, checksum: `sha256:${hash(words)}`, list: true }
  }
  await place.write('files/map/b.facts', 'other')
  const good = await list('map/list.json', { 'a.facts': hash('0123456789'), 'b.facts': hash('as it was') })
  expect(await said(good, { listed: 'a.facts', from: 1, to: 3 })).toBe('12')
  expect(await said(good, {})).toContain('"edition":7')
  expect(await said(good, { listed: 'b.facts' })).toContain('"map/b.facts" is there with another checksum')
  expect(await said(good, { listed: 'c.facts' })).toContain('says no file "c.facts"')
  expect(await said(good, { listed: '../sea/ground.csv' })).toContain('says no file')
  // It is read as a list also where only the list itself is asked for: what is missing is found then.
  expect(await said(await list('map/2.json', { 'none.facts': hash('') }), {})).toContain('"none.facts", and it is not there')
  expect(await said(await list('map/3.json', { '../sea/ground.csv': hash('deep') }), {})).toContain('leads out')
  expect(await said(await list('map/4.json', { 'a.facts': 'sha256:1' }), {})).toContain('64 small hex digits')
  // What was held to its checksum is held to it again once it is another file.
  await place.write('files/map/a.facts', '0123456789 and more')
  expect(await said(named, { from: 2, to: 5 })).toContain('another checksum')
})
