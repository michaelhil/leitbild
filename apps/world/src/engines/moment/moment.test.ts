import { expect, test } from 'bun:test'
import { type EngineCode, type Given, checkEngine } from '@leitbild/scenario'
import { engine } from './engine.ts'
import { type Said, begin, define, start } from '../test-region.ts'

const part = { of: 'try/part' }
const at = (time: number, more: Said): Said => ({ of: 'tools/moment', parameters: { time, ...more } })
const moments = (contains: Said): Said => ({ moments: { of: 'tools/moments', parameters: { role: 'desk' }, contains } })

test('a moment requests its action at its time, once, from its role', async () => {
  const { session, at: seen, look } = await start({ unit: part, ...moments({ loss: at(5, { component: '../unit', action: 'open' }) }) })
  await session.pass(4)
  expect(await seen('/unit')).toMatchObject({ powered: true })
  await session.pass(16)
  expect(await seen('/unit')).toMatchObject({ powered: false })
  expect(await seen('/moments/loss')).toMatchObject({ 'came at': 5, done: true })
  const lines = (await look('/unit')).written!.filter(line => line.action === 'open')
  expect(lines).toMatchObject([{ time: 5, by: 'engine /moments', from: '/desk' }])
})

// The forms a timed happening has today, counted over the 17 prepared scenarios: 101 happenings with 113 acts, and 12 texts.
test('the four forms of today are moments: tell to one, tell to an engine, alter, and a text that is said', async () => {
  const { session, at: seen, look } = await start({ grid: part, fire: part, clinic: { of: 'tools/log' }, ...moments({
    trip: at(2, { label: 'A generator trips', component: '../grid', action: 'trip', say: 'Look at how the grid answers.', show: ['../grid'] }), // tell, to (10 of 113)
    ignite: at(3, { component: '../fire', action: 'say', with: { words: 'it burns' } }), // tell, by an engine (19)
    'clinic closes': at(4, { component: '../clinic', action: 'set', with: { parameters: { every: 5 } } }), // alter (2)
    ends: at(6, { label: 'The exercise ends', say: 'No more calls come.' }), // a text at a time of its own (9 of 12)
  }) })
  await session.pass(8)
  expect(await seen('/fire')).toMatchObject({ status: 'it burns' })
  expect(await look('/clinic')).toMatchObject({ seen: { parameters: { every: 5 } } })
  for (const [name, time] of [['trip', 2], ['ignite', 3], ['clinic closes', 4], ['ends', 6]] as const) expect((await seen(`/moments/${name}`))['came at']).toBe(time)
  expect((await look('/grid')).written!.map(line => line.action)).toEqual(['trip'])
})

test('add, 82 of 113: a moment takes a component in', async () => {
  const { session, at: seen } = await start(moments({ call: at(3, { component: '/', action: 'take in', with: { name: 'call', of: 'try/part', at: { pos: [1, 2, 0] } } }) }))
  await session.pass(5)
  expect(await seen('/call')).toMatchObject({ status: 'waits' })
  expect(await seen('/moments/call')).toMatchObject({ 'came at': 3, done: true })
})
test('a wrong name is refused where it is written', async () => {
  await expect(start(moments({ wrong: at(3, { component: '../nothing', action: 'open' }) }))).rejects.toThrow('nothing')
})

test('what a moment requests may be refused: the moment says so, and the line says why', async () => {
  const { session, at: seen, look } = await start({ unit: part, ...moments({ close: at(2, { component: '../unit', action: 'close' }) }) })
  await session.pass(4)
  expect(await seen('/moments/close')).toMatchObject({ 'came at': 2, done: false })
  expect((await look('/unit')).written).toMatchObject([{ answer: { done: false } }])
})

test('two at one time come in the order of their names; one between two computings comes at the next', async () => {
  const { session, at: seen } = await start({ unit: part, ...moments({
    b: at(2, { component: '../unit', action: 'say', with: { words: 'second' } }), a: at(2, { component: '../unit', action: 'say', with: { words: 'first' } }), late: at(3.5, { say: 'half' }),
  }) })
  await session.pass(2)
  expect(await seen('/unit')).toMatchObject({ status: 'second' })
  await session.pass(3)
  expect(await seen('/moments/late')).toMatchObject({ 'came at': 4 })
})

