import { z } from 'zod'
import { engineeringContinuationReceiptSchema } from '@leitbild/contracts'
import { beganSchema, storedSceneSchema } from '../scenes/stored.ts'
import { simulationRunStateSnapshotSchema } from '../simulation-runs/state-store.ts'
import type { RunContinuationSeed } from '../simulation-runs/execution.ts'

export const continuationSeedSchema = z.object({
  scene: storedSceneSchema, began: beganSchema,
  checkpoint: z.object({ snapshot: simulationRunStateSnapshotSchema, runtimeStates: z.record(z.string(), z.unknown()), reads: z.array(z.unknown()).optional() }).strict(),
}).strict() as unknown as z.ZodType<RunContinuationSeed>
export const continuationWorkerInputSchema = z.object({
  token: z.string().uuid(), codeDigest: z.string(), seed: continuationSeedSchema,
  receipt: engineeringContinuationReceiptSchema,
}).strict()
export const continuationWorkerOutputSchema = z.object({ token: z.string().uuid(), receipt: engineeringContinuationReceiptSchema }).strict()
