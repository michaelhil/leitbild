import { semanticVersionSchema,workspaceResourceReferenceSchema,type WorkspaceId } from '@leitbild/contracts'
import { createOperationScope, createStorageBudget, type StorageBudget } from '@leitbild/module-runtime'
import { rewritten, written, type Scene } from '@shared/components'
import { createCaptureAdmission } from '../../features/historian/capture-admission.ts'
import { readDashboards, writeDashboards, type DashboardFile } from '../../features/displays/dashboards/store.ts'
import { randomUUID } from 'node:crypto'
import { cp,lstat,mkdir,readdir,readFile,rm } from 'node:fs/promises'
import { join } from 'node:path'
import { z,ZodError } from 'zod'
import { openRunHistorian, recordedHistoryOf } from '../../features/historian/store.ts'
import { createProcedureSourceService,type ProcedureSourceService } from '../../features/procedures/source.ts'
import { capabilityJsonSchema, isPublicCapability } from '../../simulation/capabilities.ts'
import { worldCoreCapabilities } from '../../simulation/core-capabilities.ts'
import type { PackRuntimeAdapter, PackWorkspaceCapability } from '../../simulation/protocol.ts'
import { createRuntimeHub } from '../../simulation/runtime-hub.ts'
import type { CompiledScenario,IsoTimestamp,RunRoles,SimulationClockState,SimulationRunEvent,SimulationRunId } from '../model/index.ts'
import {
  newSimulationRunId,
  pausedClock,
  runRolesOf,
  sidedObjectAudienceIssue,
} from '../model/index.ts'
import { createSimulationClock,nowIso,pausedAsShown } from '../model/time.ts'
import { scenarioPreviewFor,type ScenarioPreview } from '../scenarios/authoring-preview.ts'
import type { ResolvedScenarioRuntime, ScenarioRuntimeResolver } from '../scenarios/runtime-resolver.ts'
import type { FormGiven } from '../scenes/form.ts'
import { createPreparedScenes, type PreparedScenes } from '../scenes/prepared.ts'
import { sceneDigest, isSceneFormRefusal, listStoredScenes, readGivenScene, sceneFormRefusal, readBegan, readStoredScene, scenePaths, textsOf, withKept, writeBegan, writeStoredScene, type Began, type StoredScene } from '../scenes/stored.ts'
import { worldWorkspacePaths } from '../workspaces/paths.ts'
import { createJsonlEventLog } from './event-log.ts'
import type { SimulationRunRuntimeMetricsSnapshot } from './runtime-metrics.ts'
import { defaultSimulationRunRuntimePolicy } from './runtime-persistence-policy.ts'
import { createJsonRuntimeStateStore } from './runtime-state-store.ts'
import { createExecutionStore } from './execution-store.ts'
import { accelerationStateSchema,executionAdvanceInputSchema,executionCheckpointWallIntervalMs,executionSetInputSchema,runCopyInputSchema,runExecutionStateSchema,type AccelerationState,type AdvanceCompletion,type ExecutionSetInput,type RunExecutionState,type RunPace,type RunPlayback } from './execution.ts'
import type { SimulationRunCapabilities } from './runtime.ts'
import { createSimulationRunRuntime,type ActiveSimulationCapability,type SimulationRunRuntime } from './runtime.ts'
import { assertSimulationRunRecoveryNotRequired, createSimulationRunSnapshotStore } from './snapshot-store.ts'
import { createSimulationRunStateStore } from './state-store.ts'
import { createKeyedOperations } from '../storage/keyed-operations.ts'
import { readGuideAttempt, type GuideFile } from '../guides/store.ts'
import { guideAttemptIdSchema, guideAttemptSchema } from '../guides/attempt.ts'
import { createPresentationDelivery, type PresentationDelivery } from '../guides/presentation.ts'
import type { GuidePromptEvidenceReader } from '../guides/prompt-evidence.ts'
import { writeAtomic } from '../storage/atomic-write.ts'
import type { RunContinuationSeed } from './execution.ts'
import type { PackRuntimeQuery } from '../../simulation/protocol.ts'
import { createEngineeringService, type EngineeringService } from '../engineering/service.ts'
import { isExternalRunId, lastWrittenMs, sharedScreensOtherScenario, sharedScreensRealtimeOnly, type SharedScreensPolicy } from './shared-screens.ts'

const maxRestoredEventHistoryBytes = 8 * 1024 * 1024

export type SimulationRunLeaseKind = 'realtime' | 'api' | 'background' | 'maximum-pace'

export interface SimulationRunLeaseSummary {
  readonly simulationRunId: SimulationRunId
  readonly leaseCount: number
  readonly leasesByKind: Readonly<Record<SimulationRunLeaseKind, number>>
}

export interface SimulationRunSummary {
  readonly id: SimulationRunId
  /** The scene's name, its label in the form. */
  readonly title: string
  /** The id its form carries: the prepared scene it was made from, or the arrangement's own. */
  readonly scenarioId: string | null
  /** The stored record's digest (sceneDigest): changes when, and only when, the stored scene changes. */
  readonly digest: string | null
  /** When its now began: made, or begun again by Reset. */
  readonly createdAt: string | null
  readonly loaded: boolean
  // Of a loaded Run, live; of another, where it stood when last closed, or as its stored snapshot was first read.
  readonly snapshotSeq: number | null
  /** Null also for a scene with sides: the count would tell every reader how much each side has. */
  readonly objectCount: number | null
  readonly clock: SimulationClockState | null
  readonly activeCapabilityIds: ReadonlyArray<string>
  /** The scene it was made from, as that one stood (the form's `from`). */
  readonly from: NonNullable<Scene['from']> | null
  /** The roles the Run declares; null in open mode or when unreadable. */
  readonly roles: RunRoles | null
  readonly loadError?: string
}

/** What a summary says of a Run's snapshot. */
export type StandingRun = Pick<SimulationRunSummary, 'snapshotSeq' | 'objectCount' | 'clock'>

/** What a summary needs of what a now began from, kept in memory: when, its roles, its engines and its epoch. */
interface BeganFacts {
  readonly at: string
  readonly roles: RunRoles | null
  readonly engines: Began['engines']
  readonly epoch: string
}
const factsOf = (began: Began): BeganFacts => ({ at: began.at, roles: runRolesOf(began.compiled), engines: began.engines, epoch: began.epoch })

/** A scene's name: its label in the form. */
const sceneNameSchema = z.string().trim().min(1).max(256)

/** What of a stored scene its compile reads, its arrangement and what is told of it: the key of the compile cache. */
const compiledKey = (stored: StoredScene): string => sceneDigest({ arranged: stored.arranged, told: textsOf(stored) })

/**
 * What a scene that begins again because what it saved no longer fits says, as its new now's first event
 * (simulationRun.reset). One sentence for every cause, naming no object, since every side of a scene sees a reset;
 * the cause goes to the server log.
 */
const savedNoLongerFits = 'Begun again: what was saved no longer fits this release'
/**
 * What an arrange given without the scene's script hears when only what was kept of the stored scene cannot take it (D13):
 * one sentence naming no event, no time and no text, so the script stays unseen.
 */
const scriptNeedsIt = 'The scene needs the things this arrangement removes or changes; keep them as they are'
/** A recovery marker: reopening a scene that carries one is refused (Reset begins it again). */
const recoveryRequired = (error: unknown): boolean =>
  error instanceof Error && (error as Error & { code?: unknown }).code === 'simulation_run_recovery_required'
/** Where a saved snapshot's clock stands; undefined when there is no snapshot or it cannot be read (such a now goes). */
const clockIn = async (path: string): Promise<string | undefined> => {
  try { return (JSON.parse(await readFile(path, 'utf8')) as { readonly clock?: { readonly currentTime?: string } }).clock?.currentTime }
  catch { return undefined }
}
const exists = async (path: string): Promise<boolean> => {
  try { await lstat(path); return true } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error }
}

const standingOf = (snapshot: { readonly seq: number; readonly objects: ReadonlyArray<unknown>; readonly clock?: SimulationClockState }): StandingRun =>
  ({ snapshotSeq: snapshot.seq, objectCount: snapshot.objects.length, clock: snapshot.clock ?? null })

/**
 * A Run as /health/details reports it, without reading its files: its snapshot's facts from memory (a loaded Run's, or
 * where a Run not loaded stands, when known), and the size of its stored snapshot (null before the first is written).
 */
export type SimulationRunHealth = { readonly id: SimulationRunId; readonly loaded: boolean; readonly snapshotBytes: number | null } & Partial<StandingRun>

export interface SimulationRunRegistryStatus {
  readonly dataDir: string
  readonly storage: {
    readonly totalBytes: number
    readonly fileCount: number
    readonly directoryCount: number
  }
  readonly simulationRuns: ReadonlyArray<SimulationRunHealth>
  readonly loadedRuntimeMetrics: ReadonlyArray<SimulationRunRuntimeMetricsSnapshot>
  readonly leases: ReadonlyArray<SimulationRunLeaseSummary>
}

/** The Runs a Workspace holds in memory now, and which of them advance. */
export interface SimulationRunRegistryActivity {
  readonly loadedRunIds: ReadonlyArray<SimulationRunId>
  /** Loaded Runs whose clock plays, or that a maximum-pace job is still advancing. */
  readonly advancingRunIds: ReadonlyArray<SimulationRunId>
}

/** Arms one idle-close countdown and returns its disarm; the countdown's close settles when the Run is closed or kept. */
export type IdleRuntimeCloseTimer = (closeIfIdle: () => Promise<void>, delayMs: number) => () => void

const wallClockIdleRuntimeCloseTimer: IdleRuntimeCloseTimer = (closeIfIdle, delayMs) => {
  const timer = setTimeout(() => { void closeIfIdle() }, delayMs)
  timer.unref?.()
  return () => clearTimeout(timer)
}

interface MaximumPaceController {
  stopRequested: boolean
  destination: { playback: RunPlayback; pace: RunPace }
  preserveAcceleration: boolean
  readonly done: Promise<void>
}

/** A scene is made from a prepared scene, by its id, or from a scene given at a door (stored.ts, readGivenScene). */
export type CreateSimulationRun = (
  | { readonly scenarioId: string; readonly scene?: never }
  | { readonly scene: unknown; readonly scenarioId?: never }
) & {
  readonly autoPlay?: boolean
  /** Made to wait at its beginning, paused, until someone plays it (world.scenario.create). */
  readonly paused?: boolean
}

/** What `ensure` asks for: an external Run of this prepared scene, playing. */
export interface EnsureSimulationRun {
  readonly scenarioId: string
}

/** How `ensure` found the Run: loaded already, loaded from disk, made fresh, or made fresh in place of a failed one. */
export type EnsuredSimulationRunState = 'existing' | 'loaded' | 'created' | 'recreated'

