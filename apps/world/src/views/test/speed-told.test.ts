// The page hears that another set the speed, from how the time it is told passes; and it does not ask again and again where it was right.
import { expect, test } from 'bun:test'
import type { Line } from '@leitbild/scenario'
import { hearsSpeed, heardSpeed } from '../scenario/speed-told.ts'

type Way = { readonly speed: number | undefined; readonly passes: number; readonly seconds: number }
/** Lets a page listen while the time passes, told ten times a second or once where it stands, and gives after how many seconds it looks. */
const listening = () => {
  const hears = hearsSpeed()
  let time = 0, real = 1_000
  return ({ speed, passes, seconds }: Way, lines: readonly Line[] = []): readonly number[] => {
    const looks: number[] = [], every = passes === 0 ? 1 : 0.1
    for (let i = 1; i <= Math.round(seconds / every); i += 1) { time += passes * every, real += every; if (hears({ time, real, speed, lines, isSilent: false })) looks.push(Math.round(i * every * 10) / 10) }
    return looks
  }
}

test('while the time passes as fast as the page believes, it never looks', () => {
  for (const speed of [0, 1, 2, 10, 60]) expect({ speed, looks: listening()({ speed, passes: speed, seconds: 300 }) }).toEqual({ speed, looks: [] })
  // An engine a little behind is not another speed.
  expect(listening()({ speed: 60, passes: 57, seconds: 300 })).toEqual([])
})

test('another speed is heard within a few seconds, faster, slower and at a stand', () => {
  for (const [speed, passes, within] of [[1, 60, 1], [1, 10, 1], [1, 2, 5], [2, 1, 7], [60, 1, 3], [1, 0, 4], [60, 0, 3], [0, 1, 1]] as const) {
    const page = listening(); page({ speed, passes: speed, seconds: 25 })
    const [first] = page({ speed, passes, seconds: 30 })
    expect({ speed, passes, heard: first !== undefined && first <= within }).toEqual({ speed, passes, heard: true })
  }
})

test('where a look finds the same speed again it asks ever more rarely, and after a new speed at once again', () => {
  const page = listening(); page({ speed: 60, passes: 60, seconds: 10 })
  const looks = page({ speed: 60, passes: 20, seconds: 600 })
  expect(looks.length).toBeGreaterThan(2); expect(looks.length).toBeLessThan(20)
  page({ speed: 1, passes: 1, seconds: 10 })
  expect(page({ speed: 1, passes: 10, seconds: 2 }).length).toBe(1)
})

test('a line that says the speed was set does it at once, one that was there before does not, and silence says nothing', () => {
  const line = (n: number, more: Partial<Line>): Line => ({ n, time: 0, component: '/', action: 'set', with: { session: { speed: 10 } }, answer: { done: true }, ...more }), hears = hearsSpeed()
  const at = (lines: readonly Line[], more: object = {}): boolean => hears({ time: 5, real: 100, speed: 1, lines, isSilent: false, ...more })
  expect(at([line(3, {})])).toBe(false)
  expect(at([line(4, {}), line(3, {})])).toBe(true)
  expect(at([line(4, {}), line(3, {})])).toBe(false)
  expect(at([line(5, { answer: { done: false, because: 'data', why: 'No.', instead: 'Less.' } }), line(4, {})])).toBe(false)
  expect(at([line(6, { component: '/moments/speed', action: 'set speed', with: { speed: 0 } }), line(4, {})])).toBe(true)
  expect(at([line(7, { component: '/pump', action: 'set', with: { parameters: {} } }), line(6, { component: '/moments/speed', action: 'set speed' })])).toBe(false)
  // Nobody looked for a minute, and the time was not told: it says nothing of the speed.
  const quiet = hearsSpeed(), told = (time: number, real: number, isSilent: boolean): boolean => quiet({ time, real, speed: 10, lines: [], isSilent })
  expect([told(0, 0, false), told(0, 30, true), told(0, 60, true), told(600, 61, false), told(610, 62, false)]).toEqual([false, false, false, false, false])
})

