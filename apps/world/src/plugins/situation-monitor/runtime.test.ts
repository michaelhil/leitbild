import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import { createSceneRegistry } from '../../core/scenes/registry.ts'
import { createSceneRuntimeResolver } from '../../core/scenes/runtime-resolver.ts'
import { compileScene } from '../../core/scenes/compile.ts'
import { formGiven } from '../../core/scenes/components.ts'
import { sceneOf } from '../../../tests/fixtures/scene.ts'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'
import { createSituationMonitorRuntimeAdapter } from './runtime.ts'
import { situationMonitorPlugin } from './plugin.ts'
import { situationStatusSchema, situationCapabilities } from './capabilities.ts'
import { situationSourceSchema } from '../../engines/monitor/laws/model.ts'
import type { ActorId } from '../../core/model/index.ts'

test('monitor-only scene uses native compilation, persists edits, isolates siblings and restores without physical objects', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-situation-runtime-'))
  const workspaceId = newWorkspaceId(), plugins = [situationMonitorPlugin]
  const scene = sceneOf({ id: 'monitor', parts: { tokyo: { is: 'watched-area', label: 'Tokyo', set: { bounds: [139, 35, 140, 36] } } } })
  const registry = createSceneRegistry({ dataDir, workspaceId, preparedScenes: [scene], runtimeAdapters: [createSituationMonitorRuntimeAdapter()], sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }), compileScene: stored => compileScene(stored, plugins, { routing: createDirectRoutingAdapter() }) })
  const actor = { id: 'actor:test' as ActorId, label: 'Test', role: 'operator' as const }
  try {
    const first = await registry.create({ preparedId: 'monitor' }), second = await registry.create({ preparedId: 'monitor' })
    expect(first.snapshot().objects).toEqual([])
    await expect(registry.advanceExecution(first.id, { minutes: 1, onComplete: 'pause' }))
      .rejects.toMatchObject({ code: 'fast_forward_unsupported' })
    const source = situationSourceSchema.parse({ id: 'media', name: 'Configured but paused', adapter: 'media', format: 'video', url: 'https://example.com/video.mp4', enabled: false })
    const result = await first.invokeCapability(actor, { capabilityId: 'world.situation-monitor.configuration.replace', input: { expectedRevision: 0, config: { sources: [source] } } })
    expect(result.kind).toBe('command'); if (result.kind === 'command') expect(result.result.ok).toBe(true)
    const conflict = await first.invokeCapability(actor, { capabilityId: 'world.situation-monitor.configuration.replace', input: { expectedRevision: 0, config: {} } })
    if (conflict.kind === 'command') expect(conflict.result.ok).toBe(false)
    const sibling = await second.invokeCapability(actor, { capabilityId: 'world.situation-monitor.status', input: {} })
    expect(situationStatusSchema.parse(sibling.result).config.sources).toEqual([])
    await registry.close(first.id)
    const restored = await registry.load(first.id)
    const response = await restored.invokeCapability(actor, { capabilityId: 'world.situation-monitor.status', input: {} })
    expect(situationStatusSchema.parse(response.result)).toMatchObject({ revision: 1, config: { sources: [source] }, sources: [{ state: 'paused' }] })
    expect(restored.snapshot().objects).toEqual([])
    await registry.delete(second.id)
    expect((await restored.invokeCapability(actor, { capabilityId: 'world.situation-monitor.records.search', input: {} })).result).toMatchObject({ records: [], total: 0 })
    const missing = await restored.invokeCapability(actor, { capabilityId: 'world.situation-monitor.record.inspect', input: { sourceId: source.id, recordId: 'not-retained' } })
    expect(missing.result).toBeNull()
    expect(situationCapabilities.find(capability => capability.id === 'world.situation-monitor.record.inspect')!.output.parse(missing.result)).toBeNull()
    expect((await restored.invokeCapability(actor, { capabilityId: 'world.situation-monitor.record.inspect', input: { sourceId: 'removed-source', recordId: 'not-retained' } })).result).toBeNull()
  } finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
})
