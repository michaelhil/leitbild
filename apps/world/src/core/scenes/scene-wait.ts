import { z } from 'zod'
import {
  isoTimestampSchema, procedureRunIdSchema, sceneEventSchema,
  type ActorId, type IsoTimestamp, type ProcedureRunState, type SceneEvent,
} from '../model/index.ts'

// Waiting in a caller's turn for a named change in a scene: a durable
// event, an amount of plant time, or someone else taking over a procedure run
// the caller drives. Generic over the journal; it interprets no plugin's events.

export const sceneWaitMaxMs = 20_000
const maxReturnedEvents = 10

export const sceneWaitInputSchema = z.object({
  afterSequence: z.number().int().nonnegative().optional()
    .describe('Wait for changes after this journal sequence (a step read\'s sequence); omit to wait from now.'),
  maxWaitMs: z.number().int().min(1_000).max(sceneWaitMaxMs).default(sceneWaitMaxMs)
    .describe('Wall time to wait at most, in milliseconds.'),
  simulationSeconds: z.number().min(1).max(600).optional()
    .describe('Return once this much plant time has passed from now.'),
  untilSimulationTime: isoTimestampSchema.optional()
    .describe('Wait until this exact simulation timestamp, e.g. execution.advance acceleration.targetSimulationTime. Exclusive with simulationSeconds.'),
  events: z.array(z.object({
    type: z.string().min(1).max(80).describe('A durable event type, e.g. interaction.signal.received or procedure.run.driver.changed.'),
    procedureRunId: procedureRunIdSchema.optional().describe('Only events of this procedure run.'),
    signalType: z.string().min(1).max(160).optional().describe('Only interaction signals of this type, e.g. process-plant.proposal.approved.'),
  }).strict()).min(1).max(8).optional()
    .describe('Return at the first durable event after afterSequence matching any of these.'),
  procedureRunId: procedureRunIdSchema.optional()
    .describe('Optional: reacquire all branch observations, including current checks and historical sample windows, into next (potentially expensive). Omit for clock-only checkpoint waits; takeover/close/reset detection for scenes you drive remains active.'),
  includeGuidance: z.boolean().optional()
    .describe('With procedureRunId, false omits static instructions/branch definitions/tag descriptions only; it still reacquires all branch observations, including historical sample windows. Default true.'),
}).strict().superRefine((input, context) => {
  if (input.includeGuidance === false && input.procedureRunId === undefined) {
    context.addIssue({ code: 'custom', path: ['includeGuidance'], message: 'includeGuidance:false requires procedureRunId; a clock-only wait carries no procedure view.' })
  }
  if (input.simulationSeconds !== undefined && input.untilSimulationTime !== undefined) {
    context.addIssue({ code: 'custom', path: ['untilSimulationTime'], message: 'Name simulationSeconds or untilSimulationTime, not both.' })
  }
  if (input.simulationSeconds === undefined && input.untilSimulationTime === undefined && input.events === undefined) {
    context.addIssue({ code: 'custom', path: ['simulationSeconds'], message: 'Name simulationSeconds, untilSimulationTime, events, or time and events to wait for.' })
  }
})
export type SceneWaitInput = z.infer<typeof sceneWaitInputSchema>

export const sceneWaitReasonSchema = z.enum(['event', 'simulation-time', 'driver-changed', 'clock-paused', 'timeout'])

export const sceneWaitResultSchema = z.object({
  reason: sceneWaitReasonSchema,
  /** The sequence the wait looked after: afterSequence, or the journal's when the wait began. */
  fromSequence: z.number().int().nonnegative(),
  sequence: z.number().int().nonnegative(),
  simulationTime: isoTimestampSchema,
  paused: z.literal(true).optional(),
  waitedMs: z.number().int().nonnegative(),
  /** A procedure run the caller drove that someone else took over, released, closed or reset. */
  driverChanged: z.object({
    runId: procedureRunIdSchema,
    procedureId: z.string(),
    change: z.enum(['procedure.run.driver.changed', 'procedure.run.closed', 'procedure.run.reset']),
    by: z.string(),
    driver: z.object({ kind: z.enum(['ai', 'person']), label: z.string().optional() }).strict().optional(),
    status: z.string().optional(),
  }).strict().optional(),
  /** The matching events (and the driver change), at most ten. */
  events: z.array(sceneEventSchema).optional(),
  more: z.literal(true).optional(),
}).strict()
export type SceneWaitResult = z.infer<typeof sceneWaitResultSchema>

