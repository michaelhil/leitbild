// What a page offers to set a session back (76), and when it says that it went back.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { type Answer, type Definition, type Done, type Line, type Seen, type SessionForm, timeInWords } from '@leitbild/scenario'
import { type Watch, createClient, overTheNet } from '@leitbild/view'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { one, proofOf, start, temporary } from '../../session-server/test/room.ts'
import { apartInWords, doneIn, hearsEarlier, offered, readsGoes, undoesInWords } from '../scenario/back.ts'
import { linesOf, seenBy } from '../scenario/shown.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })
const seenOf = (answer: Answer): SessionForm => ((answer as Done).seen as Seen).session!
const comes = async (so: () => boolean): Promise<void> => { for (let i = 0; i < 1000 && !so(); i += 1) await Bun.sleep(2); expect(so()).toBe(true) }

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
test('there is always one that goes back to before the last request, where the session kept itself before it', () => {
  expect(offered([60, 120, 180], 200, 100)).toEqual([120, 60])
  // What was kept in the same second may have it in it already.
  expect([offered([60, 100], 170, 100.4), offered([60, 100], 170, 101)]).toEqual([[100, 60], [100]])
  expect([offered([240, 300], 350, 200), offered([], 350, 200)]).toEqual([[240], []])
})
test('each button says what it undoes: how many requests, and the first of them; not the speed, a role, a display, or what was refused', () => {
  let n = 0
  const line = (time: number, component: string, action: string, more: Partial<Line> = {}): Line => ({ n: ++n, time, component, action, by: 'person one', answer: { done: true }, ...more })
  const shows = (name: string, visual: string): Definition => ({ form: 'definition/1', name, means: 'It is shown.', visuals: { [visual]: {} } })
  const known = new Map([shows('displays/one#1', 'display'), shows('site/unit#1', 'map')].map(one => [one.name, one])), of = (name: string): Answer => ({ done: true, now: { of: name } })
  const lines = [
    line(100, '/desk', 'take'), line(130, '/pump-1', 'start'), line(140, '/', 'set', { with: { session: { speed: 10 } } }), line(141, '/clock', 'set speed', { with: { speed: 5 } }), line(142, '/clock', 'go on to', { with: { time: 900 } }),
    line(150, '/shelf', 'take in', { answer: of('displays/one#1') }), line(151, '/shelf', 'take in', { answer: of('displays/unknown#1') }), line(160, '/pump-1', 'stop', { answer: { done: false, because: 'engine', why: 'It is locked.', instead: 'Unlock it.' } }),
    line(170, '/pump-1', 'stop', { tried: true }), line(180, '/pump-2', 'start', { by: 'engine /guide' }), line(190, '/pump-2', 'start', { undone: 30 }), line(200, '/pump-1', 'stop'), line(210, '/', 'take in', { answer: of('site/unit#1') }), line(220, '/pump-1', 'set', { with: { parameters: { bright: 1 } } }),
    { n: ++n, time: 230, component: '/pump-1', variables: { flow: 3 } },
  ].reverse()
  const done = doneIn(lines, name => known.get(name)), says = (to: number): string => undoesInWords(done, to, name => (name === '/pump-1' ? 'Pump 1' : name))
  expect(done.map(({ time, action }) => [time, action])).toEqual([[220, 'set'], [210, 'take in'], [200, 'stop'], [130, 'start']])
  expect([says(120), says(180), says(215), says(220)]).toEqual([
    'undoes 4 requests, the first: “start” at Pump 1, 00:02:10', 'undoes 3 requests, the first: “stop” at Pump 1, 00:03:20', 'undoes 1 request: “set” at Pump 1, 00:03:40', 'nothing was requested since',
  ])
})
test('a button says how far apart the two times truly are', () => {
  expect([[600, 612], [600, 659], [600, 661], [240, 512], [512, 240], [0, 3600], [0, 5460]].map(([a, b]) => apartInWords(a!, b!)))
    .toEqual(['12 seconds', '59 seconds', '1 minute', '5 minutes', '5 minutes', '1 hour', '1 hour 31 minutes'])
})
test('an earlier time than before is heard, also the very beginning; a page that is told nothing for a while hears none', () => {
  const earlier = hearsEarlier()
  expect([10, 10, 12, 5, 6, 0, undefined, 3, 1].map(earlier)).toEqual([undefined, undefined, undefined, 12, undefined, 6, undefined, undefined, 3])
})

test('on a real session the page offers the way forward where it was set back, says when it is over, and says each thing once', async () => {
  const place = await temporary(), running = await start(place.folder), reads = readsGoes()
  let names = 0, real = 1000, goes = reads({ isTold: false, time: 0, session: undefined, lines: [], real })
  const client = createClient({ transport: overTheNet(`http://${running.at}`, (await proofOf(one)).replace('Bearer ', '')), wait: async () => undefined, newName: () => `name-${++names}` })
  const { session: name } = await client.start('try/room') as Done, session = client.session(name!)
  await session.request(undefined, '/desk', 'take')
  // What the page does each time it is told something.
  let held: Watch | undefined
  const hears = (): void => { if (held !== undefined) goes = reads({ isTold: true, time: held.time, session: seenBy([held]).get('/')?.session, lines: linesOf([held]), real }) }
  const watch = held = await session.watch('/desk', hears) as Watch
  hears()
  const { default: GoBack } = await import('../scenario/GoBack.svelte') as unknown as { default: Parameters<typeof render>[0] }
  const page = (): string => render(GoBack, { props: { goes, time: watch.time, date: undefined, undoes: () => 'nothing was requested since', does: async () => undefined } as never }).body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  // The clock on the wall runs along with the time, a second at a time at most: the page is told things while the time passes, and not only after it.
  const passes = async (seconds: number): Promise<void> => { for (let left = Math.round(seconds * 10); left > 0; left -= 10) { const some = Math.min(left, 10) / 10; await running.pass(some); real += some } const { time = 0 } = seenOf(await session.look('/desk', { component: '/' })); await comes(() => Math.abs(watch.time - time) < 0.001) }
  const goesTo = async (time: number): Promise<void> => { expect(await session.request('/desk', '/', 'set', { of: `session/${name}/time ${time}` })).toMatchObject({ done: true }); await comes(() => Math.abs(watch.time - time) < 1) }
  try {
    for (const speed of [60, 1]) {
      await session.request('/desk', '/', 'set', { session: { speed } })
      await passes(speed === 1 ? 130 : 25)
      expect(page()).not.toContain('orward')
      const was = watch.time, to = seenOf(await session.look('/desk', { component: '/' }))['goes back to']!.at(-1)!
      await goesTo(to)
      await passes(1.2)
      expect(page()).toContain(`Go forward again to ${timeInWords(Math.floor(was))}, `)
      expect(page()).toContain('later until the session next keeps itself')
      expect(page().split('Went back to')).toHaveLength(2)
      // Forward again, nothing is over; and back once more.
      await goesTo(Math.floor(was)); await passes(0.1)
      expect(page()).toContain('Went forward again to')
      expect(page()).not.toMatch(/Go forward|no longer/)
      await goesTo(to)
      await passes(9)
      expect(page()).toMatch(speed === 1 ? /Go forward again to/ : /Go to [\d:]+ again, as it was before it went back/)
      await passes(speed === 1 ? 60 : 2)
      expect(page()).toContain('It can no longer go forward again: the session has kept itself since it went back.')
      expect(page()).not.toContain('until the session next')
      await passes(30)
      expect(page()).not.toContain('orward')
    }
  } finally { watch.close(); await running.close(); await place.clean() }
}, 30_000)
