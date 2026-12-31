import { expect, test } from 'bun:test'
import { compileScene } from '../../../core/scenes/compile.ts'
import { worldPlugins } from '../../../app-assembly.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import { builtinScene } from '../../../scenes/definitions.ts'
import { networkOf } from '../../../engines/rail/laws/line/lines.ts'
import type { LogEntry } from '../../../engines/rail/laws/model.ts'
import { BEGIN, dispatcherOf, driveASecond, driverOf, openSession, type Session } from '../test-session.ts'
import { canAllArrive } from '../../../engines/rail/laws/run/automatic.ts'

const compiled = await compileScene(builtinScene('two-trains-one-track'), worldPlugins, { routing: createDirectRoutingAdapter() })
const net = networkOf('sarpsborg-halden'), OLA = 'mark-of-ola', KARI = 'mark-of-kari', TRAIN = 'train-8101'
const open = (name: string): Promise<Session> => openSession({ net, things: compiled.initialObjects }, null, BEGIN, false, `run:${name}`)
const entries = async (r: Session): Promise<LogEntry[]> => (await r.read<{ entries: LogEntry[] }>('record')).entries
/** The rest of the run, driven by the desk alone: until every train stands at the last station of its timetable. */
const END: Readonly<Record<string, string>> = { 'train-8101': 'halden', 'train-8104': 'skjeberg', 'train-8103': 'skjeberg' }
const toTheEnd = async (r: Session, most: number, drive = true): Promise<number> => {
  for (let second = 1; second <= most; second++) {
    if (drive) await driveASecond(r, TRAIN, OLA); else await r.advance(1)
    if (second % 5 !== 0) continue
    const { trains } = await dispatcherOf(r)
    if (trains.every(x => x.section?.startsWith(`${END[x.id]}-`) === true && /-\d$/.test(x.section))) return second
  }
  const { trains } = await dispatcherOf(r)
  throw new Error(`not all have arrived: ${trains.map(x => `${x.label} ${x.section}`).join(', ')}; ${(await entries(r)).slice(-8).map(e => `${e.t / 1_000} ${e.who}: ${e.text}`).join('; ')}`)
}
const bad = async (r: Session): Promise<string[]> => (await entries(r)).filter(e => ['passed-stop', 'collision', 'points-run-through', 'train-stop-braked', 'end-of-line', 'crossing-open'].includes(e.what)).map(e => e.text)

test('trains can all arrive only where each can get past the others', () => {
  const down = (at: number, goal: number) => ({ at, goal, way: 1 as const }), up = (at: number, goal: number) => ({ at, goal, way: -1 as const })
  expect(canAllArrive([down(0, 4), up(4, 0)], [1, 2, 1])).toBe(true)
  // One track in the middle and nowhere to pass.
  expect(canAllArrive([down(0, 4), up(4, 0)], [1, 1, 1])).toBe(false)
  // Two trains one way fill the only station where the third could pass them.
  expect(canAllArrive([down(2, 4), down(2, 4), up(4, 0)], [2, 2, 1])).toBe(false)
  expect(canAllArrive([down(1, 4), up(3, 0)], [1, 1, 1])).toBe(false)
})

test('one person alone drives the whole run on green signals that come in time', async () => {
  const r = await open('alone')
  expect(await r.tell('seat.take', { seat: TRAIN, name: 'Ola', holder: OLA })).toBeUndefined()
  expect((await driverOf(r, TRAIN, OLA)).dispatcher).toBeNull()
  await toTheEnd(r, 2_400)
  expect(await bad(r)).toEqual([])
  expect((await dispatcherOf(r)).alarms.filter(a => a.severity === 'critical')).toEqual([])
  await r.runtime.close()
}, 30_000)