export interface SceneWaitPorts {
  /** Durable events after a sequence, as the caller may see them. */
  readonly events: (afterSequence: number) => ReadonlyArray<SceneEvent>
  readonly sequence: () => number
  readonly clock: () => { readonly currentTime: IsoTimestamp; readonly paused: boolean }
  /** Wakes the wait when the scene commits events; returns the unsubscribe. */
  readonly subscribe: (wake: () => void) => () => void
  readonly now: () => number
  readonly schedule: (callback: () => void, delayMs: number) => () => void
  /** True once the scene is no longer loaded or is about to go: deleted, reset, its Workspace removed, or World stopping. */
  readonly closed: () => boolean
}

/** The scene closed under a wait; the wait ends at once instead of holding its caller until maxWaitMs. */
export const sceneClosedWhileWaiting = (): Error & { readonly code: 'scene_closed' } =>
  Object.assign(new Error('The scene closed while waiting: it was deleted or reset, its Workspace removed, or World is stopping'), { code: 'scene_closed' as const })

/** The procedure runs a caller drives or drove, to tell when someone else takes one over. */
export interface SceneWaitDrivenRun {
  readonly runId: string
  readonly procedureId: string
  readonly sourceId: string
  readonly plantId: string
}

export const drivenRunsOf = (
  caller: ActorId,
  runs: ReadonlyArray<ProcedureRunState>,
  journal: ReadonlyArray<SceneEvent>,
): ReadonlyArray<SceneWaitDrivenRun> => {
  const drove = new Set(journal.flatMap(event => event.type === 'procedure.run.driver.changed' && event.driver?.actorId === caller ? [event.runId] : []))
  return runs
    .filter(run => run.driver?.actorId === caller || drove.has(run.runId))
    .map(run => ({ runId: run.runId, procedureId: run.procedureId, sourceId: run.sourceId, plantId: run.scope.plantId }))
}

const matches = (filter: NonNullable<SceneWaitInput['events']>[number], event: SceneEvent): boolean => {
  if (event.type !== filter.type) return false
  if (filter.procedureRunId !== undefined) {
    const runId = event.type === 'procedure.run.started' ? event.run.runId : 'runId' in event ? event.runId : undefined
    if (runId !== filter.procedureRunId) return false
  }
  if (filter.signalType !== undefined && (event.type !== 'interaction.signal.received' || event.signal.type !== filter.signalType)) return false
  return true
}

const takenOver = (caller: ActorId, driven: ReadonlyArray<SceneWaitDrivenRun>, event: SceneEvent): SceneWaitResult['driverChanged'] => {
  if (event.type === 'procedure.run.driver.changed' && event.changedBy !== caller) {
    const run = driven.find(candidate => candidate.runId === event.runId)
    if (run === undefined || event.driver?.actorId === caller) return undefined
    return { runId: event.runId, procedureId: run.procedureId, change: event.type, by: event.changedBy,
      ...(event.driver === undefined ? {} : { driver: { kind: event.driver.kind, ...(event.driver.label === undefined ? {} : { label: event.driver.label }) } }) }
  }
  if (event.type === 'procedure.run.closed' && event.closedBy !== caller) {
    const run = driven.find(candidate => candidate.runId === event.runId)
    return run === undefined ? undefined : { runId: event.runId, procedureId: run.procedureId, change: event.type, by: event.closedBy, status: event.status }
  }
  if (event.type === 'procedure.run.reset' && event.resetBy !== caller) {
    const run = driven.find(candidate => candidate.sourceId === event.sourceId && candidate.procedureId === event.procedureId && candidate.plantId === event.scope.plantId)
    return run === undefined ? undefined : { runId: procedureRunIdSchema.parse(run.runId), procedureId: run.procedureId, change: event.type, by: event.resetBy }
  }
  return undefined
}

