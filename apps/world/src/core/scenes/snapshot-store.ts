import { writeAtomic } from '../storage/atomic-write.ts'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { sceneIdSchema, nowIso, type SceneId, type IsoTimestamp } from '../model/index.ts'
import { sceneStateSnapshotSchema, type SceneStateSnapshot } from './state-store.ts'

const persistedSceneSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  sceneId: sceneIdSchema,
  savedAt: z.string().datetime(),
  snapshot: sceneStateSnapshotSchema,
})

export interface PersistedSceneSnapshot {
  readonly schemaVersion: 1
  readonly sceneId: SceneId
  readonly savedAt: IsoTimestamp
  readonly snapshot: SceneStateSnapshot
}

export interface SceneSnapshotStore {
  readonly load: () => Promise<SceneStateSnapshot | null>
  readonly save: (snapshot: SceneStateSnapshot) => Promise<void>
  /** Permanent quarantine after an uncertain commit; ordinary saves never clear it. */
  readonly quarantine: (reason: string) => Promise<void>
}

export const assertSceneRecoveryNotRequired = async (path: string): Promise<void> => {
  // An unreadable marker also refuses restore. Ordinary loading and reset must
  // not turn an uncertain boundary into an apparently healthy scene.
  try {
    const reason = await readFile(`${path}.failed`, 'utf8')
    throw Object.assign(new Error(`Scene requires recovery: ${reason}`), { code: 'scene_recovery_required' })
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'scene_recovery_required') throw error
    if (code !== 'ENOENT') throw Object.assign(new Error('Scene requires recovery: failure marker is unreadable', { cause: error }), { code: 'scene_recovery_required' })
  }
}

export const createSceneSnapshotStore = (config: {
  readonly sceneId: SceneId
  readonly path: string
}): SceneSnapshotStore => {
  const load = async (): Promise<SceneStateSnapshot | null> => {
    // Check before adapters can load possibly newer private mechanics.
    await assertSceneRecoveryNotRequired(config.path)
    let raw: string
    try {
      raw = await readFile(config.path, 'utf8')
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw err
    }
    const parsed = persistedSceneSnapshotSchema.parse(JSON.parse(raw) as unknown)
    if (parsed.sceneId !== config.sceneId) {
      throw new Error(`snapshot scene mismatch: expected ${config.sceneId}, got ${parsed.sceneId}`)
    }
    return parsed.snapshot as SceneStateSnapshot
  }

  const save = async (snapshot: SceneStateSnapshot): Promise<void> => {
    await mkdir(dirname(config.path), { recursive: true })
    const payload: PersistedSceneSnapshot = {
      schemaVersion: 1,
      sceneId: config.sceneId,
      savedAt: nowIso(),
      snapshot,
    }
    await writeAtomic(config.path, `${JSON.stringify(payload)}\n`)
  }

  const quarantine = async (reason: string): Promise<void> => {
    await mkdir(dirname(config.path), { recursive: true })
    await writeAtomic(`${config.path}.failed`, reason)
  }

  return { load, save, quarantine }
}
