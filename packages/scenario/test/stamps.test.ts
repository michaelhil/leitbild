// Each line says when it was written in real time, and the session under which release: told and kept, and read by nothing that is carried out (33, 62).
import { expect, test } from 'bun:test'
import { type Definition, type EngineCode, type Given, type Line, type SessionForm, checkDefinition } from '../src/index.ts'
import { atDesk, begin, code, from, handOf, scenario } from './town.ts'

const means = 'For a test.'
/** A server under this release whose real time goes on by a second with each line. */
const under = (release: string | undefined, second = 0): NonNullable<Given['stamps']> => {
  let passed = second
  return { now: () => new Date(Date.UTC(2026, 11, 31, 9, 0, passed++)).toISOString().replace('.000', ''), ...(release === undefined ? {} : { release }) }
}
const said = [scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance', variables: { along: 100 } }, log: { of: 'tools/log', parameters: { of: ['amb.starts'], back: 1000 } } })]
const noStamp = ({ 'written at': _at, ...line }: Line): Line => line
type Hand = Awaited<ReturnType<typeof atDesk>>
/** The same is done in each: a request, one that the engine refuses later, and what the log writes. */
const plays = async (given: Partial<Given>): Promise<Hand> => {
  const one = await atDesk('a/one', said, given)
  await one.to('start later', '/amb')
  await one.session.pass(5)
  await one.to('set', '/amb', { parameters: { speed: 5 } })
  return one
}
const linesOf = async ({ look }: Pick<Hand, 'look'>): Promise<readonly Line[]> => [...(await look('/', { since: 0 })).written!, ...(await look('/log', { since: 0 })).written!]
const releasesOf = async ({ seen }: Pick<Hand, 'seen'>): Promise<SessionForm['releases']> => (await seen('/')).session!.releases

test('a request, a later refusal and what a log writes each say their real time, and the session its release', async () => {
  const one = await plays({ stamps: under('r-1') }), lines = await linesOf(one)
  expect(lines.some(line => line.refuses !== undefined) && lines.some(line => line.variables !== undefined) && lines.some(line => line.action === 'set')).toBe(true)
  for (const line of lines) expect(line['written at']).toMatch(/^2026-12-31T09:00:\d\dZ$/)
  expect(await releasesOf(one)).toEqual([{ 'first line': 1, release: 'r-1' }])
})
test('no engine is told of it, and two sessions in which the same is done are the same but for it', async () => {
  const given: string[] = [], hears = (made: EngineCode): EngineCode => started => {
    const engine = made(started), told = (read: object): void => void given.push(JSON.stringify([started, read, 'written' in read ? [...read.written as Line[]] : [], 'requested' in read ? read.requested : []]))
    return 'then' in engine || 'done' in engine ? engine : { ...engine, compute: (to, read) => { told(read); return engine.compute(to, read) },
      ...(engine.carryOut && { carryOut: (request, read) => { given.push(JSON.stringify(request)); told(read); return engine.carryOut!(request, read) } }) }
  }
  const heard = Object.fromEntries(Object.entries(code).map(([name, made]) => [name, hears(made)]))
  const all = await Promise.all([under('r-1'), under('r-2', 30), undefined].map(async stamps => {
    const one = await plays({ code: heard, ...(stamps === undefined ? {} : { stamps }) })
    await one.to('keep', '/', { as: 'agent/one/a', means })
    const kept = (await one.port.read('agent/one/a'))!, variables = await Promise.all(['/', '/amb', '/street', '/log'].map(one.variables))
    return { variables, lines: (await linesOf(one)).map(noStamp), kept }
  }))
  expect(all[0]!.lines.length).toBeGreaterThan(4)
  expect(all[1]).toEqual(all[0]!)
  expect(all[2]).toEqual(all[0]!)
  expect(given.length).toBeGreaterThan(20)
  expect(given.filter(words => words.includes('written at') || words.includes('2026-12-31') || words.includes('r-1') || words.includes('r-2'))).toEqual([])
})
test('78: a session that goes on under another release says so from that line on, and under the same one says nothing new', async () => {
  const one = await plays({ stamps: under('r-1') }), { port, session } = one, before = await linesOf(one), last = Math.max(...before.map(line => line.n))
  await session.rest()
  const same = handOf((await begin('session/try-1', [], { definitions: port, stamps: under('r-1', 40) })).session)
  expect(await releasesOf(same)).toEqual([{ 'first line': 1, release: 'r-1' }])
  const again = await begin('session/try-1', [], { definitions: port, stamps: under('r-2', 50) }), next = handOf(again.session), first = last + 1
  expect(await releasesOf(next)).toEqual([{ 'first line': 1, release: 'r-1' }, { 'first line': first, release: 'r-2' }])
  expect(await linesOf(next)).toEqual([...before])
  expect((await next.to('set', '/amb', { parameters: { speed: 9 } })).n).toBeGreaterThanOrEqual(first)
  // Where a server does not know its release, the one before it is not said of what it writes.
  await again.session.rest()
  const none = await releasesOf(handOf((await begin('session/try-1', [], { definitions: port, stamps: under(undefined) })).session))
  expect(none!.length).toBe(3)
  expect(Object.keys(none!.at(-1)!)).toEqual(['first line'])
})
test('72, 76: both go along with the lines of a keep and with no other, and a session that is set back keeps its own', async () => {
  const one = await plays({ stamps: under('r-1') }), { to, port, session } = one
  await to('keep', '/', { as: 'agent/one/bare', means })
  await to('keep', '/', { as: 'agent/one/all', means, written: 'all' })
  const [bare, all] = [await port.read('agent/one/bare'), await port.read('agent/one/all')] as Definition[]
  expect([bare!.session?.releases, bare!.written]).toEqual([undefined, undefined])
  expect(all!.session!.releases).toEqual([{ 'first line': 1, release: 'r-1' }])
  expect(all!.written!.every(line => line['written at'] !== undefined)).toBe(true)
  expect(checkDefinition(all).faults).toBeUndefined()
  const other = await atDesk('agent/one/all', [], { definitions: port, name: 'try-2', stamps: under('r-2') }), first = (await other.seen('/')).session!['first line']!
  expect(await releasesOf(other)).toEqual([{ 'first line': 1, release: 'r-1' }, { 'first line': first, release: 'r-2' }])
  await to('set', '/', { of: 'agent/one/bare' })
  expect(await releasesOf(one)).toEqual([{ 'first line': 1, release: 'r-1' }])
  expect((await session.look('person one', { from, component: '/' })).done).toBe(true)
})