const tickMs = 250

/** Resolves at the first of: a matching event, the plant time, a take-over, a paused clock while waiting for plant time, or maxWaitMs; rejects when the scene closes. */
export const waitForSceneChange = async (config: {
  readonly input: SceneWaitInput
  readonly caller: ActorId
  readonly driven: ReadonlyArray<SceneWaitDrivenRun>
  readonly ports: SceneWaitPorts
}): Promise<SceneWaitResult> => {
  const { input, ports } = config
  const startedAt = ports.now()
  const fromSequence = input.afterSequence ?? ports.sequence()
  const startClock = ports.clock()
  const targetMs = input.untilSimulationTime !== undefined ? Date.parse(input.untilSimulationTime)
    : input.simulationSeconds === undefined ? undefined : Date.parse(startClock.currentTime) + input.simulationSeconds * 1_000
  let cursor = fromSequence
  const matched: SceneEvent[] = []
  return await new Promise<SceneWaitResult>((resolve, reject) => {
    let settled = false
    const cleanups: Array<() => void> = []
    const abandon = (): void => {
      if (settled) return
      settled = true
      for (const cleanup of cleanups.splice(0)) cleanup()
      reject(sceneClosedWhileWaiting())
    }
    const finish = (reason: SceneWaitResult['reason'], extra: { readonly driverChanged?: SceneWaitResult['driverChanged']; readonly events?: ReadonlyArray<SceneEvent> } = {}): void => {
      if (settled) return
      settled = true
      for (const cleanup of cleanups.splice(0)) cleanup()
      const clock = ports.clock()
      const events = extra.events ?? []
      resolve(sceneWaitResultSchema.parse({
        reason,
        fromSequence,
        sequence: ports.sequence(),
        simulationTime: clock.currentTime,
        ...(clock.paused ? { paused: true } : {}),
        waitedMs: Math.max(0, Math.round(ports.now() - startedAt)),
        ...(extra.driverChanged === undefined ? {} : { driverChanged: extra.driverChanged }),
        ...(events.length === 0 ? {} : { events: events.slice(0, maxReturnedEvents) }),
        ...(events.length > maxReturnedEvents ? { more: true } : {}),
      }))
    }
    const check = (): void => {
      if (settled) return
      if (ports.closed()) return abandon()
      const fresh = ports.events(cursor)
      if (fresh.length > 0) cursor = fresh.at(-1)!.seq
      for (const event of fresh) {
        const driverChanged = takenOver(config.caller, config.driven, event)
        if (driverChanged !== undefined) return finish('driver-changed', { driverChanged, events: [event] })
        if (input.events?.some(filter => matches(filter, event)) === true) matched.push(event)
      }
      if (matched.length > 0) return finish('event', { events: matched })
      if (targetMs !== undefined) {
        const clock = ports.clock()
        // Reaching a bounded advance's target with onComplete:pause is
        // success. Paused means interruption only before the target.
        if (Date.parse(clock.currentTime) >= targetMs) return finish('simulation-time')
        if (clock.paused) return finish('clock-paused')
      }
      if (ports.now() - startedAt >= input.maxWaitMs) return finish('timeout')
    }
    // Plant time passes without events; a short wall tick watches the clock.
    let cancelTick = (): void => {}
    const tick = (): void => {
      check()
      if (!settled) cancelTick = ports.schedule(tick, tickMs)
    }
    cleanups.push(() => cancelTick())
    cleanups.push(ports.subscribe(check))
    cleanups.push(ports.schedule(() => ports.closed() ? abandon() : finish('timeout'), input.maxWaitMs))
    tick()
  })
}
