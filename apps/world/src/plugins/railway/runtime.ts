// The railway of a scene: the engine (engine/railway.ts) stepped ten times a second of scene time, with the people at it
// (run/run.ts). Its line and its trains are objects of the scene, told about once a second for the map; the panels ask for
// what they show whenever they are told that something has changed.
import { geoPointFromLonLat, meters, nowIso, type AlertState, type IsoTimestamp, type ObjectId, type OperationalObject } from '../../core/model/index.ts'
import type { PluginRuntimeAdapter, PluginRuntimeEvent, PluginRuntimeEventHandler } from '../../simulation/protocol.ts'
import { railwayCapabilities, railwayCommandId, railwayInputs, type RailwayOrder } from './capabilities.ts'
import { norway } from '../../engines/rail/laws/engine/country.ts'
import { STEP_MS } from '../../engines/rail/laws/engine/railway.ts'
import type { LineInUse, Lines } from '../../engines/rail/laws/line/lines.ts'
import { headingAt, lonLatAt } from '../../engines/rail/laws/line/places.ts'
import { lineDataOf, railwayPluginId, railwayRuntimeId, trainDataOf, type LineData } from '../../engines/rail/laws/model.ts'
import { createRecorder } from './recording.ts'
import { createRun, savedRun, type Run, type RunTrain } from './run/run.ts'
import { sightView, trackView } from '../../engines/rail/laws/run/sight.ts'
import { alarmsOf, lineView } from '../../engines/rail/laws/run/views.ts'

/** ms: how often it looks at the scene's clock, how long one round of steps may take before the server goes on, how often the map is told. */
const LOOK_MS = 100, ROUND_MS = 25, TELL_MS = 1_000
/** ms: how often a page is told to ask again: while somebody drives by hand, and otherwise. */
const HAND_MS = 200, WATCH_MS = 1_000
/** ms between two savings of the run. */
const SAVE_MS = 10_000

const trainsOf = (objects: Iterable<OperationalObject>): RunTrain[] => [...objects].flatMap((o): RunTrain[] => { const data = trainDataOf(o); return data === undefined ? [] : [{ id: o.id, label: o.label, settings: data.settings }] })
const lineOf = (objects: Iterable<OperationalObject>): OperationalObject | undefined => [...objects].find(o => lineDataOf(o) !== undefined)