test('a moment that could never come is refused where it is set, and one that came is not in the way', async () => {
  const { session, at: seen } = await start({ unit: part, ...moments({ early: at(1, { say: 'early' }), late: at(9, { say: 'late' }) }) })
  await session.pass(5)
  const set = (parameters: Said) => session.request('person one', { from: '/learner', component: '/moments/late', action: 'set', with: { parameters } as never })
  expect(await set({ time: 3 })).toMatchObject({ done: false, because: 'engine' })
  expect(await set({ action: 'open' })).toMatchObject({ done: false, because: 'engine' })
  expect(await set({ time: 7 })).toMatchObject({ done: true })
  await session.pass(5)
  expect(await seen('/moments/late')).toMatchObject({ 'came at': 7 })
})

test('the card tells the text of a moment from its time on, and nothing of one without a text', async () => {
  const { session, at: seen } = await start({ unit: part, ...moments({
    first: at(2, { label: 'A call comes', say: 'Somebody calls.', show: ['../unit'] }), hidden: at(4, { label: 'The power goes', component: '../unit', action: 'open' }),
    a: at(6, { label: 'One', say: 'This.', show: ['../unit'] }), b: at(6, { label: 'Two', say: 'And that.', show: ['../unit', '../desk'] }),
  }) })
  await session.pass(1)
  expect(await seen('/moments/card')).toEqual({ label: '', say: '', show: [] })
  await session.pass(4)
  expect(await seen('/unit')).toMatchObject({ powered: false })
  expect(await seen('/moments/card')).toEqual({ label: 'A call comes', say: 'Somebody calls.', show: ['/unit'], 'told at': 2 })
  await session.pass(3)
  expect(await seen('/moments/card')).toEqual({ label: 'One, Two', say: 'This. And that.', show: ['/unit', '/desk'], 'told at': 6 })
})

test('whoever takes part sees the exercise and the card, and nothing of what is to come', async () => {
  const { session } = await start({
    exercise: { of: 'try/exercise', contains: { region: { of: 'try/region' }, unit: part } }, caller: { of: 'try/caller' },
    ...moments({ loss: at(3, { label: 'The power goes', component: '../exercise/unit', action: 'open' }), call: at(3, { label: 'A call comes', say: 'Somebody calls.', show: ['../exercise/unit'] }), later: at(9, { say: 'It is over.' }) }),
  }, { more: [
    define('try/exercise', 'What agents act in.', { contains: {} }),
    define('try/caller', 'The role of whoever takes part.', { role: { for: ['person'], sees: ['exercise', 'moments/card'], requests: ['exercise'], changes: [] } }),
  ] })
  expect(await session.request('person two', { component: '/caller', action: 'take' })).toMatchObject({ done: true })
  const look = (component: string) => session.look('person two', { from: '/caller', component })
  await session.pass(5)
  expect(await look('/exercise/unit')).toMatchObject({ seen: { variables: { powered: false } } })
  expect(await look('/moments/card')).toMatchObject({ seen: { variables: { say: 'Somebody calls.', show: ['/exercise/unit'] } } })
  for (const hidden of ['/moments', '/moments/loss', '/moments/later']) expect(await look(hidden)).toMatchObject({ done: false })
  for (const seen of ['/exercise', '/exercise/unit', '/moments/card']) expect(JSON.stringify(await look(seen))).not.toMatch(/The power goes|It is over/)
})

/** Moments in a file, which a definition of the scenario's own names. */
const hidden = define('try/moments', 'Moments that nobody may read before they come.', { of: 'tools/moments', engine: { files: [{ file: 'try/moments.json', checksum: 'x' }] } })
const inFile = (contains: unknown): Given['files'] => () => new TextEncoder().encode(typeof contains === 'string' ? contains : JSON.stringify(contains))
const fromFile = (contains: unknown, more: Said = {}, inside: Said = {}, code = {}) =>
  start({ unit: part, ...more, moments: { of: 'try/moments', parameters: { role: 'desk' }, contains: inside } }, { more: [hidden], files: inFile(contains), code })

