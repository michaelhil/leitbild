import { describe,expect,test } from 'bun:test'
import { mkdtemp,rm,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storedSceneOf } from '../src/core/scenes/stored.ts'
import { builtinScenarioDefinitions,discoverScenarioDefinitions,worldForm } from '../src/scenarios/definitions.ts'

describe('bundled scenario discovery', () => {
  test('ships editable physical examples and one live Norway observation scenario', () => {
    expect(builtinScenarioDefinitions.map(source => source.id)).toEqual([
      'engineering-grid',
      'engineering-thermal',
      'halden-border-human-red',
      'halden-border',
      'halden-cold-leg-recirculation',
      'halden-delivery-planning',
      'halden-emergency',
      'halden-normal-operation',
      'halden-offsite-power-restoration',
      'halden-power-complex',
      'halden-rhr-cooling-chain',
      'halden-station-blackout',
      'nordic-frequency-event',
      'nordland-corridor-security',
      'norway-situation-monitor',
      'nuclear-maintenance-planning',
      'rogaland-black-start',
      'supply-run',
      'train-a-work-week',
    ])
    // A scene has no order of plugins: which it needs follows from its parts and rules.
    const plugins = (id: string) => builtinScenarioDefinitions.find(source => source.id === id)?.packs.map(pack => pack.id).sort()
    for (const id of ['halden-normal-operation', 'halden-power-complex']) {
      expect(plugins(id)).toEqual(['electric-grid', 'physical-layout', 'process-plant', 'weather'])
    }
    expect(plugins('halden-offsite-power-restoration')).toEqual(['electric-grid', 'physical-layout', 'process-plant'])
    expect(plugins('halden-station-blackout')).toEqual(['physical-layout', 'process-plant'])
    for (const id of ['engineering-thermal', 'train-a-work-week', 'nuclear-maintenance-planning']) {
      expect(plugins(id)).toEqual(['process-plant'])
    }
    expect(plugins('engineering-grid')).toEqual(['electric-grid'])
    for (const id of ['nordic-frequency-event', 'nordland-corridor-security', 'rogaland-black-start']) {
      expect(plugins(id)).toEqual(['electric-grid'])
    }
    for (const id of ['halden-border', 'halden-border-human-red', 'halden-delivery-planning', 'supply-run']) {
      expect(plugins(id)).toEqual(['einsatz'])
    }
    expect(plugins('halden-emergency')).toEqual(['einsatz', 'weather'])
    expect(plugins('norway-situation-monitor')).toEqual(['situation-monitor'])
  })
  test('accepts an empty catalog and discovers new files without a registry edit', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'leitbild-scenario-discovery-'))
    try {
      expect(discoverScenarioDefinitions(directory)).toEqual([])
      const file = (id: string) => JSON.stringify(storedSceneOf({ ...builtinScenarioDefinitions[0]!, id }, worldForm))
      await writeFile(join(directory, 'z.scene.json'), file('last'))
      await writeFile(join(directory, 'a.scene.json'), file('first'))
      expect(discoverScenarioDefinitions(directory).map(entry => entry.id)).toEqual(['first', 'last'])
      await writeFile(join(directory, 'duplicate.scene.json'), file('first'))
      expect(() => discoverScenarioDefinitions(directory)).toThrow('duplicate bundled Scenario')
    } finally { await rm(directory, { recursive: true, force: true }) }
  })
})
