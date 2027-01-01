import { nowIso, type CommandEnvelope, type CommandResult, type GeoJsonPoint, type IsoTimestamp, type ObjectAudience, type ObjectId, type OperationalObject, type Provenance, type RoleSees } from '../../../core/model/index.ts'
import { defaultSceneRuntimePolicy } from '../../../core/scenes/runtime-persistence-policy.ts'
import type { RoutingAdapter } from '../../../routing/protocol.ts'
import type { PluginCommandContext, PluginRuntimeAdapter, PluginRuntimeConnection, PluginRuntimeConnectionConfig, PluginRuntimeEvent, PluginRuntimeEventHandler, PluginRuntimeHealth, PluginRuntimeQuery } from '../../../simulation/protocol.ts'
import { createRuntimeStateWriter } from '../../../simulation/runtime-state-writer.ts'
import { fieldworkCapabilities, fieldworkCommandIds, fieldworkQueryIds, isFieldworkCommand, packageInputSchema, recommendInputSchema } from '../capabilities.ts'
import { queuedPlanRoutesInputSchema } from '../chain-path.ts'
import { situationInputSchema, unitOptionsInputSchema } from '../../../engines/dispatch/laws/situation/schema.ts'
import { readSituation } from '../../../engines/dispatch/laws/situation/situation.ts'
import { readUnitOptions } from '../situation/unit-options.ts'
import { readOutcomes } from '../outcomes.ts'
import { prepareCommand } from '../commands.ts'
import { configurationRead } from '../../../engines/dispatch/laws/config-schema.ts'
import { fieldworkConfigSchema } from '../../../engines/dispatch/laws/config-validation.ts'
import { advanceEngine, commitIntent, executeIntent, planIntent, prepareLegs, type EnginePorts } from '../../../engines/dispatch/laws/engine/engine.ts'
import { loadedText } from '../../../engines/dispatch/laws/engine/intent-support.ts'
import { commandsEveryUnit } from '../../../engines/dispatch/laws/engine/intents.ts'
import { motionOf, type EngineState, type Transition, type UnitMotion } from '../../../engines/dispatch/laws/engine/model.ts'
import { audienceOf, readEngineState, runtimeStateOf, transitionObject, unitObject, type ObjectStamp } from '../engine/objects.ts'
import { sightingOf, trackDeletionRefusal, trackIndexObject, trackObject, type TrackStamp } from '../engine/track-objects.ts'
import { hasLoad } from '../../../engines/dispatch/laws/engine/rules.ts'
import { proposePackage, recommend } from '../../../engines/dispatch/laws/recommend.ts'
import { refusal, refusalCode } from '../../../engines/dispatch/laws/refusal.ts'
import { readFieldworkPlanningSource } from '../planning-source.ts'
import { withRoadWeather } from '../../../engines/dispatch/laws/interactions/road-weather.ts'
import { actorFor, attributionOf, resolveViewer } from '../../../engines/dispatch/laws/viewer.ts'
import { removeRecords } from '../../../engines/dispatch/laws/runtime/removal.ts'
import { createQueuedRouteReader } from './queued-routes.ts'
import { fieldworkAdapterId, fieldworkPluginId, fieldworkRuntimeId, handLostBy } from '../../../engines/dispatch/laws/ids.ts'
import { createHandWatch, handSilenceMs } from './hand-watch.ts'
import { savedStateSchema, type SavedState } from './saved-state.ts'

/**
 * The Fieldwork plugin runtime. One queue serializes commands, clock changes and
 * ticks, so the engine state changes in one place at a time; queries read
 * the current engine state outside it. Canonical objects change only on
 * transitions (`record`); positions and route progress between them are
 * `snapshot-only`. A refused command or a standing order that cannot be
 * carried out is never a runtime failure: only a fault in running the engine
 * (advancing it, or executing a command it accepted) fails it.
 */

type QueryId = typeof fieldworkQueryIds[keyof typeof fieldworkQueryIds]

/** A restored scene whose saved Fieldwork state this runtime does not read: refused, never migrated. */
const savedStateInvalid = (error: unknown): Error =>
  new Error(refusal('fieldwork_saved_state_invalid', `This runtime cannot read this scene's saved Fieldwork state, so the scene cannot be restored; start a new scene (${error instanceof Error ? error.message.slice(0, 300) : String(error)})`))

