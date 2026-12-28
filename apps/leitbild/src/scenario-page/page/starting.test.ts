// A start from the page of a scenario: said while it is under way, and never sent twice.
import { expect, test } from 'bun:test'
import type { Answer } from '@leitbild/scenario'
import { STARTING, oneStartAtOnce } from '@leitbild/view'
import { createMessages, saidBy } from './messages.ts'

/** The messages of the page, over a server that answers a start only when it is told what. */
const held = () => {
  const waits: ((answer: Answer) => void)[] = [], told: boolean[] = []
  const messages = createMessages(() => new Promise<string>(done => { waits.push(answer => done(JSON.stringify(answer))) }))
  const starts = oneStartAtOnce(underWay => { told.push(underWay) })
  return { waits, told, starts, start: () => starts.start(() => messages.send({ do: 'start', scenario: 'region' })) }
}
const REFUSED: Answer = { done: false, why: 'All places on this server are taken.', instead: 'Try again later.', because: 'limit' }

test('a second press while a start is under way sends nothing', async () => {
  const { waits, told, start } = held(), first = start()
  expect(told).toEqual([true])
  expect(await start()).toBeUndefined()
  expect(waits).toHaveLength(1)
  waits[0]!({ done: true, session: 'try-1' })
  expect(await first).toMatchObject({ done: true, session: 'try-1' })
  // The page is on its way to the session: its buttons do not come back before it is gone.
  expect([told, await start(), waits.length]).toEqual([[true], undefined, 1])
})

test('a refusal is said in its own words, and then a start can be tried again', async () => {
  const { waits, told, start } = held(), first = start()
  waits[0]!(REFUSED)
  expect(saidBy((await first)!)).toBe('All places on this server are taken. Try again later.')
  expect(told).toEqual([true, false])
  void start()
  expect([told, waits.length]).toEqual([[true, false, true], 2])
})

test('a page that a way back shows as it was left can start again; one that is only loaded changes nothing', async () => {
  const { waits, told, starts, start } = held(), first = start()
  waits[0]!({ done: true, session: 'try-1' })
  await first
  starts.shownAgain({ persisted: false })
  expect(told).toEqual([true])
  starts.shownAgain({ persisted: true })
  expect(told).toEqual([true, false])
  void start()
  expect(waits).toHaveLength(2)
})

test('the page says how long it can take', () => expect(STARTING).toBe('Starting. This can take some seconds.'))
