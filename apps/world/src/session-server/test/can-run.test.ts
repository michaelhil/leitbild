// A server offers the scenarios it can run, and starts no other: one that uses an engine whose program is not there is left out of the
// lists, and refused with the words that name the program.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Answer, Definition, FileForm } from '@leitbild/scenario'
import { insideOf, programsOf } from '../can-run.ts'
import { REAL, type Running, ada, one, start, temporary } from './room.ts'

const FILE = 'try/pump-1/edition.json', hash = (text: string): string => new Bun.CryptoHasher('sha256').update(text).digest('hex')
const LIST = JSON.stringify({ files: { run: hash('it is run') } }), program: FileForm = { file: FILE, checksum: `sha256:${hash(LIST)}`, list: true }
const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'It has to do with water.', ...more })
const desk = { desk: { of: 'try/desk' } }, session = { 'when left': { it: 'rests', after: 2 } }, pump = { of: 'try/pump' }
const all = [
  definition('try/pump', { of: 'try/count', engine: { program } }),
  definition('try/hall', { contains: { pump } }), definition('try/bare hall', { contains: { lamp: { of: 'try/lamp' } } }),
  definition('flood', { session, contains: { hall: { of: 'try/hall' }, ...desk } }), definition('flood/words', {}),
  // It is of that one, and says no session of its own.
  definition('flood again', { of: 'flood' }),
  definition('brought', { session, contains: { hall: { of: 'try/bare hall', contains: { inner: { of: 'try/bare hall', contains: { pump } } } }, ...desk } }),
  // Without the pump, however far in it stands.
  definition('dry', { of: 'flood', contains: { hall: { contains: { pump: null } } } }),
  definition('dark', { session, contains: { lamp: { of: 'try/lamp' }, ...desk } }),
]
test('one that is of itself, or has itself in it, holds up nothing', async () => {
  const said = new Map([definition('a', { of: 'b' }), definition('b', { of: 'a' }), definition('c', { contains: { pump, inner: { of: 'c' }, other: { of: 'd' } } }), definition('d', { contains: { inner: { of: 'c', contains: { inner: { contains: { lamp: { of: 'try/lamp' } } } } } } }),
    ...all].map(each => [each.name, each]))
  const needs = programsOf(insideOf({ read: async name => said.get(name), find: name => (said.has(name) ? name : undefined) }))
  expect([await needs('a'), await needs('c'), await needs('d'), await needs('none')]).toEqual([[], [program], [program], []])
})

test('what somebody kept is read once for one answer, however many uses are of it, and by its number not again for the next', async () => {
  const chain = Array.from({ length: 50 }, (_, i) => definition(`agent/one/c${i}#1`, i === 0 ? { engine: { code: 'pump', program } } : { of: `agent/one/c${i - 1}#1` }))
  const uses = (more: object): object => Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`u${i}`, { of: 'agent/one/c49#1', ...more }]))
  const said = new Map([...chain, definition('agent/one/many#1', { contains: uses({}) }), definition('agent/one/other#1', { contains: uses({ contains: {} }) }), definition('session/a#1', { of: 'agent/one/many#1' }),
    definition('agent/one/steps#1', { contains: Object.fromEntries(chain.map(({ name }, i) => [`u${i}`, { of: name, contains: {} }])) }), definition('agent/one/holds#1', { contains: { inner: { of: 'agent/one/gone#1' } } })].map(one => [one.name, one]))
  let reads = 0
  const inside = insideOf({ read: async name => { reads += 1; return said.get(name) }, find: name => (said.has(name) ? name : undefined) })
  const asks = async (name: string): Promise<readonly [components: number, engines: number, reads: number]> => { reads = 0; const { components, engines } = await inside(name); return [components, engines.length, reads] }
  expect(await asks('agent/one/many#1')).toEqual([401, 1, 51])
  expect(await asks('agent/one/many#1')).toEqual([401, 1, 0])
  expect(await asks('agent/one/other#1')).toEqual([401, 1, 51])
  // One use of every one of the chain reads each of them once too.
  expect(await asks('agent/one/steps#1')).toEqual([51, 1, 51])
  // How a session rested is another each time: it is not remembered.
  expect([await asks('session/a#1'), await asks('session/a#1')].map(([components, , reads]) => [components, reads > 0])).toEqual([[401, true], [401, true]])
  // What is not there yet is looked for again.
  expect(await asks('agent/one/late#1')).toEqual([1, 0, 1])
  said.set('agent/one/late#1', definition('agent/one/late#1', { of: 'agent/one/c0#1' }))
  expect(await asks('agent/one/late#1')).toEqual([1, 1, 2])
  // So is what lies further in.
  expect(await asks('agent/one/holds#1')).toEqual([2, 0, 2])
  said.set('agent/one/gone#1', definition('agent/one/gone#1', { of: 'agent/one/c0#1' }))
  expect(await asks('agent/one/holds#1')).toEqual([2, 1, 3])
})

