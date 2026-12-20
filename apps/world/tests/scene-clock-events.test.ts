import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { newWorkspaceId } from '@leitbild/contracts'
import { createSceneRegistry } from '../src/core/scenes/registry.ts'
import { testScene } from './fixtures/scene.ts'
import { createTestPackRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring, waitForCondition } from './helpers.ts'
import { givenSceneOf } from '../src/core/scenes/stored.ts'

test('playing timeline cues and command issues use simulation time, including a failed action', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scene-clock-domain-'))
  const registry = createSceneRegistry({ dataDir, workspaceId: newWorkspaceId(), ...testSceneAuthoring(), runtimeAdapters: createTestPackRuntimeAdapters(), sceneRuntimeResolver: createTestSceneRuntimeResolver() })
  try {
    const { arranged, told: { says: _says, ...told } } = testScene('test-response')
    const prioritised = (at: number, taskId: string) => ({ at, do: [{ tell: 'set-priority', by: 'fixture', with: { taskId, priority: 'normal' } }] })
    const written = givenSceneOf({ told, arranged: { ...arranged, id: 'cue-clock-domain', conditions: { ...arranged.conditions, date: '2000-01-01T00:00:00.000Z' },
      events: { 'clock-success': prioritised(0.02, 'task:alpha'), 'clock-failure': prioritised(0.04, 'missing:target') } } })
    const scene = await registry.create({ scene: written })
    await waitForCondition('the playing cue and its failure notification finish', () => scene.events().some(event => event.type === 'notification.emitted' && event.notification.title === 'Scene cue failed'), { timeoutMs: 10_000 })
    await scene.setClock({ paused: true })
    const started = Date.parse(written.arranged.conditions.date!), stopped = Date.parse(scene.snapshot().clock!.currentTime)
    // Receipt acceptance/rejection times remain wall-clock facts; they do not schedule the domain action.
    const timed = scene.events().filter(event => event.type.startsWith('scene.cue.') || event.type === 'command.issued' || event.type === 'notification.emitted')
    expect(timed.length).toBeGreaterThanOrEqual(8)
    for (const event of timed) {
      expect(Date.parse(event.at)).toBeGreaterThanOrEqual(started)
      expect(Date.parse(event.at)).toBeLessThanOrEqual(stopped)
      if (event.type === 'command.issued') expect(Date.parse(event.command.issuedAt)).toBeLessThanOrEqual(stopped)
    }
    expect(scene.snapshot().scene?.timeline?.executions?.map(execution => execution.status)).toEqual(['complete', 'failed'])
  } finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
}, 120_000)
