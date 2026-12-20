import { describe, expect, test } from 'bun:test'
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStorageBudget } from '@leitbild/module-runtime'
import { createExternalScreensApi, joinableScenes } from '../src/core/api/external-screens-api.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { SHARED_SCREENS, type SharedScreensPolicy } from '../src/core/scenes/shared-screens.ts'
import { sceneIdSchema, type SceneId } from '../src/core/model/index.ts'
import { createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'

const base32 = 'abcdefghijklmnopqrstuvwxyz234567'
let serial = 0
const externalId = (): SceneId => {
  let n = ++serial + Math.floor(Math.random() * 1e9) * 1000
  let name = ''
  for (let index = 0; index < 26; index++) { name += base32[n % 32]; n = Math.floor(n / 32) }
  return sceneIdSchema.parse(`scene-ext-${name}`)
}

const withRegistry = async (
  work: (registry: SceneRegistry, context: { readonly dataDir: string }) => Promise<void>,
  policy: Partial<SharedScreensPolicy> = {},
  maxWorkspaceBytes?: number,
): Promise<void> => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-shared-screens-'))
  const registry = createSceneRegistry({
    ...(maxWorkspaceBytes === undefined ? {} : { storageBudget: createStorageBudget({ root: dataDir, maxWorkspaceBytes, minFreeBytes: 0, cacheMs: 0 }) }),
    dataDir, workspaceId: RESERVED_WORKSPACE.id,
    sceneRuntimeResolver: createTestSceneRuntimeResolver(), ...testSceneAuthoring(),
    runtimeAdapters: createTestPluginRuntimeAdapters(),
    // Idle scenes stay loaded: the tests close them themselves.
    idleRuntimeCloseDelayMs: -1,
    sharedScreens: { ...SHARED_SCREENS, ...policy },
  })
  try {
    await work(registry, { dataDir })
  } finally {
    await registry.shutdown()
    await rm(dataDir, { recursive: true, force: true })
  }
}

const joined = async (registry: SceneRegistry, id: SceneId) => await registry.load(id)

describe('ensuring an external scene', () => {
  test('concurrent ensures of one id give one scene, created with that id, playing', async () => {
    await withRegistry(async registry => {
      const id = externalId()
      const states = await Promise.all(Array.from({ length: 5 }, () => registry.ensure(id, { preparedId: 'test-response' })))
      expect(states.filter(state => state === 'created')).toHaveLength(1)
      expect(states.filter(state => state === 'existing')).toHaveLength(4)
      // A join asks the scene's roles first, while it is still being built.
      expect(await registry.sceneRoles(id)).toBeNull()
      const runtime = await joined(registry, id)
      expect(runtime.id).toBe(id)
      expect(runtime.snapshot().clock?.paused).toBe(false)
      expect((await registry.listKnown()).map(summary => summary.id)).toEqual([id])
      expect(await registry.ensure(id, { preparedId: 'test-response' })).toBe('existing')
    })
  }, 120_000)

  test('a scene unloaded to disk is loaded, not recreated, and keeps its events', async () => {
    await withRegistry(async registry => {
      const id = externalId()
      expect(await registry.ensure(id, { preparedId: 'test-response' })).toBe('created')
      await joined(registry, id)
      const createdAt = (await registry.summary(id)).createdAt
      expect(createdAt).not.toBeNull()
      expect(await registry.close(id)).toBe(true)
      expect(registry.get(id)).toBeUndefined()
      expect(await registry.ensure(id, { preparedId: 'test-response' })).toBe('loaded')
      expect((await registry.summary(id)).createdAt).toBe(createdAt)
    })
  }, 120_000)

  test('a scene that needs recovery is deleted and made fresh; a failed one too', async () => {
    await withRegistry(async (registry, { dataDir }) => {
      const id = externalId()
      await registry.ensure(id, { preparedId: 'test-response' })
      await joined(registry, id)
      const createdAt = (await registry.summary(id)).createdAt
      await registry.close(id)
      await writeFile(join(dataDir, 'workspaces', RESERVED_WORKSPACE.id, 'world', 'scenes', id, 'now', 'snapshot.json.failed'), 'uncertain commit in a test')
      expect(await registry.ensure(id, { preparedId: 'test-response' })).toBe('recreated')
      await joined(registry, id)
      expect((await registry.summary(id)).createdAt).not.toBe(createdAt)

      const failed = await joined(registry, id)
      failed.failStop('a test stopped it')
      expect(await registry.ensure(id, { preparedId: 'test-response' })).toBe('recreated')
      expect((await joined(registry, id)).failure()).toBeNull()
    })
  }, 120_000)

  test('a scene of another prepared scene under the name is never replaced: the ensure is refused, loaded or stored', async () => {
    await withRegistry(async registry => {
      const id = externalId()
      await registry.ensure(id, { preparedId: 'test-response' })
      const running = await joined(registry, id)
      const other = { preparedId: 'test-grid' }
      const refused = { code: 'shared_screens_other_scene', message: 'Another simulation already runs under this name. Join it as it is, or start a new one.' }
      await expect(registry.ensure(id, other)).rejects.toMatchObject(refused)
      expect(registry.get(id)).toBe(running)
      expect(running.failure()).toBeNull()
      await registry.close(id)
      await expect(registry.ensure(id, other)).rejects.toMatchObject(refused)
      expect((await registry.summary(id)).preparedId).toBe('test-response')
      // Asked for its own scene, it is loaded as it was.
      expect(await registry.ensure(id, { preparedId: 'test-response' })).toBe('loaded')
    })
  }, 120_000)

  test('a loaded scene is ensured from memory, without reading its files', async () => {
    await withRegistry(async (registry, { dataDir }) => {
      const id = externalId()
      await registry.ensure(id, { preparedId: 'test-response' })
      await joined(registry, id)
      // An unreadable stored scene would make the scene fresh, were it read.
      await writeFile(join(dataDir, 'workspaces', RESERVED_WORKSPACE.id, 'world', 'scenes', id, 'scene.json'), 'not json')
      expect(await registry.ensure(id, { preparedId: 'test-response' })).toBe('existing')
      expect(registry.get(id)).toBeDefined()
    })
  }, 120_000)

  test('only an external scene of the shared-screens Workspace is ensured', async () => {
    await withRegistry(async registry => {
      await expect(registry.ensure(sceneIdSchema.parse('scene-ordinary'), { preparedId: 'test-response' })).rejects.toThrow('Only an external scene')
    })
  })
})

