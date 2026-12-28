// What a page offers to set a session back (76), and when it says that it went back.
import { expect, test } from 'bun:test'
import { forward, hearsEarlier, offered } from '../scenario/back.ts'

test('each button takes the latest time at least so far back, and there is none where the session kept none', () => {
  const every = [60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660]
  expect(offered(every, 690)).toEqual([{ minutes: 1, to: 600 }, { minutes: 5, to: 360 }, { minutes: 10, to: 60 }])
  expect(offered(every, 660)).toEqual([{ minutes: 1, to: 600 }, { minutes: 5, to: 360 }, { minutes: 10, to: 60 }])
  expect(offered([60, 120], 150)).toEqual([{ minutes: 1, to: 60 }])
  expect([offered([60], 90), offered(undefined, 900), offered([], 900)]).toEqual([[], [], []])
})
test('where the time runs fast and two would take the same, there is one', () => {
  expect(offered([600, 1200, 1800], 1900)).toEqual([{ minutes: 1, to: 1800 }, { minutes: 10, to: 1200 }])
  expect(offered([600], 1900)).toEqual([{ minutes: 10, to: 600 }])
})
test('after it went back the latest of the later ones is there to go forward again', () => {
  expect([forward([60, 120, 180], 60), forward([60, 120], 120), forward(undefined, 0)]).toEqual([180, undefined, undefined])
})
test('an earlier time than before is heard, also the very beginning; a page that is told nothing for a while hears none', () => {
  const earlier = hearsEarlier()
  expect([10, 10, 12, 5, 6, 0, undefined, 3, 1].map(earlier)).toEqual([false, false, false, true, false, true, false, false, true])
})
