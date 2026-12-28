import { randomUUID } from 'node:crypto'
import type { CommandEnvelope, CommandResult, IsoTimestamp, ObjectId, OperationalObject, PluginRuntimeRecordingBatch, SignalId, SimulationClockState } from '../../../core/model/index.ts'
import { nowIso } from '../../../core/model/index.ts'
import { createSimulationClock } from '../../../core/model/time.ts'
import { defaultSceneRuntimePolicy } from '../../../core/scenes/runtime-persistence-policy.ts'
import type {
  PluginCommandContext, PluginRuntimeAdapter, PluginRuntimeConnection, PluginRuntimeConnectionConfig, PluginRuntimeEvent, PluginRuntimeEventHandler,
} from '../../../simulation/protocol.ts'
import { savedStateRefusal } from '../../../simulation/protocol.ts'
import { createRuntimeStateWriter } from '../../../simulation/runtime-state-writer.ts'
import { acknowledgeInputSchema, controlWriteInputSchema, eventInputSchema, lfrAcknowledgeId, lfrCapabilities, plantInputSchema } from '../capabilities.ts'
import { lfrControls, lfrControlWriteId, lfrEventId, lfrEvents, lfrPluginDataSchema, lfrPluginId, lfrTripResetId } from '../../../engines/lead-plant/laws/model.ts'
import { createPlantRecordingPlan, signalQuality, validatePlantWrite, type VariablePath } from '../../../engines/lead-plant/laws/plant-kit.ts'
import { followersOf, haltSentence, projectionKey, projectUnit } from '../../../engines/lead-plant/laws/projection.ts'
import { answerLfrQuery } from '../queries.ts'
import { lfrAdapterId, lfrRuntimeId } from '../../../engines/lead-plant/laws/sim/constants.ts'
import { controlOrders, eventOrders, resetTrip, type Order } from '../../../engines/lead-plant/laws/sim/orders.ts'
import { anotherVersion, byInstructor, lfrStateSchema, type LfrState } from '../../../engines/lead-plant/laws/sim/saves.ts'
import { startUnit } from '../../../engines/lead-plant/laws/sim/starts.ts'
import type { LfrUnit } from '../../../engines/lead-plant/laws/sim/unit.ts'

const wallTickMs = 1_000
const provenance = { source: 'simulator', adapterId: lfrAdapterId } as const

/** A save of another form, as every version of the plant before a change to what it keeps left it, is refused in the words of a save of another version, with what is wrong after them. World then begins the scene again and says why. */
const readSave = (saved: unknown): LfrState => {
  const read = lfrStateSchema.safeParse(saved)
  if (read.success) return read.data
  throw savedStateRefusal(`${anotherVersion} (${read.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')})`)
}

