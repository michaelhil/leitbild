// What engines work out of their large files is done once for all sessions, in one worker, and the answer comes inside the request that
// needs it. The engine, its files and its towns are made up.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Answer, type Data, type Done, type EngineCode, type Named, isRefusal, readOf } from '@leitbild/scenario'
import { type Files, askFiles } from '../../engines/ask-files.ts'
import type { ServerLimits } from '../limits.ts'
import { onFiles } from '../on-files.ts'
import { REAL, type Running, one, start, temporary, two } from './room.ts'

/** Where each town lies along the one road there is. */
const TOWNS = JSON.stringify({ 'north town': 0, 'south town': 30, 'far town': 100 }), OTHER = JSON.stringify({ 'north town': 0, 'south town': 31 })
const checksum = (text: string): string => `sha256:${createHash('sha256').update(text).digest('hex')}`
/** It says how often a map was made and how often it was asked; and with the names below it hangs, throws, ends its worker, or works long. */
const FROM_FILES = `let made = 0, asked = 0
export const fromFiles = async ({ files, file }) => {
  const towns = JSON.parse(new TextDecoder().decode(await file(files[0]))), mine = ++made
  return async ({ from, to }) => {
    asked += 1
    if (to === 'hangs') while (true) {}
    if (to === 'throws') throw new Error('the road is broken')
    if (to === 'ends') { process.exit(3); await new Promise(() => {}) }
    if (to === 'function') return { length: () => 1 }
    if (to === 'long') { for (const until = performance.now() + 600; performance.now() < until;) {} return { length: 1, made: mine, asked } }
    for (const name of [from, to]) if (towns[name] === undefined) return { done: false, why: 'there is no ' + name, instead: 'Perhaps ' + Object.keys(towns).join(', ') + '.' }
    return { length: Math.abs(towns[to] - towns[from]), made: mine, asked }
  }
}`
const ENGINE = `import { askFiles } from ${JSON.stringify(pathToFileURL(join(REAL, 'engines/ask-files.ts')).href)}
import { fromFiles } from './from-files.ts'
export const engine = async started => {
  const saidOf = read => { const { from, to } = read.component(read.engine).parameters; return { from, to } }
  let said = saidOf(started), road = await askFiles(started, fromFiles, said)
  if (road.done === false) return road
  return { compute: async (to, read) => {
    const now = saidOf(read)
    if (now.from !== said.from || now.to !== said.to) {
      const next = await askFiles(read, fromFiles, now)
      if (next.done === false) return next
      road = next, said = now
    }
    return { variables: { [read.engine]: { length: road.length, made: road.made, asked: road.asked } } }
  } }
}`
const town = (is: string) => ({ is, sort: 'text', means: 'a town' }), counted = (means: string) => ({ is: 0, means })
const LIST = JSON.stringify({ files: { 'towns.json': checksum(TOWNS).slice(7) } }), MAP = { file: 'maps/towns.json', checksum: checksum(TOWNS) }
const road = (name: string, code: string, to = 'south town', file: object = MAP) => [
  { form: 'definition/1', name: `try/${name}`, means: 'A road between two towns.', engine: { code, moves: [], files: [file] },
    parameters: { from: town('north town'), to: town(to) }, variables: { length: counted('how long it is'), made: counted('which making of the map'), asked: counted('how often it was asked') } },
  { form: 'definition/1', name: `try/${name} room`, means: 'A desk and a road.', contains: { road: { of: `try/${name}` }, desk: { of: 'try/desk' } } },
]

