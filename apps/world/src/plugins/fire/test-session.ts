// A scene's fires as tests play them: the runtime as World connects it, a clock moved by hand the way the scene moves it, and the calls and
// units of the other plugin as hand-made objects that carry what Fire reads of them and nothing else. Production code never imports this.
import type { ActorId, CommandEnvelope, IsoTimestamp, ObjectId, OperationalObject, PluginRuntimeRecordingBatch, SceneEvent, SceneId } from '../../core/model/index.ts'
import { createSimulationClock } from '../../core/model/time.ts'
import { recordingSeriesIdFor } from '../../core/model/recording.ts'
import type { PluginRuntimeStateStore } from '../../simulation/protocol.ts'
import { FIRE_IGNITE, fireCapabilities } from '../../engines/fire/laws/capabilities.ts'
import { fireDataOf, fireObjectId, type FireData } from '../../engines/fire/laws/model.ts'
import type { FireSignal } from './recording.ts'
import { createFireRuntimeAdapter } from './runtime.ts'

export const BEGIN = '2026-03-01T10:00:00.000Z' as IsoTimestamp
const beganMs = Date.parse(BEGIN)
export const timeOf = (s: number): IsoTimestamp => new Date(beganMs + s * 1_000).toISOString() as IsoTimestamp

const object = (id: string, label: string, kind: OperationalObject['kind'], more: Partial<OperationalObject>): OperationalObject => ({
  id: id as ObjectId, label, kind, pluginId: 'fieldwork' as OperationalObject['pluginId'], lifecycle: 'active', revision: 0, spatial: { frame: { kind: 'wgs84' } },
  operational: { status: 'open', mode: 'simulated' }, alerts: [], provenance: { source: 'simulator' }, timestamps: { createdAt: BEGIN, updatedAt: BEGIN }, ...more,
})
/** A call of the other plugin. */
export const call = (id: string): OperationalObject => object(id, `Call ${id}`, 'incident', { pluginData: { type: 'task' } })
/** A unit of the other plugin: of a unit type, in a status since a second of the scene, and at a call when it works on one. */
export const unit = (id: string, unitType: string, status: string, sinceS: number, at?: string): OperationalObject => object(id, id.toUpperCase(), 'mobile_entity', {
  operational: { status, mode: 'simulated' }, ...(at === undefined ? {} : { tasking: { currentTaskId: at as ObjectId } }),
  pluginData: { type: 'unit', unitType, phaseSinceMs: beganMs + sceneMs(sinceS) },
})
const sceneMs = (s: number): number => Math.round(s * 1_000)

export interface Opened { readonly saved?: unknown; readonly world?: ReadonlyArray<OperationalObject>; readonly restored?: ReadonlyArray<OperationalObject>; readonly atS?: number; readonly record?: boolean; readonly seed?: string
  /** A clock that runs: ms it has run so far, by the test's own count. Left out: the clock stands and is moved by `advance`. */
  readonly runs?: () => number }

export const openSession = async ({ saved = null, world = [], restored, atS = 0, record = true, seed = 'a scene', runs }: Opened = {}) => {
  let state: unknown = saved, n = 0
  const store: PluginRuntimeStateStore = { load: async () => state, save: async next => { state = structuredClone(next) } }
  const clock = createSimulationClock({ currentTime: timeOf(atS), updatedAt: BEGIN, paused: runs === undefined }, { wallMs: () => Date.now(), monotonicMs: runs ?? (() => 0) })
  const committed = new Map<string, OperationalObject>(world.map(o => [o.id, o]))
  const runtime = await createFireRuntimeAdapter().connect({
    sceneId: 'scene-fire' as SceneId, scene: { preparedId: seed, world: { startsAt: BEGIN }, initialObjects: [], runtimeConfig: {} } as never,
    runtimeStateStore: store, sceneClock: clock, objectById: id => committed.get(id), initialWorldObjects: [...committed.values()],
    ...(restored === undefined ? {} : { initialObjects: restored }), ...(record ? { recording: { pluginId: 'fire', profileId: 'truth' } } : {}),
  })
  const samples: PluginRuntimeRecordingBatch['samples'][number][] = [], descriptors: PluginRuntimeRecordingBatch['descriptors'][number][] = [], shown = new Map<string, OperationalObject>(), told: OperationalObject[] = []
  runtime.subscribe(emission => {
    samples.push(...emission.recording?.samples ?? []); descriptors.push(...emission.recording?.descriptors ?? [])
    for (const event of emission.events) if (event.type === 'object.upserted') { shown.set(event.object.id, event.object); told.push(event.object) }
  })
  /** What the other plugin commits: Fire hears of it as the scene tells every runtime. */
  const commit = async (...objects: OperationalObject[]): Promise<void> => {
    for (const o of objects) committed.set(o.id, o)
    await runtime.observeCommittedEvents(objects.map(o => ({ type: 'object.upserted', object: o }) as unknown as SceneEvent))
  }
  const gone = async (id: string): Promise<void> => { committed.delete(id); await runtime.observeCommittedEvents([{ type: 'object.deleted', objectId: id } as unknown as SceneEvent]) }
  const nowS = (): number => (Date.parse(clock.read().currentTime) - beganMs) / 1_000
  /**
   * So many boundaries of a second, as the scene advances at maximum pace: every runtime is asked for the boundary while the clock
   * still reads the one before, then the clock reads it, then what the others did up to it is committed. `did` says what they did.
   */
  const advance = async (seconds: number, did: (s: number) => ReadonlyArray<OperationalObject> = () => []): Promise<void> => {
    for (let k = 0; k < seconds; k++) {
      const s = nowS() + 1, to = { currentTime: timeOf(s), updatedAt: BEGIN, paused: true }
      await runtime.advanceTo!(to); clock.set(to)
      const done = did(s)
      if (done.length > 0) await commit(...done)
    }
  }
  const ignite = async (input: object): Promise<string | undefined> => {
    let built: { readonly targetObjectIds: ReadonlyArray<ObjectId>; readonly payload: unknown }
    try { built = fireCapabilities.find(c => c.id === FIRE_IGNITE)!.buildCommand!(input) } catch (error) { return (error as { issues: { message: string }[] }).issues.map(issue => issue.message).join('; ') }
    const answer = await runtime.sendCommand({ id: `command:${++n}`, sceneId: 'scene-fire', actorId: 'x' as ActorId, kind: FIRE_IGNITE, ...built, issuedAt: clock.read().currentTime } as unknown as CommandEnvelope, { origin: 'system' })
    return answer.ok ? undefined : answer.reason
  }
  /** What was recorded of a fire's signal, in order: the second of the scene and the value. */
  const recorded = (of: string, signal: FireSignal): ReadonlyArray<readonly [number, number | string | boolean]> =>
    samples.filter(sample => sample.seriesId === recordingSeriesIdFor(fireObjectId(of), signal)).map(sample => [sample.elapsedMs! / 1_000, sample.value] as const)
  const reportOf = (of: string): FireData['report'] | undefined => { const o = shown.get(fireObjectId(of)); return o === undefined ? undefined : fireDataOf(o)!.report }
  return { runtime, clock, commit, gone, advance, ignite, recorded, reportOf, samples, descriptors, shown, told, nowS, state: () => state }
}
export type Session = Awaited<ReturnType<typeof openSession>>