/** Wall-time cadence at which positions follow the scene clock between explicit advances. */
const tickIntervalMs = 1_000
/** How often one command plans and routes again when the scene deleted Fieldwork records while it was routing. */
const routingAttempts = 3

const message = (error: unknown): string => error instanceof Error ? error.message : String(error)
const samePoint = (a: GeoJsonPoint, b: GeoJsonPoint): boolean => a.coordinates[0] === b.coordinates[0] && a.coordinates[1] === b.coordinates[1]
/** What was last published of a unit's motion: where it was, how far along its leg, the route impacts on it, and the speed it is driven at by hand. */
type PublishedMotion = Pick<UnitMotion, 'point' | 'progressMs' | 'impacts' | 'speedMps'>
const sameMotion = (a: PublishedMotion, b: PublishedMotion): boolean => samePoint(a.point, b.point) && a.progressMs === b.progressMs && a.impacts === b.impacts && a.speedMps === b.speedMps

/** A command whose commit is being published, and what its caller sees. */
export interface Commander {
  readonly id: CommandEnvelope['id']
  readonly sees: RoleSees
}

/**
 * The command an object may name as its cause. A command id is its caller's
 * own, and core sends provenance as it is, so an object names the command
 * only when everyone who sees the object also sees the command: never a
 * public object or another side's when a side view commanded.
 */
export const causedBy = (commander: Commander | undefined, audience: ObjectAudience | undefined): CommandEnvelope['id'] | undefined => {
  if (commander === undefined) return undefined
  if (commander.sees === 'all' || audience === undefined) return commander.id
  if (audience === 'public') return undefined
  const sees = commander.sees
  return audience.length > 0 && audience.every(side => sees.includes(side)) ? commander.id : undefined
}