let running: Running | undefined, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => {
  place = await temporary()
  await place.write('engines/maps/towns.json', TOWNS)
  for (const code of ['road', 'road apart']) { await place.write(`engines/${code}/engine.ts`, ENGINE); await place.write(`engines/${code}/from-files.ts`, FROM_FILES) }
  await place.write('engines/road apart/in-a-worker.md', 'It works long.')
  // Its map is named by a list only, and it reads it in two parts.
  await place.write('engines/maps/list.json', LIST)
  await place.write('engines/road listed/engine.ts', ENGINE)
  await place.write('engines/road listed/from-files.ts', FROM_FILES.replace('await file(files[0])', "Buffer.concat([await file('maps/towns.json', 0, 7), await file('maps/towns.json', 7)])"))
  await place.write('engines/road alone/engine.ts', ENGINE.replace("'./from-files.ts'", "'../road/from-files.ts'"))
  for (const each of [...road('road', 'road'), ...road('road apart', 'road apart'), ...road('alone', 'road alone'), ...road('nowhere', 'road', 'no town'), ...road('listed', 'road listed', 'south town', { file: 'maps/list.json', checksum: checksum(LIST), list: true })]) await place.write(`said/${each.name}.json`, JSON.stringify(each))
})
afterEach(async () => { await running?.close(); running = undefined; await place.clean() })

type Look = Done & { readonly seen: { readonly variables: Named<Data>; readonly engine: { readonly stands?: { readonly why: string } } } }
const begun = async (scenario = 'try/road room') => {
  const { session } = await running!.send(one, { do: 'start', scenario }) as Done
  await running!.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  return {
    to: (name: string): Promise<Answer> => running!.send(one, { do: 'request', session: session!, component: '/road', action: 'set', from: '/desk', with: { parameters: { to: name } } }),
    look: async () => (await running!.send(one, { do: 'look', session: session!, from: '/desk', component: '/road' }) as Look).seen,
  }
}
const begin = async (limits: Partial<ServerLimits> = {}): Promise<void> => { running = await start(place.folder, limits) }

test('the map is made once for all sessions, whose engines have a worker of their own or none', async () => {
  await begin()
  expect(running!.work.runs).toBe(false)
  const [first, second] = [await begun(), await begun()]
  expect((await first.look()).variables).toMatchObject({ length: 30, made: 1, asked: 1 })
  expect((await second.look()).variables).toMatchObject({ length: 30, made: 1, asked: 2 })
  // Another code has a from-files.ts of its own, which counts for itself.
  const apart = await begun('try/road apart room')
  expect((await apart.look()).variables).toMatchObject({ length: 30, made: 1, asked: 1 })
  expect(await apart.to('far town')).toMatchObject({ done: true })
  expect((await apart.look()).variables).toMatchObject({ length: 100, made: 1, asked: 2 })
  expect(await first.to('far town')).toMatchObject({ done: true })
  expect((await first.look()).variables).toMatchObject({ length: 100, made: 1, asked: 3 })
  expect(running!.told).toEqual([])
})

test('a file that only a list names is read there too, and in parts', async () => {
  await begin()
  const { to, look } = await begun('try/listed room')
  expect((await look()).variables).toMatchObject({ length: 30, made: 1, asked: 1 })
  expect(await to('far town')).toMatchObject({ done: true })
  expect((await look()).variables).toMatchObject({ length: 100, made: 1, asked: 2 })
})

test('a town that is not there is refused in the same request, with those there are, and nothing changes', async () => {
  await begin()
  for (const scenario of ['try/road room', 'try/road apart room']) {
    const { to, look } = await begun(scenario)
    expect(await to('no town')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('there is no no town'), instead: expect.stringContaining('far town') })
    expect((await look()).variables.length).toBe(30)
    expect(await to('far town')).toMatchObject({ done: true })
  }
  expect((await (await begun('try/nowhere room')).look()).engine.stands?.why).toContain('there is no no town')
})

test('while it works long, another session is answered', async () => {
  await begin()
  const { to } = await begun(), done: string[] = [], long = to('long').then(answer => { expect(answer).toMatchObject({ done: true }); done.push('the road') })
  await Bun.sleep(50)
  expect(await running!.send(two, { do: 'start', scenario: 'try/room' })).toMatchObject({ done: true })
  done.push('the other')
  await long
  expect(done).toEqual(['the other', 'the road'])
})

