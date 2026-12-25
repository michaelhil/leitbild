// The vessels of a scene as World connects them, with a clock moved by hand.
import type { IsoTimestamp, OperationalObject, SceneId } from '../../core/model/index.ts'
import { createSimulationClock } from '../../core/model/time.ts'
import type { CommandOrigin, PluginRuntimeEvent, PluginRuntimeStateStore } from '../../simulation/protocol.ts'
import { MARITIME_VESSELS, maritimeCommandId, type MaritimeOrder } from './capabilities.ts'
import { createMaritimeRuntimeAdapter } from './runtime.ts'

export const BEGIN = '2026-06-15T08:00:00.000Z' as IsoTimestamp
export interface Told { readonly id: string; readonly label: string; readonly at: readonly [number, number]; readonly heading: number; readonly knots: number; readonly does: string; readonly berth: string; readonly guided: boolean; readonly why?: string; readonly waits?: string; readonly hand?: { readonly by: string; readonly course: number; readonly knots: number; readonly mine: boolean }; readonly metresToGo?: number; readonly thereAbout?: string; readonly leaves?: string }

export const openSession = async (things: ReadonlyArray<OperationalObject>, kept?: { readonly state: unknown; readonly at: IsoTimestamp; readonly objects: ReadonlyArray<OperationalObject> }) => {
  let state: unknown = kept?.state ?? null
  const store: PluginRuntimeStateStore = { load: async () => state, save: async next => { state = structuredClone(next) } }, clock = createSimulationClock({ currentTime: kept?.at ?? BEGIN, updatedAt: BEGIN, paused: true })
  const runtime = await createMaritimeRuntimeAdapter().connect({ sceneId: 'run:maritime' as SceneId, scene: { preparedId: 'x', world: { startsAt: BEGIN }, initialObjects: things } as never, runtimeStateStore: store, sceneClock: clock, ...(kept === undefined ? {} : { initialObjects: kept.objects }) })
  const events: PluginRuntimeEvent[] = []
  runtime.subscribe(event => { events.push(...event.events) })
  const advance = async (seconds: number): Promise<void> => {
    const to = { ...clock.read(), currentTime: new Date(Date.parse(clock.read().currentTime) + seconds * 1_000).toISOString() as IsoTimestamp }
    clock.set(to); await runtime.advanceTo!(to)
  }
  let n = 0
  /** Why not, or nothing. */
  const order = async (kind: MaritimeOrder, input: object, origin?: CommandOrigin): Promise<string | undefined> => {
    const answer = await runtime.sendCommand({ id: `c${++n}`, sceneId: 'run:maritime', kind: maritimeCommandId(kind), payload: { vessel: 'ferry', ...input } } as never, origin === undefined ? {} : { origin })
    return answer.ok ? undefined : answer.reason
  }
  return { runtime, clock, events, advance, order, vessels: async (holder?: string) => (await runtime.invokeQuery({ capabilityId: MARITIME_VESSELS, input: holder === undefined ? {} : { holder } }) as { vessels: Told[] }).vessels, state: () => state, objects: async () => (await runtime.getSnapshot()).objects }
}
