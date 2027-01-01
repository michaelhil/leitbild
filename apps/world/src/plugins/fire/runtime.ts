// The fires of a scene: each is lit by an order, stepped by the law (law/) once for every second of the scene, and fought by the units
// that stand at its call, of which Fire hears through the objects their plugin commits. Of a fire the scene gets one object, which
// carries the last report from the call and nothing of the truth; the truth goes to the recording.
//
// Fire steps a second only when it has heard what the units did in it. A runtime is not told how far the others have come, so it goes
// by the scene's clock: while the scene is advanced boundary by boundary (maximum pace) the clock still reads the last boundary when
// the next is asked for, and everything up to it is committed and heard, so Fire steps to the clock; while the clock runs, each plugin
// follows it on its own timer, and Fire stays BEHIND_S behind it. A unit's change counts from the second its own object carries.
import { geoPointFromLonLat, nowIso, type AdapterId, type IsoTimestamp, type ObjectId, type OperationalObject, type PluginId } from '../../core/model/index.ts'
import { defaultSceneRuntimePolicy } from '../../core/scenes/runtime-persistence-policy.ts'
import type { PluginRuntimeAdapter, PluginRuntimeEvent, PluginRuntimeEventHandler } from '../../simulation/protocol.ts'
import { createRuntimeStateWriter } from '../../simulation/runtime-state-writer.ts'
import { FIRE_IGNITE, fireCapabilities, igniteSchema } from '../../engines/fire/laws/capabilities.ts'
import { lighted, reported, stepped, withoutUnit, withUnit, type Heard } from '../../engines/fire/laws/fires.ts'
import { isOver } from '../../engines/fire/laws/law/burning.ts'
import { fireDataSchema, fireObjectId, firePluginId, fireRuntimeId, fireStateSchema, type BurningFire, type FireData, type FireState } from '../../engines/fire/laws/model.ts'
import { createRecorder } from './recording.ts'
import { saysOver } from '../../engines/fire/laws/report.ts'
import { isCall, unitOf, type HeardUnit } from '../../engines/fire/laws/units.ts'

/** ms: how often it looks at the scene's clock, and how long one round of steps may take before the server goes on. */
const LOOK_MS = 100, ROUND_MS = 25
/** s of scene time Fire stays behind a clock that runs: the units' plugin follows the clock about once a second, and its word must be here first. */
export const BEHIND_S = 2

const same = (a: FireData, b: FireData): boolean => a.call === b.call && a.report.smoke === b.report.smoke && a.report.flames === b.report.flames && a.report.stage === b.report.stage && a.report.by === b.report.by && a.report.at === b.report.at

/** What a saved scene kept of its fires; none: it kept nothing. Thrown in words when the scene shows a fire its saved state does not know. */
const savedFires = (objects: ReadonlyArray<OperationalObject>, raw: unknown): FireState | undefined => {
  const state = raw === null || raw === undefined ? undefined : fireStateSchema.parse(raw)
  for (const object of objects) {
    if (object.pluginId !== firePluginId) continue
    const { call } = fireDataSchema.parse(object.pluginData)
    if (state?.fires[call]?.report === undefined) throw new Error(`The saved scene shows the fire ${object.id}, of which what Fire saved knows no report`)
  }
  return state
}