test('one that hangs, throws or ends the worker is refused and told why; those that wait lose nothing, and the next has a new worker', async () => {
  await begin({ filesHave: 1 })
  const [first, second] = [await begun(), await begun()]
  expect(await first.to('throws')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('the road is broken') })
  expect(running!.told).toEqual([])
  const hangs = first.to('hangs')
  await Bun.sleep(100)
  const waits = second.to('far town')
  expect(await hangs).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('not done within 1 seconds') })
  expect(await waits).toMatchObject({ done: true })
  // A new worker: it has made its first map, and was asked for the first time.
  expect((await second.look()).variables).toMatchObject({ length: 100, made: 1, asked: 1 })
  expect(await first.to('ends')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('it ended by itself') })
  expect((await first.look()).variables.length).toBe(30)
  expect(await first.to('far town')).toMatchObject({ done: true })
  expect((await first.look()).variables).toMatchObject({ length: 100, made: 1, asked: 1 })
  expect(running!.told).toHaveLength(2)
}, 15_000)

test('an engine whose folder has no from-files.ts stands and says so, and is never worked for here', async () => {
  await begin()
  expect((await (await begun('try/alone room')).look()).engine.stands?.why).toContain('its folder has no from-files.ts')
})

test('it holds so many and no more, lets the one go that was not asked for longest, and ends when nobody asks', async () => {
  await place.write('engines/maps/other.json', OTHER)
  const path = pathToFileURL(join(place.folder, 'engines/road/from-files.ts')).href, told: string[] = []
  const work = onFiles({ folders: [join(place.folder, 'engines')], has: 5, held: 1, letGo: 0.3, tell: words => void told.push(words) })
  const asks = (file: string, text: string): Promise<object> => work.ask({ path, files: [{ file, checksum: checksum(text) }], asked: { from: 'north town', to: 'south town' } })
  const towns = () => asks('maps/towns.json', TOWNS), other = () => asks('maps/other.json', OTHER)
  try {
    expect(await Promise.all([towns(), towns(), other(), towns()])).toEqual([
      { length: 30, made: 1, asked: 1 }, { length: 30, made: 1, asked: 2 }, { length: 31, made: 2, asked: 3 }, { length: 30, made: 3, asked: 4 }])
    // Not with `rejects`: here the test goes on from a message of this worker, and while bun waits in `rejects` no other of it comes.
    expect(await asks('maps/towns.json', OTHER).catch((failure: Error) => failure.message)).toContain('with another checksum')
    expect(work.runs).toBe(true)
    while (work.runs) await Bun.sleep(20)
    expect(await towns()).toEqual({ length: 30, made: 1, asked: 1 })
    expect(told).toEqual([])
  } finally { work.end() }
})

test('with no server it is done in place: the same answers and refusals, made once of an edition, and only plain data', async () => {
  const { fromFiles } = await import(pathToFileURL(join(place.folder, 'engines/road/from-files.ts')).href) as { readonly fromFiles: (files: Files) => (asked: { readonly from: string; readonly to: string }) => { readonly length: number } }
  const read = (text: string) => readOf('/road', {}, { files: { 'maps/towns.json': new TextEncoder().encode(text) } })
  const ask = (to: string, text = TOWNS): Promise<object> => askFiles(read(text), fromFiles, { from: 'north town', to })
  expect(await ask('south town')).toEqual({ length: 30, made: 1, asked: 1 })
  expect(await ask('far town')).toEqual({ length: 100, made: 1, asked: 2 })
  expect(isRefusal(await ask('no town'))).toBe(true)
  expect(await ask('south town', OTHER)).toEqual({ length: 31, made: 2, asked: 4 })
  await expect(ask('function', OTHER)).rejects.toThrow()
  // An engine alone, with nothing of a server around it.
  const { engine } = await import(pathToFileURL(join(place.folder, 'engines/road/engine.ts')).href) as { readonly engine: EngineCode }
  expect(isRefusal(await engine(readOf('/road', { '/road': { parameters: { from: 'north town', to: 'no town' } } }, { files: { 'maps/towns.json': new TextEncoder().encode(TOWNS) } })))).toBe(true)
})
