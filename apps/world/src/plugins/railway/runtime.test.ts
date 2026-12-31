import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { COMMON, read, resolve } from '@shared/components'
import type { IsoTimestamp, OperationalObject } from '../../core/model/index.ts'
import { createNetwork } from '../../engines/rail/laws/engine/network.ts'
import { practiceLine } from './line/practice.ts'
import { trainDataOf, trainSettingsSchema, type LogEntry } from '../../engines/rail/laws/model.ts'
import { createRailwayRuntimeAdapter } from './runtime.ts'
import { BEGIN, dispatcherOf, driveASecond, driverOf, onlyLine, openSession, type Session } from './test-session.ts'

const net = createNetwork(practiceLine({ loops: [{ tracks: 2, lengthM: 700 }, { tracks: 2, lengthM: 780 }, { tracks: 2, lengthM: 700 }], between: [{ lengthM: 5_000, kmh: 130, crossings: [2_500] }, { lengthM: 5_000, kmh: 130, crossings: [] }] }))
const library = read([COMMON, join(import.meta.dir, 'railway-library')]), numbers = Object.fromEntries(['length', 'mass', 'turning-parts', 'power', 'pull', 'top-speed', 'standing-drag', 'rolling-drag', 'air-drag', 'service-brake', 'emergency-brake', 'brake-build-up', 'emergency-build-up'].map(name => [name, resolve(library, 'regional-train', name).value]))
const object = (id: string, label: string, pluginData: object): OperationalObject => ({ id, label, kind: 'mobile_entity', pluginId: 'railway', lifecycle: 'active', revision: 0, spatial: { frame: { kind: 'wgs84' } }, operational: { status: 'waiting', mode: 'simulated' }, alerts: [], provenance: { source: 'simulator' }, timestamps: { createdAt: BEGIN, updatedAt: BEGIN }, pluginData }) as unknown as OperationalObject
const train = (id: string, set: object): OperationalObject => object(id, id.slice(1), { type: 'train', settings: trainSettingsSchema.parse({ ...numbers, ...set }), now: { here: false, section: null, driver: 'hand', state: 'not here yet' } })
const things = [
  object('line', 'The line', { type: 'railway-line', line: 'sarpsborg-halden', trains: 0, routes: 0, incidents: 0 }),
  train('t8101', { direction: 'down', from: 'st0-t1', driver: 'hand', timetable: [{ station: 'st2', at: 600 }] }),
  train('t8104', { direction: 'up', from: 'st2-t1', ready: [0, 360] }),
]
const KARI = 'mark-of-kari', OLA = 'mark-of-ola'

const open = (saved: unknown = null, currentTime: IsoTimestamp = BEGIN, restored = false, sceneId = 'run:railway') => openSession({ net, things }, saved, currentTime, restored, sceneId)
const dispatcher = dispatcherOf, driver = (r: Session, holder?: string) => driverOf(r, 't8101', holder)

test('each seat has one person by name, and only they do its work', async () => {
  const r = await open()
  await r.advance(1)
  expect(await r.tell('route.set', { route: 'st0-s1>st1-a', holder: KARI })).toBe('Take the dispatcher\'s seat first')
  expect(await r.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI })).toBeUndefined()
  expect(await r.tell('seat.take', { seat: 'dispatcher', name: 'Ola', holder: OLA })).toBe('Kari sits there')
  expect(await r.tell('seat.take', { seat: 't8101', name: 'Ola', holder: OLA })).toBeUndefined()
  expect(await r.tell('route.set', { route: 'st0-s1>st1-a', holder: OLA })).toBe('Kari sits there')
  expect(await r.tell('handle.set', { train: 't8101', notch: 5, holder: KARI })).toBe('Ola sits there')
  expect((await dispatcher(r, KARI)).seat).toEqual({ name: 'Kari', mine: true })
  expect((await dispatcher(r, OLA)).seat).toEqual({ name: 'Kari', mine: false })
  expect(JSON.stringify([await dispatcher(r, OLA), await driver(r)])).not.toContain('mark-of')
  await r.runtime.close()
})