export const createRailwayRuntimeAdapter = (lines: Lines): PluginRuntimeAdapter => ({
  id: railwayRuntimeId, version: '1.0.0', pluginId: railwayPluginId, clock: 'simulation', capabilities: railwayCapabilities,
  refuseRestore: async ({ objects, runtimeState }) => {
    const line = lineOf(objects)
    if (line !== undefined) savedRun((await lines.open(lineDataOf(line)!)).net, trainsOf(objects).map(train => train.id), runtimeState)
  },
  connect: async config => {
    const clock = config.sceneClock
    if (clock === undefined) throw new Error('The railway steps at its scene\'s clock, and this one has none')
    const objects = new Map((config.initialObjects ?? config.scene.initialObjects).filter(o => o.pluginId === railwayPluginId).map(o => [o.id, o]))
    const lineObject = lineOf(objects.values())
    const beganAtMs = Date.parse(config.scene.world.startsAt), nowMs = (): number => Date.parse(clock.read().currentTime) - beganAtMs
    const handlers = new Set<PluginRuntimeEventHandler>()
    let run: Run | undefined, closed = false, failed: string | undefined, lastGoodAt = nowIso(), revision = 0
    let inUse: LineInUse | undefined
    if (lineObject !== undefined) {
      inUse = await lines.open(lineDataOf(lineObject)!)
      const { net } = inUse, trains = trainsOf(objects.values()), saved = await config.runtimeStateStore?.load()
      run = createRun(net, norway, trains, config.sceneId, config.initialObjects === undefined ? saved : savedRun(net, trains.map(train => train.id), saved))
    }
    const recorder = run === undefined || config.recording === undefined ? undefined : createRecorder(run, config.recording)
    const fail = (error: unknown): void => { failed = error instanceof Error ? error.message : String(error); console.error('railway:', error) }
    const emit = (events: ReadonlyArray<PluginRuntimeEvent>, told: boolean, recording?: ReturnType<NonNullable<typeof recorder>['sample']>): void => {
      const at = nowIso()
      for (const handler of handlers) handler({
        type: 'event.emission', runtimeId: railwayRuntimeId, emittedAt: at, events, ...(recording === undefined ? {} : { recording }),
        ...(told ? { realtimeMessages: [{ type: 'plugin.data.changed', at, payload: { pluginId: railwayPluginId, revision: ++revision } }] } : {}),
      })
    }

    const sceneTime = (ms: number): IsoTimestamp => new Date(beganAtMs + ms).toISOString() as IsoTimestamp
    const raised = new Map<string, IsoTimestamp>()
    /** The line's and the trains' objects as they are now; only those that differ. */
    const project = (r: Run): OperationalObject[] => {
      const at = nowIso(), { railway } = r, { net, state } = railway, out: OperationalObject[] = []
      const put = (object: OperationalObject, same: boolean): void => {
        if (same) return
        const next = { ...object, revision: object.revision + 1, timestamps: { ...object.timestamps, updatedAt: at } }
        objects.set(object.id, next); out.push(next)
      }
      const alarms = alarmsOf(railway, id => r.trains.get(id)?.label ?? id)
      for (const { id } of alarms) if (!raised.has(id)) raised.set(id, sceneTime(state.t))
      for (const id of raised.keys()) if (!alarms.some(alarm => alarm.id === id)) raised.delete(id)
      const alerts = alarms.map(({ id, text, severity }): AlertState => ({ id, kind: 'railway', severity, message: text, raisedAt: raised.get(id)!, acknowledged: false, clock: 'simulation' }))
      const line = objects.get(lineObject!.id)!, was = lineDataOf(line)!
      const data: LineData = { ...was, trains: Object.values(state.trains).filter(x => x.stands === 'here').length, routes: Object.keys(state.interlocking.routes).length, incidents: state.incidentCount }
      put({ ...line, alerts, pluginData: data }, JSON.stringify([was, line.alerts]) === JSON.stringify([data, alerts]))
      for (const [id] of r.trains) {
        const object = objects.get(id as ObjectId)!, own = trainDataOf(object)!, x = state.trains[id]!, { head, speed } = x.motion, [lon, lat] = lonLatAt(net, head)
        const says = x.stands === 'coming' ? 'not here yet' : x.stuck !== undefined ? 'stuck' : speed > 0 ? 'running' : 'standing'
        const now = { here: x.stands === 'here', section: x.stands === 'here' ? net.section(net.sectionAt(head, x.direction)).label : null, driver: x.driver, state: says }
        put({
          ...object, pluginData: { ...own, now }, operational: { ...object.operational, status: says },
          spatial: { ...object.spatial, position: { point: geoPointFromLonLat(lon, lat), headingDeg: (headingAt(net, head) + (x.direction === 'down' ? 0 : 180)) % 360, speedMps: speed, accuracyM: meters(10), observedAt: at } },
        }, JSON.stringify(own.now) === JSON.stringify(now) && speed === 0)
      }
      return out
    }
    const upserts = (r: Run, history: 'record' | 'snapshot-only', cause?: string): PluginRuntimeEvent[] => project(r).map(object => ({
      type: 'object.upserted', object, history, at: object.timestamps.updatedAt,
      provenance: { source: 'simulator', adapterId: railwayRuntimeId, ...(cause === undefined ? {} : { causedByCommandId: cause }) } as PluginRuntimeEvent['provenance'],
    }))

    /** Steps towards a moment of the run for so long at most; whether it is there. */
    const round = (r: Run, targetMs: number, ms: number): boolean => {
      const until = performance.now() + ms
      while (r.railway.state.t + STEP_MS <= targetMs && performance.now() < until) { r.step(); recorder?.look(sceneTime(r.railway.state.t)) }
      return r.railway.state.t + STEP_MS > targetMs
    }
    let lastSave: Promise<void> = Promise.resolve()
    /** One after the other, each with the run as it is when its turn comes: an older one never lies over a newer. */
    const save = (): Promise<void> => {
      const mine = lastSave.catch(() => undefined).then(async () => { if (run !== undefined) await config.runtimeStateStore?.save(JSON.parse(JSON.stringify(run.save()))) })
      lastSave = mine
      return mine
    }
    // A scene that is opened again before anything has happened in it finds its beginning.
    await save()
    let toldMap = 0, toldPages = 0, savedAt = Date.now(), changes = -1, saving = false
    const saveNowAndThen = async (): Promise<void> => {
      if (saving || Date.now() - savedAt < SAVE_MS) return
      saving = true; savedAt = Date.now()
      try { await save() } catch (error) { fail(error) } finally { saving = false }
    }
    const look = (): void => {
      if (run === undefined || closed || failed !== undefined) return
      try {
        const before = run.railway.state.t
        round(run, nowMs(), ROUND_MS)
        const moved = run.railway.state.t !== before, now = Date.now(), changed = run.changes()
        const pages = changed !== changes || moved && now - toldPages >= (run.handDriven() ? HAND_MS : WATCH_MS), map = moved && now - toldMap >= TELL_MS
        if (pages || map) emit(map ? upserts(run, 'snapshot-only') : [], pages, map ? recorder?.sample() : undefined)
        if (pages) { toldPages = now; changes = changed }
        if (map) toldMap = now
        if (moved) void saveNowAndThen()
        lastGoodAt = nowIso()
      } catch (error) { fail(error); emit([], true) }
    }
    const interval = run === undefined ? undefined : setInterval(look, LOOK_MS)
    if (run !== undefined) project(run)

    const need = (): Run => {
      if (run === undefined) throw new Error('This scene has no railway')
      if (failed !== undefined) throw new Error(`The railway has stopped after a fault: ${failed}`)
      return run
    }
    return {
      getSnapshot: async () => ({ sceneId: config.sceneId, objects: [...objects.values()], capturedAt: nowIso() }),
      subscribe: handler => { handlers.add(handler); return () => { handlers.delete(handler) } },
      sendCommand: async (command, context) => {
        const reject = (reason: string) => ({ ok: false as const, commandId: command.id, rejectedAt: nowIso(), reason })
        const order = (Object.keys(railwayInputs) as RailwayOrder[]).find(name => railwayCommandId(name) === command.kind)
        if (order === undefined) return reject(`The railway has no command ${command.kind}`)
        try {
          const r = need()
          // It takes effect now, not at the step the server last had time for.
          round(r, nowMs(), 1_000)
          const refused = r.order(order, command.payload, context.origin)
          if (refused !== undefined) { emit([], true); return reject(refused.reason) }
          await save(); savedAt = Date.now()
          emit(upserts(r, 'record', command.id), true)
          return { ok: true, commandId: command.id, acceptedAt: nowIso() }
        } catch (error) { return reject(error instanceof Error ? error.message : String(error)) }
      },
      invokeQuery: async query => {
        const r = need(), input = railwayCapabilities.find(c => c.id === query.capabilityId)?.input.parse(query.input) as { readonly train?: string; readonly holder?: string; readonly after?: number }, { paused } = clock.read()
        if (query.capabilityId === 'world.railway.line') return lineView(r.railway)
        if (query.capabilityId === 'world.railway.dispatcher') return { ...r.dispatcher(paused, input.holder), began: config.scene.world.startsAt }
        if (query.capabilityId === 'world.railway.driver') return { ...r.driver(input.train!, paused, input.holder), began: config.scene.world.startsAt, stations: Object.fromEntries(r.railway.net.stops.map(s => [s.id, s.label])) }
        if (query.capabilityId === 'world.railway.track') return trackView(r.railway.net, inUse!.shape, norway)
        if (query.capabilityId === 'world.railway.sight') return sightView(r.railway, inUse!.shape, input.train!, paused)
        if (query.capabilityId === 'world.railway.record') return { entries: r.record(input.after ?? 0) }
        throw new Error(`The railway has no query ${query.capabilityId}`)
      },
      observeCommittedEvents: async events => { for (const event of events) if (event.type === 'object.deleted' && objects.has(event.objectId)) fail(new Error('Its line and its trains cannot be taken out of a running scene')) },
      validateObjectDeletion: objectId => { if (objects.has(objectId)) throw new Error('A railway\'s line and trains cannot be taken out while the scene plays') },
      // Its own interval follows the clock, whatever it is set to; a pause is told so that the pages say it.
      setClock: async () => { emit([], true) },
      advanceTo: async to => {
        if (run === undefined) return
        const targetMs = Date.parse(to.currentTime) - beganAtMs
        while (!closed && failed === undefined && !round(run, targetMs, ROUND_MS)) await new Promise(resolve => setTimeout(resolve, 0))
        emit(upserts(run, 'snapshot-only'), true, recorder?.sample())
      },
      checkpoint: save,
      health: () => [{
        runtimeId: railwayRuntimeId, state: failed === undefined ? 'ready' : 'failed', failureCount: failed === undefined ? 0 : 1, lastSuccessfulInteractionAt: lastGoodAt,
        ...(failed === undefined ? {} : { lastFailure: { at: lastGoodAt, operation: 'railway', message: failed } }),
      }],
      close: async () => { closed = true; clearInterval(interval); await save(); handlers.clear() },
    }
  },
})