/** Lets a page listen to how fast the time really passes, told ten times a second, and gives what it shows after each telling, once for as long as it stays. */
const reckoning = () => {
  const heard = heardSpeed()
  let time = 0, real = 1_000
  return { sets: (to: number) => { time = to }, over: ({ speed, passes, seconds }: Way, told = true, isSilent = false): readonly (number | undefined)[] => {
    const shown: (number | undefined)[] = []
    for (let i = 0; i < Math.round(seconds * 10); i += 1) { real += 0.1; if (told) time += passes / 10; const now = heard({ time, real, speed, isSilent }); if (shown.length === 0 || now !== shown.at(-1)) shown.push(now) }
    return shown
  } }
}
test('how fast the time really passes is shown rounded after about ten seconds, and nothing while it is as fast as was set', () => {
  expect(reckoning().over({ speed: 60, passes: 49.4, seconds: 60 })).toEqual([undefined, 49])
  expect(reckoning().over({ speed: 1, passes: 0.62, seconds: 60 })).toEqual([undefined, 0.6])
  // A tenth behind is what the page allows an engine.
  for (const [speed, passes] of [[60, 60], [60, 55], [10, 9.5], [1, 1], [0, 0], [undefined, 1]] as const) expect([speed, passes, reckoning().over({ speed, passes, seconds: 60 })]).toEqual([speed, passes, [undefined]])
})
test('what it shows is of the last ten seconds: it goes when the time keeps up again, and a hard moment is not taken for the whole', () => {
  const page = reckoning(); page.over({ speed: 60, passes: 40, seconds: 30 })
  expect(page.over({ speed: 60, passes: 60, seconds: 11 }).at(-1)).toBeUndefined()
  // Half a second at a fifth of the speed, which a look at the server's last turn would have shown for a minute.
  expect(page.over({ speed: 60, passes: 12, seconds: 0.5 })).toEqual([undefined]); expect(page.over({ speed: 60, passes: 60, seconds: 20 })).toEqual([undefined])
})
test('it begins anew where the speed or the time was set, and says nothing where nothing is told to the page or the time is to stand', () => {
  const page = reckoning(); page.over({ speed: 60, passes: 40, seconds: 30 })
  expect(page.over({ speed: 10, passes: 10, seconds: 30 })).toEqual([undefined])
  // Back, and far forward: neither is a speed.
  page.sets(5); expect(page.over({ speed: 10, passes: 10, seconds: 30 })).toEqual([undefined]); page.sets(9_000); expect(page.over({ speed: 10, passes: 10, seconds: 30 })).toEqual([undefined])
  expect(page.over({ speed: 10, passes: 0, seconds: 40 }, false, true)).toEqual([undefined]); expect(page.over({ speed: 10, passes: 10, seconds: 30 })).toEqual([undefined])
  expect(page.over({ speed: 0, passes: 0, seconds: 30 })).toEqual([undefined])
})
test('it never stands beside a clock that stands: not at the end of the simulation, where the page still believes the speed, nor at "stands", nor in a hard moment', () => {
  // The end: the clock stops, and that the speed is nothing now is told only by the next look.
  const page = reckoning(); expect(page.over({ speed: 60, passes: 49.4, seconds: 30 })).toEqual([undefined, 49])
  expect(page.over({ speed: 60, passes: 0, seconds: 0.9 })).toEqual([49]); expect(page.over({ speed: 60, passes: 0, seconds: 60 }).slice(-1)).toEqual([undefined])
  const pressed = reckoning(); pressed.over({ speed: 60, passes: 49.4, seconds: 30 }); expect(pressed.over({ speed: 0, passes: 0, seconds: 30 })).toEqual([undefined])
  // Three seconds in which nothing passes: silent while the clock stands, and they count when it goes on.
  const hard = reckoning(); hard.over({ speed: 60, passes: 60, seconds: 30 }); expect(hard.over({ speed: 60, passes: 0, seconds: 3 })).toEqual([undefined])
  const after = hard.over({ speed: 60, passes: 60, seconds: 5 }).at(-1)!; expect(after).toBeGreaterThan(38); expect(after).toBeLessThan(46)
})
