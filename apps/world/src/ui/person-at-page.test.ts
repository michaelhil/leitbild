import { expect, test } from 'bun:test'
import { oneAtATime } from './person-at-page.ts'

test('one at a time: the newest wish is asked once after the one on its way, and its caller waits for that one', async () => {
  let wish = 0
  const asked: number[] = [], open: Array<() => void> = [], done: number[] = []
  const go = oneAtATime(async () => { asked.push(wish); await new Promise<void>(resolve => { open.push(resolve) }) })
  const say = (n: number): void => { wish = n; void go().then(() => { done.push(n) }) }
  say(1); say(2); say(3)
  expect(asked).toEqual([1])
  open.shift()!(); await Bun.sleep(1)
  expect([asked, done]).toEqual([[1, 3], [1]])
  open.shift()!(); await Bun.sleep(1)
  expect([asked, done]).toEqual([[1, 3], [1, 2, 3]])
  say(4)
  expect(asked).toEqual([1, 3, 4])
  open.shift()!()
})
