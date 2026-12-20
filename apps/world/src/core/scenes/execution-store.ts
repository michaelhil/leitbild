import { mkdir, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { writeAtomic } from '../storage/atomic-write.ts'
import { scenePlaybackStateSchema, type ScenePlaybackState } from './execution.ts'

const persistedExecutionSchema = z.object({
  schemaVersion: z.literal(2),
  execution: scenePlaybackStateSchema,
}).strict()

export interface ExecutionStore {
  readonly load: () => Promise<ScenePlaybackState | null>
  readonly save: (execution: ScenePlaybackState) => Promise<void>
}

export const createExecutionStore = (path: string): ExecutionStore => ({
  load: async () => {
    try {
      const parsed = persistedExecutionSchema.parse(JSON.parse(await readFile(path, 'utf8')) as unknown)
      const updatedAt = new Date().toISOString()
      return scenePlaybackStateSchema.parse({
        ...parsed.execution,
        playback: 'paused',
        updatedAt,
        acceleration: parsed.execution.acceleration?.status === 'running'
          ? { ...parsed.execution.acceleration, status: 'paused', updatedAt }
          : parsed.execution.acceleration,
      })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  },
  save: async execution => {
    await mkdir(dirname(path), { recursive: true })
    await writeAtomic(path, `${JSON.stringify({ schemaVersion: 2, execution: scenePlaybackStateSchema.parse(execution) })}\n`)
  },
})