test('moments in a file come as those in the scenario do, each as a component; before that only how many there are is told', async () => {
  const { session, at: seen, look, act, definitions } = await fromFile({
    'b loss': at(3, { label: 'The power goes', component: '../unit', action: 'open' }), 'a call': at(3, { label: 'A call', say: 'Somebody calls.', show: ['../unit'] }), 'at once': at(0, { component: '../unit', action: 'trip' }),
    last: at(9, { component: '../unit', action: 'say', with: { words: 'the end' } }),
  }, {}, { own: at(3, { say: 'And one that all may read.' }) })
  expect(await seen('/moments')).toEqual({ moments: 4, came: 1 })
  expect(await seen('/unit')).toMatchObject({ frequency: 49.5 })
  await session.pass(1)
  expect(await seen('/moments/at once')).toEqual({ 'came at': 0, done: true })
  const before = JSON.stringify([await look('/moments'), await session.look('ai ada', { from: '/assistant', component: '/', as: 'text' }), await act('/moments', 'keep', { as: 'agent/one/early', means: 'Before they come.' }), await definitions.read('agent/one/early')])
  expect(before).not.toMatch(/a call|b loss|last|Somebody|The power|the end/)
  await session.pass(4)
  expect(await seen('/moments')).toEqual({ moments: 4, came: 3 })
  expect((await look('/moments/b loss')).seen).toMatchObject({ of: 'tools/moment#1', variables: { 'came at': 3, done: true }, parameters: { time: 3, component: '../unit', action: 'open' } })
  expect(await seen('/unit')).toMatchObject({ powered: false })
  expect(await seen('/moments/card')).toEqual({ label: 'A call', say: 'Somebody calls. And one that all may read.', show: ['/unit'], 'told at': 3 })

  // Kept in the middle and started anew it goes on after the last that came.
  expect(await act('/', 'keep', { as: 'agent/one/kept', means: 'In the middle.' })).toMatchObject({ done: true })
  const again = await begin(definitions, 'agent/one/kept', true, {}, inFile({ last: at(9, { say: 'the end' }), x: at(1, { say: '1' }), y: at(2, { say: '2' }), z: at(3, { say: '3' }) }))
  await again.session.pass(3)
  expect(await again.at('/moments')).toEqual({ moments: 4, came: 3 })
  await again.session.pass(3)
  expect(await again.at('/moments')).toEqual({ moments: 4, came: 4 })
  expect(await again.at('/moments/card')).toMatchObject({ say: 'the end', 'told at': 9 })
  const tried = await fromFile({ a: at(2, { component: '../unit', action: 'open' }), b: at(6, { component: '../unit', action: 'close' }) })
  expect(await checkEngine({ definitions: tried.definitions, code: { moment: engine, region: () => ({ compute: () => ({}), carryOut: ({ component, action }) => ({ done: true, variables: { [component]: { powered: action === 'close' } } }) }) }, files: inFile({ a: at(2, { component: '../unit', action: 'open' }), b: at(6, { component: '../unit', action: 'close' }) }), scenario: 'try/scenario', 'kept at': 4, further: 4 })).toEqual([])
})

test('a name in a file that leads nowhere lets the engine stand once time passes, and what an engine takes in as it begins is found', async () => {
  const takes: EngineCode = () => ({ compute: (_to, read) => (read.component('/line/lamp') ? {} : { takesIn: { lamp: part } }), carryOut: () => ({ done: true }) })
  const line = { line: { of: 'try/line' } }, all = (contains: Said) => start({ ...line, moments: { of: 'try/moments', parameters: { role: 'desk' } } },
    { more: [hidden, define('try/line', 'It takes in a lamp.', { engine: { code: 'takes', moves: ['try/part'] } })], files: inFile(contains), code: { takes } })
  const good = await all({ start: at(0, { component: '../line/lamp', action: 'open' }), then: at(2, { say: 'It goes on.' }) })
  expect((await good.look('/moments')).seen?.engine?.stands).toBeUndefined()
  await good.session.pass(3)
  expect(await good.at('/moments')).toEqual({ moments: 2, came: 2 })
  expect(await good.at('/moments/start')).toMatchObject({ done: true })
  const bad = await all({ later: at(50, { component: '../line/lump', action: 'open' }) })
  expect((await bad.look('/moments')).seen?.engine?.stands).toBeUndefined()
  await bad.session.pass(1)
  expect((await bad.look('/moments')).seen?.engine?.stands).toMatchObject({ why: expect.stringContaining('the moment "later" in its file names /line/lump, and no component is there') })
})