const connect = async (config: PluginRuntimeConnectionConfig): Promise<PluginRuntimeConnection> => {
  const handlers = new Set<PluginRuntimeEventHandler>()
  const saved = await config.runtimeStateStore?.load()
  const restored = saved === undefined || saved === null ? null : readSave(saved)
  const initialObjects = (config.initialObjects ?? config.scene.initialObjects).filter(object => object.pluginId === lfrPluginId)
  const objects = new Map<ObjectId, OperationalObject>(initialObjects.map(object => [object.id, object]))
  const units = new Map<string, LfrUnit>(initialObjects.map(object => {
    const { start } = lfrPluginDataSchema.parse(object.pluginData)
    const id = String(object.id), save = restored?.units.find(unit => unit.plantId === id)
    return [id, startUnit({ id, sceneId: config.sceneId, start, ...(save === undefined ? {} : { saved: save }) })]
  }))

  const writer = createRuntimeStateWriter({
    ...(config.runtimeStateStore === undefined ? {} : { store: config.runtimeStateStore }),
    readState: (): LfrState => ({ schemaVersion: 1, units: [...units.values()].map(unit => unit.save()) }),
    delayMs: defaultSceneRuntimePolicy.runtimePrivateStateFlushIntervalMs,
    label: lfrPluginId,
  })

  const localClock = config.sceneClock ? null : createSimulationClock({ currentTime: config.scene.world.startsAt, updatedAt: nowIso(), paused: false })
  const clock = config.sceneClock ?? localClock!
  let simulationMs = Date.parse(clock.read().currentTime)
  const simulationTime = (): IsoTimestamp => new Date(simulationMs).toISOString() as IsoTimestamp

  const planRecording = () => config.recording === undefined || units.size === 0 ? null : createPlantRecordingPlan({
    selection: config.recording, plants: new Map([...units].map(([id, unit]) => [id, unit.meters])), unitLabels: new Map([...objects.values()].map(object => [String(object.id), object.label])),
  })
  let recordingPlan = planRecording()
  const measuresNothing = (seriesId: string): boolean => {
    const { subjectId, signalId } = recordingPlan!.descriptors.find(({ id }) => id === seriesId)!, { plant, runtime } = units.get(subjectId)!.meters
    return signalQuality(runtime.readVariableSnapshot(signalId as VariablePath), { system: plant, runtime }).status === 'unavailable'
  }
  let describeSeries = true
  let recordFromMs = 0
  const record = (): PluginRuntimeRecordingBatch | undefined => {
    if (recordingPlan === null || simulationMs < recordFromMs) return undefined
    recordFromMs = simulationMs + recordingPlan.intervalMs
    const offered = recordingPlan.sample({ observedAt: nowIso(), simulationTime: simulationTime() })
    // A reading that measures nothing leaves a gap: whoever reads the record later would take its last number for one.
    const sampled = { ...offered, samples: offered.samples.filter(sample => sample.quality === 'good' || !measuresNothing(sample.seriesId)) }
    if (!describeSeries) return sampled
    describeSeries = false
    return { ...sampled, descriptors: [...recordingPlan.descriptors] }
  }

  const emit = (events: ReadonlyArray<PluginRuntimeEvent>, recording?: PluginRuntimeRecordingBatch): void => {
    if (events.length === 0 && recording === undefined) return
    const emittedAt = nowIso()
    for (const handler of handlers) handler({ type: 'event.emission', events, ...(recording === undefined ? {} : { recording }), emittedAt, runtimeId: lfrRuntimeId })
  }
  const failed = (type: string, payload: Readonly<Record<string, unknown>>): PluginRuntimeEvent => {
    const at = nowIso()
    return { type: 'interaction.signal', at, provenance, signal: {
      id: `${type}:${randomUUID()}` as SignalId, sceneId: config.sceneId, at, source: { kind: 'simulation', id: lfrRuntimeId }, targets: [{ kind: 'broadcast' }], type, severity: 'critical', payload,
    } }
  }
  /** Each unit's object as it reads now; the changed ones as events. */
  const project = (): ReadonlyArray<PluginRuntimeEvent> => {
    const at = nowIso()
    return [...objects.values()].flatMap((object): ReadonlyArray<PluginRuntimeEvent> => {
      const next = projectUnit(object, units.get(String(object.id))!, simulationTime(), at)
      if (projectionKey(next) === projectionKey(object)) return []
      objects.set(next.id, next)
      return [{ type: 'object.upserted', object: next, at, provenance, history: 'snapshot-only' }]
    })
  }
  project()

  let runtimeFailure: { readonly message: string; readonly at: IsoTimestamp } | null = null
  let lastSuccessAt = nowIso()

  /** So often at most, in wall time, a unit is shown and its records are written while its time runs: at full pace a second of the plant takes a few thousandths, and each telling costs as much. */
  const tellEveryMs = 500
  let toldAt = -Infinity, waiting: PluginRuntimeRecordingBatch | undefined
  /** Shows how every unit stands now, and writes down each second recorded since the last time. */
  const tell = (): void => {
    // Apart, what is shown first: a recording the scene refuses takes its whole emission with it.
    emit(project())
    emit([], waiting)
    waiting = undefined
    toldAt = performance.now()
  }

  /** Runs every unit on to a scene time, a second at a time, so that readings are recorded as they came. */
  const advanceTo = (targetMs: number): void => {
    while (runtimeFailure === null && simulationMs < targetMs) {
      const elapsedMs = Math.min(1_000, targetMs - simulationMs)
      simulationMs += elapsedMs
      const events: PluginRuntimeEvent[] = []
      for (const [plantId, unit] of units) {
        const stood = unit.halt() !== undefined
        events.push(...unit.advance(elapsedMs, simulationTime))
        const halt = unit.halt()
        if (!stood && halt !== undefined) events.push(failed('lfr-1.unit.stopped', { plantId, message: haltSentence(halt) }))
      }
      emit(events)
      const recorded = record()
      if (recorded !== undefined) waiting = waiting === undefined ? recorded : { descriptors: [...waiting.descriptors, ...recorded.descriptors], samples: [...waiting.samples, ...recorded.samples] }
      if (events.length > 0 || performance.now() - toldAt >= tellEveryMs) tell()
      lastSuccessAt = nowIso()
      writer.scheduleSave()
    }
  }
  const now = (): number => Date.parse(clock.read().currentTime)
  const interval = setInterval(() => {
    try {
      advanceTo(now())
      if (waiting !== undefined) tell()
    } catch (error) {
      runtimeFailure = { message: error instanceof Error ? error.message : String(error), at: nowIso() }
      clearInterval(interval)
      emit([failed('lfr-1.runtime.failed', { runtimeId: lfrRuntimeId, message: runtimeFailure.message })])
    }
  }, wallTickMs)

  /** Takes one command; throws the reason it is refused. */
  const obey = (command: CommandEnvelope, context: PluginCommandContext): void => {
    if (runtimeFailure !== null) throw new Error(`The LFR-01 runtime has stopped: ${runtimeFailure.message}`)
    const unitOf = (plantId: string): LfrUnit => {
      const unit = units.get(plantId)
      if (unit === undefined) throw new Error(`No LFR-01 unit ${plantId} in this scene`)
      return unit
    }
    const running = (plantId: string): LfrUnit => {
      const unit = unitOf(plantId), halt = unit.halt()
      if (halt !== undefined) throw new Error(haltSentence(halt))
      return unit
    }
    /** Gives the orders of one press, all or none, and shows at once what is asked for now, also while the scene is paused. An event is judged as the scene's own act, whoever pressed it: no crew may write what it writes. */
    const give = (plantId: string, orders: ReadonlyArray<Order>, origin = context.origin): void => {
      const { plant, runtime, protection } = running(plantId).instance
      for (const { path, value } of orders) {
        const verdict = validatePlantWrite({ system: plant, runtime, protection, payload: { plantId, path, value }, origin })
        if (!verdict.accepted) throw new Error(verdict.reason)
      }
      for (const { path, value } of orders) runtime.writeCommand({ type: 'setVariable', path, value })
      emit(project())
    }
    /** What the scene itself does stands in the scene; the log is for people and AI agents. */
    const note = (plantId: string, equipment: string, action: string): void => {
      if (context.origin === 'person' || context.origin === 'ai') unitOf(plantId).note({ id: command.id, at: simulationTime(), by: context.origin, equipment, action })
    }
    const acting = { sceneId: config.sceneId, sourceRuntimeId: lfrRuntimeId, actorId: command.actorId, ...(command.clientId === undefined ? {} : { clientId: command.clientId }) }
    if (command.kind === lfrControlWriteId) {
      const { plantId, path, value } = controlWriteInputSchema.parse(command.payload)
      give(plantId, controlOrders(running(plantId).asked, path, value))
      const control = lfrControls.find(candidate => candidate.path === path)!
      note(plantId, control.label, control.form === 'press' ? 'Pressed' : control.form === 'switch' ? value === true ? control.on : control.off : `${value} ${control.unit}`)
      return
    }
    if (command.kind === lfrEventId) {
      if (context.origin === 'ai') throw new Error('Events are for a person or the scene, not for an AI agent')
      const { plantId, event } = eventInputSchema.parse(command.payload)
      // By the random part of the id alone: the word before it may get another name, and the same fault must not hit another steam generator for that.
      const session = config.sceneId.slice(config.sceneId.indexOf('-') + 1)
      give(plantId, eventOrders(running(plantId).asked, event, `${session} ${running(plantId).instance.runtime.elapsedMs()}`), 'system')
      note(plantId, byInstructor, lfrEvents.find(({ id }) => id === event)!.label)
      return
    }
    if (command.kind === lfrTripResetId) {
      const { plantId } = plantInputSchema.parse(command.payload)
      const events = resetTrip(running(plantId).instance, acting)
      note(plantId, 'Reactor trip', 'Reset')
      emit([...events, ...project()])
      return
    }
    if (command.kind === lfrAcknowledgeId) {
      const { plantId, lifecycleId } = acknowledgeInputSchema.parse(command.payload)
      const { runtime, protection } = unitOf(plantId).instance
      // With a cause goes what stands under it.
      const events = [lifecycleId, ...followersOf(plantId, unitOf(plantId).instance, lifecycleId, simulationTime())].flatMap(id => protection.applyLifecycleAction({ ...acting, id, action: 'acknowledge', elapsedMs: runtime.elapsedMs() }))
      emit([...events, ...project()])
      return
    }
    throw new Error(`The LFR-01 runtime does not take ${command.kind}`)
  }

  let clockSet = false
  return {
    health: () => [{
      runtimeId: lfrRuntimeId, state: runtimeFailure === null ? 'ready' : 'failed', failureCount: runtimeFailure === null ? 0 : 1, lastSuccessfulInteractionAt: lastSuccessAt,
      ...(runtimeFailure === null ? {} : { lastFailure: { at: runtimeFailure.at, operation: 'advance', message: runtimeFailure.message } }),
    }],
    getSnapshot: async () => { tell(); return { sceneId: config.sceneId, objects: [...objects.values()], capturedAt: nowIso() } },
    subscribe: handler => {
      handlers.add(handler)
      return () => { handlers.delete(handler) }
    },
    sendCommand: async (command, context): Promise<CommandResult> => {
      const at = nowIso()
      try {
        obey(command, context)
      } catch (error) {
        return { ok: false, commandId: command.id, rejectedAt: at, reason: error instanceof Error ? error.message : String(error) }
      }
      await writer.saveNow()
      return { ok: true, commandId: command.id, acceptedAt: at }
    },
    invokeQuery: async request => answerLfrQuery({
      request, units, objects, simulationTime: simulationTime(),
      recording: recordingPlan === null ? null : { seriesIds: new Set(recordingPlan.descriptors.map(descriptor => descriptor.id)), intervalMs: recordingPlan.intervalMs },
      ...(config.recordedHistory === undefined ? {} : { recordedHistory: config.recordedHistory }),
    }),
    observeCommittedEvents: async events => {
      for (const event of events) {
        if (event.type === 'object.upserted' && event.object.pluginId === lfrPluginId && event.object.revision >= (objects.get(event.object.id)?.revision ?? 0)) {
          const id = String(event.object.id)
          objects.set(event.object.id, event.object)
          if (units.has(id)) continue
          units.set(id, startUnit({ id, sceneId: config.sceneId, start: lfrPluginDataSchema.parse(event.object.pluginData).start }))
        } else if (event.type === 'object.deleted' && objects.delete(event.objectId)) units.delete(String(event.objectId))
        else continue
        recordingPlan = planRecording()
        describeSeries = true
        await writer.saveNow()
      }
    },
    setClock: async (next: SimulationClockState) => {
      if (clockSet) advanceTo(now())
      clockSet = true
      localClock?.set(next)
      simulationMs = now()
    },
    advanceTo: async (next: SimulationClockState) => {
      advanceTo(Date.parse(next.currentTime))
      localClock?.set(next)
    },
    checkpoint: async () => { tell(); await writer.saveNow() },
    close: async () => {
      clearInterval(interval)
      tell()
      await writer.saveNow()
      await writer.close()
      handlers.clear()
    },
  }
}

/** LFR-01 in a scene: each unit is calculated here, in steps of 0.1 s of the scene's clock. */
export const createLfrRuntimeAdapter = (): PluginRuntimeAdapter => ({
  id: lfrRuntimeId, version: '1.0.0', pluginId: lfrPluginId, clock: 'simulation', capabilities: lfrCapabilities, connect,
})
