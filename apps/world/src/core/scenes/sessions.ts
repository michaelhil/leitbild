import { stat } from 'node:fs/promises'
import { join } from 'node:path'

// The reserved Workspace's policy for its scenes, the sessions of World's scene store (scene-store-api.ts, packages/contracts
// RESERVED_WORKSPACE): every page that plays a scene plays a session, a screen of another site too. There is no cap on how
// many are loaded or how many one address starts. What is bounded here is time and disk: a session nobody had open and
// nothing changed for a week is deleted, or before then when a new one needs its storage. A page hidden for ten minutes lets
// go of its session, so a session nobody looks at closes from memory and stands still (ui/app/realtime-connection.ts).

export interface SessionsPolicy {
  /** A session written longer ago than this, and open nowhere, is deleted by the sweep. A new session that does not fit the
   *  storage budget deletes ones nobody has open before then, least recently written first (registry `withRoomFor`). */
  readonly unusedLifetimeMs: number
  /** How often the sweep runs. */
  readonly sweepEveryMs: number
}

// The sessions hold 8 GB (LEITBILD_WORKSPACE_MAX_BYTES in the service file), World as a whole 12 GB (LEITBILD_STORAGE_MAX_BYTES).
export const SESSIONS: SessionsPolicy = Object.freeze({
  unusedLifetimeMs: 7 * 24 * 60 * 60_000,
  sweepEveryMs: 15 * 60_000,
})

/**
 * When a stored session was last written: its now's snapshot (flushed while it plays), else its stored scene, else its
 * folder.
 */
export const lastWrittenMs = async (sceneDirectory: string): Promise<number> => {
  for (const path of [join(sceneDirectory, 'now', 'snapshot.json'), join(sceneDirectory, 'scene.json'), sceneDirectory]) {
    try { return (await stat(path)).mtimeMs } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  return 0
}
