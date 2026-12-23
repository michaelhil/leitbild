// The traffic of a scene: the street engine (@leitbild/street) stepped ten times a second of scene time, and told once a second to every
// page that watches as marks that move (core/plugins/moving-marks.ts). It makes no objects, and a fault of its own never stops a scene:
// it connects at once, reads its roads meanwhile, and without them there is no traffic, which its status says.
import { fromUtm, network, people, street, toUtm, type At, type Box, type Input, type People, type Row, type Stepper, type Walking } from '@leitbild/street'
import { ZONE } from '@leitbild/street/map'
import { nowIso, type OperationalObject } from '../../core/model/index.ts'
import { MARKS_MOVED, marksWatchSchema, WATCH_MS, type MarksMoved, type MovingMark } from '../../core/plugins/moving-marks.ts'
import type { PluginRuntimeAdapter, PluginRuntimeEventHandler } from '../../simulation/protocol.ts'
import { TRAFFIC_CARS, TRAFFIC_WATCH, trafficCapabilities } from './capabilities.ts'
import { LEVELS, trafficConditionsSchema, trafficPluginId, trafficRuntimeId, trafficStateSchema, tripMarkId, type TrafficState } from './model.ts'
import { ROAD_MAP, readOver, streetsOver, type StreetMap } from './roads.ts'
import { createUnits } from './units.ts'

const STEP_MS = Math.round(street.step * 1_000)
/** ms: how often it looks at the scene's clock, how long one round of steps may take before the server goes on, how often the pages are told. */
const LOOK_MS = 100, ROUND_MS = 25, TELL_MS = 1_000, REST_MS = 3_000
/** ms of scene time: further behind than this only the trips drive on, which costs next to nothing; the rest is spread anew when it is near again. */
const FAR_MS = 60_000
/** ms of scene time a trip's car stands where it arrived. */
const STANDS_MS = 10_000
/** m */
const CAR_LENGTH = 4.5
/** m from a place a trip drives past at which it is sent on to the next: before it brakes much. */
const PASSES = 25
/** m round whoever looks from near by within which no car comes or goes: as far as the ride along shows them. The page is believed for this long, ms. */
const LOOKS = 450, LOOK_LASTS_MS = 3 * WATCH_MS, LOOKERS = 50

/** People: m about a ride within which they walk, as far as it shows them; so many on a kilometre of footway, as in Synergon; never more than so
 *  many about all who look; so many new lines looked at in a step, and handed over at once. */
const WALKS = 250, FOLK = { perKm: 5, most: 160, looks: 100 }, LINES = 150

export interface TrafficDeps {
  readonly streets: (east: number, north: number, radius: number) => Promise<StreetMap>
}
const published: TrafficDeps = { streets: (east, north, radius) => streetsOver(readOver(ROAD_MAP), east, north, radius) }

type TripState = { readonly state: 'waiting' } | { readonly state: 'driving'; readonly leg: number; readonly arrivedAtMs?: number; readonly waitMs?: number } | { readonly state: 'done'; readonly problem?: string }

