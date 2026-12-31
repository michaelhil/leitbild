// The lines of a session have so many bytes together at most, counted as they are added: the same number when it rests and goes on, is set back, or is kept.
import { expect, test } from 'bun:test'
import type { Answer, Done, Line } from '../src/index.ts'
import { atDesk, begin, done, refused, scenario } from './town.ts'

const bytes = (lines: readonly unknown[]): number => lines.reduce<number>((sum, line) => sum + Buffer.byteLength(JSON.stringify(line)), 0)
const linesOf = async (session: { look: (agent: string, look: object) => Promise<Answer> }): Promise<readonly Line[]> =>
  (done(await session.look('person one', { from: '/instructor', component: '/', since: 0 })) as Done).written ?? []

test('past so many bytes nothing more is requested in it, and it is still looked at and ended', async () => {
  const MOST = 2_000, { session, tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })], { 'lines have': MOST })
  const answers: Answer[] = [], isFull = (answer?: Answer): boolean => answer?.done === false && answer.because === 'limit'
  // Two bytes and more for each of these signs: bytes are counted, and not signs. A request that is refused is a line too.
  for (let i = 0; i < 40 && !isFull(answers.at(-1)); i += 1) answers.push(await tryTo('no such', '/street', { a: 'å€'.repeat(20) }))
  refused(answers.at(-1)!, 'limit', `at most ${MOST} bytes together`)
  const lines = await linesOf(session)
  // The last that went in is the one that passed it.
  expect([bytes(lines) >= MOST, bytes(lines.slice(0, -1)) < MOST]).toEqual([true, true])
  expect(done(await session.request('person one', { component: '/', action: 'end' }))).toMatchObject({ done: true })
})

test('a scenario whose lines have more does not start, and one with fewer counts what it brings', async () => {
  const written = [{ n: 1, time: 0, component: '/street', by: 'person one', from: '/instructor', action: 'set', with: {}, answer: { done: true, told: 'x'.repeat(900) } }]
  const has = [scenario('a/one', { street: { of: 'road/street' } }, { written })], most = bytes(written)
  refused((await begin('a/one', has, { 'lines have': most - 1 })).answer, 'limit', `its lines have ${most} bytes, and those of a session at most ${most - 1}`)
  const { tryTo } = await atDesk('a/one', has, { 'lines have': most + 1 })
  refused(await tryTo('no such', '/street'), 'limit', 'bytes together')
})

test('of a refused request with much in it the line has how it begins and how much it was; sent again under its name it is told the same answer', async () => {
  const { session, tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })], { 'a refusal keeps': 50 })
  const long = { a: 'x'.repeat(200) }, text = JSON.stringify(long), first = await tryTo('no such', '/street', long, { once: 'one' })
  expect(first.done).toBe(false)
  await tryTo('no such', '/street', { a: 'short' })
  expect((await linesOf(session)).slice(-2).map(line => line.with)).toEqual([{ 'begins with': text.slice(0, 50), 'signs in all': text.length }, { a: 'short' }])
  const many = (await linesOf(session)).length
  expect(await tryTo('no such', '/street', long, { once: 'one' })).toEqual(first)
  // Another of another length is another request.
  expect(await tryTo('no such', '/street', { a: 'x'.repeat(201) }, { once: 'one' })).toMatchObject({ done: false, because: 'message' })
  expect((await linesOf(session)).length).toBe(many)
  // What was done is written down whole.
  const name = 'c'.repeat(60)
  done(await tryTo('take in', '/', { name, of: 'road/ambulance', parameters: { speed: 3 } }))
  expect((await linesOf(session)).at(-1)!.with).toMatchObject({ name, parameters: { speed: 3 } })
})

test('at the limit of lines what is there is still kept and a role still left, until the lines are half as much again', async () => {
  for (const given of [{ 'lines have': 20_000 }, { limits: { lines: 100 } }]) {
    const { session, port, tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })], given), keep = (as: string) => tryTo('keep', '/', { as, means: 'As far as it went.' })
    let last = await tryTo('no such', '/street')
    while (last.done || last.because !== 'limit') last = await tryTo('no such', '/street')
    expect(last).toMatchObject({ instead: expect.stringContaining('Keep "/" with fewer of its lines') })
    done(await keep('agent/one/left'))
    expect(await port.read('agent/one/left#1')).toMatchObject({ kept: true })
    done(await tryTo('leave', '/instructor'))
    // Whoever was let go of comes back to keep it.
    done(await session.request('person one', { component: '/instructor', action: 'take' }))
    done(await keep('agent/one/right'))
    done(await session.request('person one', { component: '/', action: 'end' }))
  }
})
test('whoever keeps again and again is refused too', async () => {
  const { session, tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })], { 'lines have': 3_000 })
  let last: Answer = { done: true }, many = 0
  for (; last.done && many < 100; many += 1) last = await tryTo('keep', '/', { as: `agent/one/k${many}`, means: 'As far as it went.' })
  refused(last, 'limit', 'at most 3000 bytes together')
  expect(bytes(await linesOf(session))).toBeGreaterThanOrEqual(4_500)
  done(await session.request('person one', { component: '/', action: 'end' }))
})

test('at the limit nothing that is refused or only tried is written down: whoever has no role leaves the room for keeping as it is', async () => {
  const { session, tryTo } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } })], { 'lines have': 4_000 }), long = `/${Array(400).fill('xxxxxx').join('/')}`
  let last = await tryTo('no such', '/street')
  while (last.done || last.because !== 'limit') last = await tryTo('no such', '/street')
  const has = bytes(await linesOf(session))
  for (let i = 0; i < 50; i += 1) for (const [agent, action] of [['person two', 'keep'], ['person two', 'leave'], ['person two', 'end'], ['person one', 'end']] as const) {
    const sent = { component: '/', action, ...(action === 'keep' ? { from: long, with: { as: 'agent/two/a', means: 'x' } } : {}), ...(agent === 'person one' ? { tried: true as const } : {}) }
    await session.request(agent, sent)
  }
  expect(bytes(await linesOf(session))).toBe(has)
  done(await tryTo('keep', '/', { as: 'agent/one/left', means: 'As far as it went.' }))
})
