import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { EXTERNAL_SCENE_ID_PATTERN, SHARED_SCREENS_SENTENCES } from '../external-screens.ts'

// The reserved Workspace's policy (packages/contracts RESERVED_WORKSPACE). Other sites show its `scene-ext-…` scenes on
// their screens. Every screen gets its scene: there is no cap on how many are loaded or how many one address starts.
// What is bounded here is time and disk: how long a scene plays with none of its screens in sight, and how long one is
// kept unwatched (or less, when a new one needs its storage). Its `scene-ext-…` scenes play in real time only; its other
// scenes, the sessions of World's scene store (scene-store-api.ts), may play at maximum pace.

export interface SharedScreensPolicy {
  /** An external scene whose snapshot is older than this is deleted by the sweep. A new scene that does not fit the
   *  storage budget deletes unwatched ones before then, least recently written first (registry `withRoomFor`). */
  readonly unwatchedLifetimeMs: number
  /** How long a loaded external scene plays with none of its screens in sight before its clock holds (registry `watching`). */
  readonly unwatchedHoldDelayMs: number
  /** How often the sweep runs. */
  readonly sweepEveryMs: number
}

// Loaded scenes share the World service's memory (MemoryMax, 2 GB) with every Workspace: measured on production
// 2026-12-01, the service took 127 MB idle, 656 MB with one demo scene and 781 MB with two (about 125 MB a further scene).
export const SHARED_SCREENS: SharedScreensPolicy = Object.freeze({
  // A playing scene's history grows by about 0.1-0.2 GB an hour; a Workspace holds 2 GB (LEITBILD_WORKSPACE_MAX_BYTES).
  unwatchedLifetimeMs: 6 * 60 * 60_000,
  // Each playing demo scene's step holds World's one thread 72-127 ms a second, so a scene nobody looks at holds its clock.
  // The few seconds let a reloading screen or a page that briefly rests keep the scene playing without a hold between.
  unwatchedHoldDelayMs: 5_000,
  sweepEveryMs: 15 * 60_000,
})

export const isExternalSceneId = (id: string): boolean => EXTERNAL_SCENE_ID_PATTERN.test(id)

const refusal = (code: string, message: string) => Object.assign(new Error(message), { code })

/** Background execution or maximum pace asked of a shared-screens scene: the sentence a screen shows instead. */
export const sharedScreensRealtimeOnly = () => refusal('shared_screens_refused', SHARED_SCREENS_SENTENCES.realtimeOnly)
/** A screen asked for a scene under a name that already holds a scene of another prepared scene: that scene is never replaced. */
export const sharedScreensOtherScene = () => refusal('shared_screens_other_scene', SHARED_SCREENS_SENTENCES.otherScene)

/** The HTTP status of a refusal above, or null for any other error. */
export const sharedScreensStatus = (error: unknown): number | null => {
  const code = error instanceof Error && 'code' in error ? error.code : undefined
  return code === 'shared_screens_refused' ? 403 : code === 'shared_screens_other_scene' ? 409 : null
}

/**
 * When a stored external scene was last written: its now's snapshot (flushed
 * while it plays), else its stored scene, else its folder.
 */
export const lastWrittenMs = async (sceneDirectory: string): Promise<number> => {
  for (const path of [join(sceneDirectory, 'now', 'snapshot.json'), join(sceneDirectory, 'scene.json'), sceneDirectory]) {
    try { return (await stat(path)).mtimeMs } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  return 0
}
