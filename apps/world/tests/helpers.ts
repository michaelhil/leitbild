import type { SceneId } from '../src/core/model/index.ts'
import type { IdleRuntimeCloseTimer } from '../src/core/scenes/registry.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { createSceneRuntimeResolver,type SceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createLocalElectricGridPluginRuntimeAdapter } from '../src/plugins/electric-grid/sim/adapter.ts'
import { createLocalProcessPlantPluginRuntimeAdapter } from '../src/plugins/process-plant/sim/adapter.ts'
import { createLocalWeatherPluginRuntimeAdapter } from '../src/plugins/weather/sim/adapter.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import type { PluginRuntimeAdapter,PluginRuntimeConnectionConfig,PluginSceneRuntimeConfig } from '../src/simulation/protocol.ts'
import { createFixturePluginRuntimeAdapter } from './fixtures/fixture-runtime.ts'
import { testScenes } from './fixtures/scenes.ts'
import { testPlugins } from './fixtures/test-plugins.ts'

export { testPlugins }

export const createTestSceneRuntimeResolver = (): SceneRuntimeResolver => createSceneRuntimeResolver({
  plugins: testPlugins,
})

export const testSceneAuthoring = () => ({
  // A test uses its scene without a lease. The app closes such a scene after 30 s, which a test passes on a busy machine; a test of
  // that closing sets its own delay after these fields.
  idleRuntimeCloseDelayMs: -1,
  preparedScenes: testScenes,
 
  compileScene: (stored: StoredScene) => compileScene(stored, testPlugins, { routing: createDirectRoutingAdapter() }),
})

export const createTestPluginRuntimeAdapters = (): ReadonlyArray<PluginRuntimeAdapter> => {
  return [
    createFixturePluginRuntimeAdapter(),
    createLocalWeatherPluginRuntimeAdapter(),
    createLocalProcessPlantPluginRuntimeAdapter(),
    createLocalElectricGridPluginRuntimeAdapter(),
  ]
}

export const testSceneId = (suffix: string): SceneId =>
  `scene-${suffix}` as SceneId

export const testRuntimeConnectionConfig = (config: {
  readonly sceneId: SceneId
  readonly runtimeIds: ReadonlyArray<string>
  readonly initialObjects?: PluginSceneRuntimeConfig['initialObjects']
  readonly runtimeConfig?: unknown
}): PluginRuntimeConnectionConfig => ({
  sceneId: config.sceneId,
  scene: {
    preparedId: 'scene:test-runtime',
    runtimeIds: config.runtimeIds,
    connections: [],
    world: { startsAt: '2026-01-01T00:00:00.000Z' as PluginSceneRuntimeConfig['world']['startsAt'] },
    initialObjects: config.initialObjects ?? [],
    runtimeConfig: config.runtimeConfig ?? {},
  },
  ...(config.initialObjects === undefined ? {} : { initialObjects: config.initialObjects }),
})

/**
 * A scene registry's idle-close countdowns on virtual time: a test advances it
 * explicitly and each close that falls due has finished when advance returns.
 */
export const createManualIdleTimer = () => {
  let nowMs = 0
  const armed = new Set<{ readonly dueMs: number; readonly closeIfIdle: () => Promise<void> }>()
  const arm: IdleRuntimeCloseTimer = (closeIfIdle, delayMs) => {
    const countdown = { dueMs: nowMs + delayMs, closeIfIdle }
    armed.add(countdown)
    return () => { armed.delete(countdown) }
  }
  const advance = async (ms: number): Promise<void> => {
    const untilMs = nowMs + ms
    for (;;) {
      const due = [...armed].filter(countdown => countdown.dueMs <= untilMs).sort((a, b) => a.dueMs - b.dueMs)[0]
      if (!due) break
      armed.delete(due)
      nowMs = due.dueMs
      await due.closeIfIdle()
    }
    nowMs = untilMs
  }
  return { arm, advance }
}

export const waitForCondition = async (
  label: string,
  condition: () => boolean,
  options?: {
    readonly timeoutMs?: number
    readonly intervalMs?: number
  },
): Promise<void> => {
  // The deadline reports a condition that never holds; it is not a budget, so
  // it leaves a loaded machine room, and the condition is checked once more
  // after a sleep that the machine stretched past it.
  const timeoutMs = options?.timeoutMs ?? 10_000
  const intervalMs = options?.intervalMs ?? 25
  const startedAt = Date.now()

  for (;;) {
    if (condition()) return
    if (Date.now() - startedAt > timeoutMs) break
    await Bun.sleep(intervalMs)
  }

  throw new Error(`timed out waiting for condition: ${label}`)
}
