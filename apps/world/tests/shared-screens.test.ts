import { describe, expect, test } from 'bun:test'
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStorageBudget } from '@leitbild/module-runtime'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import { SESSIONS } from '../src/core/scenes/sessions.ts'
import { sceneIdSchema, type SceneId } from '../src/core/model/index.ts'
import { createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'

// The reserved Workspace's sessions (core/scenes/sessions.ts): every one of them, a screen's of another site too, is
// deleted when nobody had it open and nothing changed for a week, or before then, least recently written first, when a
// new one needs its storage. They play as any scene does, at maximum pace too.

const withRegistry = async (
  work: (registry: SceneRegistry, context: { readonly sceneRoot: string }) => Promise<void>,
  maxWorkspaceBytes?: number,
): Promise<void> => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-sessions-'))
  const registry = createSceneRegistry({
    ...(maxWorkspaceBytes === undefined ? {} : { storageBudget: createStorageBudget({ root: dataDir, maxWorkspaceBytes, minFreeBytes: 0, cacheMs: 0 }) }),
    dataDir, workspaceId: RESERVED_WORKSPACE.id,
    sceneRuntimeResolver: createTestSceneRuntimeResolver(), ...testSceneAuthoring(),
    runtimeAdapters: createTestPluginRuntimeAdapters(),
    // Idle scenes stay loaded: the tests close them themselves.
    idleRuntimeCloseDelayMs: -1,
    sessions: SESSIONS,
  })
  try {
    await work(registry, { sceneRoot: join(dataDir, 'workspaces', RESERVED_WORKSPACE.id, 'world', 'scenes') })
  } finally {
    await registry.shutdown()
    await rm(dataDir, { recursive: true, force: true })
  }
}

/** A session as the scene store makes one, under a name a screen worked out, or under one the registry draws. */
const session = async (registry: SceneRegistry, named = true): Promise<SceneId> =>
  (await registry.create({ preparedId: 'test-response', ...(named ? { id: sceneIdSchema.parse(`scene-${crypto.randomUUID()}`) } : {}) })).id
const lastWritten = async (sceneRoot: string, id: SceneId, at: Date): Promise<void> => {
  for (const file of ['now/snapshot.json', 'scene.json']) await utimes(join(sceneRoot, id, file), at, at).catch(() => undefined)
}
const known = async (registry: SceneRegistry) => (await registry.listKnown()).map(summary => summary.id).sort()

describe('the sessions policy', () => {
  test('the sweep deletes every session nobody had open and nothing changed for a week, by file time; open and recent ones stay', async () => {
    expect(SESSIONS.unusedLifetimeMs).toBe(7 * 24 * 60 * 60_000)
    await withRegistry(async (registry, { sceneRoot }) => {
      const [old, oldDrawn, recent, watched] = [await session(registry), await session(registry, false), await session(registry), await session(registry)]
      for (const id of [old, oldDrawn, recent]) await registry.close(id)
      const release = registry.acquireLease(watched, 'realtime')
      const now = Date.now(), weekAndHourAgo = new Date(now - SESSIONS.unusedLifetimeMs - 60 * 60_000)
      for (const id of [old, oldDrawn, watched]) await lastWritten(sceneRoot, id, weekAndHourAgo)
      await lastWritten(sceneRoot, recent, new Date(now - SESSIONS.unusedLifetimeMs + 60 * 60_000))
      expect([...await registry.sweepSessions(now)].sort()).toEqual([old, oldDrawn].sort())
      expect(await known(registry)).toEqual([recent, watched].sort())
      release()
    })
  }, 120_000)

  test('a new session that does not fit the storage budget deletes ones nobody has open, least recently written first; with only open ones left it is refused', async () => {
    // A creation reserves 16 MiB; the budget holds that and about one of the two 24 MiB sessions below.
    const mib = 1024 * 1024
    await withRegistry(async (registry, { sceneRoot }) => {
      const [older, newer] = [await session(registry), await session(registry, false)]
      for (const id of [older, newer]) {
        await registry.close(id)
        await writeFile(join(sceneRoot, id, 'history-padding.bin'), new Uint8Array(24 * mib))
      }
      await lastWritten(sceneRoot, older, new Date(Date.now() - 60 * 60_000))
      const next = await session(registry)
      expect(await known(registry)).toEqual([newer, next].sort())
      // Only open sessions are left: nothing may be deleted, so the next is refused.
      const watching = [registry.acquireLease(newer, 'realtime'), registry.acquireLease(next, 'realtime')]
      await registry.load(newer)
      await writeFile(join(sceneRoot, next, 'history-padding.bin'), new Uint8Array(24 * mib))
      await expect(session(registry)).rejects.toMatchObject({ code: 'storage_budget_exceeded' })
      expect(await known(registry)).toEqual([newer, next].sort())
      for (const release of watching) release()
    }, 56 * mib)
  }, 120_000)

  test('a session plays at maximum pace and in the background as any scene does', async () => {
    await withRegistry(async registry => {
      const id = await session(registry)
      expect(await registry.setExecution(id, { playback: 'playing', pace: 'maximum' })).toMatchObject({ playback: 'playing', pace: 'maximum' })
      await registry.setExecution(id, { playback: 'paused' })
      expect((await registry.setBackgroundExecution(id, true)).leasesByKind.background).toBe(1)
      await registry.setBackgroundExecution(id, false)
    })
  }, 120_000)
})
