// What a page offers to set a session back (76), and when it says that it went back.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { type Answer, type Done, type Seen, type SessionForm, timeInWords } from '@leitbild/scenario'
import { type Watch, createClient, overTheNet } from '@leitbild/view'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { one, proofOf, start, temporary } from '../../session-server/test/room.ts'
import { apartInWords, hearsEarlier, offered, readsGoes } from '../scenario/back.ts'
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
  const page = (): string => render(GoBack, { props: { goes, time: watch.time, date: undefined, does: async () => undefined } as never }).body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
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
