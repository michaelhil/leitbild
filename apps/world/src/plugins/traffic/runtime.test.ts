import { describe, expect, spyOn, test } from 'bun:test'
import { fromUtm, settled, street, toUtm, type FootLine, type Parcel } from '@leitbild/street'
import { ZONE } from '@leitbild/street/map'
import type { IsoTimestamp, SceneId } from '../../core/model/index.ts'
import { createSimulationClock } from '../../core/model/time.ts'
import { marksMovedSchema, metresApart, type MarksMoved } from '../../core/plugins/moving-marks.ts'
import type { PluginRuntimeStateStore } from '../../simulation/protocol.ts'
import { trafficCarsSchema } from './capabilities.ts'
import { createTrafficRuntimeAdapter, type TrafficDeps } from './runtime.ts'

const BEGIN = '2026-09-03T18:00:00.000Z' as IsoTimestamp
const middle = toUtm(11.39, 59.125, ZONE)
/** A town of nine streets, 150 m apart, about the middle. */
const town = (): Parcel => {
  // `settled` takes lines as they are drawn, north upwards being less
  const at = (x: number, y: number): [number, number] => [middle[0] + x, -(middle[1] + y)], lines = []
  for (let k = -2; k <= 2; k++) for (let j = -2; j < 2; j++) {
    lines.push({ line: [at(j * 150, k * 150), at(j * 150 + 150, k * 150)], kind: 'residential' })
    lines.push({ line: [at(k * 150, j * 150), at(k * 150, j * 150 + 150)], kind: 'residential' })
  }
  return settled(lines).parcel
}
const lonLat = (x: number, y: number): [number, number] => { const [lon, lat] = fromUtm(middle[0] + x, middle[1] + y, ZONE); return [lon, lat] }
const conditions = { traffic: { level: 'busy', area: { at: [11.39, 59.125], radiusM: 500 }, trips: { taxi: { label: 'Taxi', leave: 5, from: lonLat(-290, -300), to: lonLat(290, 300) } } } }

const withTrip = (trip: object) => ({ traffic: { ...conditions.traffic, trips: { taxi: { label: 'Taxi', leave: 0, from: lonLat(-290, -300), to: lonLat(290, 300), ...trip } } } })

const open = async (deps: TrafficDeps = { streets: async () => ({ parcels: [town()], foot: [] }) }, saved: unknown = null, currentTime: IsoTimestamp = BEGIN, runtimeConfig: object = conditions) => {
  let state: unknown = saved
  const store: PluginRuntimeStateStore = { load: async () => state, save: async next => { state = structuredClone(next) } }
  const clock = createSimulationClock({ currentTime, updatedAt: BEGIN, paused: true })
  const runtime = await createTrafficRuntimeAdapter(deps).connect({
    sceneId: 'run:traffic' as SceneId, scene: { preparedId: 'town', runtimeConfig } as never, runtimeStateStore: store, sceneClock: clock,
  })
  const told: MarksMoved[] = []
  runtime.subscribe(event => { if (event.type === 'event.emission') for (const message of event.realtimeMessages ?? []) told.push(marksMovedSchema.parse(message.payload)) })
  const advance = async (seconds: number): Promise<void> => {
    const to = { ...clock.read(), currentTime: new Date(Date.parse(currentTime) + seconds * 1_000).toISOString() as IsoTimestamp }
    await runtime.advanceTo!(to)
  }
  const cars = async () => trafficCarsSchema.parse(await runtime.invokeQuery!({ capabilityId: 'world.traffic.cars', input: {} } as never))
  return { runtime, told, advance, cars, state: () => state }
}

