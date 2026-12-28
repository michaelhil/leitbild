import type { z } from 'zod'
import type { ActorId,ClientId,CommandEnvelope,CommandResult,ElectricalConnectionDefinition,InteractionSignal,IsoTimestamp,ObjectId,OperationalObject,PluginRuntimeRecordingBatch,Provenance,RecordedSample,SceneViewer,SceneRecordingSelection,SceneRole,SceneSide,SceneWorldDefinition,SimulationClockState,SceneEvent,SceneId,TelemetryState } from '../core/model/index.ts'
import type { PluginRuntimeClock } from '../core/plugins/protocol.ts'
import type { CapabilityPublication } from '@leitbild/contracts'

export interface PluginRuntimeSnapshot {
  readonly sceneId: SceneId
  readonly objects: ReadonlyArray<OperationalObject>
  readonly capturedAt: IsoTimestamp
}

export type PluginRuntimeEventHistory = 'record' | 'snapshot-only'

interface PluginRuntimeEventBase {
  readonly at: IsoTimestamp
  readonly provenance: Provenance
}

export type PluginRuntimeEvent =
  | (PluginRuntimeEventBase & {
      readonly type: 'object.upserted'
      readonly object: OperationalObject
      readonly history: PluginRuntimeEventHistory
    })
  | (PluginRuntimeEventBase & {
      readonly type: 'object.deleted'
      readonly objectId: ObjectId
      readonly history: PluginRuntimeEventHistory
    })
  | (PluginRuntimeEventBase & {
      readonly type: 'telemetry.sampled'
      readonly objectId: ObjectId
      readonly telemetry: TelemetryState
      readonly history: 'snapshot-only'
    })
  | (PluginRuntimeEventBase & {
      readonly type: 'interaction.signal'
      readonly signal: InteractionSignal
    })

export interface PluginRuntimeRealtimeMessage {
  readonly type: string
  readonly at: IsoTimestamp
  readonly payload: unknown
}

export interface PluginRuntimeRealtimeInput {
  readonly type: string
  readonly at: IsoTimestamp
  readonly actorId: ActorId
  readonly clientId: ClientId
  /** World-owned fence for the exact connection, perspective and loaded scene. */
  readonly isCurrent: () => boolean
  readonly payload: unknown
}

export interface PluginRuntimeEmission {
  readonly type: 'event.emission'
  readonly events: ReadonlyArray<PluginRuntimeEvent>
  readonly realtimeMessages?: ReadonlyArray<PluginRuntimeRealtimeMessage>
  readonly recording?: PluginRuntimeRecordingBatch
  readonly emittedAt: IsoTimestamp
  readonly runtimeId: string
}

export interface PluginRuntimeHealth {
  readonly runtimeId: string
  readonly state: 'ready' | 'degraded' | 'failed'
  readonly failureCount: number
  readonly lastSuccessfulInteractionAt: IsoTimestamp
  readonly lastFailure?: {
    readonly at: IsoTimestamp
    readonly operation: string
    readonly message: string
  }
}

export type PluginRuntimeEventHandler = (emission: PluginRuntimeEmission) => void

export interface PluginRuntimeConnection {
  readonly getSnapshot: () => Promise<PluginRuntimeSnapshot>
  readonly subscribe: (handler: PluginRuntimeEventHandler) => () => void
  readonly sendCommand: (command: CommandEnvelope, context: PluginCommandContext) => Promise<CommandResult>
  readonly receiveRealtimeInput?: (input: PluginRuntimeRealtimeInput) => Promise<void>
  readonly commandEventHistory?: (command: CommandEnvelope) => PluginRuntimeEventHistory
  readonly invokeQuery: (query: PluginRuntimeQuery) => Promise<unknown>
  readonly observeCommittedEvents: (events: ReadonlyArray<SceneEvent>) => Promise<void>
  /** Read peer providers only after every plugin has applied this committed batch.
   * Emitted consequences are a new batch, never a recursive partial commit. */
  readonly afterCommittedEvents?: (events: ReadonlyArray<SceneEvent>) => Promise<void>
  readonly observeInitialSnapshot?: (objects: ReadonlyArray<OperationalObject>) => Promise<void>
  /** Pure pre-commit constraint check against canonical candidate state. Plugins
   * without cross-object deletion constraints deliberately omit this hook. */
  readonly validateObjectDeletion?: (objectId: ObjectId, objects: ReadonlyArray<OperationalObject>) => void
  readonly setClock: (clock: SimulationClockState) => Promise<void>
  /** Advance simulated mechanics exactly to this paused scene boundary. This is
   * distinct from changing wall-paced clock controls. */
  readonly advanceTo?: (clock: SimulationClockState) => Promise<void>
  /** Flush all private mechanics needed to reconstruct this exact boundary. */
  readonly checkpoint?: () => Promise<void>
  /** Reject unsupported time changes before any runtime or the shared clock is mutated. */
  readonly validateClock?: (clock: SimulationClockState) => Promise<void>
  readonly health?: () => ReadonlyArray<PluginRuntimeHealth>
  readonly close: () => Promise<void>
}

