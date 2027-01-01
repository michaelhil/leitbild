import { z } from 'zod'
import { geoPointFromLonLat, nowIso, type OperationalObject } from '../../core/model/index.ts'
import { defineSimulationQueryCapability } from '../../simulation/capabilities.ts'
import type { PluginRuntimeAdapter, PluginRuntimeEventHandler, PluginRuntimeHealth } from '../../simulation/protocol.ts'
import { machineDataSchema, outlineSchema, placeAddress, placeViewSchema, sharedPlacePluginId, sharedPlaceRuntimeId, type MachineState, type Outline, type PlaceAddresses, type PlaceView, type TaskState, taskDataSchema } from '../../engines/quarry/laws/model.ts'
import { taskAfter } from '../../engines/quarry/laws/task.ts'
import { isTask } from './ui-plugin.ts'

/** How often the place is asked, and how long it may take to answer. */
const ASKED_EVERY_MS = 1_000
const PATIENCE_MS = 5_000
/** Not heard for this long, a machine's position is shown as old. */
const STALE_AFTER_MS = 10_000

const viewCapability = defineSimulationQueryCapability({
  id: 'world.shared-place.view',
  title: 'Find the 3D page of a shared place',
  description: 'The address of the 3D page of the place this scene shows, and why nothing is heard from the place now, if so. Reads only.',
  input: z.object({}).strict(),
  output: placeViewSchema,
})

/** Where the program and its page are, from the server's settings; null where none is set up. */
export const placeAddressesFromEnv = (env: Readonly<Record<string, string | undefined>> = process.env): PlaceAddresses | null => {
  const program = env.LEITBILD_PLACES_URL, page = env.LEITBILD_PLACES_PAGE
  if (program === undefined && page === undefined) return null
  return { program: z.url().parse(program).replace(/\/$/, ''), page: z.url().parse(page) }
}

export type AskPlace = (address: string) => Promise<Outline>
const askOverHttp: AskPlace = async address => {
  const response = await fetch(address, { signal: AbortSignal.timeout(PATIENCE_MS) })
  if (!response.ok) throw new Error(`The place answered ${response.status}`)
  return outlineSchema.parse(await response.json())
}

/** A machine's object with what the place says of it now; the same object when nothing has changed. */
export const withState = (object: OperationalObject, state: MachineState): OperationalObject => {
  const data = machineDataSchema.parse(object.pluginData), { at, heading, ...rest } = state
  const point = geoPointFromLonLat(...at), was = object.spatial.position
  const still = was !== undefined && was.headingDeg === heading && was.point.coordinates[0] === at[0] && was.point.coordinates[1] === at[1]
  if (still && JSON.stringify(data.state) === JSON.stringify(rest) && Date.now() - Date.parse(was.observedAt) < STALE_AFTER_MS / 2) return object
  const now = nowIso()
  return {
    ...object,
    revision: object.revision + 1,
    spatial: { ...object.spatial, position: { point, headingDeg: heading, observedAt: now, staleAfterMs: STALE_AFTER_MS } },
    timestamps: { ...object.timestamps, updatedAt: now },
    pluginData: { ...data, state: rest },
  }
}

const machineOf = (object: OperationalObject, machines: Outline['machines']): MachineState => {
  const { machine } = machineDataSchema.parse(object.pluginData), state = machines[machine]
  if (state === undefined) throw new Error(`The place has no machine ${machine}`)
  return state
}
const positionOf = (object: OperationalObject): [number, number] => {
  const [lon, lat] = object.spatial.position!.point.coordinates
  return [lon!, lat!]
}
/** The task's object as it now stands; the same object when nothing has changed. */
const withTask = (object: OperationalObject, state: TaskState | undefined): OperationalObject => {
  const data = taskDataSchema.parse(object.pluginData)
  if (state === undefined || JSON.stringify(data.state) === JSON.stringify(state)) return object
  return { ...object, revision: object.revision + 1, timestamps: { ...object.timestamps, updatedAt: nowIso() }, pluginData: { ...data, state } }
}

