import { expect, test } from 'bun:test'
import { compileScene } from '../../core/scenes/compile.ts'
import { worldPlugins } from '../../app-assembly.ts'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'
import { builtinScene } from '../../scenes/definitions.ts'
import { networkOf } from '../../engines/rail/laws/line/lines.ts'
import { lineDataOf, type LogEntry } from '../../engines/rail/laws/model.ts'
import { BEGIN, dispatcherOf, driveASecond, driverOf, openSession, type Session } from './test-session.ts'

const compiled = await compileScene(builtinScene('two-trains-one-track'), worldPlugins, { routing: createDirectRoutingAdapter() })
const net = networkOf('sarpsborg-halden'), KARI = 'mark-of-kari', OLA = 'mark-of-ola'
const begin = async (sceneId: string): Promise<Session> => {
  const r = await openSession({ net, things: compiled.initialObjects }, null, BEGIN, false, sceneId)
  await r.advance(1)
  expect(await r.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI })).toBeUndefined()
  expect(await r.tell('seat.take', { seat: 'train-8101', name: 'Ola', holder: OLA })).toBeUndefined()
  return r
}
const SOUTH = { Ingedal: 'ingedal', Berg: 'berg' } as const
/** Plays a whole run: 8101 waits at the place chosen until 8104 is by; every route is asked for each second until it is given. */
const play = async (r: Session, meet: keyof typeof SOUTH): Promise<number> => {
  const at = SOUTH[meet]
  const down = ['skjeberg-s1>ingedal-a', 'ingedal-a>ingedal-s1', ...(at === 'berg' ? ['ingedal-s1>berg-a', 'berg-a>berg-s1'] : [])], up = ['halden-n2>berg-b', `berg-b>berg-n${at === 'berg' ? 2 : 1}`, ...(at === 'berg' ? [] : ['berg-n1>ingedal-b', 'ingedal-b>ingedal-n2'])]
  const after = { down: at === 'berg' ? ['berg-s1>halden-a', 'halden-a>halden-s1'] : ['ingedal-s1>berg-a', 'berg-a>berg-s1', 'berg-s1>halden-a', 'halden-a>halden-s1'] }
  let wait = [...down, ...up], sent = false
  for (let second = 1; second <= 1_500; second++) {
    const left: string[] = []
    for (const route of wait) if (await r.tell('route.set', { route, holder: KARI }) !== undefined) left.push(route)
    wait = left
    const v = await driveASecond(r, 'train-8101', OLA), line = await dispatcherOf(r, KARI), section = (id: string) => line.trains.find(t => t.id === id)!.section
    if (!sent && section('train-8104') === `${at}-2` && section('train-8101') === `${at}-1`) { sent = true; wait = after.down }
    if (section('train-8101')?.startsWith('halden-') === true && !section('train-8101')!.includes('points') && !section('train-8101')!.includes('approach') && v.speedKmh < 1) return second
  }
  throw new Error(`the run did not end: ${(await r.read<{ entries: LogEntry[] }>('record')).entries.slice(-6).map(e => `${e.t / 1_000} ${e.text}`).join('; ')}`)
}
for (const meet of ['Ingedal', 'Berg'] as const) test(`the run can be played to its end with the meeting at ${meet}`, async () => {
  const r = await begin(`run:${meet}`), seconds = await play(r, meet)
  expect(seconds).toBeWithin(8 * 60, 18 * 60)
  expect((await dispatcherOf(r)).alarms).toEqual([])
  expect((await r.runtime.getSnapshot()).objects.map(lineDataOf).find(data => data !== undefined)!.incidents).toBe(0)
  await r.runtime.close()
})
test('a driver is told the next station of the timetable by the kilometre posts, and the one after it once the train is by', async () => {
  const r = await begin('run:next'), first = await driverOf(r, 'train-8101', OLA), stops = first.timetable.map(stop => stop.station), km = (id: string) => net.line.stations.find(s => s.id === id)!.km
  expect(stops).toContain(first.next!.station)
  expect(first.next!.km).toBeCloseTo(Math.max(0, km(first.next!.station) - first.km!), 0)
  for (const route of ['skjeberg-s1>ingedal-a', 'ingedal-a>ingedal-s1']) expect(await r.tell('route.set', { route, holder: KARI })).toBeUndefined()
  const lower: [typeof first.board, number][] = []
  let v = first
  for (let second = 0; second < 400 && !(v.speedKmh < 1 && v.next?.station === 'ingedal' && v.next.km < 0.3); second++) {
    const was = v; v = await driveASecond(r, 'train-8101', OLA)
    if (v.limitKmh < was.limitKmh) lower.push([was.board, v.limitKmh])
  }
  expect(v.next!.station).toBe('ingedal')
  // Every lower speed was announced with its place before it began.
  expect(lower.length).toBeGreaterThan(0)
  for (const [board, limit] of lower) { expect(board!.kmh).toBe(limit); expect(board!.km).toBeLessThan(0.15) }
  await r.runtime.close()
})