export interface SimulationRunRegistry {
  readonly workspaceId: WorkspaceId
  readonly engineering: EngineeringService
  readonly sourceEpoch: (id: SimulationRunId) => Promise<string | null>
  readonly captureContinuation: (id: SimulationRunId, reads: ReadonlyArray<PackRuntimeQuery>) => Promise<RunContinuationSeed>
  /** Used by the private worker registry only, rooted outside public Run storage. */
  readonly restoreContinuation: (seed: RunContinuationSeed) => Promise<SimulationRunRuntime>
  /** What a scene's form is read with here: the library and the installed Packs as its plugins (core/scenes/components.ts). */
  readonly form: FormGiven
  readonly installedCapabilities: ReadonlyArray<ActiveSimulationCapability>
  readonly workspaceCapabilities: ReadonlyArray<PackWorkspaceCapability>
  readonly create: (config: CreateSimulationRun) => Promise<SimulationRunRuntime>
  /**
   * The external Run with this id, ready to join (only where the registry has
   * a shared-screens policy): a loaded one is kept, one on disk is loaded, a
   * failed one of this Scenario is deleted and made fresh, a missing one is
   * created with this id, playing. One of another Scenario is refused
   * (shared_screens_other_scenario), never replaced. Answers once the Run is registered,
   * before it has finished starting; a join waits for it. Concurrent ensures
   * of one id give one Run.
   */
  readonly ensure: (id: SimulationRunId, request: EnsureSimulationRun) => Promise<EnsuredSimulationRunState>
  /** Deletes stored external Runs not written for the policy's lifetime and not watched now; returns their ids. */
  readonly sweepExternalRuns: (now: number) => Promise<ReadonlyArray<SimulationRunId>>
  /** Another scene as this one stands now (copyRun). */
  readonly copy: (sourceId: SimulationRunId, input: { readonly name?: string }) => Promise<SimulationRunRuntime>
  /** Whether this loaded Run advances, including a running maximum-pace job over its paused realtime clock. */
  readonly isAdvancing: (id: SimulationRunId) => boolean
  readonly executionStatus: (id: SimulationRunId) => Promise<RunExecutionState>
  readonly executionOverview: (id: SimulationRunId) => Promise<RunExecutionState>
  readonly setExecution: (id: SimulationRunId, input: ExecutionSetInput) => Promise<RunExecutionState>
  /**
   * A screen holding roles joined the Run. A new Run that declares roles
   * starts paused, so its clock does not run while its players still choose
   * their roles; the first screen to join with roles starts it playing in
   * realtime. Once anyone set the Run's execution, or it played, a join
   * changes nothing. A start that fails leaves the Run waiting, so the next
   * join retries; after a World restart the Run waits for the Host's Play.
   */
  readonly screenJoined: (id: SimulationRunId) => Promise<void>
  /**
   * Shared screens: whether any screen of external Run `id` is in sight now (realtime `rest`). With none in sight for
   * `unwatchedHoldDelayMs` a playing clock holds, marked `unwatched`; with one in sight again a clock held so plays
   * on at once. A clock a person paused stays paused. Any other Run, a Leitbild operator's own, is never held.
   */
  readonly watching: (id: SimulationRunId, watched: boolean) => void
  readonly advanceExecution: (id: SimulationRunId, input: { readonly minutes: number; readonly onComplete?: AdvanceCompletion }) => Promise<RunExecutionState>
  readonly load: (id: SimulationRunId) => Promise<SimulationRunRuntime>
  readonly reset: (id: SimulationRunId) => Promise<SimulationRunRuntime>
  /**
   * Arranges scene `id` anew from a scene given at a door (readGivenScene), over the stored record whose digest the writer
   * read (`seen`, sceneDigest): a record written since is refused (scene_changed), and so is another id. The scene is read
   * and compiled as at making; the stored `from` is kept. A scene made from another as that one stood begins from its own
   * arrangement from now on. A scene that has not started (notStarted) begins again at once (`began`), its clock
   * standing there, and is refused as busy under requests in flight; one under way plays on. Returns the new
   * record's `digest`. `keepsScript`: the scene was given without its script (stored.ts), which stays as stored, and so
   * does each text it leaves out (D13, an AI caller); a refusal its own words do not bring then names none of what was
   * kept (scriptNeedsIt).
   */
  readonly arrange: (id: SimulationRunId, scene: unknown, seen: string, options?: { readonly keepsScript?: boolean }) => Promise<{ readonly digest: string; readonly began: boolean }>
  readonly delete: (id: SimulationRunId) => Promise<boolean>
  /** Names the scene: its label in the form (renameRun). */
  readonly rename: (id: SimulationRunId, name: string | null, expectedTitle: string) => Promise<SimulationRunSummary>
  /** The scene's stored dashboards (scenes/<id>/dashboards.json): read when asked, never on load; a change is one step of its lifecycle. */
  readonly dashboards: (id: SimulationRunId) => DashboardFile
  /** Participant progress is read by opaque attempt identity, never broadcast with the Run snapshot. */
  readonly guideFile: (id: SimulationRunId, attemptId: string) => GuideFile
  readonly presentation: PresentationDelivery
  readonly readGuidePromptEvidence: GuidePromptEvidenceReader
  readonly get: (id: SimulationRunId) => SimulationRunRuntime | undefined
  readonly list: () => ReadonlyArray<SimulationRunRuntime>
  readonly listKnown: () => Promise<ReadonlyArray<SimulationRunSummary>>
  readonly summary: (id: SimulationRunId) => Promise<SimulationRunSummary>
  /**
   * The roles a Run declares, read from what its now began from, once a change of it under way is over. A Run whose
   * beginning was cut short or no longer reads is loaded for them, which begins it.
   */
  readonly runRoles: (id: SimulationRunId) => Promise<RunRoles | null>
  readonly status: () => Promise<SimulationRunRegistryStatus>
  /**
   * The loaded Runs and those advancing, read from memory alone: it loads no
   * Run, does no I/O and touches no lease or idle-close countdown.
   */
  readonly activity: () => SimulationRunRegistryActivity
  readonly acquireLease: (id: SimulationRunId, kind: SimulationRunLeaseKind) => () => void
  readonly setBackgroundExecution: (id: SimulationRunId, enabled: boolean) => Promise<SimulationRunLeaseSummary>
  readonly leaseSummary: (id: SimulationRunId) => SimulationRunLeaseSummary
  /** The prepared scenes World ships, read only: a scene of one's own is made from one. */
  readonly prepared: PreparedScenes
  /** A prepared scene compiled with today's library, as a scene made from it now would begin. */
  readonly compilePrepared: (scenarioId: string) => Promise<CompiledScenario | undefined>
  /** A scene given at a door, read and compiled as a scene made of it would begin, and nothing kept of it. */
  readonly preview: (scene: unknown) => Promise<ScenarioPreview>
  /** The stored scene, in the form; null when there is none. */
  readonly storedScene: (id: SimulationRunId) => Promise<StoredScene | null>
  /** The Compiled Scenario its now began from. */
  readonly compiledScenarioForRun: (id: SimulationRunId) => Promise<CompiledScenario>
  /** The Compiled Scenario a loaded Run started from, read without I/O; throws for a Run that is not loaded. */
  readonly loadedCompiledScenario: (id: SimulationRunId) => CompiledScenario
  readonly shutdown: () => Promise<void>
  readonly close: (id: SimulationRunId) => Promise<boolean>
  readonly isIdle: () => boolean
  /** The Workspace is closing: waits on its Runs end at once while its requests drain before shutdown. */
  readonly beginClose: () => void
  /** True from beginClose or shutdown on. */
  readonly closing: () => boolean
}