describe('the shared-screens policy', () => {
  test('Scenes there play in real time only: no background execution, no maximum pace', async () => {
    await withRegistry(async registry => {
      const id = externalId()
      await registry.ensure(id, { preparedId: 'test-response' })
      await joined(registry, id)
      await expect(registry.setBackgroundExecution(id, true)).rejects.toMatchObject({ code: 'shared_screens_refused' })
      await expect(registry.setExecution(id, { playback: 'playing', pace: 'maximum' })).rejects.toMatchObject({ code: 'shared_screens_refused' })
      await expect(registry.advanceExecution(id, { minutes: 1 })).rejects.toMatchObject({ code: 'shared_screens_refused' })
      expect(registry.leaseSummary(id).leasesByKind).toMatchObject({ background: 0, 'maximum-pace': 0 })
    })
  }, 120_000)

  test('the sweep deletes external scenes not written for its lifetime, by file time, and keeps watched and recent ones', async () => {
    await withRegistry(async (registry, { dataDir }) => {
      const request = { preparedId: 'test-response' }
      const [old, recent, watched] = [externalId(), externalId(), externalId()]
      for (const id of [old, recent, watched]) { await registry.ensure(id, request); await joined(registry, id) }
      await registry.close(old)
      await registry.close(recent)
      const release = registry.acquireLease(watched, 'realtime')
      const now = Date.now()
      const sceneRoot = join(dataDir, 'workspaces', RESERVED_WORKSPACE.id, 'world', 'scenes')
      const dayAndHourAgo = new Date(now - SHARED_SCREENS.unwatchedLifetimeMs - 60 * 60_000)
      for (const id of [old, watched]) {
        for (const file of ['now/snapshot.json', 'scene.json']) await utimes(join(sceneRoot, id, file), dayAndHourAgo, dayAndHourAgo).catch(() => undefined)
      }
      expect(await registry.sweepExternalScenes(now)).toEqual([old])
      expect((await registry.listKnown()).map(summary => summary.id).sort()).toEqual([recent, watched].sort())
      release()
    })
  }, 120_000)

  test('a new scene that does not fit the storage budget deletes unwatched ones, least recently written first; with only watched ones left it is refused', async () => {
    // A creation reserves 16 MiB; the budget holds that and about one of the two 24 MiB scenes below.
    const mib = 1024 * 1024
    await withRegistry(async (registry, { dataDir }) => {
      const request = { preparedId: 'test-response' }
      const sceneRoot = join(dataDir, 'workspaces', RESERVED_WORKSPACE.id, 'world', 'scenes')
      const [older, newer, next, last] = [externalId(), externalId(), externalId(), externalId()]
      for (const id of [older, newer]) {
        await registry.ensure(id, request)
        await joined(registry, id)
        await registry.close(id)
        await writeFile(join(sceneRoot, id, 'history-padding.bin'), new Uint8Array(24 * mib))
      }
      const hourAgo = new Date(Date.now() - 60 * 60_000)
      for (const file of ['now/snapshot.json', 'scene.json']) await utimes(join(sceneRoot, older, file), hourAgo, hourAgo).catch(() => undefined)
      expect(await registry.ensure(next, request)).toBe('created')
      await joined(registry, next)
      expect((await registry.listKnown()).map(summary => summary.id).sort()).toEqual([newer, next].sort())
      // Only watched scenes are left besides the one asked for: nothing may be deleted, so it is refused.
      const watching = [registry.acquireLease(newer, 'realtime'), registry.acquireLease(next, 'realtime')]
      await joined(registry, newer)
      await writeFile(join(sceneRoot, next, 'history-padding.bin'), new Uint8Array(24 * mib))
      await registry.ensure(last, request)
      await expect(joined(registry, last)).rejects.toMatchObject({ code: 'storage_budget_exceeded' })
      expect((await registry.listKnown()).map(summary => summary.id).sort()).toEqual([newer, next].sort())
      for (const release of watching) release()
    }, {}, 56 * mib)
  }, 120_000)

})

