// A person lets the session go on to a time: what the page offers and sends, what it says meanwhile, and that it hears of the end.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { type ActionSpec, type Data, type Done, type Seen, timeInWords } from '@leitbild/scenario'
import { type Watch, createClient, overTheNet } from '@leitbild/view'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import speeds from '../../engines/moment/definitions/speed.json' with { type: 'json' }
import { REAL, one, proofOf, start, temporary } from '../../session-server/test/room.ts'
import { GO_ON, goesOnBy, goesOnTo, hearsGoal, howLong, isNextDay, timeAt } from '../scenario/going-on.ts'
import { speedFrom } from '../scenario/shown.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })
const spec = speeds.actions[GO_ON] as unknown as ActionSpec, DATE = '2026-09-03T18:00:00.000+02:00'

test('it is offered only where a role may request it, and the line stands as long as it goes on', async () => {
  const { default: GoOn } = await import('../scenario/GoOn.svelte') as { default: Parameters<typeof render>[0] }
  const drawn = (more: object): string => render(GoOn, { props: { spec: undefined, goal: undefined, speed: 0, limit: undefined, time: 0, date: DATE, sends: async () => undefined, ...more } as never }).body.replace(/<!--[\s\S]*?-->/g, '').trim()
  expect(drawn({})).toBe('')
  const offered = drawn({ spec })
  for (const says of ['Go on to …', '+ 10 min', '+ 1 h', 'Time <input']) expect(offered).toContain(says)
  expect(offered).not.toContain('Going on')
  // Who may not request it is told of it too.
  expect(drawn({ goal: 3600, speed: 60 })).toMatch(/^<p role="status">Going on to 19:00:00 at × 60\. Then it stands\.<\/p>$/)
  // Its form says what may be sent: without "by" no step is offered.
  const { by: _by, ...less } = spec.with!
  expect(drawn({ spec: { ...spec, with: less } })).not.toContain('+ 10 min')
  const seeing = (may: readonly string[]) => [{ components: new Map([['/moments/speed', { name: '/moments/speed', of: 'tools/moments/speed#1', contains: [], 'may be requested': may }]]) }] as unknown as Watch[]
  expect([speedFrom(seeing(['set speed', GO_ON]), GO_ON), speedFrom(seeing(['set speed']), GO_ON)]).toEqual(['/moments/speed', undefined])
})

test('ten minutes are sent as 600 seconds from now, a time of the clock as one of the session, and a speed only where 60 is too fast', () => {
  expect(goesOnBy(spec, 600, 1000)).toEqual({ by: 600 })
  expect([goesOnBy(spec, 600, 10), goesOnTo(spec, 90, 10)]).toEqual([{ by: 600, speed: 10 }, { time: 90, speed: 10 }])
  // It begins at 18:00, in a zone of its own; and where no day is said, at 00:00.
  expect(goesOnTo(spec, timeAt('19:30', 0, DATE)!)).toEqual({ time: 5400 })
  expect([timeAt('18:20:30', 600.4, DATE), timeAt('00:10', 60), timeAt('', 60)]).toEqual([1230, 600, undefined])
  // After midnight it is of the day it is then.
  expect(timeAt('01:00', 6.5 * 3600, DATE)).toBe(7 * 3600)
})

test('an hour that is over today is that of the next day, and the page can say so and how long it is until then', () => {
  // 18:10 on the first day: half past one comes after midnight, five in the afternoon tomorrow, and the hour it is now in a day.
  const now = 600, at = (clock: string, date?: string) => timeAt(clock, now, date)!
  expect([at('01:30', DATE), at('17:00', DATE), at('18:10', DATE), at('23:59:59', DATE)]).toEqual([27_000, 82_800, 87_000, 21_599])
  expect(['01:30', '17:00', '18:10', '23:59:59'].map(clock => isNextDay(at(clock, DATE), now, DATE))).toEqual([true, true, true, false])
  expect(timeInWords(at('01:30', DATE), DATE, now)).toBe('4 Sep 01:30:00')
  // Where no day is said it is the same, also on the second day.
  expect([at('00:05'), isNextDay(at('00:05'), now), isNextDay(at('00:15'), now)]).toEqual([86_700, true, false])
  expect([timeAt('01:00', 90_600), isNextDay(timeAt('01:00', 90_600)!, 90_600), isNextDay(timeAt('02:00', 90_600)!, 90_600)]).toEqual([176_400, true, false])
  expect([20, 600, 3600, 26_400].map(howLong)).toEqual(['1 min', '10 min', '1 h', '7 h 20 min'])
})

test('a desk that does not see the whole hears that the time was reached, and a look then tells it that the session stands', async () => {
  const place = await temporary(), running = await start(place.folder, {}, REAL)
  try {
    let names = 0
    const client = createClient({ transport: overTheNet(`http://${running.at}`, (await proofOf(one)).replace('Bearer ', '')), wait: async () => undefined, newName: () => `name-${++names}` })
    const { session: name } = await client.start('halden-emergency') as Done, session = client.session(name!), DESK = '/desk', isOther = hearsGoal(), goals: (number | undefined)[] = []
    expect(await session.request(undefined, DESK, 'take')).toMatchObject({ done: true })
    let watch: Watch | undefined
    const speed = async (): Promise<unknown> => ((await session.look(DESK, { component: '/' }) as Done).seen as Seen).session?.speed
    const hear = (): void => {
      const is: Data | undefined = watch?.components.get('/moments/speed')?.variables?.['goes on to'], goal = typeof is === 'number' ? is : undefined
      if (isOther(goal)) goals.push(goal)
    }
    watch = await session.watch(DESK, hear) as Watch
    expect(speedFrom([watch], GO_ON)).toBe('/moments/speed')
    expect(await session.request(DESK, '/moments/speed', GO_ON, goesOnBy(spec, 600))).toMatchObject({ done: true, now: { variables: { 'goes on to': 600 } } })
    expect(await speed()).toBe(60)
    for (let i = 0; i < 40 && goals.length < 2; i += 1) { await running.pass(1); await Bun.sleep(5) }
    expect([goals, await speed()]).toEqual([[600, undefined], 0])
    watch.close()
  } finally { await running.close(); await place.clean() }
}, 60_000)