export const createSharedPlaceRuntimeAdapter = (config: { readonly addresses?: PlaceAddresses | null; readonly ask?: AskPlace } = {}): PluginRuntimeAdapter => ({
  id: sharedPlaceRuntimeId,
  version: '1.0.0',
  pluginId: sharedPlacePluginId,
  clock: 'live',
  capabilities: [viewCapability],
  connect: async ({ sceneId, scene, initialObjects }) => {
    const addresses = config.addresses === undefined ? placeAddressesFromEnv() : config.addresses
    const ask = config.ask ?? askOverHttp
    const objects = new Map((initialObjects ?? scene.initialObjects).filter(object => object.pluginId === sharedPlacePluginId).map(object => [object.id, object]))
    const places = [...new Set([...objects.values()].map(object => (isTask(object) ? taskDataSchema : machineDataSchema).parse(object.pluginData).place))]
    const [place] = places
    if (place === undefined || places.length > 1) throw new Error('A scene shows the machines of exactly one shared place')
    if ([...objects.values()].filter(isTask).length > 1) throw new Error('A scene has at most one task at its shared place')
    const address = addresses && placeAddress(addresses, place, sceneId)
    const page = addresses && new URL(addresses.page)
    page?.searchParams.set('place', place)
    page?.searchParams.set('with', sceneId)
    // the drivers and the view from above see the task's place too, by the same numbers it is counted by
    const task = [...objects.values()].find(isTask)
    if (task !== undefined) page?.searchParams.set('tip', [...positionOf(task), taskDataSchema.parse(task.pluginData).withinM].join(','))
    const handlers = new Set<PluginRuntimeEventHandler>()
    let health: PluginRuntimeHealth = { runtimeId: sharedPlaceRuntimeId, state: 'ready', failureCount: 0, lastSuccessfulInteractionAt: nowIso() }
    let closed = false
    let paused = false
    /** When the place was last heard (performance.now), as long as it is heard; what happens in a silence is not counted. */
    let heard: number | undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    const hear = async (): Promise<void> => {
      try {
        if (address === null) throw new Error('This server has no shared places (LEITBILD_PLACES_URL and LEITBILD_PLACES_PAGE are not set)')
        const { machines } = await ask(address)
        if (closed) return
        const now = performance.now(), seconds = heard === undefined ? 0 : (now - heard) / 1000
        heard = now
        const changed: OperationalObject[] = []
        // Until somebody opens the place it has no machines: they stand where the scene puts them.
        if (Object.keys(machines).length > 0) for (const object of objects.values()) {
          const next = isTask(object) ? withTask(object, taskAfter(taskDataSchema.parse(object.pluginData), positionOf(object), machines, seconds)) : withState(object, machineOf(object, machines))
          if (next === object) continue
          objects.set(next.id, next)
          changed.push(next)
        }
        const at = nowIso()
        health = { ...health, state: 'ready', lastSuccessfulInteractionAt: at }
        if (changed.length === 0) return
        const events = changed.map(object => ({ type: 'object.upserted' as const, object, at, provenance: object.provenance, history: 'snapshot-only' as const }))
        for (const handler of handlers) handler({ type: 'event.emission', runtimeId: sharedPlaceRuntimeId, emittedAt: at, events })
      } catch (error) {
        heard = undefined
        health = { ...health, state: 'degraded', failureCount: health.failureCount + 1, lastFailure: { at: nowIso(), operation: 'ask', message: error instanceof Error ? error.message : String(error) } }
      }
    }
    const goOn = async (): Promise<void> => {
      await hear()
      if (!closed && address !== null) timer = setTimeout(goOn, ASKED_EVERY_MS)
    }
    timer = setTimeout(goOn, 0)

    return {
      getSnapshot: async () => ({ sceneId, objects: [...objects.values()], capturedAt: nowIso() }),
      subscribe: handler => {
        handlers.add(handler)
        return () => { handlers.delete(handler) }
      },
      sendCommand: async command => ({ ok: false, commandId: command.id, rejectedAt: nowIso(), reason: 'The machines of a shared place are driven in its 3D page' }),
      invokeQuery: async ({ capabilityId }): Promise<PlaceView> => {
        if (capabilityId !== viewCapability.id) throw new Error(`Unknown shared-place query: ${capabilityId}`)
        return { page: page?.href ?? null, trouble: health.state === 'ready' ? null : health.lastFailure!.message, paused }
      },
      observeCommittedEvents: async events => {
        for (const event of events) if (event.type === 'object.deleted') objects.delete(event.objectId)
      },
      // The place keeps its own time: World's pause does not reach it, and the panel says so (ui/PlacePanel.svelte).
      setClock: async clock => { paused = clock.paused },
      health: () => [health],
      close: async () => {
        closed = true
        clearTimeout(timer)
        handlers.clear()
      },
    }
  },
})