test('what is wrong in a file is said as the engine starts, and it stands', async () => {
  for (const [contains, why] of [
    ['{', 'is no JSON'], [[1], 'does not hold moments by their names'], [{ a: at(3, {}) }, 'the moment "a" in its file "try/moments.json" cannot come: nothing happens in it'], [{ a: { of: 'try/part' } }, 'not of tools/moment'],
    [{ a: at(3, { component: '../unit' }) }, 'not both'], [{ a: at(3, { say: 'x', shows: [] }) }, 'no parameter "shows"'], [{ a: { ...at(3, { say: 'x' }), when: 3 } }, '"when" is not known'],
    [{ a: at(3, { say: 'x', show: ['../../../unit'] }) }, 'is no name of a component'], [{ card: at(3, { say: 'x' }) }, 'no name for a moment'],
  ] as const) expect((await (await fromFile(contains)).look('/moments')).seen?.engine?.stands).toMatchObject({ time: 0, why: expect.stringContaining(why) })
})

test('a name that is taken by then holds nothing up, and what an action says for what was not sent does not hide that it was done', async () => {
  const words: EngineCode = () => ({ compute: () => ({}), carryOut: () => ({ done: true }) })
  const { session, at: seen, act } = await start({ bell: { of: 'try/bell' }, moments: { of: 'try/moments', parameters: { role: 'desk' } } }, {
    more: [hidden, define('try/bell', 'A bell.', { engine: { code: 'words', moves: [] }, actions: { ring: { means: 'ring', with: { loud: { is: 3, means: 'how loud' }, by: { sort: 'name', means: 'who rings' } } } } })],
    files: inFile({ rings: at(4, { component: '../bell', action: 'ring', with: { by: 'desk' } }) }), code: { words } })
  await session.pass(1)
  expect(await act('/moments', 'take in', { name: 'rings', of: 'tools/moment', parameters: { time: 90, say: 'Mine.' } })).toMatchObject({ done: true })
  await session.pass(5)
  expect(await seen('/moments/moment 1')).toEqual({ 'came at': 4, done: true })
  expect(await seen('/moments')).toEqual({ moments: 1, came: 1 })
})