test('a seat whose page is gone can be taken over, and the record says from whom', async () => {
  const r = await open()
  await r.tell('seat.take', { seat: 't8101', name: 'Ola', holder: OLA }); await r.tell('handle.set', { train: 't8101', notch: -2, holder: OLA })
  expect(await r.tell('seat.take', { seat: 't8101', name: 'Per', holder: 'mark-of-per' })).toBe('Ola sits there')
  expect(await r.tell('seat.take', { seat: 't8101', name: 'Per', holder: 'mark-of-per', over: true })).toBeUndefined()
  expect(await r.tell('handle.set', { train: 't8101', notch: 5, holder: OLA })).toBe('Per sits there')
  // The handle stands as it was left.
  expect((await driver(r, 'mark-of-per')).notch).toBe(-2)
  const { entries } = await r.read<{ entries: LogEntry[] }>('record')
  expect(entries.some(e => e.text === 'Per drives 8101, taken over from Ola')).toBe(true)
  await r.runtime.close()
})

test('one person can hold both seats, and an order for a train nobody drives says what it waits for', async () => {
  const r = await open()
  expect(await r.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI })).toBeUndefined()
  expect(await r.tell('train.order', { train: 't8101', order: 'depart', holder: KARI })).toBe('8101 waits for a person to take its driver\'s seat')
  expect(await r.tell('seat.take', { seat: 't8101', name: 'Kari', holder: KARI })).toBeUndefined()
  expect((await dispatcher(r, KARI)).seat?.mine && (await driver(r, KARI)).seat?.mine).toBe(true)
  await r.runtime.close()
})

test('before anything moves the trains stand in their sections and the run is saved', async () => {
  const r = await open()
  const { sections, trains } = await dispatcher(r)
  expect(sections['st0-1']).toMatchObject({ state: 'taken', trains: ['8101'] })
  expect(trains.map(t => t.here)).toEqual([true, true])
  expect(r.state()).not.toBeNull()
  await r.runtime.close()
})

test('a saved run that does not fit is refused before the scene is opened, with the reason', async () => {
  const r = await open(), { refuseRestore } = createRailwayRuntimeAdapter(onlyLine(net)), saved = structuredClone(r.state()) as { line: string }
  await r.runtime.close()
  await expect(Promise.resolve(refuseRestore!({ objects: things, runtimeState: saved }))).resolves.toBeUndefined()
  await expect(Promise.resolve(refuseRestore!({ objects: things, runtimeState: null }))).rejects.toThrow('saved run is missing')
  await expect(Promise.resolve(refuseRestore!({ objects: things, runtimeState: { ...saved, line: 'another' } }))).rejects.toThrow('line has changed')
  await expect(Promise.resolve(refuseRestore!({ objects: things.slice(0, 2), runtimeState: saved }))).rejects.toThrow('other trains')
  await expect(Promise.resolve(refuseRestore!({ objects: things, runtimeState: { ...saved, version: 0 } }))).rejects.toThrow()
  await expect(Promise.resolve(refuseRestore!({ objects: [], runtimeState: null }))).resolves.toBeUndefined()
})

test('an agent directs an empty desk, gives way to a person, and never holds the handle', async () => {
  const r = await open()
  await r.advance(1)
  expect(await r.tell('route.set', { route: 'st0-s1>st1-a' }, 'ai')).toBeUndefined()
  expect(await r.tell('handle.set', { train: 't8101', notch: 3 }, 'ai')).toContain('Only a person')
  await r.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI })
  expect(await r.tell('route.cancel', { route: 'st0-s1>st1-a' }, 'ai')).toContain('Kari sits there')
  await r.runtime.close()
})

test('a run from start to end by two people: driven, met, recorded by name', async () => {
  const r = await open()
  await r.advance(1)
  await r.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI }); await r.tell('seat.take', { seat: 't8101', name: 'Ola', holder: OLA })
  expect((await driver(r, OLA)).lamps.main).toEqual({ label: 'Station 0 S1', kind: 'exit', aspect: 'stop', size: 0.75 })
  expect(await r.tell('route.set', { route: 'st0-s1>st1-a', holder: KARI })).toBeUndefined()
  expect(await r.tell('route.set', { route: 'st1-a>st1-s1', holder: KARI })).toBeUndefined()
  expect(await r.tell('message.send', { from: 'dispatcher', to: 't8101', text: 'You meet 8104 at Station 1', holder: KARI })).toBeUndefined()
  await r.advance(40)
  const start = await driver(r, OLA)
  expect(start.lamps.main?.aspect).toBe('proceed')
  expect(start.messages.map(m => m.text)).toEqual(['You meet 8104 at Station 1'])
  for (let k = 0; k < 900; k++) { const v = await driveASecond(r, 't8101', OLA); if (v.lamps.main?.label === 'Station 1 S1' && v.lamps.main.aspect === 'stop' && v.speedKmh === 0) break }
  await r.advance(100)
  const v = await dispatcher(r, KARI)
  expect(v.trains.find(t => t.id === 't8101')!.section).toBe('st1-1')
  expect(v.sections['st1-1']).toMatchObject({ state: 'taken', trains: ['8101'] })
  expect(v.alarms).toEqual([])
  const { entries } = await r.read<{ entries: LogEntry[] }>('record')
  expect(entries.some(e => e.who === 'Kari' && e.what === 'route.set')).toBe(true)
  expect(entries.some(e => e.who === 'Ola' && e.what === 'handle.set')).toBe(true)
  expect(entries.every((e, k) => k === 0 || e.n === entries[k - 1]!.n + 1)).toBe(true)
  expect(r.samples.length).toBeGreaterThan(300)
  expect(r.revisions.every((n, k) => k === 0 || n > r.revisions[k - 1]!)).toBe(true)
  await r.runtime.close()
})