export const createSimulationRunRegistry = (config: {
  readonly dataDir: string
  readonly workspaceId: WorkspaceId
  readonly runtimeAdapters: ReadonlyArray<PackRuntimeAdapter>
  readonly workspaceCapabilities?: ReadonlyArray<PackWorkspaceCapability>
  readonly scenarioRuntimeResolver: ScenarioRuntimeResolver
  /** The prepared scenes (src/scenes), as stored. */
  readonly preparedScenes: ReadonlyArray<StoredScene>
  /** A stored scene compiled with the installed Packs (core/scenes/compile.ts, compileScene). */
  readonly compileScene: (stored: StoredScene) => Promise<CompiledScenario>
  readonly storageBudget?: StorageBudget
  readonly idleRuntimeCloseDelayMs?: number
  readonly idleRuntimeCloseTimer?: IdleRuntimeCloseTimer
  readonly procedureSourceService?: ProcedureSourceService
  readonly readGuidePromptEvidence?: GuidePromptEvidenceReader
  /** The reserved Workspace's policy (shared-screens.ts); absent everywhere else. */
  readonly sharedScreens?: SharedScreensPolicy
}): SimulationRunRegistry => {
  const simulationRuns = new Map<SimulationRunId, SimulationRunRuntime>()
  /**
   * New Runs that declare roles, paused until the first screen joins with roles
   * (`screenJoined`). The mark lives in this process: it survives an idle close
   * and reload, but after a World restart such a Run waits for the Host's Play.
   */
  const awaitingFirstScreen = new Set<SimulationRunId>()
  const loadedCompiledScenarios = new Map<SimulationRunId, CompiledScenario>()
  const lifecycle = createKeyedOperations<SimulationRunId>()
  const presentation = createPresentationDelivery()
  const runSubject = (id: SimulationRunId) => workspaceResourceReferenceSchema.parse({ workspaceId: config.workspaceId, moduleId: 'world', type: 'world.simulation-run', id })
  let shuttingDown = false
  let closeRequested = false
  const definitionOperations = createOperationScope('World scene previews')
  const procedureSourceService = config.procedureSourceService ?? createProcedureSourceService()
  const creatingSimulationRuns = new Map<SimulationRunId, Promise<SimulationRunRuntime>>()
  const leasesBySimulationRun = new Map<SimulationRunId, Map<string, SimulationRunLeaseKind>>()
  const backgroundReleases = new Map<SimulationRunId, () => void>()
  const maximumPaceJobs = new Map<SimulationRunId, MaximumPaceController>()
  const executionStates = new Map<SimulationRunId, RunExecutionState>()
  const executionOperations = createKeyedOperations<SimulationRunId>()
  const copyOperations = createKeyedOperations<SimulationRunId>()
  const idleRuntimeCloseDisarms = new Map<SimulationRunId, () => void>()
  // Shared screens: the external Runs out of sight, each with its pending hold (`watching`).
  const unwatchedHolds = new Map<SimulationRunId, () => void>()
  const ensureOperations = createKeyedOperations<SimulationRunId>()
  const idleRuntimeCloseDelayMs = config.idleRuntimeCloseDelayMs ?? defaultSimulationRunRuntimePolicy.idleRuntimeCloseDelayMs
  const armIdleRuntimeClose = config.idleRuntimeCloseTimer ?? wallClockIdleRuntimeCloseTimer
  let nextLeaseNumber = 0
  let engineering: EngineeringService | undefined
  const workspacePaths = worldWorkspacePaths(config.dataDir, config.workspaceId)
  const workspaceRoot = workspacePaths.root
  const storageBudget = config.storageBudget ?? createStorageBudget({ root: config.dataDir })
  const sceneRoot = workspacePaths.scenes
  const pathsOf = (id: SimulationRunId) => scenePaths(sceneRoot, id)
  // What the form is read with: the component library and the plugins of the installed Packs.
  const form = config.scenarioRuntimeResolver.form
  // The prepared scenes, as shipped; a Workspace stores only its own scenes (core/scenes/stored.ts).
  const prepared = createPreparedScenes(config.preparedScenes)
  // Compiled arrangements by digest of what the compiler reads: the library is this process's, so one arrangement
  // compiles the same each time; a small working set, not every edit forever.
  const compiledArrangements = new Map<string, Promise<CompiledScenario>>()
  // Each stored scene as read or last written, and the facts of what its now began from, kept so that a list or a
  // summary does not read the files of every scene each time. Every write here goes through these.
  const storedScenes = new Map<SimulationRunId, { readonly stored: StoredScene; readonly digest: string }>()
  const beganFacts = new Map<SimulationRunId, BeganFacts | null>()
  // Where each Run not loaded now stands: as it was when last closed, or as its stored snapshot was first read. A summary
  // or execution read of such a Run answers from here, so a page polling it does not read its snapshot each time.
  const standingRuns = new Map<SimulationRunId, StandingRun>()
  const installedCapabilities: ReadonlyArray<ActiveSimulationCapability> = [
    ...worldCoreCapabilities.map(capability => ({ packId: 'world', runtimeId: 'world.core', capability })),
    ...config.runtimeAdapters.flatMap(adapter =>
      adapter.capabilities.map(capability => ({ packId: adapter.packId, runtimeId: adapter.id, capability }))),
  ]

  const compileValidated = async (stored: StoredScene): Promise<CompiledScenario> => {
    let compiled: CompiledScenario
    try { compiled = await config.compileScene(stored) }
    catch (error) {
      if (error instanceof z.ZodError || isSceneFormRefusal(error)) throw error
      throw new z.ZodError([{ code: 'custom', path: [], message: error instanceof Error ? error.message : String(error) }])
    }
    const resolved = config.scenarioRuntimeResolver.resolve(compiled)
    const runtimeIds = new Set(resolved.runtimes.map(runtime => runtime.runtimeId))
    const available = new Map(installedCapabilities.filter(entry => entry.runtimeId === 'world.core' || runtimeIds.has(entry.runtimeId)).map(entry => [entry.capability.id, entry.capability]))
    for (const runtime of resolved.runtimes) {
      const adapter = config.runtimeAdapters.find(adapter => adapter.id === runtime.runtimeId)!
      for (const queryId of adapter.requiredQueries?.(resolved.runtimeConfigByRuntimeId[runtime.runtimeId]) ?? []) {
        if (available.get(queryId)?.kind !== 'query') throw new z.ZodError([{ code: 'custom', path: ['packs', runtime.packId, 'config'], message: `${runtime.packId} requires an active query provider: ${queryId}` }])
      }
    }
    for (const cue of compiled.timeline?.cues ?? []) {
      for (const action of cue.actions) {
        if (action.type !== 'invoke_capability') continue
        const capability = available.get(action.capabilityId)
        const path = ['events', cue.id]
        if (!capability || capability.kind !== 'command' || capability.schedulable !== true) {
          throw new z.ZodError([{ code: 'custom', path, message: `Capability ${action.capabilityId} is not an active schedulable command` }])
        }
        const input = capability.input.safeParse(action.input)
        if (!input.success) throw new z.ZodError(input.error.issues.map(issue => ({ ...issue, path: [...path, ...issue.path] })))
      }
    }
    return compiled
  }

  const capabilityIdsForRuntimeIds = (runtimeIds: ReadonlyArray<string>): ReadonlyArray<string> => {
    const activeRuntimeIds = new Set(runtimeIds)
    return [...new Set(installedCapabilities
      .filter(entry => isPublicCapability(entry.capability) && (entry.runtimeId === 'world.core' || activeRuntimeIds.has(entry.runtimeId)))
      .map(entry => entry.capability.id))].sort()
  }

  /** A stored scene compiled with today's library, and checked. */
  const compileStored = (stored: StoredScene): Promise<CompiledScenario> => {
    const key = compiledKey(stored)
    const existing = compiledArrangements.get(key)
    if (existing) return existing
    const compiling = compileValidated(stored)
    compiledArrangements.set(key, compiling)
    if (compiledArrangements.size > 32) compiledArrangements.delete(compiledArrangements.keys().next().value!)
    void compiling.catch(() => {
      if (compiledArrangements.get(key) === compiling) compiledArrangements.delete(key)
    })
    return compiling
  }

  const clearIdleRuntimeCloseTimer = (id: SimulationRunId): void => {
    const disarm = idleRuntimeCloseDisarms.get(id)
    if (!disarm) return
    disarm()
    idleRuntimeCloseDisarms.delete(id)
  }

  const leaseCountFor = (id: SimulationRunId): number =>
    leasesBySimulationRun.get(id)?.size ?? 0

  const leaseSummary = (id: SimulationRunId): SimulationRunLeaseSummary => {
    const leasesByKind: Record<SimulationRunLeaseKind, number> = {
      realtime: 0,
      api: 0,
      background: 0,
      'maximum-pace': 0,
    }
    const leases = leasesBySimulationRun.get(id)
    if (leases) for (const kind of leases.values()) leasesByKind[kind] += 1
    return { simulationRunId: id, leaseCount: leases?.size ?? 0, leasesByKind }
  }

  const scheduleIdleRuntimeCloseIfUnleased = (id: SimulationRunId): void => {
    clearIdleRuntimeCloseTimer(id)
    if (idleRuntimeCloseDelayMs < 0) return
    if (!simulationRuns.has(id)) return
    if (creatingSimulationRuns.has(id)) return
    if (leaseCountFor(id) > 0) return
    idleRuntimeCloseDisarms.set(id, armIdleRuntimeClose(async () => {
      idleRuntimeCloseDisarms.delete(id)
      if (leaseCountFor(id) > 0) return
      if (!simulationRuns.has(id)) return
      try {
        await lifecycle.run(id, async () => {
          if (leaseCountFor(id) === 0) await closeLoaded(id)
        })
      } catch (err) {
        console.error(`idle simulation run close failed for ${id}:`, err)
      }
    }, idleRuntimeCloseDelayMs))
  }

  const leaseSummaries = (): ReadonlyArray<SimulationRunLeaseSummary> =>
    [...leasesBySimulationRun.keys()]
      .map(leaseSummary)
      .sort((left, right) => left.simulationRunId.localeCompare(right.simulationRunId))

  const acquireLease = (id: SimulationRunId, kind: SimulationRunLeaseKind): (() => void) => {
    if (shuttingDown) throw new Error('Simulation Run registry is shutting down')
    clearIdleRuntimeCloseTimer(id)
    const leaseId = `${kind}:${++nextLeaseNumber}`
    const leases = leasesBySimulationRun.get(id) ?? new Map<string, SimulationRunLeaseKind>()
    leases.set(leaseId, kind)
    leasesBySimulationRun.set(id, leases)
    let released = false
    return () => {
      if (released) return
      released = true
      const current = leasesBySimulationRun.get(id)
      if (!current) return
      current.delete(leaseId)
      if (current.size === 0) leasesBySimulationRun.delete(id)
      scheduleIdleRuntimeCloseIfUnleased(id)
    }
  }

  const capabilitiesFor = (
    scenarioRuntime: ReturnType<ScenarioRuntimeResolver['resolve']>,
  ): Omit<SimulationRunCapabilities, 'simulationRunId'> => {
    const activeRuntimeIds = new Set(scenarioRuntime.runtimes.map(runtime => runtime.runtimeId))
    const activeAdapters = config.runtimeAdapters.filter(adapter => activeRuntimeIds.has(adapter.id))
    const capabilities = [
      ...worldCoreCapabilities.map(capability => ({
        id: capability.id,
        kind: capability.kind,
        title: capability.title,
        description: capability.description,
        risk: capability.risk,
        idempotent: capability.idempotent,
        ...(capability.schedulable === undefined ? {} : { schedulable: capability.schedulable }),
        inputSchema: capabilityJsonSchema(capability.input),
        outputSchema: capabilityJsonSchema(capability.output),
        packId: 'world',
        runtimeId: 'world.core',
      })),
      ...activeAdapters.flatMap(adapter => adapter.capabilities.filter(isPublicCapability).map(capability => ({
        id: capability.id,
        kind: capability.kind,
        title: capability.title,
        description: capability.description,
        risk: capability.risk,
        idempotent: capability.idempotent,
        ...(capability.schedulable === undefined ? {} : { schedulable: capability.schedulable }),
        inputSchema: capabilityJsonSchema(capability.input),
        outputSchema: capabilityJsonSchema(capability.output),
        packId: adapter.packId,
        runtimeId: adapter.id,
      }))),
    ].sort((left, right) => left.id.localeCompare(right.id) || left.runtimeId.localeCompare(right.runtimeId))
    return {
      workspaceId: config.workspaceId,
      scenarioId: scenarioRuntime.scenarioId,
      activePackIds: [...scenarioRuntime.scenario.packs],
      runtimes: activeAdapters.map(adapter => ({
        id: adapter.id,
        packId: adapter.packId,
        clock: adapter.clock,
      })).sort((left, right) => left.id.localeCompare(right.id)),
      capabilities,
      wikiRefs: scenarioRuntime.packs.flatMap(pack => pack.knowledge?.wikiRefs ?? []),
      recording: {
        selections: scenarioRuntime.scenario.recording,
        profiles: scenarioRuntime.packs.flatMap(pack => {
          const runtimeId = scenarioRuntime.runtimes.find(runtime => runtime.packId === pack.descriptor.id)?.runtimeId
          if (runtimeId === undefined) return []
          return (pack.recording?.profiles ?? []).map(profile => ({
            ...profile,
            packId: pack.descriptor.id,
            runtimeId,
          }))
        }),
      },
    }
  }

  const validateRestoredEvents = (id: SimulationRunId, events: ReadonlyArray<SimulationRunEvent>): void => {
    let previousSeq = 0
    for (const event of events) {
      if (event.simulationRunId !== id) {
        throw new Error(`event log simulation run mismatch: expected ${id}, got ${event.simulationRunId}`)
      }
      if (event.seq <= previousSeq) {
        throw new Error(`event log sequence regression for ${id}: ${event.seq} after ${previousSeq}`)
      }
      previousSeq = event.seq
    }
  }

  const validateRestoredEventTail = (id: SimulationRunId, event: SimulationRunEvent | null): void => {
    if (event === null) return
    if (event.simulationRunId !== id) {
      throw new Error(`event log simulation run mismatch: expected ${id}, got ${event.simulationRunId}`)
    }
  }

  /** A failure that is the fault of what is stored: it is not in the form, or no longer compiles. */
  const isFaultOfStored = (error: unknown): boolean => error instanceof SyntaxError || error instanceof ZodError || isSceneFormRefusal(error)
  const loggedFaults = new Set<string>()
  /** What is wrong with the files of scene `id` names its things, which may be one side's: the log is told, whoever asked only that it is so. */
  const unreadable = (id: SimulationRunId, error: unknown): Error => {
    const fault = `scene ${id} cannot be opened: ${error instanceof Error ? error.message : String(error)}`
    // A list reads every scene each time: each fault is logged once.
    if (!loggedFaults.has(fault)) console.error(fault)
    loggedFaults.add(fault)
    return Object.assign(new Error('This scene is unreadable to this release of World; its log says why'), { code: 'scene_unreadable' })
  }

  const unreadableSnapshotMessage = (err: unknown): string => {
    const message = err instanceof Error ? err.message : 'snapshot could not be read'
    return message.length <= 2_000 ? message : `${message.slice(0, 1_997)}...`
  }

  const executionStoreFor = (id: SimulationRunId) => createExecutionStore(pathsOf(id).execution)

  const validateRetainedObjects = (runtime: ResolvedScenarioRuntime, objects: ResolvedScenarioRuntime['initialObjects']): void => {
    for (const pack of runtime.packs) {
      if (pack.validateRetainedObjects) pack.validateRetainedObjects(objects.filter(object => object.packId === pack.descriptor.id))
    }
  }

  const notFound = (id: SimulationRunId): Error => new Error(`Simulation Run not found: ${id}`)

  /** Stored scene `id`, read once and then from memory; null when there is none. */
  const readScene = async (id: SimulationRunId): Promise<StoredScene | null> => {
    const known = storedScenes.get(id)
    if (known !== undefined) return known.stored
    const stored = await readStoredScene(pathsOf(id).scene).catch((error: unknown) => { throw isFaultOfStored(error) ? unreadable(id, error) : error })
    if (stored !== null) storedScenes.set(id, { stored, digest: sceneDigest(stored) })
    return stored
  }
  const sceneOrRefuse = async (id: SimulationRunId): Promise<StoredScene> => {
    const stored = await readScene(id)
    if (stored === null) throw notFound(id)
    return stored
  }
  const writeScene = async (id: SimulationRunId, stored: StoredScene): Promise<void> => {
    await writeStoredScene(pathsOf(id).scene, stored)
    storedScenes.set(id, { stored, digest: sceneDigest(stored) })
  }
  /** What scene `id`'s now began from, as a summary needs it; null for a scene with no beginning (one cut short). */
  const beganOf = async (id: SimulationRunId): Promise<BeganFacts | null> => {
    const known = beganFacts.get(id)
    if (known !== undefined) return known
    const began = await readBegan(pathsOf(id).began)
    const facts = began === null ? null : factsOf(began)
    beganFacts.set(id, facts)
    return facts
  }

  /** A scene to make, as it is stored: the prepared scene it names, or the scene given, read by the one reader. */
  const sceneToMake = (request: CreateSimulationRun): StoredScene => {
    if (request.scenarioId === undefined) return readGivenScene(request.scene)
    const scenarioId = z.string().min(1).parse(request.scenarioId)
    const scene = prepared.current(scenarioId)
    if (scene === undefined) throw new Error(`unknown Scenario: ${scenarioId}`)
    return scene.scene
  }

  /** What a now began from, checked against the plugins and engines installed now. */
  const resolveBegan = (id: SimulationRunId, began: Began): ResolvedScenarioRuntime => {
    const scenarioRuntime = config.scenarioRuntimeResolver.resolve(began.compiled)
    const packVersions = new Map(scenarioRuntime.packs.map(pack => [pack.descriptor.id, pack.descriptor.version]))
    const installedAdapters = new Map(config.runtimeAdapters.map(adapter => [adapter.id, adapter]))
    if (JSON.stringify(began.packs.map(pack => pack.id).sort()) !== JSON.stringify(scenarioRuntime.packs.map(pack => pack.descriptor.id).sort())) {
      throw new Error(`Simulation Run resolved Pack set mismatch: ${id}`)
    }
    if (JSON.stringify(began.engines.map(engine => engine.id).sort()) !== JSON.stringify(scenarioRuntime.runtimes.map(runtime => runtime.runtimeId).sort())) {
      throw new Error(`Simulation Run resolved Pack Runtime set mismatch: ${id}`)
    }
    for (const pack of began.packs) {
      if (packVersions.get(pack.id) !== pack.version) {
        throw new Error(`Simulation Run Pack version mismatch for ${pack.id}: expected ${pack.version}, installed ${packVersions.get(pack.id) ?? 'missing'}`)
      }
    }
    for (const engine of began.engines) {
      const installed = installedAdapters.get(engine.id)
      if (installed?.version !== engine.version) {
        throw new Error(`Simulation Run runtime version mismatch for ${engine.id}: expected ${engine.version}, installed ${installed?.version ?? 'missing'}`)
      }
      if (installed.packId !== engine.packId || installed.clock !== engine.clock) {
        throw new Error(`Simulation Run Pack Runtime contract mismatch for ${engine.id}`)
      }
    }
    return scenarioRuntime
  }

  const beganFrom = (stored: StoredScene, compiled: CompiledScenario, scenarioRuntime: ResolvedScenarioRuntime): Began => {
    const adaptersById = new Map(config.runtimeAdapters.map(adapter => [adapter.id, adapter]))
    return {
      at: nowIso(),
      compiled,
      digest: sceneDigest(stored),
      packs: scenarioRuntime.packs.map(pack => ({ id: pack.descriptor.id, version: semanticVersionSchema.parse(pack.descriptor.version) })),
      engines: scenarioRuntime.runtimes.map(runtime => {
        const adapter = adaptersById.get(runtime.runtimeId)
        if (!adapter) throw new Error(`missing Pack Runtime: ${runtime.runtimeId}`)
        return { id: runtime.runtimeId, version: semanticVersionSchema.parse(adapter.version), packId: runtime.packId, clock: adapter.clock }
      }),
      epoch: randomUUID(),
    }
  }

  const copyIfThere = async (from: string, to: string): Promise<void> => {
    try { await cp(from, to, { recursive: true }) }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  }

  /**
   * Begins scene `id` from its beginning: the moment of the scene it was made from (begins/), else its arrangement,
   * compiled with today's library. Its now is removed first and began.json written last, so a beginning cut short
   * is begun again at the next load, and the planning epoch of the old now is gone before anything else is written.
   * With `reason` (a now that no longer fitted) the new now's first event, simulationRun.reset, says why. A moment
   * taken from another scene that no longer fits either is left, and the scene begins from its arrangement, saying so.
   */
  const begin = async (id: SimulationRunId, stored: StoredScene, options: { readonly initialSeq?: number; readonly autoPlay?: boolean; readonly paused?: boolean; readonly reason?: string; readonly fromArrangement?: boolean } = {}): Promise<SimulationRunRuntime> => {
    const paths = pathsOf(id)
    const compiled = await compileStored(stored)
    const scenarioRuntime = config.scenarioRuntimeResolver.resolve(compiled)
    validateRetainedObjects(scenarioRuntime, scenarioRuntime.initialObjects)
    const began = beganFrom(stored, compiled, scenarioRuntime)
    beganFacts.set(id, null)
    executionStates.delete(id)
    awaitingFirstScreen.delete(id)
    await rm(paths.now, { recursive: true, force: true })
    await mkdir(paths.now, { recursive: true })
    const fromMoment = options.fromArrangement !== true && await exists(paths.beginsSnapshot)
    if (fromMoment) {
      await copyIfThere(paths.beginsSnapshot, paths.snapshot)
      await copyIfThere(paths.beginsRuntimes, paths.runtimes)
    }
    await writeBegan(paths.began, began)
    beganFacts.set(id, factsOf(began))
    let saved
    try { saved = await checkSaved(id, began, scenarioRuntime) }
    catch (error) {
      if (!fromMoment || recoveryRequired(error)) throw error
      console.warn(`scene ${id}: the moment it was made from no longer fits: ${(error as Error).message}`)
      return await begin(id, stored, { ...options, fromArrangement: true, reason: savedNoLongerFits })
    }
    const { reason, fromArrangement: _, ...building } = options
    return await createRuntime({ id, saved, ...building, ...(reason === undefined ? {} : { begunAgainBecause: reason }) })
  }

  /** Begins a scene as it is stored: what in it World can no longer compile is the record's fault, not the caller's. */
  const beginStored = (id: SimulationRunId, stored: StoredScene, options: { readonly initialSeq?: number; readonly reason?: string } = {}): Promise<SimulationRunRuntime> =>
    begin(id, stored, options).catch((error: unknown) => { throw isFaultOfStored(error) ? unreadable(id, error) : error })

  /**
   * Whether scene `id` has not started: it has no now, or its clock stands where it began (the moment it was made
   * from, else its arrangement's start). Read from its files when it is not awake; no engine is built.
   */
  const notStarted = async (id: SimulationRunId): Promise<boolean> => {
    const paths = pathsOf(id)
    const began = await readBegan(paths.began).catch(() => null)
    if (began === null) return true
    const now = simulationRuns.get(id)?.snapshot().clock?.currentTime ?? await clockIn(paths.snapshot)
    return now === undefined || Date.parse(now) === Date.parse(await clockIn(paths.beginsSnapshot) ?? began.compiled.world.startsAt)
  }

  /**
   * What a now saved, read and checked before any plugin connects or the historian opens, so nothing of the now is
   * written: the plugins and engines it began with (their set and versions) and what it began from (its retained
   * objects: a layout since retired, say), both skipped when `given` is a beginning compiled just now; its snapshot,
   * retained objects and each engine's refuseRestore (a plant's model digest); its event log. A failure here is a now
   * that no longer fits, and load begins the scene again; a recovery marker is the one exception (reopening refuses it).
   */
  const checkSaved = async (id: SimulationRunId, began: Began, given?: ResolvedScenarioRuntime) => {
    const scenarioRuntime = given ?? resolveBegan(id, began)
    if (given === undefined) validateRetainedObjects(scenarioRuntime, scenarioRuntime.initialObjects)
    const paths = pathsOf(id)
    const eventLog = createJsonlEventLog(paths.events)
    const snapshotStore = createSimulationRunSnapshotStore({ simulationRunId: id, path: paths.snapshot })
    const runtimeStateStores = Object.fromEntries(scenarioRuntime.runtimes.map(runtime => [
      runtime.runtimeId,
      createJsonRuntimeStateStore({ runtimeId: runtime.runtimeId, path: paths.runtime(runtime.runtimeId) }),
    ]))
    let restoredSnapshot
    try {
      restoredSnapshot = await snapshotStore.load()
    } catch (err) {
      if (err instanceof Error && 'code' in err && err.code === 'simulation_run_recovery_required') throw err
      throw new Error(`Simulation Run snapshot is unreadable for ${id}: ${unreadableSnapshotMessage(err)}`, { cause: err })
    }
    let restoredEvents: ReadonlyArray<SimulationRunEvent> = []
    let maxEventSeq = 0
    if (restoredSnapshot?.scenario?.scenarioId !== undefined && restoredSnapshot.scenario.scenarioId !== began.compiled.id) {
      throw new Error(`Simulation Run snapshot Scenario mismatch for ${id}: expected ${began.compiled.id}, got ${restoredSnapshot.scenario.scenarioId}`)
    }
    if (restoredSnapshot) {
      validateRetainedObjects(scenarioRuntime, restoredSnapshot.objects)
      // A scene's roles and sides stand for the whole of a now; a moment of a scene arranged since may have had others.
      const { sides } = scenarioRuntime.scenario
      if (!Bun.deepEquals(restoredSnapshot.scenario?.roles ?? null, runRolesOf(scenarioRuntime.scenario))) throw new Error(`the snapshot of ${id} has other roles than the scene it begins from`)
      if (sides !== undefined) for (const object of restoredSnapshot.objects) {
        const issue = sidedObjectAudienceIssue(object, undefined, sides)
        if (issue !== null) throw new Error(issue.message)
      }
    }
    // A restore any active Pack refuses no longer fits (a connected Pack saves its state when it closes).
    if (restoredSnapshot) {
      for (const adapter of config.runtimeAdapters.filter(candidate => scenarioRuntime.runtimes.some(runtime => runtime.runtimeId === candidate.id))) {
        if (adapter.refuseRestore === undefined) continue
        adapter.refuseRestore({ objects: restoredSnapshot.objects.filter(object => object.packId === adapter.packId), runtimeState: (await runtimeStateStores[adapter.id]?.load()) ?? null })
      }
    }
    const eventLogBytes = await eventLog.sizeBytes()
    if (eventLogBytes <= maxRestoredEventHistoryBytes) {
      restoredEvents = await eventLog.readAll()
      validateRestoredEvents(id, restoredEvents)
      maxEventSeq = restoredEvents.at(-1)?.seq ?? 0
    } else {
      const lastEvent = await eventLog.readLast()
      validateRestoredEventTail(id, lastEvent)
      maxEventSeq = lastEvent?.seq ?? 0
      console.warn(`simulation run ${id} has a ${eventLogBytes} byte durable event log; restoring current state from snapshot without preloading full event history`)
    }
    if (restoredSnapshot && restoredSnapshot.seq < maxEventSeq) {
      throw new Error(`snapshot sequence ${restoredSnapshot.seq} is behind event log sequence ${maxEventSeq} for ${id}`)
    }
    return { scenarioRuntime, eventLog, snapshotStore, runtimeStateStores, restoredSnapshot, restoredEvents, maxEventSeq }
  }

  /** Wakes scene `id` from what checkSaved read and checked. */
  const createRuntime = async (createConfig: {
    readonly id: SimulationRunId
    readonly saved: Awaited<ReturnType<typeof checkSaved>>
    readonly initialSeq?: number
    readonly autoPlay?: boolean
    readonly paused?: boolean
    readonly begunAgainBecause?: string
  }): Promise<SimulationRunRuntime> => {
    if (shuttingDown) throw new Error('Workspace runtime is closing')
    const id = createConfig.id
    standingRuns.delete(id)
    const { scenarioRuntime, eventLog, snapshotStore, runtimeStateStores, restoredSnapshot, restoredEvents, maxEventSeq } = createConfig.saved
    const interactionHandlers = scenarioRuntime.packs.flatMap(pack => pack.interactions?.handlers ?? [])
    const interactionHandlerIds = new Set<string>()
    for (const handler of interactionHandlers) {
      if (interactionHandlerIds.has(handler.id)) throw new Error(`duplicate active interaction handler id: ${handler.id}`)
      interactionHandlerIds.add(handler.id)
    }
    const paths = pathsOf(id)
    const recordingByRuntimeId = Object.fromEntries(scenarioRuntime.scenario.recording.map(selection => {
      const runtime = scenarioRuntime.runtimes.find(candidate => candidate.packId === selection.packId)
      if (!runtime) throw new Error(`recording selection has no active Pack Runtime: ${selection.packId}`)
      return [runtime.runtimeId, selection]
    }))
    const historian = scenarioRuntime.scenario.recording.length === 0
      ? undefined
      : openRunHistorian(paths.history, { captureAdmission: await createCaptureAdmission(storageBudget, workspaceRoot) })
    // Each recording runtime reads back only its own series, by simulation
    // time, as the displays it answers for read them.
    const recordedHistoryByRuntimeId = historian === undefined ? {} : Object.fromEntries(Object.keys(recordingByRuntimeId).map(runtimeId => [runtimeId, recordedHistoryOf(historian, runtimeId)]))
    let runtimeConnection
    const runClock = createSimulationClock({
      currentTime: restoredSnapshot?.clock?.currentTime ?? scenarioRuntime.scenario.world.startsAt,
      updatedAt: nowIso(), paused: true,
    })
    // The compiled artifact is deterministic authored startup, not an actual
    // observation. Stamp fresh shared objects when their Run is instantiated.
    const observedAt = nowIso()
    const initialObjects = scenarioRuntime.initialObjects.map(object => ({
      ...object,
      timestamps: { createdAt: observedAt, updatedAt: observedAt },
      spatial: { ...object.spatial, ...(object.spatial.position ? { position: { ...object.spatial.position, observedAt } } : {}) },
    }))
    // Runtime readers share the actual Run projection, not the Hub's delayed
    // observation mirror. A deletion is visible even while its journal flush
    // is awaiting I/O, so late route preparation cannot resurrect that object.
    const stateStore = createSimulationRunStateStore()
    stateStore.hydrate(restoredSnapshot ?? { objects: initialObjects, seq: createConfig.initialSeq ?? 0 })
    try {
      runtimeConnection = await createRuntimeHub(config.runtimeAdapters.filter(adapter => scenarioRuntime.runtimes.some(runtime => runtime.runtimeId === adapter.id))).connect({
        simulationRunId: id,
        workspace: { id: config.workspaceId, dataDir: workspaceRoot, storageBudget },
        runClock,
        objectById: stateStore.getObject,
        scenario: {
          scenarioId: scenarioRuntime.scenarioId,
          runtimeIds: scenarioRuntime.runtimes.map(runtime => runtime.runtimeId),
          world: scenarioRuntime.scenario.world,
          initialObjects,
          connections: scenarioRuntime.scenario.connections,
          runtimeConfigByRuntimeId: scenarioRuntime.runtimeConfigByRuntimeId,
          runtimeConfig: {},
          ...(scenarioRuntime.scenario.roles === undefined ? {} : { roles: scenarioRuntime.scenario.roles }),
          ...(scenarioRuntime.scenario.sides === undefined ? {} : { sides: scenarioRuntime.scenario.sides }),
        },
        ...(restoredSnapshot ? { initialObjects: restoredSnapshot.objects } : {}),
        runtimeStateStores,
        recordingByRuntimeId,
        recordedHistoryByRuntimeId,
      })
    } catch (error) {
      historian?.close()
      throw error
    }
    const scenarioRoles = runRolesOf(scenarioRuntime.scenario)
    // A new Run whose players choose roles waits, paused, for the first of them
    // (`screenJoined`). Reloading the Run, after an idle close, keeps the mark;
    // only a choice, a join that started it, or a delete clears it.
    const guideStartsPaused = !createConfig.autoPlay && scenarioRuntime.scenario.guide?.startPaused === true
    const awaitsScreen = !restoredSnapshot && scenarioRoles !== null && !guideStartsPaused
    const waits = createConfig.paused === true
    if (awaitsScreen) awaitingFirstScreen.add(id)
    let runtime
    try {
      runtime = await createSimulationRunRuntime({
        id,
        runtimeConnection,
        stateStore,
        runClock,
        eventLog,
        snapshotStore,
        ...(interactionHandlers.length === 0 ? {} : { interactionHandlers }),
        ...(restoredSnapshot ? { restoredSnapshot } : {}),
        ...(!restoredSnapshot && (awaitsScreen || guideStartsPaused || waits) ? { startPaused: true } : {}),
        ...(restoredEvents.length === 0 ? {} : { restoredEvents }),
        ...(createConfig?.initialSeq === undefined && maxEventSeq === 0 ? {} : { initialSeq: Math.max(createConfig.initialSeq ?? 0, maxEventSeq) }),
        ...(createConfig.begunAgainBecause === undefined ? {} : { begunAgainBecause: createConfig.begunAgainBecause }),
        scenario: {
          id: scenarioRuntime.scenarioId,
          startsAt: scenarioRuntime.scenario.world.startsAt,
          ...(scenarioRoles === null ? {} : { roles: scenarioRoles }),
          ...(scenarioRuntime.scenario.timeline === undefined ? {} : { timeline: scenarioRuntime.scenario.timeline }),
        },
        capabilities: capabilitiesFor(scenarioRuntime),
        runtimeCapabilities: installedCapabilities.filter(entry =>
          entry.runtimeId === 'world.core'
          || scenarioRuntime.runtimes.some(runtime => runtime.runtimeId === entry.runtimeId)),
        roleAwarePackIds: scenarioRuntime.packs.flatMap(pack => pack.roleAware === true ? [pack.descriptor.id] : []),
        procedureSourceService,
        procedureProvider: object => scenarioRuntime.packs.find(pack => pack.descriptor.id === object.packId)?.procedures,
        packs: scenarioRuntime.packs,
        runtimeStateLoaders: Object.fromEntries(Object.entries(runtimeStateStores).map(([runtimeId, store]) => [runtimeId, store.load])),
        ...(historian === undefined ? {} : { historian }),
      })
    } catch (error) {
      await runtimeConnection.close()
      historian?.close()
      throw error
    }
    // Shutdown began while this Run was built (a reset or copy in flight): close
    // it rather than leave a live Run in a registry that has already closed its Runs.
    if (shuttingDown) {
      await runtime.close()
      throw new Error('Workspace runtime is closing')
    }
    simulationRuns.set(id, runtime)
    runtime.subscribe(notification => {
      if (notification.events.some(event => event.type === 'object.deleted')) {
        void engineering?.invalidateSource(id, false).catch(error => console.error('Engineering source invalidation failed', id, error))
      }
    })
    loadedCompiledScenarios.set(id, scenarioRuntime.scenario)
    const priorExecution = await executionStoreFor(id).load()
    if (priorExecution) executionStates.set(id, priorExecution)
    if (priorExecution?.acceleration?.status === 'failed') runtime.failStop(priorExecution.acceleration.error ?? 'maximum-pace execution failed')
    scheduleIdleRuntimeCloseIfUnleased(id)
    return runtime
  }

  const storageRefused = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'storage_budget_exceeded'

  /**
   * Shared screens: the stored external Run to delete first when a new one does not fit the storage budget: one not
   * loaded, not being created and not watched, least recently written first. Null when there is none.
   */
  const leastRecentlyWrittenUnwatched = async (keep: SimulationRunId): Promise<SimulationRunId | null> => {
    const candidates: Array<{ readonly id: SimulationRunId; readonly writtenMs: number }> = []
    for (const id of await listPersistedIds()) {
      if (id === keep || !isExternalRunId(id) || simulationRuns.has(id) || creatingSimulationRuns.has(id) || leaseCountFor(id) > 0) continue
      candidates.push({ id, writtenMs: await lastWrittenMs(pathsOf(id).folder) })
    }
    candidates.sort((left, right) => left.writtenMs - right.writtenMs || left.id.localeCompare(right.id))
    return candidates[0]?.id ?? null
  }

  /**
   * Admits `estimatedBytes` of growth for building Run `id`. In the shared-screens Workspace a Run that does not fit
   * makes room: unwatched external Runs are deleted, least recently written first, until it fits; it is refused only
   * when none is left to delete. Elsewhere the budget refuses as it is.
   */
  const withRoomFor = async <T>(id: SimulationRunId, estimatedBytes: number, work: () => Promise<T>): Promise<T> => {
    for (;;) {
      let admitted = false
      try {
        return await storageBudget.withGrowth(workspaceRoot, estimatedBytes, async () => { admitted = true; return await work() })
      } catch (error) {
        if (admitted || config.sharedScreens === undefined || !isExternalRunId(id) || !storageRefused(error)) throw error
        const victim = await leastRecentlyWrittenUnwatched(id)
        if (victim === null) throw error
        console.log(`External Run ${victim} deleted to make room for ${id} within the storage budget`)
        await deleteSimulationRun(victim)
      }
    }
  }

  /** Scene `id` while `work` makes it: whoever asks for it meanwhile waits until it is made. */
  const beingMade = (id: SimulationRunId, work: () => Promise<SimulationRunRuntime>): Promise<SimulationRunRuntime> => {
    const making = work().finally(() => {
      creatingSimulationRuns.delete(id)
      scheduleIdleRuntimeCloseIfUnleased(id)
    })
    creatingSimulationRuns.set(id, making)
    return making
  }

  /** Registers the Run `id` as being created and returns its construction. */
  const startCreate = async (id: SimulationRunId, createConfig: CreateSimulationRun): Promise<{ readonly creating: Promise<SimulationRunRuntime> }> => {
    if (shuttingDown) throw new Error('Workspace runtime is closing')
    if (simulationRuns.has(id) || creatingSimulationRuns.has(id)) throw new Error(`simulation run already exists: ${id}`)
    // Conservative admission reservation for initial graphs/checkpoints; ongoing
    // observation growth is checked separately and never blocks control commands.
    const creating = beingMade(id, () => withRoomFor(id, 16 * 1024 * 1024, async () => {
      // It is compiled before anything is written, so a scene that cannot begin is not stored, and what a plugin refuses
      // is named.
      const stored = sceneToMake(createConfig)
      await compileStored(stored)
      await writeScene(id, stored)
      return await begin(id, stored, { ...(createConfig.autoPlay ? { autoPlay: true } : {}), ...(createConfig.paused ? { paused: true } : {}) })
    }))
    return { creating }
  }

  const create = async (createConfig: CreateSimulationRun): Promise<SimulationRunRuntime> =>
    await (await startCreate(newSimulationRunId(), createConfig)).creating

  const maximumPaceAvailabilityFor = (
    runtimes: ReadonlyArray<{ readonly id: string; readonly clock: 'simulation' | 'live' | 'none' }>,
  ): RunExecutionState['maximumPace'] => {
    const liveRuntimes = runtimes.filter(candidate => candidate.clock === 'live')
    return liveRuntimes.length === 0
      ? { available: true }
      : {
          available: false,
          reason: `Maximum pace cannot synthesize future live observations from: ${liveRuntimes.map(candidate => candidate.id).join(', ')}`,
        }
  }

  const maximumPaceAvailability = async (id: SimulationRunId): Promise<RunExecutionState['maximumPace']> => {
    const facts = await beganOf(id)
    if (!facts) throw new Error(`Simulation Run has not begun: ${id}`)
    return maximumPaceAvailabilityFor(facts.engines)
  }

  const executionStatus = async (id: SimulationRunId): Promise<RunExecutionState> => {
    const runtime = await load(id)
    const clock = runtime.snapshot().clock
    if (!clock) throw new Error('Simulation Run clock is not initialized')
    const cached = executionStates.get(id) ?? await executionStoreFor(id).load()
    // The job remains registered while its terminal state is being persisted so
    // commands cannot start a competing worker. Once the acceleration itself is
    // terminal, expose that committed destination rather than briefly reporting
    // maximum/playing solely because final persistence is still in flight.
    const runningMaximum = maximumPaceJobs.has(id) && cached?.acceleration?.status === 'running'
    const state = runExecutionStateSchema.parse({
      playback: runningMaximum ? 'playing' : pausedAsShown(clock) ? 'paused' : 'playing',
      pace: runningMaximum ? 'maximum' : pausedAsShown(clock) ? cached?.pace ?? 'realtime' : 'realtime',
      currentSimulationTime: clock.currentTime,
      updatedAt: runningMaximum ? cached?.acceleration?.updatedAt ?? clock.updatedAt : clock.updatedAt,
      maximumPace: maximumPaceAvailabilityFor(runtime.capabilities().runtimes),
      acceleration: cached?.acceleration ?? null,
    })
    executionStates.set(id, state)
    return state
  }

  const executionOverview = async (id: SimulationRunId): Promise<RunExecutionState> => {
    // A Run with no beginning (one cut short) has no clock until it is loaded, which begins it.
    if (simulationRuns.has(id) || await beganOf(id) === null) return await executionStatus(id)
    const summary = await summaryFor(id)
    if (!summary.clock) throw new Error(`Simulation Run clock is unavailable: ${id}`)
    const cached = executionStates.get(id) ?? await executionStoreFor(id).load()
    const state = runExecutionStateSchema.parse({
      playback: pausedAsShown(summary.clock) ? 'paused' : 'playing',
      pace: pausedAsShown(summary.clock) ? cached?.pace ?? 'realtime' : 'realtime',
      currentSimulationTime: summary.clock.currentTime,
      updatedAt: summary.clock.updatedAt,
      maximumPace: await maximumPaceAvailability(id),
      acceleration: cached?.acceleration ?? null,
    })
    executionStates.set(id, state)
    return state
  }

  const startMaximumPace = async (
    id: SimulationRunId,
    configInput: {
      readonly targetSimulationTime: IsoTimestamp | null
      readonly onComplete: AdvanceCompletion
      readonly resume?: AccelerationState
    },
  ): Promise<RunExecutionState> => {
    if (config.sharedScreens !== undefined) throw sharedScreensRealtimeOnly()
    if (maximumPaceJobs.has(id)) return await executionStatus(id)
    const runtime = await load(id)
    let currentClock = runtime.snapshot().clock
    if (!currentClock) throw new Error('Simulation Run clock is not initialized')
    const maximumPace = maximumPaceAvailabilityFor(runtime.capabilities().runtimes)
    if (!maximumPace.available) throw Object.assign(new Error(maximumPace.reason), { code: 'fast_forward_unsupported' })
    if (!currentClock.paused) currentClock = await runtime.setClock({ paused: true })
    const releaseLease = acquireLease(id, 'maximum-pace')
    let finishJob!: () => void
    const controller: MaximumPaceController = {
      stopRequested: false,
      destination: { playback: 'paused', pace: 'maximum' },
      preserveAcceleration: true,
      done: new Promise<void>(resolve => { finishJob = resolve }),
    }
    maximumPaceJobs.set(id, controller)
    const startedAt = configInput.resume?.startedAt ?? nowIso()
    const startedSimulationTime = configInput.resume?.startedSimulationTime ?? currentClock.currentTime
    const priorActiveWallMs = configInput.resume?.activeWallMs ?? 0
    let acceleration = accelerationStateSchema.parse({
      kind: configInput.targetSimulationTime === null ? 'continuous' : 'timed',
      status: 'running',
      startedSimulationTime,
      ...(configInput.targetSimulationTime === null ? {} : { targetSimulationTime: configInput.targetSimulationTime }),
      currentSimulationTime: currentClock.currentTime,
      onComplete: configInput.onComplete,
      startedAt,
      updatedAt: nowIso(),
      activeWallMs: priorActiveWallMs,
      simulatedMs: Date.parse(currentClock.currentTime) - Date.parse(startedSimulationTime),
      measuredSpeed: 0,
    })
    let state = runExecutionStateSchema.parse({
      playback: 'playing', pace: 'maximum', currentSimulationTime: currentClock.currentTime,
      updatedAt: acceleration.updatedAt, maximumPace, acceleration,
    })
    executionStates.set(id, state)
    try { await executionStoreFor(id).save(state) }
    catch (error) {
      maximumPaceJobs.delete(id)
      executionStates.delete(id)
      releaseLease()
      finishJob()
      throw error
    }
    const wallStart = performance.now()
    let lastPersistedAt = wallStart
    const work = runtime.runMaximumPace(configInput.targetSimulationTime, {
      shouldStop: () => controller.stopRequested,
      onProgress: async currentSimulationTime => {
        const wallTime = performance.now()
        const activeWallMs = priorActiveWallMs + wallTime - wallStart
        const simulatedMs = Date.parse(currentSimulationTime) - Date.parse(startedSimulationTime)
        acceleration = accelerationStateSchema.parse({
          ...acceleration, currentSimulationTime, updatedAt: nowIso(), activeWallMs, simulatedMs,
          measuredSpeed: activeWallMs > 0 ? simulatedMs / activeWallMs : 0,
        })
        state = runExecutionStateSchema.parse({ ...state, currentSimulationTime, updatedAt: acceleration.updatedAt, acceleration })
        executionStates.set(id, state)
        if (wallTime - lastPersistedAt >= executionCheckpointWallIntervalMs) {
          lastPersistedAt = wallTime
          await executionStoreFor(id).save(state)
        }
      },
    }).then(async result => {
      const completedTarget = !result.stoppedEarly && configInput.targetSimulationTime !== null
      const destination = completedTarget
        ? { playback: configInput.onComplete === 'pause' ? 'paused' : 'playing', pace: 'realtime' } as const
        : controller.destination
      if (destination.playback === 'playing' && destination.pace === 'realtime') await runtime.setClock({ paused: false })
      const status = completedTarget ? 'completed' : controller.preserveAcceleration ? 'paused' : 'stopped'
      acceleration = accelerationStateSchema.parse({
        ...acceleration, status, currentSimulationTime: result.currentSimulationTime, updatedAt: nowIso(),
      })
      state = runExecutionStateSchema.parse({
        ...state, ...destination, currentSimulationTime: result.currentSimulationTime,
        updatedAt: acceleration.updatedAt, acceleration,
      })
      executionStates.set(id, state)
      await executionStoreFor(id).save(state)
    }).catch(async error => {
      const reason = error instanceof Error ? error.message : String(error)
      runtime.failStop(reason)
      const currentSimulationTime = runtime.snapshot().clock?.currentTime ?? acceleration.currentSimulationTime
      acceleration = accelerationStateSchema.parse({ ...acceleration, status: 'failed', currentSimulationTime, updatedAt: nowIso(), error: reason })
      state = runExecutionStateSchema.parse({
        ...state, playback: 'paused', currentSimulationTime, updatedAt: acceleration.updatedAt, acceleration,
      })
      executionStates.set(id, state)
      try { await executionStoreFor(id).save(state) }
      catch (persistError) { console.error(`failed to persist maximum-pace failure for ${id}`, persistError) }
    }).finally(() => {
      maximumPaceJobs.delete(id)
      releaseLease()
      finishJob()
    })
    void work
    return state
  }

  // A maximum-pace job that has committed its terminal state is completing: it
  // still holds the Run's lease until its final persistence settles. Callers that
  // would act on that terminal state wait for it; a job still running is not waited on.
  const settleCompletingMaximumPace = async (id: SimulationRunId): Promise<void> => {
    const job = maximumPaceJobs.get(id)
    if (job && executionStates.get(id)?.acceleration?.status !== 'running') await job.done
  }

  const applyExecution = async (id: SimulationRunId, input: ExecutionSetInput): Promise<RunExecutionState> => {
    let current = await executionStatus(id)
    let active = maximumPaceJobs.get(id)
    if (current.playback === 'playing' && current.pace === 'maximum' && !active) {
      current = await executionStatus(id)
      active = maximumPaceJobs.get(id)
    }
    const destination = {
      playback: input.playback ?? current.playback,
      pace: input.pace ?? current.pace,
    }
    // A person's play or pause of a clock held for want of a watcher is theirs: it clears the hold, though the read says playing.
    const clearsHold = input.playback !== undefined && simulationRuns.get(id)?.snapshot().clock?.unwatched === true
    if (destination.playback === current.playback && destination.pace === current.pace && !clearsHold) {
      if (!active || executionStates.get(id)?.acceleration?.status === 'running') return current
      await active.done
      return await executionStatus(id)
    }
    if (active) {
      active.destination = destination
      active.preserveAcceleration = destination.playback === 'paused' && destination.pace === 'maximum'
      active.stopRequested = true
      await active.done
      return await executionStatus(id)
    }
    const runtime = await load(id)
    if (destination.pace === 'maximum' && destination.playback === 'playing') {
      const resumable = current.acceleration?.status === 'paused' ? current.acceleration : undefined
      return await startMaximumPace(id, {
        targetSimulationTime: resumable?.targetSimulationTime ?? null,
        onComplete: resumable?.onComplete ?? 'pause',
        ...(resumable === undefined ? {} : { resume: resumable }),
      })
    }
    const clock = await runtime.setClock({ paused: destination.playback === 'paused' })
    const stoppedAcceleration = current.acceleration === null || current.pace !== 'maximum' || destination.pace === 'maximum'
      ? current.acceleration
      : accelerationStateSchema.parse({ ...current.acceleration, status: 'stopped', currentSimulationTime: clock.currentTime, updatedAt: nowIso() })
    const state = runExecutionStateSchema.parse({
      ...current, ...destination, currentSimulationTime: clock.currentTime, updatedAt: nowIso(), acceleration: stoppedAcceleration,
    })
    executionStates.set(id, state)
    await executionStoreFor(id).save(state)
    return state
  }

  const setExecution = async (id: SimulationRunId, rawInput: ExecutionSetInput): Promise<RunExecutionState> => {
    const input = executionSetInputSchema.parse(rawInput)
    awaitingFirstScreen.delete(id)
    return await executionOperations.run(id, async () => await applyExecution(id, input))
  }

  const screenJoined = async (id: SimulationRunId): Promise<void> => {
    if (!awaitingFirstScreen.has(id)) return
    await executionOperations.run(id, async () => {
      // A choice made while this join waited wins; a failed start keeps the mark, so the next join retries.
      if (!awaitingFirstScreen.has(id)) return
      await applyExecution(id, { playback: 'playing' })
      awaitingFirstScreen.delete(id)
    })
  }

  /** The clock of loaded Run `id` held for want of a watcher, or played on; a Run closing or failed is left alone. */
  const holdUnwatched = async (id: SimulationRunId, hold: boolean): Promise<void> => {
    const runtime = simulationRuns.get(id)
    if (runtime === undefined) return
    try {
      await executionOperations.run(id, async () => { if (simulationRuns.get(id) === runtime && runtime.failure() === null) await runtime.holdUnwatched(hold) })
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'simulation_run_busy') return
      console.error(`External Run ${id} could not be ${hold ? 'held' : 'played on'} for its screens`, error)
    }
  }

  const watching = (id: SimulationRunId, watched: boolean): void => {
    const policy = config.sharedScreens
    if (policy === undefined || !isExternalRunId(id)) return
    unwatchedHolds.get(id)?.()
    unwatchedHolds.delete(id)
    if (watched) { void holdUnwatched(id, false); return }
    unwatchedHolds.set(id, armIdleRuntimeClose(async () => {
      unwatchedHolds.delete(id)
      await holdUnwatched(id, true)
    }, policy.unwatchedHoldDelayMs))
  }

  const advanceExecution = async (id: SimulationRunId, rawInput: { readonly minutes: number; readonly onComplete?: AdvanceCompletion }): Promise<RunExecutionState> => {
    const input = executionAdvanceInputSchema.parse(rawInput)
    awaitingFirstScreen.delete(id)
    return await executionOperations.run(id, async () => {
      const active = maximumPaceJobs.get(id)
      if (active) {
        active.destination = { playback: 'paused', pace: 'maximum' }
        active.preserveAcceleration = false
        active.stopRequested = true
        await active.done
      }
      const runtime = await load(id)
      const clock = runtime.snapshot().clock
      if (!clock) throw new Error('Simulation Run clock is not initialized')
      const targetSimulationTime = new Date(Date.parse(clock.currentTime) + input.minutes * 60_000).toISOString() as IsoTimestamp
      return await startMaximumPace(id, { targetSimulationTime, onComplete: input.onComplete })
    })
  }

  /**
   * Another scene as this one stands: the same arrangement, named as asked or as this one, `from` this scene at this
   * moment, which is its beginning (begins/), so its Reset returns there. It holds this scene's dashboards as they stand.
   */
  const copyRun = async (sourceId: SimulationRunId, rawInput: { readonly name?: string }) => {
    const input = runCopyInputSchema.parse(rawInput)
    const sourceScene = await sceneOrRefuse(sourceId)
    return await copyOperations.run(sourceId, async () => {
      const source = await load(sourceId)
      const checkpoint = await source.checkpointForCopy()
      const startsAt = loadedCompiledScenarios.get(sourceId)?.world.startsAt
      const clock = checkpoint.snapshot.clock
      const at = clock === undefined || startsAt === undefined ? undefined : Math.max(0, Math.round((Date.parse(clock.currentTime) - Date.parse(startsAt)) / 1000))
      const id = newSimulationRunId()
      const paths = pathsOf(id)
      // A new scene, made from the other as it stood: its record begins at version 0.
      const stored = written({ ...sourceScene.arranged, label: input.name ?? sourceScene.arranged.label, from: { scene: sourceId, ...(at === undefined ? {} : { at }) } }, textsOf(sourceScene))
      return await beingMade(id, async () => {
        await storageBudget.withGrowth(workspaceRoot, 32 * 1024 * 1024, async () => {
          await writeScene(id, stored)
          await createSimulationRunSnapshotStore({ simulationRunId: id, path: paths.beginsSnapshot }).save({
            ...checkpoint.snapshot,
            seq: 0,
            ...(clock ? { clock: pausedClock(clock) } : {}),
          })
          for (const [runtimeId, runtimeState] of Object.entries(checkpoint.runtimeStates)) {
            await createJsonRuntimeStateStore({ runtimeId, path: join(paths.beginsRuntimes, `${runtimeId}.json`) }).save(runtimeState)
          }
          const dashboards = await readDashboards(pathsOf(sourceId).dashboards)
          if (dashboards.dashboards.length > 0) await writeDashboards(paths.dashboards, dashboards)
        })
        return await begin(id, stored)
      })
    })
  }

  const load = (id: SimulationRunId): Promise<SimulationRunRuntime> => lifecycle.run(id, async () => {
    if (shuttingDown) throw new Error('Workspace runtime is closing')
    const existing = simulationRuns.get(id)
    if (existing) {
      scheduleIdleRuntimeCloseIfUnleased(id)
      return existing
    }
    const creating = creatingSimulationRuns.get(id)
    if (creating) return await creating
    return await beingMade(id, async () => {
      const stored = await sceneOrRefuse(id)
      // A now that no longer fits goes: the scene begins again from its beginning and says why.
      const again = (error: unknown): Promise<SimulationRunRuntime> => {
        if (recoveryRequired(error)) throw error
        console.warn(`scene ${id}: what it saved no longer fits: ${error instanceof Error ? error.message : String(error)}`)
        return beginStored(id, stored, { reason: savedNoLongerFits })
      }
      let began: Began | null
      try { began = await readBegan(pathsOf(id).began) }
      catch (error) { return await again(error) }
      // A scene whose beginning was cut short begins now.
      if (began === null) return await beginStored(id, stored)
      let saved
      try { saved = await checkSaved(id, began) }
      catch (error) {
        const runtime = await again(error)
        // Who asked was let in by the roles of the now that went. Where the new one has others, it is refused and asks anew.
        if (!Bun.deepEquals(runtime.roles(), runRolesOf(began.compiled))) throw Object.assign(new Error('This scene has begun again with other roles than it had: ask once more'), { code: 'scene_changed' })
        return runtime
      }
      return await createRuntime({ id, saved })
    })
  })

  /** `interruptRequests`: an explicit delete closes the Run under requests in flight; a wait on it ends at once. */
  const closeLoaded = async (id: SimulationRunId, options: { readonly interruptRequests?: boolean } = {}): Promise<boolean> => {
    // A failed construction has already released its resources; close still succeeds as a no-op.
    await creatingSimulationRuns.get(id)?.catch(() => undefined)
    const runtime = simulationRuns.get(id)
    if (!runtime) return false
    await settleCompletingMaximumPace(id)
    const leases = leaseSummary(id).leasesByKind
    if (!shuttingDown && options.interruptRequests !== true && leases.api > 0) throw Object.assign(new Error('Simulation Run has active requests; retry after they complete'), { code: 'simulation_run_busy' })
    if (!shuttingDown && leases['maximum-pace'] > 0) throw Object.assign(new Error('Simulation Run is playing at maximum pace; pause it before closing'), { code: 'simulation_run_busy' })
    backgroundReleases.get(id)?.()
    backgroundReleases.delete(id)
    clearIdleRuntimeCloseTimer(id)
    unwatchedHolds.get(id)?.()
    unwatchedHolds.delete(id)
    leasesBySimulationRun.delete(id)
    const standing = standingOf(runtime.snapshot())
    await runtime.close()
    presentation.clear(runSubject(id))
    simulationRuns.delete(id)
    loadedCompiledScenarios.delete(id)
    standingRuns.set(id, standing)
    return true
  }
  const close = (id: SimulationRunId): Promise<boolean> => lifecycle.run(id, () => closeLoaded(id))

  /**
   * Begins scene `id` again from its beginning, its arrangement compiled with today's library. Never refused for
   * what its now holds, a failed one included: the now goes whole. Busy is said, as for a close.
   */
  const reset = async (id: SimulationRunId): Promise<SimulationRunRuntime> => {
    await registry.engineering.invalidateSource(id, true, true)
    try {
      return await lifecycle.run(id, async () => {
        await refuseBusy(id, 'resetting')
        const stored = await sceneOrRefuse(id)
        return await beginStored(id, stored, await endNow(id))
      })
    } finally { registry.engineering.releaseSource(id) }
  }
  /** A now is not begun again under requests in flight or at maximum pace: busy is said, as for a close. */
  const refuseBusy = async (id: SimulationRunId, doing: string): Promise<void> => {
    await settleCompletingMaximumPace(id)
    const leases = leaseSummary(id).leasesByKind
    if (leases.api > 0) throw Object.assign(new Error('Simulation Run has active requests; retry after they complete'), { code: 'simulation_run_busy' })
    if (leases['maximum-pace'] > 0) throw Object.assign(new Error(`Simulation Run is playing at maximum pace; pause it before ${doing}`), { code: 'simulation_run_busy' })
  }
  /**
   * Under scene `id`'s lifecycle: its now ends, so that the scene can begin again. A loaded, healthy one publishes its
   * reset boundary first, and the next counts on from there. Refused as busy, it plays on.
   */
  const endNow = async (id: SimulationRunId): Promise<{ readonly initialSeq?: number }> => {
    const existing = simulationRuns.get(id)
    const boundary = existing && existing.failure() === null
      ? await existing.publishResetBoundary({ scenarioId: (await sceneOrRefuse(id)).arranged.id })
      : undefined
    await closeLoaded(id)
    return boundary === undefined ? {} : { initialSeq: boundary.seq + 1 }
  }

  const arrange = async (id: SimulationRunId, rawScene: unknown, seen: string, options: { readonly keepsScript?: boolean } = {}): Promise<{ readonly digest: string; readonly began: boolean }> => {
    const given = readGivenScene(rawScene)
    await registry.engineering.invalidateSource(id, true, true)
    try {
      return await lifecycle.run(id, async () => {
        const stored = await sceneOrRefuse(id)
        if (sceneDigest(stored) !== seen) throw Object.assign(new Error('This scene was changed since it was read: read it again, then arrange it'), { code: 'scene_changed' })
        if (given.arranged.id !== stored.arranged.id) throw sceneFormRefusal(`id: a scene keeps its id, ${stored.arranged.id}`)
        const held = options.keepsScript === true ? withKept(stored, given) : given, texts = textsOf(held)
        // Nothing changed: nothing is written, and a scene made from another as it stood still begins at that moment.
        const unchanged = { ...held.arranged, ...(stored.arranged.from === undefined ? {} : { from: stored.arranged.from }) }
        if (compiledKey({ ...held, arranged: unchanged }) === compiledKey(stored)) return { digest: seen, began: false }
        const from = stored.arranged.from === undefined ? {} : { from: { scene: stored.arranged.from.scene } }
        const next = rewritten(stored, { arranged: { ...held.arranged, ...from }, texts })
        try { await compileStored(next) }
        catch (error) {
          if (options.keepsScript !== true || !(error instanceof ZodError || isSceneFormRefusal(error))) throw error
          // Its own words are refused as they would be alone; what only the kept words cannot take is said naming none of them.
          await compileStored(given)
          throw sceneFormRefusal(scriptNeedsIt)
        }
        const atBeginning = await notStarted(id)
        // Its now ends before anything is written: one refused as busy leaves the scene as it was.
        if (atBeginning) await refuseBusy(id, 'arranging it')
        const ended = atBeginning ? await endNow(id) : {}
        await writeScene(id, next)
        await rm(pathsOf(id).begins, { recursive: true, force: true })
        // A scene always has a beginning, which says its roles: loaded or not it begins now, and its clock stands there.
        if (atBeginning) await begin(id, next, { ...ended, paused: true })
        return { digest: sceneDigest(next), began: atBeginning }
      })
    } finally { registry.engineering.releaseSource(id) }
  }

  /**
   * Forgets what memory holds of scene `id` beside its files (its record, what its now began from, where it stands, its
   * execution, a wait for its first screen), once it is deleted.
   */
  const forget = (id: SimulationRunId): void => {
    storedScenes.delete(id)
    beganFacts.delete(id)
    executionStates.delete(id)
    standingRuns.delete(id)
    awaitingFirstScreen.delete(id)
  }

  // Serialized with execution changes too, so none persists into a deleted Run's directory.
  const deleteSimulationRun = (id: SimulationRunId): Promise<boolean> => executionOperations.run(id, async () => {
    await registry.engineering.invalidateSource(id, true, true)
    return await lifecycle.run(id, async () => {
    awaitingFirstScreen.delete(id)
    const maximumPaceJob = maximumPaceJobs.get(id)
    if (maximumPaceJob) {
      maximumPaceJob.destination = { playback: 'paused', pace: 'realtime' }
      maximumPaceJob.preserveAcceleration = false
      maximumPaceJob.stopRequested = true
      await maximumPaceJob.done
    }
    // Deleting is the owner's explicit decision: a Run an AI is waiting on or
    // a viewer is querying is stopped with it, never refused as busy.
    const wasLoaded = await closeLoaded(id, { interruptRequests: true })
    forget(id)
    const runDir = pathsOf(id).folder
    let existedOnDisk = true
    try {
      await lstat(runDir)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
      existedOnDisk = false
    }
    if (existedOnDisk) await rm(runDir, { recursive: true, force: true })
    return wasLoaded || existedOnDisk
    })
  })

  const listPersistedIds = (): Promise<ReadonlyArray<SimulationRunId>> => listStoredScenes(sceneRoot)

  const unavailableSummary = (id: SimulationRunId, loadError: string): SimulationRunSummary => ({
    id, title: id, scenarioId: null, digest: null, createdAt: null, loaded: false,
    snapshotSeq: null, objectCount: null, clock: null, activeCapabilityIds: [], from: null, roles: null, loadError,
  })

  const runRoles = async (id: SimulationRunId): Promise<RunRoles | null> => {
    // A Run still being made has no now yet: its roles are known once it is built.
    const creating = creatingSimulationRuns.get(id)
    if (creating) return (await creating).roles()
    await sceneOrRefuse(id)
    // In the scene's turn, so a change of it under way is over: these are the roles of the now its caller then reads.
    // A beginning that no longer reads is begun again by `load`, like one cut short.
    const began = await lifecycle.run(id, () => beganOf(id).catch(() => null))
    return began === null ? (await load(id)).roles() : began.roles
  }

  /** Where Run `id`, not loaded now, stands (`standingRuns`); its stored snapshot is read for it only the first time. */
  const standingRunOf = async (id: SimulationRunId): Promise<StandingRun> => {
    const path = pathsOf(id).snapshot
    const known = standingRuns.get(id)
    if (known !== undefined) {
      await assertSimulationRunRecoveryNotRequired(path)
      return known
    }
    const snapshot = await createSimulationRunSnapshotStore({ simulationRunId: id, path }).load()
    if (snapshot === null) return { snapshotSeq: null, objectCount: null, clock: null }
    const standing = standingOf(snapshot)
    if (!simulationRuns.has(id) && !standingRuns.has(id)) standingRuns.set(id, standing)
    return standing
  }

  const readSummary = async (id: SimulationRunId): Promise<SimulationRunSummary> => {
    const stored = await readScene(id)
    if (stored === null) return unavailableSummary(id, 'This scene has no scene.json')
    const loaded = simulationRuns.get(id)
    const began = await beganOf(id)
    // A now with no beginning (one cut short) says nothing of where the scene stands.
    let standing: StandingRun = { snapshotSeq: null, objectCount: null, clock: null }
    let loadError: string | undefined
    if (loaded) standing = standingOf(loaded.snapshot())
    else if (began !== null) {
      try { standing = await standingRunOf(id) } catch (err) {
        if (!isFaultOfStored(err)) throw err
        loadError = unreadable(id, err).message
      }
    }
    const roles = began?.roles ?? null
    return {
      id,
      title: stored.arranged.label,
      scenarioId: stored.arranged.id,
      digest: storedScenes.get(id)?.digest ?? sceneDigest(stored),
      createdAt: began?.at ?? null,
      loaded: loaded !== undefined,
      ...standing,
      ...(roles?.sides === undefined ? {} : { objectCount: null }),
      activeCapabilityIds: capabilityIdsForRuntimeIds(began?.engines.map(engine => engine.id) ?? []),
      from: stored.arranged.from ?? null,
      roles,
      ...(loadError === undefined ? {} : { loadError }),
    }
  }

  const summaryFor = async (id: SimulationRunId): Promise<SimulationRunSummary> => {
    try { return await readSummary(id) }
    catch (error) {
      // One damaged/unsupported retained resource must not hide the workspace.
      // Its state remains untouched, and loading still rejects it.
      const failure = isFaultOfStored(error) ? unreadable(id, error) : error
      return unavailableSummary(id, failure instanceof Error ? failure.message : String(failure))
    }
  }

  const listKnown = async (): Promise<ReadonlyArray<SimulationRunSummary>> => {
    const ids = new Set<SimulationRunId>([...simulationRuns.keys(), ...await listPersistedIds()])
    const summaries: SimulationRunSummary[] = []
    for (const id of [...ids].sort()) summaries.push(await summaryFor(id))
    return summaries
  }

  /**
   * Names the scene: its label in the form. No name gives it back the name of the prepared scene it was made from;
   * a scene of one's own without one is refused. Its now goes on; the new name is shown from now on.
   */
  const renameRun = (id: SimulationRunId, name: string | null, expectedTitle: string): Promise<SimulationRunSummary> => {
    return lifecycle.run(id, async () => {
      const stored = await sceneOrRefuse(id)
      if (stored.arranged.label !== expectedTitle) throw Object.assign(new Error('Simulation Run name changed; refresh before renaming'), { code: 'simulation_run_name_changed' })
      const label = name ?? prepared.current(stored.arranged.id)?.scene.arranged.label
      if (label === undefined) throw new ZodError([{ code: 'custom', path: ['name'], input: name, message: 'This scene was not made from a prepared scene: give it a name' }])
      await writeScene(id, rewritten(stored, { arranged: { ...stored.arranged, label: sceneNameSchema.parse(label) } }))
      return await summaryFor(id)
    })
  }

  const measureDirectory = async (path: string): Promise<SimulationRunRegistryStatus['storage']> => {
    let totalBytes = 0
    let fileCount = 0
    let directoryCount = 0
    const visit = async (entryPath: string): Promise<void> => {
      let entryStats
      try {
        entryStats = await lstat(entryPath)
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return
        throw err
      }
      if (entryStats.isDirectory()) {
        directoryCount += 1
        for (const entry of await readdir(entryPath)) await visit(join(entryPath, entry))
        return
      }
      if (entryStats.isFile()) {
        fileCount += 1
        totalBytes += entryStats.size
      }
    }
    await visit(workspaceRoot)
    return { totalBytes, fileCount, directoryCount }
  }

  // Maximum pace advances a Run with its clock paused; as in executionStatus,
  // the job counts while its acceleration runs, not while it settles its end.
  const advances = (id: SimulationRunId, runtime: SimulationRunRuntime): boolean => {
    if (maximumPaceJobs.has(id) && executionStates.get(id)?.acceleration?.status === 'running') return true
    const clock = runtime.snapshot().clock
    if (!clock) throw new Error(`Simulation Run clock is not initialized: ${id}`)
    return !clock.paused
  }

  const activity = (): SimulationRunRegistryActivity => {
    const loadedRuns = [...simulationRuns]
    return {
      loadedRunIds: loadedRuns.map(([id]) => id),
      advancingRunIds: loadedRuns.filter(([id, runtime]) => advances(id, runtime)).map(([id]) => id),
    }
  }

  /** Run `id` for /health/details (SimulationRunHealth): none of its files is read. */
  const runHealth = async (id: SimulationRunId): Promise<SimulationRunHealth> => {
    let snapshotBytes: number | null = null
    try { snapshotBytes = (await lstat(pathsOf(id).snapshot)).size } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    }
    const loaded = simulationRuns.get(id)
    return { id, loaded: loaded !== undefined, snapshotBytes, ...(loaded === undefined ? standingRuns.get(id) : standingOf(loaded.snapshot())) }
  }

  const status = async (): Promise<SimulationRunRegistryStatus> => ({
    dataDir: workspaceRoot,
    storage: await measureDirectory(workspaceRoot),
    simulationRuns: await Promise.all([...new Set([...simulationRuns.keys(), ...await listPersistedIds()])].sort().map(runHealth)),
    loadedRuntimeMetrics: [...simulationRuns.values()].map(runtime => runtime.metrics()),
    leases: leaseSummaries(),
  })

  const ensure = (id: SimulationRunId, request: EnsureSimulationRun): Promise<EnsuredSimulationRunState> => ensureOperations.run(id, async () => {
    if (config.sharedScreens === undefined || !isExternalRunId(id)) throw new Error(`Only an external Run of the shared-screens Workspace can be ensured: ${id}`)
    if (shuttingDown) throw new Error('Workspace runtime is closing')
    // A Run already being built or loaded is the one: its join waits for it.
    if (creatingSimulationRuns.has(id)) return 'existing'
    // A loaded, healthy Run of the item's Scenario is the one, read from memory: every screen of a Run ensures it,
    // and a read of its stored scene for each would hold the others behind this lock.
    const live = simulationRuns.get(id)
    if (live !== undefined && live.failure() === null && loadedCompiledScenarios.get(id)?.id === request.scenarioId) return 'existing'
    const fresh = async (state: 'created' | 'recreated'): Promise<EnsuredSimulationRunState> => {
      const { creating } = await startCreate(id, { scenarioId: request.scenarioId, autoPlay: true })
      // The page joins next and waits for the Run there; a failure to build it is reported to that join.
      void creating.catch(error => console.error(`External Run ${id} could not be created:`, error))
      return state
    }
    const replace = async (): Promise<EnsuredSimulationRunState> => {
      await deleteSimulationRun(id)
      return await fresh('recreated')
    }
    let stored: StoredScene | null
    try { stored = await readScene(id) } catch (error) {
      console.error(`External Run ${id} has an unreadable scene; it is made fresh:`, error)
      return await replace()
    }
    if (stored === null) return await deleteSimulationRun(id) ? await fresh('recreated') : await fresh('created')
    // A Run of another Scenario under this name is someone's: a joiner never replaces it.
    if (stored.arranged.id !== request.scenarioId) throw sharedScreensOtherScenario()
    const loaded = simulationRuns.get(id)
    if (loaded !== undefined) return loaded.failure() === null ? 'existing' : await replace()
    try {
      const runtime = await load(id)
      return runtime.failure() === null ? 'loaded' : await replace()
    } catch (error) {
      if (shuttingDown) throw error
      console.error(`External Run ${id} could not be loaded; it is made fresh:`, error)
      return await replace()
    }
  })

  const sweepExternalRuns = async (now: number): Promise<ReadonlyArray<SimulationRunId>> => {
    const policy = config.sharedScreens
    if (policy === undefined) return []
    const swept: SimulationRunId[] = []
    for (const id of await listPersistedIds()) {
      if (!isExternalRunId(id) || leaseCountFor(id) > 0 || creatingSimulationRuns.has(id)) continue
      if (now - await lastWrittenMs(pathsOf(id).folder) <= policy.unwatchedLifetimeMs) continue
      if (await deleteSimulationRun(id)) swept.push(id)
    }
    return swept
  }

  const registry: SimulationRunRegistry = {
    workspaceId: config.workspaceId,
    get engineering() { return engineering ??= createEngineeringService({ registry, root: join(workspaceRoot, 'engineering'), storageBudget }) },
    sourceEpoch: async id => (await beganOf(id))?.epoch ?? null,
    captureContinuation: async (id, reads) => {
      const source = await load(id)
      const scene = await readScene(id)
      const began = await readBegan(pathsOf(id).began)
      if (scene === null || began === null) throw new Error('Continuation source is unavailable')
      return { scene, began, checkpoint: await source.checkpointForCopy(reads) }
    },
    restoreContinuation: async seed => {
      // The worker's registry continues the scene where it stood, from what its now began from (engineering-worker.ts).
      const id = newSimulationRunId()
      const paths = pathsOf(id)
      await writeScene(id, seed.scene)
      await createSimulationRunSnapshotStore({ simulationRunId: id, path: paths.snapshot }).save({
        ...seed.checkpoint.snapshot, seq: 0, ...(seed.checkpoint.snapshot.clock ? { clock: pausedClock(seed.checkpoint.snapshot.clock) } : {}),
      })
      for (const [runtimeId, state] of Object.entries(seed.checkpoint.runtimeStates)) await createJsonRuntimeStateStore({ runtimeId, path: paths.runtime(runtimeId) }).save(state)
      await writeBegan(paths.began, seed.began)
      beganFacts.set(id, factsOf(seed.began))
      return await createRuntime({ id, saved: await checkSaved(id, seed.began) })
    },
    form,
    installedCapabilities,
    workspaceCapabilities: [...config.workspaceCapabilities ?? [], ...config.runtimeAdapters.flatMap(adapter => adapter.workspaceCapabilities ?? [])],
    create,
    ensure,
    sweepExternalRuns,
    copy: copyRun,
    isAdvancing: id => {
      const runtime = simulationRuns.get(id)
      if (!runtime) throw new Error(`Simulation Run is not loaded: ${id}`)
      return advances(id, runtime)
    },
    executionStatus,
    executionOverview,
    setExecution,
    screenJoined,
    watching,
    advanceExecution,
    load,
    reset,
    arrange,
    delete: deleteSimulationRun,
    rename: renameRun,
    dashboards: id => {
      const path = pathsOf(id).dashboards
      return {
        read: () => readDashboards(path),
        change: apply => lifecycle.run(id, async () => {
          const { next, result } = apply(await readDashboards(path))
          if (next !== undefined) await writeDashboards(path, next)
          return result
        }),
      }
    },
    presentation,
    readGuidePromptEvidence: config.readGuidePromptEvidence ?? (async () => { throw Object.assign(new Error('This World instance has no Agents evidence reader'), { domain: 'world-guidance', code: 'guide_prompt_evidence_unavailable', status: 503 }) }),
    guideFile: (id, rawAttemptId) => {
      const attemptId = guideAttemptIdSchema.parse(rawAttemptId)
      const directory = pathsOf(id).guides
      const path = join(directory, `${attemptId}.json`)
      return {
        read: () => readGuideAttempt(path),
        change: apply => lifecycle.run(id, async () => {
          await sceneOrRefuse(id)
          const { next, result } = apply(await readGuideAttempt(path))
          const parsed = guideAttemptSchema.parse(next)
          if (parsed.id !== attemptId) throw new Error('Guide attempt identity does not match its stored file')
          const text = `${JSON.stringify(parsed)}\n`
          await storageBudget.withGrowth(workspaceRoot, Buffer.byteLength(text), async () => {
            await mkdir(directory, { recursive: true })
            await writeAtomic(path, text)
          })
          return result
        }),
      }
    },
    get: (id: SimulationRunId) => simulationRuns.get(id),
    list: () => [...simulationRuns.values()],
    listKnown,
    summary: summaryFor,
    runRoles,
    status,
    activity,
    acquireLease,
    compiledScenarioForRun: async id => {
      const loaded = loadedCompiledScenarios.get(id)
      if (loaded !== undefined) return loaded
      await sceneOrRefuse(id)
      const began = await readBegan(pathsOf(id).began)
      if (began === null) throw new Error(`Simulation Run has not begun: ${id}`)
      return began.compiled
    },
    loadedCompiledScenario: id => {
      const scenario = loadedCompiledScenarios.get(id)
      if (!scenario) throw new Error(`Simulation Run is not loaded: ${id}`)
      return scenario
    },
    setBackgroundExecution: async (id, enabled) => {
      if (config.sharedScreens !== undefined && enabled) throw sharedScreensRealtimeOnly()
      await load(id)
      return lifecycle.run(id, async () => {
        if (!simulationRuns.has(id)) throw new Error(`Simulation Run not loaded: ${id}`)
        if (enabled && !backgroundReleases.has(id)) backgroundReleases.set(id, acquireLease(id, 'background'))
        if (!enabled) { backgroundReleases.get(id)?.(); backgroundReleases.delete(id) }
        return leaseSummary(id)
      })
    },
    shutdown: async () => {
      shuttingDown = true
      await engineering?.close()
      for (const job of maximumPaceJobs.values()) job.stopRequested = true
      await Promise.allSettled([...maximumPaceJobs.values()].map(job => job.done))
      await executionOperations.drain()
      await copyOperations.drain()
      await definitionOperations.close()
      await Promise.allSettled([...creatingSimulationRuns.values()])
      await lifecycle.drain()
      const results = await Promise.allSettled([...simulationRuns.keys()].map(close))
      compiledArrangements.clear()
      storedScenes.clear()
      beganFacts.clear()
      const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Simulation Run shutdown failed')
    },
    leaseSummary,
    beginClose: () => { closeRequested = true },
    closing: () => closeRequested || shuttingDown,
    isIdle: () => simulationRuns.size === 0 && creatingSimulationRuns.size === 0 && definitionOperations.activeCount() === 0 && leasesBySimulationRun.size === 0 && !engineering?.busy(),
    prepared,
    compilePrepared: async scenarioId => {
      const scene = prepared.current(scenarioId)
      return scene === undefined ? undefined : await compileStored(scene.scene)
    },
    preview: given => definitionOperations.run(async () => {
      // A preview never passes what a save refuses: it is read and compiled as a save is.
      const compiled = await compileValidated(readGivenScene(given))
      return scenarioPreviewFor(compiled, config.scenarioRuntimeResolver.resolve(compiled).packs)
    }),
    storedScene: readScene,
    close,
  }
  return registry
}