test('a role that sees neither the whole session nor what is to come lets the time pass', async () => {
  const crew = { of: 'try/desk', role: { sees: ['moments/card', 'moments/speed'], requests: ['moments/speed'], changes: [] } }
  const { session, look } = await start({ crew, ...moments({ speed: { of: 'tools/moments/speed' }, later: at(5, { say: 'It comes.' }) }) }, { says: { speed: 0 } })
  const ask = (component: string, action: string, sent: Said) => session.request('person two', { from: '/crew', component, action, with: sent as never })
  await session.request('person two', { component: '/crew', action: 'take' })
  expect(await ask('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: false, because: 'role' })
  expect(await session.look('person two', { from: '/crew', component: '/moments/later' })).toMatchObject({ done: false })
  for (const speed of [10, 0]) {
    expect(await ask('/moments/speed', 'set speed', { speed })).toMatchObject({ done: true })
    expect(await look('/')).toMatchObject({ seen: { session: { speed } } })
  }
  expect(await ask('/moments/speed', 'set speed', { speed: -1 })).toMatchObject({ done: false })
})

const speed = { of: 'tools/moments/speed' }
/** A session with the speed beside a moment that is far off, standing, and what is asked of the speed in it. */
const standing = async (date?: string) => {
  const one = await start(moments({ speed, later: at(5_000, { say: 'It comes.' }) }), { says: { speed: 0, ...(date && { date }) } })
  return { ...one, ask: (action: string, sent: Said) => one.act('/moments/speed', action, sent as never), goal: async () => (await one.at('/moments/speed'))['goes on to'] ?? null }
}
test('it goes on to a time as fast as it may, stands within a second of it, and goes on from there by so much more', async () => {
  const { session, look, ask, goal } = await standing('2026-06-04T08:00:00.000Z')
  expect(await ask('go on to', { time: 90.5 })).toMatchObject({ done: true, told: expect.stringContaining('08:01:30'), now: { variables: { 'goes on to': 90.5 } } })
  expect(await look('/')).toMatchObject({ seen: { session: { speed: 60 } } })
  await session.pass(1)
  expect([await look('/'), await goal()]).toMatchObject([{ time: expect.closeTo(60, 6) }, 90.5])
  await session.pass(5)
  expect([await look('/'), await goal()]).toMatchObject([{ time: 91, seen: { session: { speed: 0 } } }, null])
  expect(await ask('go on to', { by: 20, speed: 4 })).toMatchObject({ done: true, now: { variables: { 'goes on to': 111 } } })
  expect(await look('/')).toMatchObject({ seen: { session: { speed: 4 } } })
  await session.pass(10)
  expect([await look('/'), await goal()]).toMatchObject([{ time: 111, seen: { session: { speed: 0 } } }, null])
})

test('it no longer goes on to a time once the speed is set, here or of the session itself; what was set before that changes nothing', async () => {
  const { session, look, act, ask, goal } = await standing()
  await act('/', 'set', { session: { speed: 2 } })
  await ask('go on to', { time: 100 })
  await session.pass(1)
  expect(await goal()).toBe(100)
  expect(await ask('set speed', { speed: 1 })).toMatchObject({ done: true, now: { variables: { 'goes on to': null } } })
  await session.pass(60)
  expect(await look('/')).toMatchObject({ time: expect.closeTo(120, 6), seen: { session: { speed: 1 } } })
  await ask('go on to', { time: 300 })
  await session.pass(1)
  await act('/', 'set', { session: { speed: 1 } })
  await session.pass(1)
  expect(await goal()).toBe(null)
  await session.pass(200)
  expect(await look('/')).toMatchObject({ time: expect.closeTo(381, 6), seen: { session: { speed: 1 } } })
})

test('it goes on to its time after a rest, and in a session started from what was kept', async () => {
  const { session, look, act, ask, goal, definitions } = await standing()
  await ask('go on to', { time: 150 })
  await session.pass(1)
  expect(await act('/', 'keep', { as: 'agent/one/on its way', means: 'On its way.' })).toMatchObject({ done: true })
  await session.rest()
  expect(session.is).toBe('resting')
  expect(await goal()).toBe(150)
  const again = await begin(definitions, 'agent/one/on its way')
  expect((await again.at('/moments/speed'))['goes on to']).toBe(150)
  for (const one of [session, again.session]) await one.pass(10)
  for (const seen of [await look('/'), await again.look('/')]) expect(seen).toMatchObject({ time: 150, seen: { session: { speed: 0 } } })
})

test('a time that is not ahead is refused in a sentence, and so are both a time and how much, and neither', async () => {
  const { session, look, ask, goal } = await standing()
  await ask('go on to', { time: 60 }); await session.pass(5)
  expect(await ask('go on to', { time: 30 })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('it is 00:01:00 now, and 00:00:30 is not ahead') })
  for (const sent of [{ time: 60 }, { by: 0 }, {}, { time: 90, by: 30 }]) expect(await ask('go on to', sent)).toMatchObject({ done: false, because: 'engine' })
  expect([await look('/'), await goal()]).toMatchObject([{ time: 60, seen: { session: { speed: 0 } } }, null])
})

const SLIPS: readonly (readonly [Said, string])[] = [
  [{ component: '../unit', action: 'Open' }, 'offers: open, close'], [{ component: '../unit.powered', action: 'open' }, 'write the component alone'],
  [{ component: '../unit', action: 'set', with: { paramters: {} } }, 'the name "paramters" is not known'], [{ component: '/', action: 'take in', with: { name: 'Hall Fire', of: 'try/part' } }, 'is not a name of one part'],
]
test('a slip in what a moment requests is refused where it is written, with what is right', async () => {
  const { act } = await start({ unit: part, ...moments({ late: at(9, { say: 'late' }) }) })
  for (const [slip, why] of SLIPS) {
    expect(await act('/moments/late', 'set', { parameters: slip } as never)).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining(why) })
    expect(await act('/moments', 'take in', { name: 'more', of: 'tools/moment', parameters: { time: 5, ...slip } } as never)).toMatchObject({ done: false })
  }
  expect(await act('/moments', 'set', { parameters: { role: 'desk.at' } })).toMatchObject({ done: false })
})
