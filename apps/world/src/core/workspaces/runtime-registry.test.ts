import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { newWorkspaceId } from '@leitbild/contracts'
import { createWorldModuleState } from './module-state.ts'
import { worldWorkspacePaths } from './paths.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from './runtime-registry.ts'
import { createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from '../../../tests/helpers.ts'

const temporaryDirectories: string[] = []
const registries: WorldWorkspaceRuntimeRegistry[] = []

afterEach(async () => {
  for (const registry of registries.splice(0)) await registry.shutdown()
  await Promise.all(temporaryDirectories.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

const createRegistry = async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-workspace-runtime-'))
  temporaryDirectories.push(dataDir)
  const registry = createWorldWorkspaceRuntimeRegistry({
    dataDir,
    moduleState: createWorldModuleState({ dataDir }),
    sceneRuntimeResolver: createTestSceneRuntimeResolver(),
    ...testSceneAuthoring(),
    runtimeAdapters: createTestPluginRuntimeAdapters(),
  })
  registries.push(registry)
  return { dataDir, registry }
}

describe('World Workspace runtime registry', () => {
  test('accepts only a Host-provisioned id and deduplicates concurrent loads', async () => {
    const { registry } = await createRegistry()
    const workspaceId = newWorkspaceId()
    const provisioned = await registry.provision(workspaceId)
    const [first, second] = await Promise.all([registry.getOrLoad(workspaceId), registry.getOrLoad(workspaceId)])
    expect(first).toBe(provisioned.runtime)
    expect(second).toBe(first)
    expect(first.workspaceId).toBe(workspaceId)
    await expect(registry.getOrLoad(newWorkspaceId())).rejects.toThrow('World Module not provisioned')
  })

  test('isolates scene libraries and scenes by Workspace', async () => {
    const { registry } = await createRegistry()
    const first = (await registry.provision(newWorkspaceId())).runtime
    const second = (await registry.provision(newWorkspaceId())).runtime
    const firstScene = await first.scenes.create({ preparedId: 'test-response' })
    const secondScene = await second.scenes.create({ preparedId: 'test-response' })
    expect(firstScene.id).not.toBe(secondScene.id)
    expect(await first.scenes.listKnown()).toHaveLength(1)
    expect(await second.scenes.listKnown()).toHaveLength(1)
  })

  test('runs independent scenes and Workspaces in fast-forward concurrently', async () => {
    const { registry } = await createRegistry()
    const first = (await registry.provision(newWorkspaceId())).runtime
    const second = (await registry.provision(newWorkspaceId())).runtime
    const firstScene = await first.scenes.create({ preparedId: 'test-response' })
    const siblingScene = await first.scenes.create({ preparedId: 'test-response' })
    const secondScene = await second.scenes.create({ preparedId: 'test-response' })

    const [firstState, siblingState, secondState] = await Promise.all([
      first.scenes.setExecution(firstScene.id, { pace: 'maximum' }),
      first.scenes.setExecution(siblingScene.id, { pace: 'maximum' }),
      second.scenes.setExecution(secondScene.id, { pace: 'maximum' }),
    ])

    expect(firstState).toMatchObject({ playback: 'playing', pace: 'maximum' })
    expect(siblingState).toMatchObject({ playback: 'playing', pace: 'maximum' })
    expect(secondState).toMatchObject({ playback: 'playing', pace: 'maximum' })
    await Promise.all([
      first.scenes.setExecution(firstScene.id, { playback: 'paused' }),
      first.scenes.setExecution(siblingScene.id, { playback: 'paused' }),
      second.scenes.setExecution(secondScene.id, { playback: 'paused' }),
    ])
  })

  test('distinguishes unloading from destructive Module removal', async () => {
    const { dataDir, registry } = await createRegistry()
    const workspaceId = newWorkspaceId()
    const workspace = (await registry.provision(workspaceId)).runtime
    const scene = await workspace.scenes.create({ preparedId: 'test-response' })
    expect(await registry.close(workspaceId)).toBe(true)
    expect((await registry.getOrLoad(workspaceId)).scenes.listKnown()).resolves.toContainEqual(
      expect.objectContaining({ id: scene.id }),
    )

    expect(await registry.remove(workspaceId)).toBe(true)
    expect(registry.getOrLoad(workspaceId)).rejects.toThrow('World Module not provisioned')
    expect(Bun.file(join(worldWorkspacePaths(dataDir, workspaceId).scenes, scene.id, 'scene.json')).exists()).resolves.toBe(false)
  })
})