const connectFieldwork = async (config: PluginRuntimeConnectionConfig, routing: RoutingAdapter, silenceMs: number): Promise<PluginRuntimeConnection> => {
  const sceneClock = config.sceneClock
  if (sceneClock === undefined) throw new Error('The Fieldwork runtime runs only on its scene clock')
  const clockMs = (): number => Date.parse(sceneClock.read().currentTime)
  const store = config.runtimeStateStore
  const raw = await store?.load() ?? null
  if (config.initialObjects !== undefined && store !== undefined && raw === null) {
    throw new Error('Fieldwork runtime state is missing on a restored scene; leg progress cannot be reconstructed')
  }
  const savedRead = raw === null ? null : savedStateSchema.safeParse(raw)
  if (savedRead !== null && !savedRead.success) throw savedStateInvalid(savedRead.error)
  const saved = savedRead?.data ?? null
  const revision = saved?.revision ?? 0
  const engineConfig = saved?.config ?? fieldworkConfigSchema.parse(config.scene.runtimeConfig)
  let serials = saved?.serials ?? { unit: 1, task: 1 }
  let ordersRefused = saved?.ordersRefused ?? 0
  const objects = (config.initialObjects ?? config.scene.initialObjects).filter(object => object.pluginId === fieldworkPluginId)
  /** The scene's declared roles and sides; none of either in open mode. */
  const roles = config.scene.roles ?? []
  const readState = (): EngineState => readEngineState({
    config: engineConfig,
    sides: (config.scene.sides ?? []).map(side => side.id),
    objects,
    runtime: saved?.engine ?? { timeMs: clockMs(), units: {}, combat: { units: {}, tracks: {} } },
  })
  let current: EngineState
  try {
    current = readState()
  } catch (error) {
    // A restored scene whose Fieldwork records this runtime does not read is refused, never migrated.
    if (config.initialObjects !== undefined) throw savedStateInvalid(error)
    throw error
  }
  const ports: EnginePorts = { routing }
  const hands = createHandWatch(silenceMs)
  const readQueuedRoutes = createQueuedRouteReader(routing)

  /** The object last published for each record, and each unit's motion then. */
  const published = new Map<string, OperationalObject>(objects.map(object => [object.id, object]))
  const publishedMotion = new Map<string, PublishedMotion>([...current.motion].map(([id, motion]) => [id, { point: motion.point, progressMs: motion.progressMs, impacts: motion.impacts }]))
  /** Each track's last published sighting; a track's position between transitions is snapshot-only. */
  const publishedSightings = new Map([...current.combat.sightings].map(([id, sighting]) => [id, sighting.observedAtMs]))
  /** Records the scene has held, so one it no longer holds was deleted rather than not yet committed. */
  const heldByScene = new Set<string>()
  const deletedByScene = new Set<string>()

  const handlers = new Set<PluginRuntimeEventHandler>()
  let closed = false
  let health: PluginRuntimeHealth = { runtimeId: fieldworkRuntimeId, state: 'ready', failureCount: 0, lastSuccessfulInteractionAt: nowIso() }
  const unavailable = (): boolean => closed || health.state === 'failed'
  const fault = (operation: string, error: unknown, state: 'degraded' | 'failed'): void => {
    if (closed || health.state === 'failed') return
    health = { ...health, state, failureCount: health.failureCount + 1, lastFailure: { at: nowIso(), operation, message: message(error) } }
  }
  /** Set while the last road-weather read failed: health stays degraded until a Weather read succeeds. */
  let weatherFailing = false
  const succeeded = (): void => {
    health = { ...health, ...(health.state === 'degraded' && !weatherFailing ? { state: 'ready' as const } : {}), lastSuccessfulInteractionAt: nowIso() }
  }

  const savedState = (): SavedState => ({ revision, config: current.catalog.config, serials, ordersRefused, engine: runtimeStateOf(current) })
  const persistence = createRuntimeStateWriter({
    ...(store === undefined ? {} : { store }),
    readState: savedState,
    delayMs: defaultSceneRuntimePolicy.runtimePrivateStateFlushIntervalMs,
    label: 'fieldwork',
    onError: error => fault('save-runtime-state', error, 'degraded'),
  })
  if (saved === null) await persistence.saveNow()

  /** How an object is written: for its audience, and naming the command only where `causedBy` lets it. */
  const stamp = (id: string, audience: ObjectAudience | undefined, at: IsoTimestamp, commander: Commander | undefined): ObjectStamp => {
    const commandId = causedBy(commander, audience)
    const provenance: Provenance = commandId === undefined
      ? { source: 'simulator', adapterId: fieldworkAdapterId, externalId: id }
      : { source: 'operator', adapterId: fieldworkAdapterId, externalId: id, causedByCommandId: commandId }
    const previous = published.get(id)
    return { at, provenance, ...(audience === undefined ? {} : { audience }), ...(previous === undefined ? {} : { previous }) }
  }
  /** How a track or a track index is written: by the simulator for its own audience, whichever commit carries it. */
  const trackStamp = (id: string, at: IsoTimestamp): TrackStamp => {
    const previous = published.get(id)
    return { at, ...(previous === undefined ? {} : { previous }) }
  }

  /**
   * Publishes each transition as a durable object, then every unit that
   * moved and every track sighted since it was last published. Tracks and
   * track indexes are written apart from units and tasks, for their own
   * audience and never naming a command; a dropped track is deleted.
   */
  const publish = (state: EngineState, transitions: ReadonlyArray<Transition>, commander?: Commander): void => {
    const at = nowIso()
    const events: PluginRuntimeEvent[] = []
    const upsert = (object: OperationalObject, history: 'record' | 'snapshot-only'): void => {
      published.set(object.id, object)
      events.push({ type: 'object.upserted', object, at, history, provenance: object.provenance })
    }
    for (const transition of transitions) {
      if (transition.kind === 'track-dropped') {
        published.delete(transition.record.id)
        publishedSightings.delete(transition.record.id)
        events.push({ type: 'object.deleted', objectId: transition.record.id as ObjectId, at, history: 'record', provenance: { source: 'simulator' } })
        continue
      }
      if (transition.kind === 'track') {
        upsert(trackObject(transition.record, transition.sighting, trackStamp(transition.record.id, at)), 'record')
        publishedSightings.set(transition.record.id, transition.sighting.observedAtMs)
        continue
      }
      if (transition.kind === 'track-index') {
        upsert(trackIndexObject(transition.record, trackStamp(transition.record.id, at)), 'record')
        continue
      }
      upsert(transitionObject(state, transition, stamp(transition.record.id, audienceOf(state, transition.record), at, commander)), 'record')
      if (transition.kind === 'unit') publishedMotion.set(transition.record.id, { point: transition.point, progressMs: transition.progressMs, impacts: motionOf(state, transition.record.id).impacts })
    }
    for (const unit of state.units.values()) {
      const motion = motionOf(state, unit.id)
      const last = publishedMotion.get(unit.id)
      if (last !== undefined && sameMotion(last, motion)) continue
      upsert(unitObject(state, unit, motion, stamp(unit.id, audienceOf(state, unit), at, commander)), 'snapshot-only')
      publishedMotion.set(unit.id, motion)
    }
    for (const track of state.combat.tracks.values()) {
      const sighting = sightingOf(state.combat, track.id)
      if (publishedSightings.get(track.id) === sighting.observedAtMs) continue
      upsert(trackObject(track, sighting, trackStamp(track.id, at)), 'snapshot-only')
      publishedSightings.set(track.id, sighting.observedAtMs)
    }
    if (events.length === 0) return
    for (const handler of handlers) handler({ type: 'event.emission', events, emittedAt: at, runtimeId: fieldworkRuntimeId })
  }

  /** Records the scene no longer holds: deletions it committed, seen through its projection or its committed events. */
  const deletedRecords = (state: EngineState): ReadonlySet<string> => {
    const deleted = new Set<string>()
    for (const id of [...state.units.keys(), ...state.tasks.keys()]) {
      if (deletedByScene.has(id)) deleted.add(id)
      else if (config.objectById !== undefined) {
        if (config.objectById(id as ObjectId) !== undefined) heldByScene.add(id)
        else if (heldByScene.has(id)) deleted.add(id)
      }
    }
    return deleted
  }
  const withoutDeleted = (state: EngineState): { readonly state: EngineState; readonly transitions: ReadonlyArray<Transition>; readonly deleted: ReadonlySet<string> } => {
    const deleted = deletedRecords(state)
    return deleted.size === 0 ? { state, transitions: [], deleted } : { ...removeRecords(state, deleted), deleted }
  }

  /** Makes a state current: drops what the scene deleted meanwhile, publishes the change and schedules a save. */
  const commit = (next: EngineState, transitions: ReadonlyArray<Transition>, commander?: Commander): void => {
    const pruned = withoutDeleted(next)
    if (next === current && transitions.length === 0 && pruned.deleted.size === 0) return
    for (const id of pruned.deleted) {
      published.delete(id)
      publishedMotion.delete(id)
      deletedByScene.delete(id)
    }
    current = pruned.state
    publish(current, [...transitions.filter(transition => !pruned.deleted.has(transition.record.id)), ...pruned.transitions], commander)
    persistence.scheduleSave()
  }

  /**
   * The state with each road unit's road weather read now, when the scene has
   * the Weather plugin. A failed Weather read is no engine fault: the units
   * keep the pace last read, and runtime health stays degraded until a
   * Weather read succeeds again.
   */
  const weathered = async (state: EngineState): Promise<EngineState> => {
    try {
      const read = await withRoadWeather(state, config.queries)
      weatherFailing = false
      return read
    } catch (error) {
      weatherFailing = true
      fault('road-weather', error, 'degraded')
      return state
    }
  }

  /** Reads the road weather, then brings the engine to `targetMs`. A fault fails the runtime and is thrown to the caller. */
  const advance = async (targetMs: number): Promise<void> => {
    if (unavailable()) return
    const start = await weathered(current)
    try {
      if (targetMs <= start.timeMs) {
        commit(start, [])
        return
      }
      const outcome = await advanceEngine(start, targetMs, ports)
      commit(outcome.state, outcome.transitions)
      succeeded()
    } catch (error) {
      fault('advance', error, 'failed')
      throw error
    }
  }

  let queue: Promise<unknown> = Promise.resolve()
  const serialize = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work)
    // Each caller observes its own rejection; one failure must not poison later work.
    queue = next.then(() => undefined, () => undefined)
    return next
  }

  /** An id of this kind no object of the scene holds, from the kind's next serial on. */
  const freshId = (kind: 'unit' | 'task'): { readonly id: string; readonly serials: typeof serials } => {
    for (let number = serials[kind]; ; number++) {
      const id = `${kind}-${number}`
      const taken = current.units.has(id) || current.tasks.has(id) || config.objectById?.(id as ObjectId) !== undefined
      if (!taken) return { id, serials: { ...serials, [kind]: number + 1 } }
    }
  }

  const unavailableReason = refusal('runtime_unavailable', 'The Fieldwork runtime is unavailable; inspect runtime health')

  /** Each query by its Capability id; every one reads the current state without what the scene deleted. */
  const queries: Readonly<Record<QueryId, (query: PluginRuntimeQuery, viewer: ReturnType<typeof resolveViewer>) => Promise<unknown>>> = {
    [fieldworkQueryIds.planningBasis]: async query =>
      await readFieldworkPlanningSource({ state: withoutDeleted(current).state, input: query.input, routing }),
    [fieldworkQueryIds.situation]: async (query, viewer) =>
      readSituation({ state: withoutDeleted(current).state, viewer, roles, ...situationInputSchema.parse(query.input) }),
    [fieldworkQueryIds.recommend]: async (query, viewer) =>
      await recommend({ state: withoutDeleted(current).state, viewer, taskId: recommendInputSchema.parse(query.input).taskId, routing }),
    [fieldworkQueryIds.package]: async (query, viewer) =>
      await proposePackage({ state: withoutDeleted(current).state, viewer, taskId: packageInputSchema.parse(query.input).taskId, routing }),
    [fieldworkQueryIds.unitOptions]: async (query, viewer) => {
      const state = withoutDeleted(current).state
      return await readUnitOptions({ state, viewer, roles, actor: actorFor(state.catalog, viewer, 'options'), unitId: unitOptionsInputSchema.parse(query.input).unitId, routing })
    },
    [fieldworkQueryIds.queuedRoutes]: async (query, viewer) =>
      await readQueuedRoutes(withoutDeleted(current).state, published, viewer, queuedPlanRoutesInputSchema.parse(query.input)),
    [fieldworkQueryIds.configuration]: async () => ({ revision, config: configurationRead(current.catalog.config) }),
    [fieldworkQueryIds.outcomes]: async (_, viewer) =>
      readOutcomes({ state: withoutDeleted(current).state, viewer, beganMs: Date.parse(config.scene.world.startsAt), ordersRefused }),
  }

  /**
   * Runs one command as the viewer core stamped for it. A refusal reads
   * `<code>: <message>`. Anything thrown past the refusals is a fault in the
   * engine or runtime, never the caller's: it fails the runtime, and the
   * command is refused as unavailable.
   */
  const runCommand = async (command: CommandEnvelope, context: PluginCommandContext): Promise<CommandResult> => {
    const stamped = context.viewer
    const refused = (reason: string): CommandResult => {
      if (command.kind === fieldworkCommandIds.order) { ordersRefused += 1; persistence.scheduleSave() }
      return { ok: false, commandId: command.id, rejectedAt: nowIso(), reason, code: refusalCode(reason) }
    }
    if (unavailable()) return refused(unavailableReason)
    if (!isFieldworkCommand(command.kind)) return refused(refusal('command_not_accepted', `Fieldwork does not accept ${command.kind}`))
    if (command.kind === fieldworkCommandIds.place && context.origin === 'ai') return refused(refusal('command_not_accepted', 'Only a person drives a unit by hand; order it instead'))
    if (command.kind === fieldworkCommandIds.adviceShown && context.origin === 'ai') return refused(refusal('command_not_accepted', 'Only the desk reports what it showed a person'))
    try {
      await advance(clockMs())
    } catch (error) {
      return refused(refusal('runtime_unavailable', `The Fieldwork runtime failed while advancing: ${message(error)}`))
    }
    try {
      const viewer = resolveViewer(stamped, roles)
      for (let attempt = 0; attempt < routingAttempts; attempt++) {
        commit(current, [])
        const base = current
        let nextSerials = serials
        const prepared = prepareCommand({
          state: base, viewer, roles, by: attributionOf(viewer, command.actorId, context.origin), commandId: command.id,
          newId: kind => {
            const fresh = freshId(kind)
            nextSerials = fresh.serials
            return fresh.id
          },
        }, command.kind, command.payload)
        if (!prepared.ok) return refused(prepared.reason)
        const plan = planIntent(base, prepared.intent, prepared.actor)
        if (!plan.ok) return refused(plan.reason)
        const legs = await prepareLegs(base, plan.routes, routing)
        if (!legs.ok) return refused(legs.reason)
        // The scene may have deleted Fieldwork records while this command was routing; then it plans and routes again.
        commit(current, [])
        if (current !== base) continue
        const outcome = commitIntent(base, prepared.intent, prepared.actor, legs.legs)
        if (!outcome.ok) return refused(outcome.reason)
        const settled = await advanceEngine(outcome.state, outcome.state.timeMs, ports)
        serials = nextSerials
        commit(settled.state, [...outcome.transitions, ...settled.transitions], { id: command.id, sees: viewer.sees })
        if (prepared.intent.kind === 'unit.place' || prepared.intent.kind === 'unit.halt') hands.heard(prepared.intent.unitId)
        succeeded()
        return { ok: true, commandId: command.id, acceptedAt: nowIso() }
      }
      return refused(refusal('records_changed', `Fieldwork records were deleted from the scene each time this command was routed, ${routingAttempts} times in a row; send it again`))
    } catch (error) {
      fault('command', error, 'failed')
      return refused(refusal('runtime_unavailable', `The Fieldwork runtime failed running ${command.kind}: ${message(error)}`))
    }
  }

  /**
   * Lets the units go on whose driver is silent, by the wall clock, as a
   * person's hands are: a paused scene does not count, nor does a time this
   * host itself stood still. One that finds no way stands and is tried again
   * after as long a silence.
   */
  let watchedAt = performance.now()
  const watchHands = async (): Promise<void> => {
    const nowMs = performance.now(), passedMs = Math.min(nowMs - watchedAt, 2 * tickIntervalMs)
    watchedAt = nowMs
    if (unavailable() || sceneClock.read().paused) return
    for (const unitId of hands.passed(passedMs, [...current.units.values()].filter(unit => unit.byHand === true).map(unit => unit.id))) {
      const outcome = await executeIntent(current, { kind: 'unit.halt', unitId, halted: false }, { by: handLostBy, commandable: commandsEveryUnit }, ports)
      if (outcome.ok) commit(outcome.state, outcome.transitions)
    }
  }

  /**
   * One wall-time tick. It has no caller to report to: a fault has already
   * failed the runtime in `advance`, and recording it again changes nothing,
   * so runtime health is where it shows.
   */
  let tickPending = false
  const tick = async (): Promise<void> => {
    try {
      await serialize(async () => {
        await advance(clockMs())
        await watchHands()
      })
    } catch (error) {
      fault('advance', error, 'failed')
    } finally {
      tickPending = false
    }
  }
  const interval = setInterval(() => {
    if (unavailable() || tickPending) return
    tickPending = true
    void tick()
  }, tickIntervalMs)

  return {
    getSnapshot: async () => ({ sceneId: config.sceneId, objects: [...published.values()], capturedAt: nowIso() }),
    subscribe: handler => {
      handlers.add(handler)
      return () => { handlers.delete(handler) }
    },
    sendCommand: (command, context) => serialize(() => runCommand(command, context)),
    invokeQuery: async query => {
      if (unavailable()) throw new Error(unavailableReason)
      const answer = queries[query.capabilityId as QueryId]
      if (answer === undefined) throw new Error(`Fieldwork does not answer ${query.capabilityId}`)
      return await answer(query, resolveViewer(query.viewer, roles))
    },
    validateObjectDeletion: objectId => {
      const unit = current.units.get(objectId)
      if (unit !== undefined && hasLoad(unit)) throw new Error(refusal('unit_loaded', loadedText(current, unit)))
      const track = trackDeletionRefusal(current.combat, objectId)
      if (track !== undefined) throw new Error(track)
    },
    observeCommittedEvents: async events => {
      for (const event of events) {
        if (event.type === 'object.deleted' && (current.units.has(event.objectId) || current.tasks.has(event.objectId))) deletedByScene.add(event.objectId)
        if (event.type === 'object.upserted' && event.object.pluginId === fieldworkPluginId) heldByScene.add(event.object.id)
      }
    },
    setClock: () => serialize(() => advance(clockMs())),
    advanceTo: clock => serialize(() => advance(Date.parse(clock.currentTime))),
    checkpoint: () => serialize(() => persistence.saveNow()),
    health: () => [health],
    close: async () => {
      closed = true
      clearInterval(interval)
      await queue
      await persistence.close()
      handlers.clear()
    },
  }
}

/** The local Fieldwork runtime. Road units route through `routing`; recommendations take their ETAs from its table. */
export const createFieldworkPluginRuntimeAdapter = (adapterConfig: { readonly routing: RoutingAdapter; readonly handSilenceMs?: number }): PluginRuntimeAdapter => ({
  id: fieldworkRuntimeId,
  version: '1.0.0',
  pluginId: fieldworkPluginId,
  clock: 'simulation',
  capabilities: fieldworkCapabilities,
  // A place a second is no history: the scene keeps where the unit is, not each word of it.
  commandEventHistory: { [fieldworkCommandIds.place]: 'snapshot-only' },
  connect: async config => await connectFieldwork(config, adapterConfig.routing, adapterConfig.handSilenceMs ?? handSilenceMs),
})