test('when the other train is ready is told as an estimate, corrected once, and differs from run to run', async () => {
  const seen = new Set<string>()
  for (const id of ['run:a', 'run:b', 'run:c', 'run:d']) {
    const r = await open(null, BEGIN, false, id)
    await r.advance(370)
    const said = (await dispatcher(r)).messages
    expect(said.map(m => m.who)).toEqual(['8104', '8104', '8104'])
    expect(said.at(-1)!.text).toBe('8104: ready to leave')
    expect(said.at(-1)!.t).toBeLessThanOrEqual(360_000)
    seen.add(String(said.at(-1)!.t))
    await r.runtime.close()
  }
  expect(seen.size).toBe(4)
})

test('the dispatcher learns the section, never the place; the driver learns no distance', async () => {
  const r = await open()
  await r.advance(1)
  const train = (await dispatcher(r)).trains[0]!
  expect(Object.keys(train).sort()).toEqual(['direction', 'driver', 'forecast', 'held', 'here', 'id', 'label', 'section', 'stands'])
  expect(JSON.stringify(await driver(r))).not.toContain('metres')
  expect(train.forecast.map(f => f.station)).toEqual(['st1', 'st2'])
  expect(train.forecast[1]!.expectedMs).toBeWithin(280_000, 480_000)
  expect(train.forecast[1]!.dueMs).toBe(600_000)
  await r.runtime.close()
})

test('a saved run goes on where it was, with its people, its routes and its record', async () => {
  const one = await open()
  await one.advance(1)
  await one.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI }); await one.tell('route.set', { route: 'st0-s1>st1-a', holder: KARI })
  await one.advance(60); await one.runtime.checkpoint!()
  const two = await open(structuredClone(one.state()), one.clock.read().currentTime, true)
  await one.advance(100); await two.advance(100)
  expect(await dispatcher(two, KARI)).toEqual(await dispatcher(one, KARI))
  expect(await two.read('record')).toEqual(await one.read('record'))
  expect(trainDataOf((await two.runtime.getSnapshot()).objects.find(o => o.id === 't8104')!)!.now).toEqual(trainDataOf((await one.runtime.getSnapshot()).objects.find(o => o.id === 't8104')!)!.now)
  await one.runtime.close(); await two.runtime.close()
})

test('a train past a signal at stop is an alarm on the map until its way is set and its brake let go', async () => {
  const r = await open()
  await r.advance(1)
  await r.tell('seat.take', { seat: 'dispatcher', name: 'Kari', holder: KARI }); await r.tell('seat.take', { seat: 't8101', name: 'Ola', holder: OLA })
  await r.tell('handle.set', { train: 't8101', notch: 5, holder: OLA }); await r.advance(40)
  expect((await dispatcher(r)).alarms.map(a => a.text)).toEqual(['8101 stands past Station 0 S1 without leave'])
  expect((await r.runtime.getSnapshot()).objects.find(o => o.id === 'line')!.alerts.map(a => a.severity)).toEqual(['critical'])
  await r.tell('handle.set', { train: 't8101', notch: -3, holder: OLA })
  expect(await r.tell('brake.release', { train: 't8101', holder: OLA })).toContain('Call the dispatcher')
  expect(await r.tell('route.set', { route: 'st0-s1>st1-a', holder: KARI })).toBeUndefined()
  await r.advance(10)
  expect(await r.tell('brake.release', { train: 't8101', holder: OLA })).toBeUndefined()
  await r.advance(1)
  expect((await r.runtime.getSnapshot()).objects.find(o => o.id === 'line')!.alerts).toEqual([])
  await r.runtime.close()
})