export const createFireRuntimeAdapter = (): PluginRuntimeAdapter => ({
  id: fireRuntimeId, version: '1.0.0', pluginId: firePluginId, clock: 'simulation', capabilities: fireCapabilities,
  refuseRestore: ({ objects, runtimeState }) => { savedFires(objects, runtimeState) },
  connect: async config => {
    const clock = config.sceneClock, objectById = config.objectById
    if (clock === undefined) throw new Error('Fire steps at its scene\'s clock, and this one has none')
    if (objectById === undefined) throw new Error('Fire reads the calls of its scene, and this one shows it none')
    const beganAtMs = Date.parse(config.scene.world.startsAt)
    /** The whole second of the scene the clock reads, the time of a second, and the first whole second at or after a moment. */
    const clockS = (): number => Math.floor((Date.parse(clock.read().currentTime) - beganAtMs) / 1_000)
    const sceneTime = (s: number): IsoTimestamp => new Date(beganAtMs + s * 1_000).toISOString() as IsoTimestamp
    const secondOf = (ms: number): number => Math.ceil((ms - beganAtMs) / 1_000)

    const retained = (config.initialObjects ?? []).filter(object => object.pluginId === firePluginId)
    const saved = savedFires(retained, await config.runtimeStateStore?.load() ?? null)
    const fires = new Map<string, BurningFire>(Object.entries(saved?.fires ?? {}))
    const objects = new Map<string, OperationalObject>(retained.map(object => [object.id, object]))
    /** What each object says, to tell a new report from the one the scene has. */
    const shown = new Map<string, FireData>(retained.map(object => [object.id, fireDataSchema.parse(object.pluginData)]))
    const units = new Map<string, HeardUnit>()
    const handlers = new Set<PluginRuntimeEventHandler>()
    const recorder = config.recording === undefined ? undefined : createRecorder(config.recording, config.scene.preparedId, sceneTime)
    let atS = saved?.atS ?? clockS(), closed = false, failed: string | undefined, lastGoodAt = nowIso()
    /** Words of units that came after seconds they change had been stepped, and the seconds of water that are wrong for it. */
    let lateWords = 0, lateS = 0

    const writer = createRuntimeStateWriter<FireState>({
      ...(config.runtimeStateStore === undefined ? {} : { store: config.runtimeStateStore }),
      readState: () => ({ atS, fires: Object.fromEntries(fires) }),
      delayMs: defaultSceneRuntimePolicy.runtimePrivateStateFlushIntervalMs, label: 'Fire',
    })
    const fail = (error: unknown): void => { failed = error instanceof Error ? error.message : String(error); console.error('fire:', error) }

    /** The objects of the fires that have been reported, as the reports stand now; only those that differ from what the scene has. */
    const project = (): OperationalObject[] => [...fires.values()].flatMap((fire): OperationalObject[] => {
      if (fire.report === undefined) return []
      const { atS: reportedS, ...words } = fire.report, data: FireData = { type: 'fire', call: fire.call, report: { ...words, at: sceneTime(reportedS) } }
      const id = fireObjectId(fire.call), was = objects.get(id), at = nowIso()
      const had = shown.get(id)
      if (had !== undefined && same(had, data)) return []
      const object: OperationalObject = {
        id: id as ObjectId, kind: 'incident', pluginId: firePluginId as PluginId, label: 'Fire',
        lifecycle: saysOver(data.report.stage) ? 'resolved' : 'active', revision: was === undefined ? 0 : was.revision + 1,
        spatial: { frame: { kind: 'wgs84' }, position: { point: geoPointFromLonLat(fire.at[0], fire.at[1]), observedAt: at } },
        operational: { status: data.report.stage, mode: 'simulated' }, alerts: [],
        provenance: { source: 'simulator', adapterId: fireRuntimeId as AdapterId },
        timestamps: { createdAt: was?.timestamps.createdAt ?? at, updatedAt: at }, pluginData: data,
      }
      objects.set(id, object); shown.set(id, data)
      return [object]
    })
    /** Tells the scene what has changed: the reports that are new, and what was recorded since the last time. */
    const emit = (cause?: string): void => {
      const events = project().map((object): PluginRuntimeEvent => ({
        type: 'object.upserted', object, history: 'record', at: object.timestamps.updatedAt,
        provenance: { source: 'simulator', adapterId: fireRuntimeId, ...(cause === undefined ? {} : { causedByCommandId: cause }) } as PluginRuntimeEvent['provenance'],
      }))
      const recording = recorder?.batch()
      if (events.length === 0 && recording === undefined) return
      const emittedAt = nowIso()
      for (const handler of handlers) handler({ type: 'event.emission', runtimeId: fireRuntimeId, emittedAt, events, ...(recording === undefined ? {} : { recording }) })
    }

    /** Steps every fire towards a second of the scene, for so long at most; whether it is there. */
    const round = (toS: number, ms: number): boolean => {
      const until = performance.now() + ms
      while (atS < toS && performance.now() < until) {
        const s = atS + 1
        for (const [call, fire] of fires) {
          if (s <= fire.litS) continue
          let now = fire
          if (!isOver(fire.fire.burning.stage)) {
            const { fire: next, usedL, happened } = stepped(fire, s)
            now = next
            recorder?.second(now, s, usedL, happened, isOver(now.fire.burning.stage))
          }
          now = reported(now, s)
          if (now !== fire) fires.set(call, now)
        }
        atS = s
      }
      return atS >= toS
    }
    const stepTo = (toS: number, ms: number): boolean => {
      const before = atS, there = round(toS, ms)
      if (atS !== before) writer.scheduleSave()
      emit()
      lastGoodAt = nowIso()
      return there
    }

    const took = ({ fire, lateS: late }: Heard, was: BurningFire): void => {
      if (fire === was) return
      fires.set(fire.call, fire)
      if (late > 0) { lateWords += 1; lateS += late }
      writer.scheduleSave()
    }
    const hear = (object: OperationalObject): void => {
      const unit = unitOf(object)
      if (unit === undefined) return
      units.set(unit.id, unit)
      for (const fire of [...fires.values()]) took(withUnit(fire, unit, secondOf(unit.sinceMs), atS), fire)
    }
    const forget = (id: string): void => {
      if (!units.delete(id)) return
      for (const fire of [...fires.values()]) took(withoutUnit(fire, id, Math.max(atS, clockS()), atS), fire)
    }
    const heard = (work: () => void): void => { if (failed === undefined) try { work() } catch (error) { fail(error) } }
    heard(() => { for (const object of config.initialWorldObjects ?? []) hear(object) })

    const interval = setInterval(() => {
      if (closed || failed !== undefined) return
      // While the clock runs the units' words come a moment after the seconds they speak of. A clock that stands is read the same way:
      // only a checkpoint says that everything up to it is here.
      try { stepTo(clockS() - BEHIND_S, ROUND_MS) } catch (error) { fail(error) }
    }, LOOK_MS)

    return {
      getSnapshot: async () => ({ sceneId: config.sceneId, objects: [...objects.values()], capturedAt: nowIso() }),
      subscribe: handler => { handlers.add(handler); return () => { handlers.delete(handler) } },
      sendCommand: async command => {
        const reject = (reason: string) => ({ ok: false as const, commandId: command.id, rejectedAt: nowIso(), reason })
        if (command.kind !== FIRE_IGNITE) return reject(`Fire has no command ${command.kind}`)
        if (failed !== undefined) return reject(`Fire has stopped after a fault: ${failed}`)
        const order = igniteSchema.safeParse(command.payload)
        if (!order.success) return reject(order.error.issues.map(issue => issue.message).join('; '))
        const ignite = order.data
        if (!isCall(objectById(ignite.call as ObjectId))) return reject(`there is no call ${ignite.call} in this scene`)
        if (fires.has(ignite.call)) return reject(`the call ${ignite.call} has a fire already: one fire a call`)
        try {
          let fire = lighted(ignite, config.scene.preparedId, clockS())
          for (const unit of units.values()) fire = withUnit(fire, unit, secondOf(unit.sinceMs), fire.litS).fire
          fire = reported(fire, fire.litS)
          fires.set(ignite.call, fire)
          recorder?.lit(fire)
        } catch (error) { return reject(error instanceof Error ? error.message : String(error)) }
        // The fire is kept before the scene is told of it: a scene that is opened again never shows a fire its plugin does not know.
        await writer.saveNow()
        emit(command.id)
        return { ok: true, commandId: command.id, acceptedAt: nowIso() }
      },
      invokeQuery: async query => { throw new Error(`Fire has no query ${query.capabilityId}`) },
      observeInitialSnapshot: async all => { heard(() => { for (const object of all) hear(object) }) },
      observeCommittedEvents: async events => {
        heard(() => {
          for (const event of events) {
            if (event.type === 'object.upserted') hear(event.object)
            else if (event.type === 'object.deleted') forget(event.objectId)
          }
        })
      },
      validateObjectDeletion: objectId => { if (objects.has(objectId)) throw new Error('A fire is not taken off the map while its scene plays: it is out when the law says so') },
      // Its own interval follows the clock, whatever it is set to.
      setClock: async () => {},
      // The clock still reads the boundary before the one asked for: the last every plugin has completed, with all of it heard.
      advanceTo: async to => {
        const toS = (): number => Math.min(clockS(), Math.floor((Date.parse(to.currentTime) - beganAtMs) / 1_000))
        while (!closed && failed === undefined && !stepTo(toS(), ROUND_MS)) await new Promise(resolve => setTimeout(resolve, 0))
      },
      // Taken with the clock stopped and everything up to it committed and heard: the fires are stepped up to it and kept.
      checkpoint: async () => {
        while (!closed && failed === undefined && clock.read().paused && !stepTo(clockS(), ROUND_MS)) await new Promise(resolve => setTimeout(resolve, 0))
        await writer.saveNow()
      },
      health: () => {
        const late = lateWords === 0 ? undefined : `a unit's word came after the seconds it changes had been stepped, ${lateWords} time${lateWords === 1 ? '' : 's'}: ${lateS} s of water at the fires differ from the same scene advanced boundary by boundary`
        return [{
          runtimeId: fireRuntimeId, state: failed !== undefined ? 'failed' : late !== undefined ? 'degraded' : 'ready', failureCount: failed !== undefined ? 1 : lateWords, lastSuccessfulInteractionAt: lastGoodAt,
          ...(failed === undefined && late === undefined ? {} : { lastFailure: { at: lastGoodAt, operation: 'fire', message: failed ?? late! } }),
        }]
      },
      close: async () => { closed = true; clearInterval(interval); await writer.close(); handlers.clear() },
    }
  },
})