describe('the scenes a screen may join', () => {
  test('loaded external scenes of an item, with their state and connections, and nothing else; the route serves them to any site', async () => {
    await withRegistry(async registry => {
      const request = { preparedId: 'test-response' }
      const items = [{ item: 'response', label: 'Response', preparedId: 'test-response', views: [{ id: 'map', label: 'Map', surface: 'map:scene' }] }]
      expect(await joinableScenes(registry, items)).toEqual([])
      const [watched, held, paused] = [externalId(), externalId(), externalId()]
      for (const id of [watched, held, paused]) { await registry.ensure(id, request); await joined(registry, id) }
      const release = registry.acquireLease(watched, 'realtime')
      await registry.setExecution(paused, { playback: 'paused' })
      registry.watching(held, false)
      for (let waited = 0; registry.get(held)!.snapshot().clock?.unwatched !== true; waited += 5) {
        if (waited > 1_000) throw new Error('the scene never held')
        await new Promise(resolve => setTimeout(resolve, 5))
      }
      // A Leitbild operator's own scene is not one to join.
      await registry.create({ preparedId: 'test-response' })
      const name = (id: SceneId) => id.slice('scene-ext-'.length)
      const scenes = await joinableScenes(registry, items)
      for (const scene of scenes) {
        expect(Object.keys(scene).sort()).toEqual(['clock', 'item', 'name', 'started', 'state', 'watchers'])
        expect(Number.isNaN(Date.parse(scene.started)) || Number.isNaN(Date.parse(scene.clock))).toBe(false)
      }
      expect(Object.fromEntries(scenes.map(scene => [scene.name, [scene.item, scene.state, scene.watchers]]))).toEqual({
        [name(watched)]: ['response', 'playing', 1],
        [name(held)]: ['response', 'held', 0],
        [name(paused)]: ['response', 'paused', 0],
      })
      // The route: open to any site, never cached, and it loads nothing.
      const api = createExternalScreensApi({
        workspaces: { getLoaded: () => ({ scenes: registry }) } as unknown as WorldWorkspaceRuntimeRegistry,
        screens: { items },
      })
      const path = `/api/workspaces/${RESERVED_WORKSPACE.id}/world/live-surfaces/scenes`
      const response = (await api(new Request(`http://127.0.0.1${path}`), new URL(`http://127.0.0.1${path}`)))!
      expect(response.headers.get('access-control-allow-origin')).toBe('*')
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(((await response.json()) as ReadonlyArray<{ name: string }>).map(run => run.name).sort()).toEqual(scenes.map(scene => scene.name).sort())
      expect((await api(new Request(`http://127.0.0.1${path}`, { method: 'POST' }), new URL(`http://127.0.0.1${path}`)))!.status).toBe(405)
      // Closed, a scene is not one to join; nor a scene of no item.
      await registry.close(paused)
      expect((await joinableScenes(registry, items)).map(scene => scene.name)).not.toContain(name(paused))
      expect(await joinableScenes(registry, [])).toEqual([])
      release()
    }, { unwatchedHoldDelayMs: 10 })
  }, 120_000)
})
