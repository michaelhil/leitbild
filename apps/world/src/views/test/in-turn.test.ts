// A page that is told more than it can draw: it draws the newest, and has time left for a hand.
import { expect, test } from 'bun:test'
import { inTurn } from '../scenario/evenly.ts'

test('what is told in a rest is drawn once, at its end, and the last is always drawn', async () => {
  let said = 0
  const drawn: number[] = [], page = inTurn(async () => { drawn.push(said) }, 20)
  for (said = 1; said <= 50; said += 1) page.told()
  said = 50
  expect(drawn).toEqual([1])
  await Bun.sleep(60)
  expect(drawn).toEqual([1, 50])
  // After a rest in which nothing was told, the next is drawn at once.
  await Bun.sleep(40)
  said = 51, page.told()
  expect(drawn).toEqual([1, 50, 51])
  page.told(), page.end()
  await Bun.sleep(60)
  expect(drawn).toEqual([1, 50, 51])
})

test('a page that draws slowly rests twice as long as it draws', async () => {
  const from: number[] = [], to: number[] = []
  const page = inTurn(async () => { from.push(performance.now()); await Bun.sleep(30); to.push(performance.now()) }, 1), tells = setInterval(page.told, 1)
  await Bun.sleep(400)
  clearInterval(tells), page.end()
  expect(from.length).toBeGreaterThan(1)
  for (const [i, begins] of from.slice(1).entries()) expect(begins - to[i]!).toBeGreaterThan(50)
})
