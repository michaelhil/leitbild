import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { newWorkspaceId } from '@leitbild/contracts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import { testScene } from './fixtures/scene.ts'
import { createTestPackRuntimeAdapters, createTestScenarioRuntimeResolver, testScenarioAuthoring, waitForCondition } from './helpers.ts'
import { givenSceneOf } from '../src/core/scenes/stored.ts'

test('playing timeline cues and command issues use simulation time, including a failed action', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'scenario-clock-domain-'))
  const registry = createSimulationRunRegistry({ dataDir, workspaceId: newWorkspaceId(), ...testScenarioAuthoring(), runtimeAdapters: createTestPackRuntimeAdapters(), scenarioRuntimeResolver: createTestScenarioRuntimeResolver() })
  try {
    const { arranged, told: { says: _says, ...told } } = testScene('test-response')
    const prioritised = (at: number, taskId: string) => ({ at, do: [{ tell: 'set-priority', by: 'fixture', with: { taskId, priority: 'normal' } }] })
    const scene = givenSceneOf({ told, arranged: { ...arranged, id: 'cue-clock-domain', conditions: { ...arranged.conditions, date: '2000-01-01T00:00:00.000Z' },
      events: { 'clock-success': prioritised(0.02, 'task:alpha'), 'clock-failure': prioritised(0.04, 'missing:target') } } })
    const run = await registry.create({ scene })
    await waitForCondition('the playing cue and its failure notification finish', () => run.events().some(event => event.type === 'notification.emitted' && event.notification.title === 'Scenario cue failed'), { timeoutMs: 10_000 })
    await run.setClock({ paused: true })
    const started = Date.parse(scene.arranged.conditions.date!), stopped = Date.parse(run.snapshot().clock!.currentTime)
    // Receipt acceptance/rejection times remain wall-clock facts; they do not schedule the domain action.
    const timed = run.events().filter(event => event.type.startsWith('scenario.cue.') || event.type === 'command.issued' || event.type === 'notification.emitted')
    expect(timed.length).toBeGreaterThanOrEqual(8)
    for (const event of timed) {
      expect(Date.parse(event.at)).toBeGreaterThanOrEqual(started)
      expect(Date.parse(event.at)).toBeLessThanOrEqual(stopped)
      if (event.type === 'command.issued') expect(Date.parse(event.command.issuedAt)).toBeLessThanOrEqual(stopped)
    }
    expect(run.snapshot().scenario?.timeline?.executions?.map(execution => execution.status)).toEqual(['complete', 'failed'])
  } finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
}, 120_000)
