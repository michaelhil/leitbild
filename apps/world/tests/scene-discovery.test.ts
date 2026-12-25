import { describe,expect,test } from 'bun:test'
import { mkdtemp,rm,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sceneFileText } from '../src/core/scenes/form.ts'
import { worldPlugins } from '../src/app-assembly.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene,builtinScenes,discoverScenes } from '../src/scenes/definitions.ts'
import { sceneWith } from './fixtures/scene.ts'

describe('bundled scene discovery', () => {
  test('ships editable physical examples and one live Norway observation scene', async () => {
    expect(builtinScenes.map(scene => scene.arranged.id)).toEqual([
      'engineering-grid',
      'engineering-thermal',
      'fire-desk',
      'halden-border',
      'halden-cold-leg-recirculation',
      'halden-emergency',
      'halden-normal-operation',
      'halden-offsite-power-restoration',
      'halden-quarry',
      'horten-moss-ferry',
      'nordic-frequency-event',
      'nordland-corridor-security',
      'norway-situation-monitor',
      'nuclear-maintenance-planning',
      'ports-emergency',
      'supply-run',
      'two-trains-one-track',
    ])
    // A scene has no order of plugins: which it needs follows from its parts and rules.
    const needed = new Map(await Promise.all(builtinScenes.map(async scene => [scene.arranged.id, [...(await compileScene(scene, worldPlugins, { routing: createDirectRoutingAdapter() })).plugins].sort()] as const)))
    const plugins = (id: string) => needed.get(id)
    expect(plugins('halden-normal-operation')).toEqual(['electric-grid', 'physical-layout', 'process-plant', 'weather'])
    expect(plugins('halden-offsite-power-restoration')).toEqual(['electric-grid', 'physical-layout', 'process-plant'])
    for (const id of ['engineering-thermal', 'nuclear-maintenance-planning']) {
      expect(plugins(id)).toEqual(['process-plant'])
    }
    expect(plugins('engineering-grid')).toEqual(['electric-grid'])
    for (const id of ['nordic-frequency-event', 'nordland-corridor-security']) {
      expect(plugins(id)).toEqual(['electric-grid'])
    }
    for (const id of ['halden-border', 'supply-run']) {
      expect(plugins(id)).toEqual(['fieldwork'])
    }
    expect(plugins('halden-emergency')).toEqual(['fieldwork', 'traffic', 'weather'])
    expect(plugins('fire-desk')).toEqual(['fieldwork', 'fire'])
    expect(plugins('horten-moss-ferry')).toEqual(['maritime'])
    expect(plugins('ports-emergency')).toEqual(['fieldwork', 'fire', 'railway', 'traffic'])
    expect(plugins('norway-situation-monitor')).toEqual(['situation-monitor'])
  })
  test('accepts an empty catalog and discovers new files without a registry edit', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'leitbild-scene-discovery-'))
    try {
      expect(discoverScenes(directory)).toEqual([])
      const file = (id: string) => sceneFileText(sceneWith(builtinScene('engineering-grid'), { id }))
      await writeFile(join(directory, 'z.scene.json'), file('last'))
      await writeFile(join(directory, 'a.scene.json'), file('first'))
      expect(discoverScenes(directory).map(scene => scene.arranged.id)).toEqual(['first', 'last'])
      await writeFile(join(directory, 'duplicate.scene.json'), file('first'))
      expect(() => discoverScenes(directory)).toThrow('duplicate bundled scene')
    } finally { await rm(directory, { recursive: true, force: true }) }
  })
})