export const createTrafficRuntimeAdapter = (deps: TrafficDeps = published): PluginRuntimeAdapter => ({
  id: trafficRuntimeId, version: '1.0.0', pluginId: trafficPluginId, clock: 'simulation', capabilities: trafficCapabilities,
  connect: async config => {
    const settings = trafficConditionsSchema.parse(config.scene.runtimeConfig).traffic
    const clock = config.sceneClock
    if (clock === undefined) throw new Error('Traffic steps at its scene\'s clock, and this one has none')
    const raw = await config.runtimeStateStore?.load() ?? null
    const saved: TrafficState | undefined = raw === null ? undefined : trafficStateSchema.parse(raw)
    const nowMs = (): number => Date.parse(clock.read().currentTime)
    const beganAtMs = saved?.beganAtMs ?? nowMs()
    const middle = settings === undefined ? [0, 0] as const : toUtm(settings.area.at[0], settings.area.at[1], ZONE)
    const radius = settings?.area.radiusM ?? 0
    const trips = new Map(Object.entries(settings?.trips ?? {}).sort(([a], [b]) => a < b ? -1 : 1))
    const labels = Object.fromEntries([...trips].map(([id, trip]) => [tripMarkId(id), trip.label ?? 'Car']))
    const tripStates = new Map<string, TripState>([...trips.keys()].map(id => [id, saved?.trips[id] === 'done' ? { state: 'done' } : { state: 'waiting' }]))
    /** Which way true north lies on the map's grid, rad from east. */
    const north = ((): number => {
      if (settings === undefined) return Math.PI / 2
      const up = toUtm(settings.area.at[0], settings.area.at[1] + 0.001, ZONE)
      return Math.atan2(up[1] - middle[1], up[0] - middle[0])
    })()
    /** Where each trip drives, one place after the other, and how long it stands at each, ms. */
    const legs = new Map([...trips].map(([id, trip]) => [id, [...trip.via, { at: trip.to, waitS: STANDS_MS / 1_000 }].map(({ at, waitS }) => ({ to: toUtm(at[0], at[1], ZONE), waitMs: waitS * 1_000 }))]))
    /** Who looks from near by, where, and until when that holds (wall time). */
    const lookers = new Map<string, { readonly east: number; readonly north: number; readonly rides?: string; readonly map?: number; readonly untilMs: number }>()
    const units = createUnits({ at: middle, radius })
    const handlers = new Set<PluginRuntimeEventHandler>()
    let atMs = saved?.atMs ?? beganAtMs, engine: Stepper | undefined, folk: People | undefined, rows: ReadonlyArray<Row> = [], said: Input[] = [], closed = false, failed: string | undefined
    let marks: MovingMark[] = [], walking: MovingMark[] = [], toldAt = 0, lastGoodAt = nowIso(), full: boolean | undefined, places: TrafficState['trips'] = { ...saved?.trips }, drivenS = 0

    const fail = (error: unknown): void => {
      failed = error instanceof Error ? error.message : String(error)
      engine = undefined; marks = []; walking = []
      console.error(`traffic: ${failed}`)
      tell()
    }
    /** Runs what the scene must never stop for. */
    const safely = (work: () => void): void => { if (failed !== undefined) return; try { work() } catch (error) { fail(error) } }

    const tell = (): void => {
      const at = nowIso(), payload: MarksMoved = { pluginId: trafficPluginId, at, marks, people: walking, labels }
      toldAt = Date.now()
      for (const handler of handlers) handler({ type: 'event.emission', runtimeId: trafficRuntimeId, events: [], emittedAt: at, realtimeMessages: [{ type: MARKS_MOVED, at, payload }] })
    }

    const sendTo = (id: string, leg: number): void => {
      said.push({ thing: tripMarkId(id), word: 'send', with: { to: legs.get(id)![leg]!.to }, key: id })
      tripStates.set(id, { state: 'driving', leg })
    }
    const begin = (S: Stepper, id: string, at: readonly [number, number], yaw: number, leg: number, waitMs?: number): void => {
      const refused = S.edited({ id: tripMarkId(id), at: { east: at[0], north: at[1], yaw }, length: CAR_LENGTH })
      if (refused !== undefined) { tripStates.set(id, { state: 'done', problem: refused }); return }
      if (waitMs === undefined) sendTo(id, leg)
      else tripStates.set(id, { state: 'driving', leg, arrivedAtMs: atMs, waitMs })
    }
    /** The scene's own cars: each drives off at its moment, and is gone a little after it has arrived. */
    const tendTrips = (S: Stepper): void => {
      for (const [id, trip] of trips) {
        const now = tripStates.get(id)!
        if (now.state === 'waiting' && atMs >= beganAtMs + trip.leave * 1_000) {
          const from = toUtm(trip.from[0], trip.from[1], ZONE), { to } = legs.get(id)![0]!, was = saved?.trips[id]
          if (was !== undefined && was !== 'done') begin(S, id, [was.east, was.north], was.yaw, Math.min(was.leg, legs.get(id)!.length - 1), was.waitMs)
          else begin(S, id, from, Math.atan2(to[1] - from[1], to[0] - from[0]), 0)
        } else if (now.state === 'driving' && now.arrivedAtMs !== undefined && atMs >= now.arrivedAtMs + (now.waitMs ?? 0)) {
          if (now.leg + 1 < legs.get(id)!.length) sendTo(id, now.leg + 1)
          else { S.edited({ id: tripMarkId(id), removed: true }); tripStates.set(id, { state: 'done' }) }
        }
      }
    }
    /** Which traffic is about: all of it, or the trips alone while it is far behind. */
    let looked = ''
    const spread = (S: Stepper, all: boolean): void => {
      for (const [who, { untilMs }] of lookers) if (untilMs < Date.now()) lookers.delete(who)
      const eyes = [...lookers.values()].filter(({ map }) => map === undefined).map(({ east, north, rides }) => ({ east, north, radius: LOOKS, ...(rides === undefined ? {} : { rides }) }))
      const grounds = all ? [...lookers.values()].map(({ east, north, map }) => ({ east, north, radius: map ?? WALKS })) : [], key = JSON.stringify([eyes, grounds])
      if (all === full && key === looked) return
      full = all; looked = key
      folk?.wake(grounds)
      // On the map a dot fades in and out wherever it comes and goes; only who looks from near by would see a car do it.
      S.wake(all ? [{ east: middle[0], north: middle[1], radius, sight: 0 }] : [], eyes)
    }
    const markOf = (id: string, at: At, speed: number): MovingMark => {
      const [lon, lat] = fromUtm(at.east, at.north, ZONE), heading = (((north - at.yaw) * 180 / Math.PI) % 360 + 360) % 360
      return [id, +lon.toFixed(7), +lat.toFixed(7), +heading.toFixed(1), +speed.toFixed(2)]
    }
    /** A step of the people, with the cars where they were after the last; what the cars must be told of comes back. */
    let about: ReadonlyArray<Walking> = []
    const walk = (vehicles: ReadonlyArray<Box>): Box[] => {
      if (folk === undefined || lookers.size === 0 && about.length === 0) return []
      const cars = [...rows.map(([, at, [speed = 0]]) => ({ at, speed })), ...vehicles.map(({ at, speed, long, road }) => ({ at, speed, half: long / 2, ...(road?.way === undefined ? {} : { way: road.way }) }))]
      about = folk.step(cars, vehicles.filter(({ speed }) => speed < 0.5))
      return folk.boxes()
    }
    /** Steps towards a moment of the scene, for ROUND_MS at most; whether it is there. */
    const round = (S: Stepper, targetMs: number): boolean => {
      const until = performance.now() + ROUND_MS
      let stepped = false
      spread(S, targetMs - atMs <= FAR_MS)
      while (atMs + STEP_MS <= targetMs && performance.now() < until) {
        tendTrips(S)
        const inputs = said; said = []
        const vehicles = full === true ? units.boxes(atMs) : []
        const out = S.step(inputs, [...vehicles, ...walk(vehicles)])
        atMs += STEP_MS; drivenS += STEP_MS / 1_000; rows = out.rows; stepped = true
        for (const answer of out.answers) if (answer.refused !== undefined && answer.key !== undefined) {
          S.edited({ id: tripMarkId(answer.key), removed: true })
          tripStates.set(answer.key, { state: 'done', problem: answer.refused })
        }
        for (const fact of out.facts) {
          const id = fact.car.startsWith('trip:') ? fact.car.slice(5) : undefined
          const now = id === undefined ? undefined : tripStates.get(id)
          if (id !== undefined && fact.what === 'arrived' && now?.state === 'driving') tripStates.set(id, { state: 'driving', leg: now.leg, arrivedAtMs: atMs, waitMs: legs.get(id)![now.leg]!.waitMs })
        }
        for (const [mark, at] of rows) {
          const id = mark.startsWith('trip:') ? mark.slice(5) : undefined, now = id === undefined ? undefined : tripStates.get(id)
          if (id === undefined || now?.state !== 'driving' || now.arrivedAtMs !== undefined) continue
          const { to, waitMs } = legs.get(id)![now.leg]!
          if (waitMs === 0 && now.leg + 1 < legs.get(id)!.length && Math.hypot(at.east - to[0], at.north - to[1]) < PASSES) sendTo(id, now.leg + 1)
        }
      }
      if (stepped) {
        places = {}
        walking = about.map(({ id, at, speed }) => markOf(id, at, speed))
        for (const [id, now] of tripStates) if (now.state === 'done') places[id] = 'done'
        marks = rows.filter(([id]) => !(id.startsWith('trip:') && tripStates.get(id.slice(5))?.state === 'done')).map(([id, at, [speed = 0]]): MovingMark => {
          const trip = id.startsWith('trip:') ? tripStates.get(id.slice(5)) : undefined
          if (trip?.state === 'driving') places[id.slice(5)] = { ...at, leg: trip.leg, ...(trip.arrivedAtMs === undefined ? {} : { waitMs: Math.max(0, trip.arrivedAtMs + (trip.waitMs ?? 0) - atMs) }) }
          return markOf(id, at, speed)
        })
        lastGoodAt = nowIso()
      }
      return atMs + STEP_MS > targetMs
    }

    const load = async (): Promise<void> => {
      if (settings === undefined) return
      const { parcels, foot } = await deps.streets(middle[0], middle[1], radius)
      if (closed) return
      const { perKm, most } = LEVELS[settings.level]
      const S = street.begin({ roads: network(), seed: config.scene.preparedId, cars: 0, perKm, most, things: [] })
      for (const parcel of parcels) {
        S.fill(parcel)
        // The server goes on between two parts.
        await new Promise(resolve => setTimeout(resolve, 0))
        if (closed) return
      }
      const E = people({ seed: config.scene.preparedId, ...FOLK })
      for (const { square, lines } of foot) for (let k = 0; k === 0 || k < lines.length; k += LINES) {
        E.fill(square, lines.slice(k, k + LINES), k + LINES >= lines.length)
        await new Promise(resolve => setTimeout(resolve, 0))
        if (closed) return
      }
      folk = E; engine = S
    }
    const loaded = load().catch(fail)

    const interval = settings === undefined ? undefined : setInterval(() => safely(() => {
      const S = engine
      if (S === undefined || closed) return
      const moved = !clock.read().paused || atMs + STEP_MS <= nowMs()
      if (moved) round(S, nowMs())
      // While the scene stands still, now and then: a page that opens meanwhile sees the cars where they stand.
      if (Date.now() - toldAt >= (moved ? TELL_MS : REST_MS)) tell()
    }), LOOK_MS)
    const hear = (objects: ReadonlyArray<OperationalObject>): void => safely(() => { for (const object of objects) units.hear(object, nowMs()) })
    hear(config.initialWorldObjects ?? [])
    const checkpoint = async (): Promise<void> => { if (settings !== undefined) await config.runtimeStateStore?.save({ beganAtMs, atMs, trips: places } satisfies TrafficState) }

    return {
      getSnapshot: async () => ({ sceneId: config.sceneId, objects: [], capturedAt: nowIso() }),
      subscribe: handler => { handlers.add(handler); return () => { handlers.delete(handler) } },
      sendCommand: async command => ({ ok: false, commandId: command.id, rejectedAt: nowIso(), reason: `Traffic has no command ${command.kind}` }),
      invokeQuery: async query => {
        if (query.capabilityId === TRAFFIC_WATCH) {
          const { watcher, at, mark, map } = marksWatchSchema.parse(query.input), [east, north] = toUtm(at[0], at[1], ZONE)
          if (lookers.has(watcher) || lookers.size < LOOKERS) lookers.set(watcher, { east, north, ...(mark === undefined ? {} : { rides: mark }), ...(map === undefined ? {} : { map }), untilMs: Date.now() + LOOK_LASTS_MS })
          return {}
        }
        if (query.capabilityId !== TRAFFIC_CARS) throw new Error(`Traffic has no query ${query.capabilityId}`)
        return {
          state: failed !== undefined ? 'failed' : engine === undefined && settings !== undefined ? 'loading' : 'driving', reason: failed ?? null, marks, people: walking, labels,
          trips: [...tripStates].map(([id, now]) => ({ id, label: labels[tripMarkId(id)]!, state: now.state, problem: now.state === 'done' ? now.problem ?? null : null })),
          cleared: engine?.cleared() ?? 0, drivenS,
        }
      },
      observeInitialSnapshot: async objects => { hear(objects) },
      observeCommittedEvents: async events => {
        if (settings === undefined) return
        safely(() => {
          for (const event of events) {
            if (event.type === 'object.upserted') units.hear(event.object, nowMs())
            else if (event.type === 'object.deleted') units.forget(event.objectId)
          }
        })
      },
      // Its own interval follows the clock, whatever it is set to.
      setClock: async () => {},
      advanceTo: async to => {
        await loaded
        const targetMs = Date.parse(to.currentTime)
        while (!closed && engine !== undefined) {
          let there = true
          safely(() => { there = round(engine!, targetMs) })
          if (there) break
          await new Promise(resolve => setTimeout(resolve, 0))
        }
      },
      checkpoint,
      health: () => [{
        runtimeId: trafficRuntimeId, state: failed === undefined ? 'ready' : 'degraded', failureCount: failed === undefined ? 0 : 1, lastSuccessfulInteractionAt: lastGoodAt,
        ...(failed === undefined ? {} : { lastFailure: { at: lastGoodAt, operation: 'traffic', message: failed } }),
      }],
      close: async () => { closed = true; clearInterval(interval); await checkpoint(); handlers.clear() },
    }
  },
})
