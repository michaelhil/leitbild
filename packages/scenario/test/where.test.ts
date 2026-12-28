// Where a component is, in a look that stays open (92, 102): said of the component looked at alone, and of that one whenever it changes.
import { expect, test } from 'bun:test'
import { type Answer, type Done, type EngineCode, type Named, type Seen, checkAnswer } from '../src/index.ts'
import { ONE, atDesk, code, definition, done, from, scenario } from './town.ts'

const means = 'It is for one test.'
/** It drives the machine 1 m to the north each second, and turns it by 10 degrees. */
const drives: EngineCode = () => ({ compute: to => ({ variables: { '/yard/machine': { at: { pos: [0, to, 0], turn: 10 * to } } } }) })
const parts = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`part-${i}`, { of: 'a/part', at: { pos: [i, 0, 0] } }]))
const yard = [
  definition('a/part', means), definition('a/machine', means, { contains: { ...parts, arm: { of: 'a/part', at: { pos: [2, 0, 1] }, contains: { tip: { of: 'a/part', at: { pos: [3, 0, 0] } } } } } }),
  definition('a/drives', means, { engine: { code: 'drives', moves: ['a/machine'] } }),
  scenario('a/yard', { drives: { of: 'a/drives' }, yard: { of: 'road/town', at: { pos: [100, 0, 0], turn: 90 }, contains: { machine: { of: 'a/machine' } } } }),
]
const watched = async (component: string) => {
  const hand = await atDesk('a/yard', yard, { code: { ...code, drives } }), later: Done[] = []
  const first = done(await hand.session.look(ONE, { from, component, open: true }, (answer: Answer) => void later.push(done(answer))))
  return { ...hand, first: first.seen as Seen, later }
}

test('92: a move of a machine with a hundred parts tells one component, and none inside', async () => {
  const { first, later, session, seen } = await watched('/yard/machine')
  expect(first.where).toEqual({ pos: [100, 0, 0], turn: 90 })
  expect(Object.keys(first.contains!)).toHaveLength(101)
  // What is inside says where it is put, and not where that is.
  expect(first.contains!['part-7']!.at).toEqual({ pos: [7, 0, 0] })
  expect(JSON.stringify(first.contains)).not.toContain('"where"')
  await session.pass(1)
  expect(later.map(answer => answer.seen as unknown)).toEqual([{ name: '/yard/machine', variables: { at: { pos: [0, 1, 0], turn: 10 } }, where: { pos: [99, 0, 0], turn: 100 } }])
  expect(checkAnswer(later[0]!).faults).toBeUndefined()
  expect((await seen('/yard/machine')).where).toEqual({ pos: [99, 0, 0], turn: 100 })
})

test('92: held open from further out, a move tells the machine by its variable, and nothing says "where"', async () => {
  const { first, later, session } = await watched('/')
  expect(JSON.stringify(first)).not.toContain('"where"')
  await session.pass(1)
  expect(later).toHaveLength(1)
  const said = (later[0]!.seen as Seen).contains!
  expect(said.yard as unknown).toEqual({ contains: { machine: { variables: { at: { pos: [0, 1, 0], turn: 10 } } } } })
  expect(JSON.stringify(later)).not.toContain('"where"')
})

test('92: a part held open alone is told where it is now when what it is in was moved, and only then', async () => {
  const { first, later, session, to, seen } = await watched('/yard/machine/arm/tip')
  expect(first.where).toEqual({ pos: [100, 5, 1], turn: 90 })
  await session.pass(1)
  const { where } = await seen('/yard/machine/arm/tip') as Named<unknown>
  expect(later.map(answer => answer.seen as unknown)).toEqual([{ name: '/yard/machine/arm/tip', where }])
  expect(where).not.toEqual(first.where)
  await to('set', '/yard/machine/part-7', { at: { pos: [8, 0, 0] } })
  expect(JSON.stringify(later.slice(1))).not.toContain('"where"')
})
