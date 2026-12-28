// While another plan is worked out: whoever requests one is told so, nothing changes, and it is worked out when its turn has come.
import { expect, test } from 'bun:test'
import { solverForEngine } from '@leitbild/schedule'
import { type Answer, type EngineCode, type Read, isRefusal } from '@leitbild/scenario'
import { OWN_PROGRAMS, type OwnPrograms } from '../../own-programs.ts'
import { planningOver } from '../engine.ts'
import { isWaiting, untilItsTurn, waitsFor } from '../turn.ts'
import { begin } from './tried.ts'

test('what is told says who comes before', () => {
  expect([1, 2, 3].map(place => waitsFor(place).why)).toEqual(['Another plan is being worked out; yours is next', 'Another plan is being worked out; one other comes before yours', 'Another plan is being worked out; 2 others come before yours'])
})

const done: Answer = { done: true, told: 'Done.' } as Answer, waits = { ...waitsFor(1), because: 'engine' } as Answer, refused = { done: false, because: 'engine', why: 'there is no task in it' } as Answer
test('the panel requests again until it is its turn, or until nobody wants it any more', async () => {
  const tried = async (answers: readonly Answer[], wanted = Infinity) => {
    let requested = 0, paused = 0
    const answer = await untilItsTurn(async () => answers[requested++]!, () => paused < wanted, async () => { paused += 1 })
    return { answer, requested, paused }
  }
  expect(await tried([waits, waits, done])).toEqual({ answer: done, requested: 3, paused: 2 })
  // Any other refusal is an answer.
  expect(await tried([refused, done])).toEqual({ answer: refused, requested: 1, paused: 0 })
  expect(await tried([waits, waits, done], 1)).toEqual({ answer: waits, requested: 1, paused: 1 })
  expect(isWaiting({ ...waits, why: `The engine Schedule refuses: ${waitsFor(2).why}` } as Answer)).toBe(true)
})

test('a schedule is worked out in its turn alone, and so is all that starts a program of the solver', async () => {
  const told = { place: 1, turns: 0, over: 0, began: [] as number[] }
  const own: OwnPrograms = { turn: () => { if (told.place === 0) told.turns += 1; return told.place }, began: id => told.began.push(id), over: () => { told.over += 1 } }
  const on = (read: Read): Read => Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(read), [OWN_PROGRAMS]: { value: own, enumerable: true } }) as Read
  const real = planningOver(solverForEngine), code: EngineCode = async read => {
    const engine = await real(read)
    return isRefusal(engine) ? engine : { ...engine, carryOut: (request, now) => engine.carryOut!(request, on(now)) }
  }
  const { act, seen, options } = await begin(undefined, code)
  expect(await act('/schedule', 'work out')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('Another plan is being worked out; yours is next'), instead: expect.stringContaining('its place is kept') })
  expect(await options()).toEqual([]); expect(await seen('/schedule')).not.toHaveProperty('worked out at', expect.any(String)); expect(told).toEqual({ place: 1, turns: 0, over: 0, began: [] })
  // To try whether it can be worked out takes no place.
  told.place = 5
  expect(await act('/schedule', 'work out', undefined, { tried: true })).toMatchObject({ done: true })
  told.place = 0
  expect(await act('/schedule', 'work out')).toMatchObject({ done: true })
  expect(told).toMatchObject({ turns: 1, over: 1 }); expect(told.began.length).toBeGreaterThan(0); expect(told.began.every(id => id > 0)).toBe(true)
  // Why a task starts then is read from what was worked out.
  told.place = 1
  expect(await act('/schedule/option 1', 'explain', { ask: 'why it starts then', task: 'tasks/restore' })).toMatchObject({ done: true })
  const change = { task: 'tasks/hx-work', lasts: 4 }
  for (const [action, sent] of [['try', change], ['explain', { ask: 'what sets the finish' }]] as const) {
    told.place = 1
    expect(await act('/schedule/option 1', action, sent)).toMatchObject({ done: false, why: expect.stringContaining('yours is next') })
    told.place = 0
    expect(await act('/schedule/option 1', action, sent)).toMatchObject({ done: true })
  }
  expect(told).toMatchObject({ turns: 3, over: 3 })
}, 30_000)
