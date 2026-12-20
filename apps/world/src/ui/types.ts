import type { CommandResult,CompiledScene,OperationalObject,SceneExecutionState,SimulationClockState,SceneId } from '../core/model/index.ts'
import type { PluginCreateObjectType,PluginCreationGeometry,PluginObjectCategory } from '../core/plugins/protocol.ts'

export interface SceneSnapshot {
  readonly objects: ReadonlyArray<OperationalObject>
  readonly seq: number
  readonly scene?: SceneExecutionState
  readonly clock?: SimulationClockState
}

export interface SceneResponse {
  readonly id: SceneId
  readonly snapshot: SceneSnapshot
  readonly scene?: CompiledScene
}

export interface CompiledSceneResponse {
  readonly scene: CompiledScene
}

export type CapabilityInvocationResponse =
  | { readonly kind: 'command'; readonly result: CommandResult; readonly replayed: boolean }
  | { readonly kind: 'query'; readonly result: unknown }

export interface AccelerationState {
  readonly kind: 'continuous' | 'timed'
  readonly status: 'running' | 'paused' | 'stopped' | 'completed' | 'failed'
  readonly startedSimulationTime: string
  readonly targetSimulationTime?: string
  readonly currentSimulationTime: string
  readonly onComplete: 'pause' | 'play-realtime'
  readonly startedAt: string
  readonly updatedAt: string
  readonly activeWallMs: number
  readonly simulatedMs: number
  readonly measuredSpeed: number
  readonly error?: string
}

export interface ScenePlaybackState {
  readonly playback: 'playing' | 'paused'
  readonly pace: 'realtime' | 'maximum'
  readonly currentSimulationTime: string
  readonly updatedAt: string
  readonly maximumPace: { readonly available: boolean; readonly reason?: string }
  readonly acceleration: AccelerationState | null
}

export type CreateParameterValue = string | number | boolean

export interface CreateDraft {
  readonly objectType: PluginCreateObjectType
  readonly geometry: PluginCreationGeometry
  label: string
  parameters: Record<string, CreateParameterValue>
}

export interface CategoryRow {
  readonly category: PluginObjectCategory
  readonly objects: ReadonlyArray<OperationalObject>
  readonly createType?: PluginCreateObjectType
}