let place: Awaited<ReturnType<typeof temporary>>, running: Running | undefined
beforeEach(async () => { place = await temporary(); for (const each of all) await place.write(`said/${each.name}.json`, JSON.stringify(each)) })
afterEach(async () => { await running?.close(); running = undefined; await place.clean() })
const begin = async (): Promise<Running> => running = await start(place.folder, {}, undefined, false, undefined, join(place.folder, 'programs'))
const names = (answer: Answer): string[] => ((answer as unknown as { seen: { name: string }[] }).seen).map(each => each.name.split('#')[0]!)
const written = (): string[] => [...new Bun.Glob('**/*').scanSync({ cwd: join(place.folder, 'data') }), ...new Bun.Glob('lines/**/*').scanSync({ cwd: place.folder })].sort()

test('a scenario with an engine whose program is not there is not offered, to no agent, and its start is refused; once the program is there it is offered and starts', async () => {
  const { send } = await begin(), before = written(), WITH = ['brought', 'flood', 'flood again', 'flood/words']
  for (const who of [one, ada]) {
    expect(names(await send(who, { do: 'look at definitions' }))).toEqual(['dark', 'dry', 'try'])
    expect(names(await send(who, { do: 'look at definitions', word: 'water' }))).toEqual(['dark', 'dry', 'try/bare hall', 'try/hall', 'try/pump'])
    for (const scenario of ['flood', 'flood#1', 'flood again', 'brought', 'try/hall']) expect(await send(who, { do: 'start', scenario }))
      .toEqual({ done: false, because: 'server', why: `This server has no program "${FILE}".`, instead: 'Start another: a look at the definitions lists the scenarios this server can run.' } as never)
  }
  expect([written(), await send(one, { do: 'look' })]).toEqual([before, { done: true, seen: [], 'keeps under': 'agent/one' }])
  // Named, it is told as it is written.
  expect(await send(one, { do: 'look at definitions', name: 'flood' })).toMatchObject({ done: true, seen: { name: 'flood#1' } })
  for (const scenario of ['dry', 'dark']) expect((await send(one, { do: 'start', scenario })).done).toBe(true)

  // A list with a file that is not there is no program; with it the same server has one.
  await place.write(`programs/${FILE}`, LIST)
  expect(await send(one, { do: 'start', scenario: 'flood' })).toMatchObject({ done: false, why: 'This server has no program "try/pump-1/run".' })
  expect(names(await send(one, { do: 'look at definitions' }))).not.toContain('flood')
  await place.write('programs/try/pump-1/run', 'it is another')
  expect(await send(one, { do: 'start', scenario: 'flood' })).toMatchObject({ done: false, why: expect.stringContaining('The program "try/pump-1/run" on this server is not the one the definition names') })
  await place.write('programs/try/pump-1/run', 'it is run')
  expect(names(await send(one, { do: 'look at definitions', word: 'water' }))).toEqual(expect.arrayContaining(WITH))
  for (const scenario of ['flood', 'flood again', 'brought']) expect((await send(one, { do: 'start', scenario })).done).toBe(true)
})

test('what an agent kept of such a session it still finds among its own and takes away, on a server without the program; a session that rested goes on', async () => {
  await place.write(`programs/${FILE}`, LIST)
  await place.write('programs/try/pump-1/run', 'it is run')
  const first = await begin(), begun = await first.send(one, { do: 'start', scenario: 'flood' }) as unknown as { session: string }, from = { do: 'request', session: begun.session }
  await first.send(one, { ...from, component: '/desk', action: 'take' })
  expect((await first.send(one, { ...from, from: '/desk', component: '/', action: 'keep', with: { as: 'agent/one/wet', means: 'It is wet.' } })).done).toBe(true)
  await first.close()
  await rm(join(place.folder, 'programs'), { recursive: true })
  const { send } = await begin()
  expect(names(await send(one, { do: 'look at definitions' }))).toEqual(['dark', 'dry', 'try'])
  expect(names(await send(one, { do: 'look' }))).toContain('agent/one/wet')
  expect(await send(one, { do: 'start', scenario: 'agent/one/wet' })).toMatchObject({ done: false, because: 'server', why: `This server has no program "${FILE}".` })
  expect((await send(one, { do: 'request', action: 'take out', name: 'agent/one/wet' })).done).toBe(true)
  expect(await send(one, { do: 'look', session: begun.session, from: '/desk', component: '/desk' })).toMatchObject({ done: true })
})

test('every scenario of today is offered by a server with no program at all, and none needs one', async () => {
  running = await start(place.folder, {}, REAL)
  const scenarios = [...new Bun.Glob('*.json').scanSync(join(REAL, 'scenarios'))].map(file => file.replace('.json', '')).sort()
  const { seen } = await running.send(one, { do: 'look at definitions' }) as unknown as { seen: { name: string; session?: object }[] }
  expect(seen.filter(each => each.session !== undefined).map(each => each.name).sort()).toEqual(scenarios)
  expect(scenarios).toHaveLength(23)
  const needs = programsOf(insideOf(running.definitions))
  for (const name of scenarios) expect([name, await needs(name)]).toEqual([name, []])
}, 30_000)
