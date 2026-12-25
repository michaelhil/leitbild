// The vessels of a scene: each sails its route by the sea package's law (@leitbild/sea, passage.ts), ten steps to a second of scene time. They are
// objects of the scene, told about once a second for the map, and written into its record whenever what one does changes.
import { begins, KNOT, MISSES, ONLY_GUIDED, sailOn, STEP, toGo, type Voyage } from '@leitbild/sea'
import { geoJsonLineStringSchema, geoPointFromLonLat, meters, nowIso, type IsoTimestamp, type OperationalObject } from '../../core/model/index.ts'
import type { PluginRuntimeAdapter, PluginRuntimeEvent, PluginRuntimeEventHandler } from '../../simulation/protocol.ts'
import { createSceneStepper } from '../../simulation/scene-stepper.ts'
import { MARITIME_VESSELS, maritimeCapabilities } from './capabilities.ts'
import { maritimePluginId, maritimeRuntimeId, placeOf, sailingOf, savedRun, vesselDataOf, type RunState, type Sailing, type VesselData } from './model.ts'

const STEP_MS = Math.round(STEP * 1_000)

const vesselsOf = (objects: Iterable<OperationalObject>): Map<string, Sailing> => new Map([...objects].flatMap(object => { const data = vesselDataOf(object); return data === undefined ? [] : [[object.id, sailingOf(data.settings)] as const] }))

/** What a vessel does, in the words of its object. A vessel lies only at a berth, and stops only on its way into one. */
const nowOf = ({ settings }: VesselData, { f, route }: Sailing, v: Voyage): VesselData['now'] => {
  const { is } = v.does, at = is === 'lies' || is === 'guided-out' ? v.at : toGo(f, route, v)?.berth ?? v.at + v.way
  return { does: is, berth: settings.route[at]!.berth!.name, astern: v.ends < 0, ...(v.does.is === 'stopped' ? { why: v.does.why } : {}) }
}

/** The object of a vessel where its voyage has it. */
const objectAt = (object: OperationalObject, data: VesselData, sailing: Sailing, v: Voyage): OperationalObject => {
  const at = nowIso(), { lon, lat } = placeOf(sailing, v.m), now = nowOf(data, sailing, v), goes = toGo(sailing.f, sailing.route, v), n = data.settings.route.length
  const points = v.way === 1 ? data.settings.route : [...data.settings.route].reverse()
  return {
    ...object, revision: object.revision + 1, timestamps: { ...object.timestamps, updatedAt: at }, pluginData: { ...data, now },
    operational: { ...object.operational, status: now.does },
    spatial: {
      frame: object.spatial.frame,
      position: { point: geoPointFromLonLat(lon, lat), headingDeg: v.m.heading, speedMps: Math.abs(v.m.speed), accuracyM: meters(1), observedAt: at },
      ...(goes === undefined ? {} : { route: {
        planned: geoJsonLineStringSchema.parse({ type: 'LineString', coordinates: points.map(point => point.at) }), etaSeconds: Math.round(goes.seconds), source: 'simulator' as const,
        // the next point of the way it goes, from which on the map draws what is left
        progress: { segmentIndex: v.way === 1 ? v.at + 1 : n - v.at, remainingDistanceM: meters(goes.metres), updatedAt: at },
      } }),
    },
  }
}

