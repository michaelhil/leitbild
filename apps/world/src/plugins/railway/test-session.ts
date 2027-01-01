// A run as tests play it: the runtime as World connects it, a clock moved by hand, and a person who drives by the desk alone.
import type { ActorId, CommandEnvelope, IsoTimestamp, OperationalObject, SceneId } from '../../core/model/index.ts'
import { createSimulationClock } from '../../core/model/time.ts'
import type { CommandOrigin, PluginRuntimeStateStore } from '../../simulation/protocol.ts'
import { railwayCapabilities } from './capabilities.ts'
import type { Network } from '../../engines/rail/laws/engine/network.ts'
import type { Lines } from '../../engines/rail/laws/line/lines.ts'
import { shapeOf } from '../../engines/rail/laws/line/shape.ts'
import { createRailwayRuntimeAdapter } from './runtime.ts'
import type { DispatcherView, DriverView } from '../../engines/rail/laws/run/views.ts'

export const BEGIN = '2026-09-03T14:00:00.000Z' as IsoTimestamp
/** One line for every scene, whatever the scene calls it. */
export const onlyLine = (net: Network): Lines => { const use = { net, shape: shapeOf('sarpsborg-halden') }; return { edition: 'none', open: async () => use, opened: () => use } }
export interface Played { readonly net: Network; /** Where the lines come from, if not from `net`. */ readonly lines?: Lines; readonly things: ReadonlyArray<OperationalObject> }

export const openSession = async ({ net, things, lines = onlyLine(net) }: Played, saved: unknown = null, currentTime: IsoTimestamp = BEGIN, restored = false, sceneId = 'run:railway') => {
  let state: unknown = saved, n = 0
  const store: PluginRuntimeStateStore = { load: async () => state, save: async next => { state = structuredClone(next) } }
  const clock = createSimulationClock({ currentTime, updatedAt: BEGIN, paused: true })
  const runtime = await createRailwayRuntimeAdapter(lines).connect({
    sceneId: sceneId as SceneId, scene: { preparedId: 'x', world: { startsAt: BEGIN }, initialObjects: things } as never, runtimeStateStore: store, sceneClock: clock, ...(restored ? { initialObjects: things } : {}),
    recording: { pluginId: 'railway', profileId: 'driving' },
  })
  const revisions: number[] = [], samples: string[] = []
  runtime.subscribe(event => { for (const message of event.realtimeMessages ?? []) revisions.push((message.payload as { revision: number }).revision); for (const s of event.recording?.samples ?? []) samples.push(s.seriesId) })
  const tell = async (kind: string, input: object, origin: CommandOrigin = 'person'): Promise<string | undefined> => {
    const { targetObjectIds, payload } = railwayCapabilities.find(c => c.id === `world.railway.${kind}`)!.buildCommand!(input)
    const answer = await runtime.sendCommand({ id: `command:${++n}`, sceneId, actorId: 'x' as ActorId, kind: `world.railway.${kind}`, targetObjectIds, payload, issuedAt: BEGIN } as unknown as CommandEnvelope, { origin })
    return answer.ok ? undefined : answer.reason
  }
  const read = async <T>(id: string, input: object = {}): Promise<T> => await runtime.invokeQuery({ capabilityId: `world.railway.${id}`, input }) as T
  const advance = async (seconds: number): Promise<void> => {
    const to = { ...clock.read(), currentTime: new Date(Date.parse(clock.read().currentTime) + seconds * 1_000).toISOString() as IsoTimestamp }
    clock.set(to); await runtime.advanceTo!(to)
  }
  return { runtime, tell, read, advance, revisions, samples, clock, state: () => state }
}
export type Session = Awaited<ReturnType<typeof openSession>>
export const dispatcherOf = (r: Session, holder?: string) => r.read<DispatcherView>('dispatcher', holder === undefined ? {} : { holder })
export const driverOf = (r: Session, train: string, holder?: string) => r.read<DriverView>('driver', { train, ...(holder === undefined ? {} : { holder }) })

/** One second of a person at the handle, who knows what the desk shows and no more. */
export const driveASecond = async (r: Session, train: string, holder: string): Promise<DriverView> => {
  const v = await driverOf(r, train, holder), red = v.lamps.main?.aspect === 'stop' ? v.lamps.main.size : 0, want = red > 0.5 ? 0 : red > 0.35 ? 12 : red > 0 ? 28 : v.stop.shows === 0 ? 28 : v.limitKmh - 4
  const notch = v.stop.state === 'warns' ? -5 : want === 0 && v.speedKmh < 8 ? -3 : v.speedKmh > want + (red > 0.2 ? 6 : 40) ? -5 : v.speedKmh > want + 4 ? -3 : v.speedKmh < want - 4 ? (want < 30 ? 2 : 4) : 0
  if (notch !== v.notch) await r.tell('handle.set', { train, notch, holder })
  else if (v.awake === 'warns') await r.tell('awake.press', { train, holder })
  await r.advance(1)
  return v
}