test('with the line to itself a train never meets a signal that asks it to brake because its route came late', async () => {
  const r = await openSession({ net, things: compiled.initialObjects.filter(o => !['train-8103', 'train-8104'].includes(o.id)) }, null, BEGIN, false, 'run:one')
  await r.tell('seat.take', { seat: TRAIN, name: 'Ola', holder: OLA })
  const seen = new Set<string>()
  for (let second = 0; second < 1_200; second++) {
    const v = await driveASecond(r, TRAIN, OLA)
    // The first signal clears when the driver has sat down; the last of the line never does.
    if (second > 40 && v.lamps.distant?.aspect === 'expect-stop' && v.next !== null && v.next.station !== 'halden') seen.add(`${v.t / 1_000} s: ${v.lamps.distant.label}`)
    if (v.next?.station === 'halden' && v.next.km < 0.3 && v.speedKmh < 1) break
  }
  expect([...seen]).toEqual([])
  expect((await driverOf(r, TRAIN, OLA)).next!.km).toBeLessThan(0.5)
  await r.runtime.close()
}, 30_000)

for (const where of ['Skjeberg', 'Ingedal'] as const) test(`a player who stands at ${where} for ten minutes with a clear signal does not lock the line`, async () => {
  const r = await open(`stands:${where}`)
  await r.tell('seat.take', { seat: TRAIN, name: 'Ola', holder: OLA })
  if (where === 'Ingedal') for (let s = 0; s < 900; s++) { const v = await driverOf(r, TRAIN, OLA); if (v.next?.station === 'ingedal' && v.next.km < 0.2) break; await driveASecond(r, TRAIN, OLA) }
  await r.tell('handle.set', { train: TRAIN, notch: -5, holder: OLA })
  const before = (await dispatcherOf(r)).trains.find(x => x.id === 'train-8104')!.section
  await r.advance(600)
  expect((await dispatcherOf(r)).trains.find(x => x.id === 'train-8104')!.section).not.toBe(before)
  await toTheEnd(r, 2_400)
  expect((await bad(r)).filter(text => !text.includes('without'))).toEqual([])
  await r.runtime.close()
}, 30_000)

test('trains that arrive at the meeting in the wrong order still all arrive, whoever is late', async () => {
  // Another name, another delay of 8104 at Halden: from none to six minutes.
  for (const name of ['a', 'b', 'c', 'd']) {
    const r = await open(`order:${name}`)
    await r.advance(name === 'd' ? 420 : 1)
    await r.tell('seat.take', { seat: TRAIN, name: 'Ola', holder: OLA })
    await toTheEnd(r, 2_400)
    expect(await bad(r)).toEqual([])
    await r.runtime.close()
  }
}, 60_000)

test('it stops when a person sits down, keeps what it has set, and goes on when they leave; all of it is in the record', async () => {
  const r = await open('seat')
  await r.tell('seat.take', { seat: TRAIN, name: 'Ola', holder: OLA })
  await r.advance(5)
  const set = (await dispatcherOf(r)).routes
  expect(set.map(x => x.by)).toContain('automatic')
  expect(await r.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI })).toBeUndefined()
  expect((await dispatcherOf(r, KARI)).routes.map(x => x.id)).toEqual(set.map(x => x.id))
  const count = async () => (await entries(r)).filter(e => e.who === 'automatic' && e.what === 'route.set').length, had = await count()
  await r.advance(300)
  expect(await count()).toBe(had)
  expect((await driverOf(r, TRAIN, OLA)).dispatcher).toBe('Kari')
  await r.tell('seat.leave', { seat: 'dispatcher', holder: KARI })
  await r.advance(300)
  expect(await count()).toBeGreaterThan(had)
  const texts = (await entries(r)).map(e => e.text)
  expect(texts.some(t => t.startsWith('Dispatcher: automatic'))).toBe(true)
  expect(texts.some(t => t.startsWith('Kari directs the trains; the automatic dispatcher stops'))).toBe(true)
  expect(texts.some(t => t.includes('has left the dispatcher\'s desk. Dispatcher: automatic'))).toBe(true)
  await r.runtime.close()
}, 30_000)
