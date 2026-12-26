import { newWorkspaceId } from '@leitbild/contracts'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSceneRegistry } from '../src/core/scenes/registry.ts'
import { givenSceneOf } from '../src/core/scenes/stored.ts'
import { fixtureDataOf, fixturePluginId } from './fixtures/fixture-plugin.ts'
import { sceneOf } from './fixtures/scene.ts'
import { createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'

// A scene's events at second 0 run while the scene is still being made. What such an order needs must exist by then:
// a part of the runtime written further down fails the order, and the scene goes on without it. The slow tests of the
// shipped scenes find that too; this one is quick, so that the short check does.

test('an order given at second 0 is carried out', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scene-order-at-start-'))
  const registry = createSceneRegistry({ dataDir, workspaceId: newWorkspaceId(), ...testSceneAuthoring(), runtimeAdapters: createTestPluginRuntimeAdapters(), sceneRuntimeResolver: createTestSceneRuntimeResolver() })
  try {
    const scene = await registry.create({ scene: givenSceneOf(sceneOf({
      id: 'order-at-start',
      parts: { once: { is: 'fixture-task', label: 'Once', at: { lon: 11.4, lat: 59.1 }, set: { priority: 'low' } } },
      events: { raised: { at: 0, do: [{ tell: 'set-priority', by: fixturePluginId, with: { taskId: 'once', priority: 'high' } }] } },
    })) })
    expect(scene.events().flatMap(event => event.type === 'notification.emitted' ? [event.notification.message] : [])).toEqual([])
    expect(scene.snapshot().scene?.timeline?.executions).toEqual([{ cueId: 'raised', status: 'complete', actions: ['accepted'] }])
    expect(fixtureDataOf(scene.snapshot().objects.find(object => object.id === 'once')!)).toMatchObject({ priority: 'high' })
  } finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
})
