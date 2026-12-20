// A paused fixture-plugin scene as the composer reads it (architecture A2–A6 tests): the fixture plugin is the stand-in for
// a plugin World knows nothing about; its units declare speed and status on an engine fed from a tank.
import { displaySceneOf } from '../../src/core/api/display-capabilities.ts'
import type { ActorId, IsoTimestamp } from '../../src/core/model/index.ts'
import type { StoredScene } from '../../src/core/scenes/stored.ts'
import type { Actor } from '../../src/core/scenes/actors.ts'
import type { ViewScene } from '../../src/features/displays/compose/view.ts'
import { createRoleSceneRegistry } from './role-scenes.ts'

export const person: Actor = { id: 'actor:human:composer' as ActorId, label: 'Composer', role: 'operator' }

export const fixtureComposeScene = async (scene?: StoredScene, seconds = 2) => {
  const registry = await createRoleSceneRegistry(scene === undefined ? [] : [scene])
  const runtime = await registry.create({ preparedId: scene?.arranged.id ?? 'open-scene' })
  await runtime.setClock({ paused: true })
  await runtime.runMaximumPace(new Date(Date.parse(runtime.snapshot().clock!.currentTime) + seconds * 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
  /** The scene as this caller reads it; a test may stand in its objects, their state and the connections. */
  const sceneOf = async (overrides: Partial<Pick<ViewScene, 'objects' | 'connections' | 'port'>> = {}): Promise<ViewScene> =>
    ({ ...await displaySceneOf(registry, runtime, person), ...overrides })
  return { registry, runtime, sceneOf, close: async () => { await registry.shutdown() } }
}
