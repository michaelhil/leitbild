// A paused fixture-Pack Run as the composer reads it (architecture A2–A6 tests): the fixture Pack is the stand-in for
// a Pack World knows nothing about; its units declare speed and status on an engine fed from a tank.
import { displayRunOf } from '../../src/core/api/display-capabilities.ts'
import type { ActorId, IsoTimestamp } from '../../src/core/model/index.ts'
import type { StoredScene } from '../../src/core/scenes/stored.ts'
import type { Actor } from '../../src/core/simulation-runs/actors.ts'
import type { ViewRun } from '../../src/features/displays/compose/view.ts'
import { createRoleRunRegistry } from './role-runs.ts'

export const person: Actor = { id: 'actor:human:composer' as ActorId, label: 'Composer', role: 'operator' }

export const fixtureComposeRun = async (scene?: StoredScene, seconds = 2) => {
  const registry = await createRoleRunRegistry(scene === undefined ? [] : [scene])
  const runtime = await registry.create({ preparedId: scene?.arranged.id ?? 'open-run' })
  await runtime.setClock({ paused: true })
  await runtime.runMaximumPace(new Date(Date.parse(runtime.snapshot().clock!.currentTime) + seconds * 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
  /** The Run as this caller reads it; a test may stand in its objects, their state and the connections. */
  const runOf = async (overrides: Partial<Pick<ViewRun, 'objects' | 'connections' | 'port'>> = {}): Promise<ViewRun> =>
    ({ ...await displayRunOf(registry, runtime, person), ...overrides })
  return { registry, runtime, runOf, close: async () => { await registry.shutdown() } }
}
