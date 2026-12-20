import { z } from 'zod'
import { isoTimestampSchema } from '../model/index.ts'

export const scenePlaybackSchema = z.enum(['playing', 'paused'])
export const scenePaceSchema = z.enum(['realtime', 'maximum'])
export const advanceCompletionSchema = z.enum(['pause', 'play-realtime'])

export const executionSetInputSchema = z.object({
  playback: scenePlaybackSchema.optional(),
  pace: scenePaceSchema.optional(),
}).strict().refine(input => input.playback !== undefined || input.pace !== undefined, {
  message: 'playback or pace is required',
})

export const executionAdvanceInputSchema = z.object({
  minutes: z.number().finite().positive().max(7 * 24 * 60),
  onComplete: advanceCompletionSchema.default('pause'),
}).strict()

export const sceneCopyInputSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
}).strict()

export const maximumPaceAvailabilitySchema = z.object({
  available: z.boolean(),
  reason: z.string().min(1).max(2_000).optional(),
}).strict()

export const accelerationStateSchema = z.object({
  kind: z.enum(['continuous', 'timed']),
  status: z.enum(['running', 'paused', 'stopped', 'completed', 'failed']),
  startedSimulationTime: isoTimestampSchema,
  targetSimulationTime: isoTimestampSchema.optional(),
  currentSimulationTime: isoTimestampSchema,
  onComplete: advanceCompletionSchema,
  startedAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  activeWallMs: z.number().finite().nonnegative(),
  simulatedMs: z.number().finite().nonnegative(),
  measuredSpeed: z.number().finite().nonnegative(),
  error: z.string().min(1).max(2_000).optional(),
}).strict()

export const scenePlaybackStateSchema = z.object({
  playback: scenePlaybackSchema,
  pace: scenePaceSchema,
  currentSimulationTime: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  maximumPace: maximumPaceAvailabilitySchema,
  acceleration: accelerationStateSchema.nullable(),
}).strict()

export type ScenePlayback = z.infer<typeof scenePlaybackSchema>
export type ScenePace = z.infer<typeof scenePaceSchema>
export type AdvanceCompletion = z.infer<typeof advanceCompletionSchema>
export type ExecutionSetInput = z.infer<typeof executionSetInputSchema>
export type AccelerationState = z.infer<typeof accelerationStateSchema>
export type ScenePlaybackState = z.infer<typeof scenePlaybackStateSchema>

export interface SceneCopyCheckpoint {
  readonly snapshot: import('./state-store.ts').SceneStateSnapshot
  readonly runtimeStates: Readonly<Record<string, unknown>>
  /** Trusted owner reads acquired while the source is held at this checkpoint. */
  readonly reads?: ReadonlyArray<unknown>
}

/** Private in-process/worker handoff. Never a public cross-Module wire payload. */
export interface SceneContinuationSeed {
  readonly scene: import('../scenes/stored.ts').StoredScene
  readonly began: import('../scenes/stored.ts').Began
  readonly checkpoint: SceneCopyCheckpoint
}

// Plugin-internal solvers retain their own fixed timesteps. A one-second scene
// boundary avoids repeating projection and cross-plugin reconciliation four times
// per simulated second while keeping commands, pauses, and coupled state
// observable at the platform's normal update cadence.
export const maximumPaceStepMs = 1_000
export const maximumPaceProgressWallIntervalMs = 100
export const executionCheckpointWallIntervalMs = 2_000