export const createMaritimeRuntimeAdapter = (): PluginRuntimeAdapter => ({
  id: maritimeRuntimeId, version: '1.0.0', pluginId: maritimePluginId, clock: 'simulation', capabilities: maritimeCapabilities,
  refuseRestore: ({ objects, runtimeState }) => {
    const odd = objects.find(object => vesselDataOf(object) === undefined)
    if (odd !== undefined) throw new Error(`what is kept of ${odd.id} is not how a vessel is kept now`)
    const vessels = vesselsOf(objects); if (vessels.size > 0) savedRun(vessels, runtimeState)
  },
  connect: async config => {
    const clock = config.sceneClock
    if (clock === undefined) throw new Error('Vessels sail by their scene\'s clock, and this one has none')
    const objects = new Map((config.initialObjects ?? config.scene.initialObjects).filter(o => o.pluginId === maritimePluginId).map(o => [o.id, o])), vessels = vesselsOf(objects.values()), asOpened = new Map(objects)
    const kept = vessels.size === 0 || config.initialObjects === undefined ? undefined : savedRun(vessels, await config.runtimeStateStore?.load())
    const voyages = new Map([...vessels].map(([id, { f, route }]) => [id, kept?.voyages[id] ?? begins(f, route)]))
    let atMs = kept?.atMs ?? 0, pending: PluginRuntimeEvent[] = []
    const handlers = new Set<PluginRuntimeEventHandler>()
    const upsert = (id: string, history: 'record' | 'snapshot-only'): PluginRuntimeEvent => {
      const was = objects.get(id as OperationalObject['id'])!, object = objectAt(was, vesselDataOf(was)!, vessels.get(id)!, voyages.get(id)!)
      objects.set(object.id, object)
      return { type: 'object.upserted', object, history, at: object.timestamps.updatedAt, provenance: { source: 'simulator', adapterId: maritimeRuntimeId } as PluginRuntimeEvent['provenance'] }
    }
    /** One step of the law; the vessels that now do something else. */
    const step = (): string[] => {
      const others: string[] = []
      for (const [id, { f, route }] of vessels) {
        const was = voyages.get(id)!, next = sailOn(f, route, was)
        voyages.set(id, next)
        if (next.does.is !== was.does.is) others.push(id)
      }
      atMs += STEP_MS
      return others
    }
    // A server that died saved the run up to ten seconds before the scene's own record. What the record already has is not told again, and what it lacks is told now.
    if (kept !== undefined) while (Date.parse(config.scene.world.startsAt) + atMs + STEP_MS <= Date.parse(clock.read().currentTime)) step()
    for (const [id, v] of voyages) {
      const event = upsert(id, 'record'), was = vesselDataOf(asOpened.get(id as OperationalObject['id'])!)!.now
      if (v.does.is !== was.does) pending.push(event)
    }
    const stepper = createSceneStepper<RunState>({
      runtimeId: maritimeRuntimeId, label: 'The vessels', clock, startsAt: config.scene.world.startsAt, stepMs: STEP_MS, reachedMs: () => atMs,
      step: () => { for (const id of step()) pending.push(upsert(id, 'record')) },
      tell: () => {
        if (handlers.size === 0) return
        const events = [...pending, ...[...voyages].filter(([, v]) => v.m.speed !== 0).map(([id]) => upsert(id, 'snapshot-only'))]
        pending = []
        if (events.length === 0) return
        for (const handler of handlers) handler({ type: 'event.emission', runtimeId: maritimeRuntimeId, emittedAt: nowIso(), events })
      },
      ...(config.runtimeStateStore === undefined ? {} : { store: config.runtimeStateStore }), readState: () => ({ atMs, voyages: Object.fromEntries(voyages) }),
    })
    if (vessels.size > 0) await stepper.begin()

    const soon = (seconds: number): IsoTimestamp => new Date(Date.parse(config.scene.world.startsAt) + atMs + seconds * 1_000).toISOString() as IsoTimestamp
    return {
      getSnapshot: async () => ({ sceneId: config.sceneId, objects: [...objects.values()], capturedAt: nowIso() }),
      subscribe: handler => { handlers.add(handler); return () => { handlers.delete(handler) } },
      sendCommand: async command => ({ ok: false, commandId: command.id, rejectedAt: nowIso(), reason: `The vessels take no command ${command.kind}` }),
      invokeQuery: async query => {
        if (query.capabilityId !== MARITIME_VESSELS) throw new Error(`The vessels have no query ${query.capabilityId}`)
        const failed = stepper.failed()
        if (failed !== undefined) throw new Error(`The vessels have stopped after a fault: ${failed}`)
        return {
          vessels: [...vessels].map(([id, sailing]) => {
            const object = objects.get(id as OperationalObject['id'])!, v = voyages.get(id)!, { does, berth, why } = nowOf(vesselDataOf(object)!, sailing, v), goes = toGo(sailing.f, sailing.route, v), { lon, lat } = placeOf(sailing, v.m)
            return {
              id, label: object.label, at: [+lon.toFixed(7), +lat.toFixed(7)], heading: +v.m.heading.toFixed(1), knots: +(v.m.speed / KNOT).toFixed(1), does, berth, guided: does === 'guided-in' || does === 'guided-out',
              ...(why === undefined ? {} : { why }), ...(goes === undefined ? {} : { metresToGo: Math.round(goes.metres), thereAbout: soon(goes.seconds) }), ...(v.does.is === 'lies' && v.does.until !== undefined ? { leaves: soon(v.does.until - v.m.t) } : {}),
              assumed: sailing.f.assumed,
            }
          }),
          guided: ONLY_GUIDED, leavesOut: MISSES,
        }
      },
      observeCommittedEvents: async () => {},
      validateObjectDeletion: objectId => { if (objects.has(objectId)) throw new Error('A vessel cannot be taken out while the scene plays') },
      setClock: async to => { if (vessels.size > 0) await stepper.setClock(to) },
      advanceTo: async to => { if (vessels.size > 0) await stepper.advanceTo(to) },
      checkpoint: async () => { if (vessels.size > 0) await stepper.save() },
      health: stepper.health,
      close: async () => { await stepper.close(); handlers.clear() },
    }
  },
})