/** Private runtime invocation. Public callers use the same Capability id and
 * schemas through the Workspace Capability Broker. */
export interface PluginRuntimeQuery {
  readonly capabilityId: string
  readonly input: unknown
  /**
   * The caller's role view in a scene that declares roles, stamped by core from
   * the caller's connection, never from input. Absent in open mode, for the
   * Scene timeline and for queries between plugins.
   */
  readonly viewer?: SceneViewer
}

/** Who issues a command: a person, an AI agent, or the scene itself (its scene timeline, a system caller). */
export type CommandOrigin = 'person' | 'ai' | 'system'

/** What core tells a plugin about a command's caller beyond the journaled envelope. */
export interface PluginCommandContext {
  /** As PluginRuntimeQuery.viewer: from the caller's connection, absent in open mode and for the timeline. */
  readonly viewer?: SceneViewer
  /**
   * From the caller's Actor role, stamped by core on every command it issues;
   * absent only where no scene issues it (a plugin test driving its connection),
   * which a plugin grants nothing reserved to a person, an agent or the scene.
   */
  readonly origin?: CommandOrigin
  /**
   * The objects whose active procedure run the caller drives, stamped by core
   * on every command it issues: a plugin may let an AI agent operate them as
   * that procedure's operator, until a person takes the scene over.
   */
  readonly procedureDriven?: ReadonlySet<string>
  /** Active human procedure drivers hold these objects against AI operation;
   * the reason is read from canonical placekeeping at command dispatch. */
  readonly procedureHolds?: ReadonlyMap<string, string>
}

export interface PluginRuntimeStateStore {
  readonly load: () => Promise<unknown | null>
  readonly save: (state: unknown) => Promise<void>
}

/**
 * A runtime's answer at connect to a state it saved as another version of itself, and cannot run on from. It is an
 * answer, not a fault: World takes it as a now that no longer fits, so the scene begins again and says why
 * (core/scenes/registry.ts). `reason` is for the log.
 */
export const savedStateRefusal = (reason: string): Error => Object.assign(new Error(reason), { code: 'saved_state_refused' })
export const isSavedStateRefusal = (error: unknown): error is Error => error instanceof Error && (error as Error & { code?: unknown }).code === 'saved_state_refused'

export type SimulationCapabilityKind = 'command' | 'query'

/** Canonical callable surface contributed by a World plugin Runtime. The same
 * id and schemas are used by the runtime router, scene timeline, UI, and
 * Workspace Capability Broker. */
export interface SimulationCapability {
  readonly id: string
  readonly kind: SimulationCapabilityKind
  readonly title: string
  readonly description: string
  /** Optional plugin-owned vocabulary used only to find this Capability. */
  readonly searchTerms?: ReadonlyArray<string>
  readonly risk: 'read' | 'write' | 'destructive'
  readonly idempotent: boolean
  readonly input: z.ZodType
  readonly output: z.ZodType
  readonly schedulable?: boolean
  /** `system`: called only by World core for a caller it admits (a plugin's observation Capabilities);
   * never on the public path or in the AI catalog.
   * `persons`: what the scene's AI agents are not to learn of or do (an instructor's fault, D-88). World answers it only
   * where the call itself says that a person makes it (Actor.person): an agent, a service and a caller that says nothing
   * are refused before the plugin is asked, and it stands in no list of what can be called; its commands are withheld from an AI caller's journal
   * without a second mark. A scene's own event may give such a command. */
  readonly audience?: 'system' | 'persons'
  /** What a successful result publishes for other Modules to present (contracts resources.ts):
   * `embedded-view` where the result carries an embedded view publication in `view`. */
  readonly publishes?: ReadonlyArray<CapabilityPublication>
  /** The objects a query's input names, exactly: what a procedure observes must name its own plant and nothing else. */
  readonly inspectObjectIds?: (input: unknown) => ReadonlyArray<ObjectId>
  readonly buildCommand?: (input: unknown) => {
    readonly targetObjectIds: ReadonlyArray<ObjectId>
    readonly payload: unknown
  }
  /**
   * Whether a command with this payload sets up what the scene's AI agents are not to learn of (an injected fault,
   * D-88, D13): its journal events reach an AI caller only as a count. People and the instructor see them whole. For a
   * Capability that agents may call too; one for persons only is withheld by its audience.
   */
  readonly withheldFromAgents?: (payload: unknown) => boolean
}