describe('traffic in a scene', () => {
  test('cars drive about by themselves, and the scene\'s own car drives the same way each time it is played', async () => {
    const ways: string[] = []
    for (let play = 0; play < 2; play++) {
      const scene = await open()
      await scene.advance(4)
      expect((await scene.cars()).trips).toEqual([{ id: 'taxi', label: 'Taxi', state: 'waiting', problem: null }])
      await scene.advance(30)
      const now = await scene.cars()
      expect(now.state).toBe('driving')
      expect(now.trips[0]!.state).toBe('driving')
      expect(now.marks.length).toBeGreaterThan(5)
      ways.push(JSON.stringify(now.marks))
      await scene.advance(240)
      expect((await scene.cars()).trips[0]!.state).toBe('done')
      expect((await scene.cars()).marks.some(([id]) => id === 'trip:taxi')).toBe(false)
      await scene.runtime.close()
    }
    expect(ways[0]).toBe(ways[1])
  })
  test('a restored scene goes on with its trip where it was, and one that is done does not drive again', async () => {
    const first = await open()
    await first.advance(20)
    const was = (await first.cars()).marks.find(([id]) => id === 'trip:taxi')!
    await first.runtime.close()
    const second = await open(undefined, first.state(), '2026-09-03T18:00:20.000Z' as IsoTimestamp)
    await second.advance(1)
    const now = (await second.cars()).marks.find(([id]) => id === 'trip:taxi')!
    const metres = Math.hypot((now[1] - was[1]) * 57_000, (now[2] - was[2]) * 111_200)
    expect(metres).toBeLessThan(30)
    await second.advance(240)
    await second.runtime.close()
    const third = await open(undefined, second.state(), '2026-09-03T18:04:20.000Z' as IsoTimestamp)
    await third.advance(10)
    expect((await third.cars()).trips[0]!.state).toBe('done')
    await third.runtime.close()
  })
  test('a car with places on its way drives past one and stands at the next as long as it is told, then drives on', async () => {
    const scene = await open(undefined, null, BEGIN, withTrip({ via: [{ at: lonLat(-290, 0) }, { at: lonLat(0, 0), waitS: 60 }] }))
    let past = Infinity, stood = 0, done = false
    for (let second = 1; second <= 400 && !done; second++) {
      await scene.advance(second)
      const now = await scene.cars(), taxi = now.marks.find(([id]) => id === 'trip:taxi')
      done = now.trips[0]!.state === 'done'
      if (taxi === undefined) continue
      const [east, north] = toUtm(taxi[1], taxi[2], ZONE), x = east - middle[0], y = north - middle[1]
      past = Math.min(past, Math.hypot(x + 290, y))
      if (taxi[4] < 0.1 && Math.hypot(x, y) < 30) stood++
    }
    expect(past).toBeLessThan(30)
    expect(stood).toBeGreaterThanOrEqual(58)
    expect(stood).toBeLessThan(75)
    expect(done).toBe(true)
    await scene.runtime.close()
  })
  test('the car a page goes along with is told to the engine, which never takes that one away; a page that looks without riding tells none', async () => {
    const begin = street.begin, told: unknown[] = []
    const begun = spyOn(street, 'begin').mockImplementation(setup => {
      const engine = begin(setup), wake = engine.wake
      return { ...engine, wake: (rings, eyes) => { told.push(eyes?.map(eye => eye.rides)); wake(rings, eyes) } }
    })
    try {
      const scene = await open()
      await scene.advance(2)
      const watch = (input: object) => scene.runtime.invokeQuery!({ capabilityId: 'world.traffic.watch', input } as never), [id] = (await scene.cars()).marks[0]!
      await watch({ watcher: 'one', at: [11.39, 59.125] })
      await watch({ watcher: 'two', at: [11.39, 59.125], mark: id })
      await scene.advance(4)
      expect(told.at(-1)).toEqual([undefined, id])
      await scene.runtime.close()
    } finally { begun.mockRestore() }
  })

  test('people walk about where somebody looks, on the map or from a ride, the same for all who look; where nobody does there are none', async () => {
    // a footway round the block in the middle, 8 m off its streets
    const at = (x: number, y: number): [number, number] => [middle[0] + x, middle[1] + y], corners = [at(8, 8), at(142, 8), at(142, 142), at(8, 142)], name = (p: readonly number[]) => p.map(v => Math.round(v * 100)).join()
    const lines = corners.map((a, k): FootLine => { const b = corners[(k + 1) % 4]!; return { id: [k, 0], a: name(a), b: name(b), line: [a, b], kind: 'path', wide: 2, drawn: 1 } })
    const squares = [...new Set(corners.map(([x, y]) => `${Math.floor(x / 1000)}/${Math.floor(y / 1000)}`))]
    const scene = await open({ streets: async () => ({ parcels: [town()], foot: squares.map(square => ({ square, lines })) }) })
    const watch = (input: object) => scene.runtime.invokeQuery!({ capabilityId: 'world.traffic.watch', input } as never)
    await scene.advance(5)
    expect((await scene.cars()).people).toEqual([])
    await watch({ watcher: 'one', at: lonLat(75, 75), map: 300 })
    await scene.advance(8)
    const seen = (await scene.cars()).people
    expect(seen.length).toBeGreaterThan(1)
    await watch({ watcher: 'two', at: lonLat(60, 60) })
    await scene.advance(9)
    // whoever looks as well meets the same ones, a second further on
    const now = new Map((await scene.cars()).people.map(mark => [mark[0], mark]))
    for (const [id, lon, lat] of seen) expect(metresApart([lon, lat], [now.get(id)![1], now.get(id)![2]])).toBeLessThan(2)
    await scene.runtime.close()
    // it is told to every page
    expect(scene.told.every(message => Array.isArray(message.people))).toBe(true)
  })

  test('roads that cannot be read stop nothing: the scene goes on without traffic, and its status says why', async () => {
    const scene = await open({ streets: async () => { throw new Error('the roads could not be read') } })
    await scene.advance(60)
    expect(await scene.cars()).toMatchObject({ state: 'failed', reason: 'the roads could not be read', marks: [] })
    expect(scene.runtime.health!()[0]!.state).toBe('degraded')
    await scene.runtime.close()
  })
})
