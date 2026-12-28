// What a page offers to set a session back (76), and when it says that it went back.
import { expect, test } from 'bun:test'
import { apartInWords, forward, hearsEarlier, hearsOver, offered } from '../scenario/back.ts'

test('each button takes the latest time at least so far back, and there is none where the session kept none', () => {
  const every = [60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660]
  expect(offered(every, 690)).toEqual([600, 360, 60])
  expect(offered(every, 660)).toEqual([600, 360, 60])
  expect(offered([60, 120], 150)).toEqual([60])
  expect([offered([60], 90), offered(undefined, 900), offered([], 900)]).toEqual([[], [], []])
})
test('where the time runs fast and two would take the same, there is one', () => {
  expect(offered([600, 1200, 1800], 1900)).toEqual([1800, 1200])
  expect(offered([600], 1900)).toEqual([600])
})
test('a button says how far apart the two times truly are', () => {
  expect([[600, 612], [600, 659], [600, 661], [240, 512], [512, 240], [0, 3600], [0, 5460]].map(([a, b]) => apartInWords(a!, b!)))
    .toEqual(['12 seconds', '59 seconds', '1 minute', '5 minutes', '5 minutes', '1 hour', '1 hour 31 minutes'])
})
test('after it went back the latest of the later ones is there to go forward again', () => {
  expect([forward([60, 120, 180], 60), forward([60, 120], 120), forward(undefined, 0)]).toEqual([180, undefined, undefined])
})
test('that going forward again is over is said once it was offered, until the time is there again or everything starts again', () => {
  const over = hearsOver(), told = (all: readonly (readonly [number | undefined, number])[]) => all.map(([later, time]) => over(later, time))
  expect(told([[undefined, 300], [300, 120], [300, 170], [undefined, 180], [undefined, 299], [undefined, 300], [undefined, 310]])).toEqual([false, false, false, true, true, false, false])
  // Gone forward again, nothing is over; and what began again from 0 knows of no way forward.
  expect(told([[300, 120], [undefined, 300]])).toEqual([false, false])
  expect(told([[300, 120], [undefined, 180], [undefined, 0], [undefined, 5]])).toEqual([false, true, false, false])
})
test('an earlier time than before is heard, also the very beginning; a page that is told nothing for a while hears none', () => {
  const earlier = hearsEarlier()
  expect([10, 10, 12, 5, 6, 0, undefined, 3, 1].map(earlier)).toEqual([undefined, undefined, undefined, 12, undefined, 6, undefined, undefined, 3])
})
