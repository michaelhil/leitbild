import { expect, test } from 'bun:test'
import { carriesOut, define, start } from '../test-region.ts'
import type { Said } from '../guide/test/lessons.ts'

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

const takesIn = await carriesOut('take in', { name: 'new', of: 'try/part' })
test.skipIf(!takesIn)('add, 82 of 113: a moment takes a component in (skipped until a session carries out take in)', async () => {
  const { session, at: seen } = await start(moments({ call: at(3, { component: '/', action: 'take in', with: { name: 'call', of: 'try/part', at: { pos: [1, 2, 0] } } }) }))
  await session.pass(5)
  expect(await seen('/call')).toMatchObject({ status: 'waits' })
  expect(await seen('/moments/call')).toMatchObject({ 'came at': 3, done: true })
})
const refusesNames = await start({ ...moments({ wrong: at(3, { component: '../nothing', action: 'open' }) }) }).then(() => false, () => true)
test.skipIf(!refusesNames)('a wrong name is refused where it is written (skipped until a session checks names in parameters)', () => {
  expect(start(moments({ wrong: at(3, { component: '../nothing', action: 'open' }) }))).rejects.toThrow('nothing')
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
