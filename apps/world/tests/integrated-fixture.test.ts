import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import type { ActorId, IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { createSceneRegistry } from '../src/core/scenes/registry.ts'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { builtinScenes } from '../src/scenes/definitions.ts'
import { testScene } from './fixtures/scene.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { createManualIdleTimer } from './helpers.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

// The integrated all-plugin evaluation fixture (plan v3.1 §6, V14): every World plugin but situation-monitor in one Halden
// scene, for the scene context (T08), the replay (T09) and the cross-plugin worry scenes. It lives beside the tests and is
// never in the product catalog; the display probe saves it in its own Workspace (scripts/display-eval, fixture:<name>).

const routing = createDirectRoutingAdapter()
const assembly = createWorldApplicationAssembly({ routing })
const viewer: Actor = { id: 'actor:human:integrated-fixture' as ActorId, label: 'Integrated fixture viewer', role: 'operator' }
const cleanups: Array<() => Promise<void>> = []
afterAll(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

// The test drives the scene itself and holds no registry lease, so the registry's 30 s wall-clock idle close would shut it
// mid-play on a loaded machine (the full suite at 432231069): a manual idle timer that the test never advances.
const registryOn = (dataDir: string, workspaceId: ReturnType<typeof newWorkspaceId>, fixture: StoredScene) => createSceneRegistry({
  dataDir,
  workspaceId,
  idleRuntimeCloseTimer: createManualIdleTimer().arm,
  preparedScenes: [...builtinScenes, fixture],
  compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
  runtimeAdapters: assembly.runtimeAdapters,
  sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }),
})

// Each object's identity, lifecycle and status: what a restored scene must give back unchanged.
const states = (objects: ReadonlyArray<any>) => objects.map(object => `${object.id} ${object.lifecycle} ${object.operational?.status ?? '-'}`).sort()

describe('the integrated all-plugin fixture', () => {
  test('is no product scene, holds four plugins in open mode, plays two simulated minutes with its source cues and restores', async () => {
    const fixture = testScene('integrated-all-plugins')
    expect(builtinScenes.some(scene => scene.arranged.id === fixture.arranged.id)).toBe(false)
    // Fieldwork runs in open mode: the fixture declares no roles, so the Assistant is not refused.
    expect('roles' in fixture.arranged).toBe(false)

    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-integrated-fixture-'))
    const workspaceId = newWorkspaceId()
    const first = registryOn(dataDir, workspaceId, fixture)
    cleanups.push(async () => { await first.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
    const scene = await first.create({ preparedId: fixture.arranged.id })
    await scene.setClock({ paused: true })
    expect([...first.loadedCompiledScene(scene.id).plugins].sort()).toEqual(['electric-grid', 'fieldwork', 'process-plant', 'weather'])
    const pluginsPresent = new Set(scene.snapshot().objects.map(object => String(object.pluginId)))
    expect([...pluginsPresent].sort()).toEqual(['electric-grid', 'fieldwork', 'process-plant', 'weather'])
    // No live plugin (situation-monitor is left out), so the scene fast-forwards: plan §6's realtime budget came from it (architecture E15).
    expect((await first.executionStatus(scene.id)).maximumPace).toEqual({ available: true })

    const startedAt = Date.parse(scene.snapshot().clock!.currentTime)
    await scene.runMaximumPace(new Date(startedAt + 120_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
    const played = scene.snapshot()
    expect(Date.parse(played.clock!.currentTime)).toBeGreaterThanOrEqual(startedAt + 120_000)
    // Every cue due in the two minutes started: the supply run's. The fixture adds none:
    // each evaluation scene declares its own disturbances as setup steps.
    const due = Object.entries(fixture.arranged.events!).filter(([, event]) => event.at <= 120).map(([id]) => id).sort()
    const started = scene.events().flatMap(event => event.type === 'scene.cue.started' ? [event.cueId] : []).sort()
    expect(started).toEqual(due)
    expect(due).toEqual(expect.arrayContaining(['second-truck']))
    const savedObjects = states(played.objects)
    const savedClock = played.clock!.currentTime
    const savedEvents = scene.events().length
    await first.shutdown()

    // A fresh registry on the same data restores the scene as it was and plays on.
    const second = registryOn(dataDir, workspaceId, fixture)
    cleanups.push(() => second.shutdown())
    const restored = await second.load(scene.id as SceneId)
    expect(states(restored.snapshot().objects)).toEqual(savedObjects)
    expect(restored.snapshot().clock!.currentTime).toBe(savedClock)
    expect(restored.events().length).toBeGreaterThanOrEqual(savedEvents)
    await restored.runMaximumPace(new Date(Date.parse(savedClock) + 2_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
    expect(Date.parse(restored.snapshot().clock!.currentTime)).toBeGreaterThanOrEqual(Date.parse(savedClock) + 2_000)
    // About 10 s of CPU on a quiet machine; a loaded suite slows a runnable thread to about 8/load of a core.
  }, 600_000)
})