export interface PluginRuntimeAdapter {
  readonly id: string
  readonly version: string
  readonly pluginId: string
  readonly clock: PluginRuntimeClock
  readonly capabilities: ReadonlyArray<SimulationCapability>
  /** Plugin-owned operations needed before a scene exists, such as validating a source. */
  readonly workspaceCapabilities?: ReadonlyArray<PluginWorkspaceCapability>
  /** Conditional read-only dependencies, validated before saving or loading. */
  readonly requiredQueries?: (runtimeConfig: unknown) => ReadonlyArray<string>
  readonly realtimeInputTypes?: ReadonlyArray<string>
  readonly commandEventHistory?: Readonly<Record<string, PluginRuntimeEventHistory>>
  readonly connect: (config: PluginRuntimeConnectionConfig) => Promise<PluginRuntimeConnection>
  /**
   * Refuses a restored scene this plugin cannot take (a Plant saved under another model), given the scene's retained objects
   * of this plugin and its retained runtime state. The registry asks every plugin before any of them connects and before
   * any file of the scene is opened for writing, so a refused scene is refused whole and stays as it was. Reads only.
   */
  readonly refuseRestore?: (retained: { readonly objects: ReadonlyArray<OperationalObject>; readonly runtimeState: unknown }) => void | Promise<void>
}

export interface PluginWorkspaceCapability {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly searchTerms?: ReadonlyArray<string>
  readonly kind: 'query' | 'command'
  readonly risk: 'read' | 'write' | 'destructive'
  readonly idempotent: boolean
  readonly input: z.ZodType
  readonly output: z.ZodType
  readonly invoke: (input: unknown) => Promise<unknown>
}

export interface PluginSceneRuntimeConfig {
  readonly preparedId: string
  readonly runtimeIds: ReadonlyArray<string>
  readonly world: SceneWorldDefinition
  readonly initialObjects: ReadonlyArray<OperationalObject>
  readonly connections: ReadonlyArray<ElectricalConnectionDefinition>
  readonly runtimeConfigByRuntimeId?: Readonly<Record<string, unknown>>
  readonly runtimeConfig: unknown
  /**
   * The scene's roles and sides, fixed for the scene's lifetime, for a
   * role-aware runtime that words and judges by them. Each is absent when the
   * Scene declares none.
   */
  readonly roles?: ReadonlyArray<SceneRole>
  readonly sides?: ReadonlyArray<SceneSide>
}

/**
 * The samples this runtime recorded in its scene's historian, read by
 * simulation time: one series and window per read, the newest up to the
 * limit; with `withOldest`, the window's oldest sample after them where it is
 * not among them, so a reader learns how far back the record reaches without
 * reading the window. The host binds it to the runtime, so a plugin reads only
 * what it recorded itself.
 */
export interface PluginRuntimeRecordedHistory {
  readonly read: (query: {
    readonly seriesId: string
    readonly from: IsoTimestamp
    readonly to: IsoTimestamp
    readonly limit: number
    readonly withOldest?: boolean
  }) => ReadonlyArray<RecordedSample>
}

export interface PluginRuntimeQueries {
  readonly has: (capabilityId: string) => boolean
  /** A query between plugins carries no viewer: only core stamps one, from a caller's connection. */
  readonly invoke: (query: Omit<PluginRuntimeQuery, 'viewer'>) => Promise<unknown>
}
export interface PluginRuntimeConnectionConfig {
  /** Workspace-owned persistence scope. Required only by adapters with shared local data. */
  readonly workspace?: { readonly id: string; readonly dataDir: string; readonly storageBudget?: import('@leitbild/module-runtime').StorageBudget }
  /** Provider execution availability, independent of physical signal age or simulation pause. */
  readonly isObjectProviderAvailable?: (objectId: ObjectId) => boolean
  /** Current committed object projection, including other plugins. Never mutable peer mechanics. */
  readonly objectById?: (objectId: ObjectId) => OperationalObject | undefined
  /** The owning scene's clock. Standalone plugin hosts may own a local clock instead. */
  readonly sceneClock?: import('../core/model/time.ts').SimulationClockReader
  /** Read-only, schema-validated access to active providers within this run. */
  readonly queries?: PluginRuntimeQueries
  readonly sceneId: SceneId
  readonly scene: PluginSceneRuntimeConfig
  /** Restored plugin objects when resuming a run. Fresh runs use the compiled
   * Scene objects in `scene.initialObjects`. */
  readonly initialObjects?: ReadonlyArray<OperationalObject>
  /** Initial read-only projection of every active plugin's objects. Plugin runtimes
   * may use this for discovery, but may only return mutations for owned objects. */
  readonly initialWorldObjects?: ReadonlyArray<OperationalObject>
  readonly runtimeStateStore?: PluginRuntimeStateStore
  readonly runtimeStateStores?: Readonly<Record<string, PluginRuntimeStateStore>>
  readonly recording?: SceneRecordingSelection
  readonly recordingByRuntimeId?: Readonly<Record<string, SceneRecordingSelection>>
  /** What this runtime has recorded so far; present with `recording` where the scene keeps a historian. */
  readonly recordedHistory?: PluginRuntimeRecordedHistory
  readonly recordedHistoryByRuntimeId?: Readonly<Record<string, PluginRuntimeRecordedHistory>>
}
