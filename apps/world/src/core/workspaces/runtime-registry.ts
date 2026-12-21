import { RESERVED_WORKSPACE, type WorkspaceId } from '@leitbild/contracts'
import type { GuidePromptEvidenceReader } from '../guides/prompt-evidence.ts'
import { createOperationScope, createStorageBudget } from '@leitbild/module-runtime'
import type { ProcedureSourceService } from '../../features/procedures/source.ts'
import type { PluginRuntimeAdapter, PluginWorkspaceCapability } from '../../simulation/protocol.ts'
import type { CompiledScene } from '../model/index.ts'
import type { SceneRuntimeResolver } from '../scenes/runtime-resolver.ts'
import { createSceneRegistry,type SceneRegistry } from '../scenes/registry.ts'
import { SESSIONS } from '../scenes/sessions.ts'
import type { StoredScene } from '../scenes/stored.ts'
import { createKeyedOperations } from '../storage/keyed-operations.ts'
import type { WorldModuleMarker,WorldModuleState } from './module-state.ts'

export interface WorldWorkspaceRuntime {
  readonly workspaceId: WorkspaceId
  readonly scenes: SceneRegistry
}

export interface WorldWorkspaceRuntimeRegistry {
  readonly list: () => Promise<ReadonlyArray<WorldModuleMarker>>
  readonly provision: (id: WorkspaceId) => Promise<{
    readonly runtime: WorldWorkspaceRuntime
    readonly created: boolean
  }>
  readonly getOrLoad: (id: WorkspaceId) => Promise<WorldWorkspaceRuntime>
  readonly withRuntime: <T>(id: WorkspaceId, work: (runtime: WorldWorkspaceRuntime) => Promise<T>) => Promise<T>
  readonly getLoaded: (id: WorkspaceId) => WorldWorkspaceRuntime | undefined
  readonly close: (id: WorkspaceId) => Promise<boolean>
  readonly remove: (id: WorkspaceId) => Promise<boolean>
  readonly shutdown: () => Promise<void>
}

export const createWorldWorkspaceRuntimeRegistry = (config: {
  readonly dataDir: string
  readonly moduleState: WorldModuleState
  readonly sceneRuntimeResolver: SceneRuntimeResolver
  /** The prepared scenes (src/scenes), as stored. */
  readonly preparedScenes: ReadonlyArray<StoredScene>
  readonly compileScene: (stored: StoredScene) => Promise<CompiledScene>
  readonly runtimeAdapters: ReadonlyArray<PluginRuntimeAdapter>
  readonly workspaceCapabilities?: ReadonlyArray<PluginWorkspaceCapability>
  readonly idleRuntimeCloseDelayMs?: number
  readonly procedureSourceService?: ProcedureSourceService
  readonly maxLoadedWorkspaces?: number
  readonly readGuidePromptEvidence?: GuidePromptEvidenceReader
}): WorldWorkspaceRuntimeRegistry => {
  const loaded = new Map<WorkspaceId, WorldWorkspaceRuntime>()
  const storageBudget = createStorageBudget({ root: config.dataDir })
  const operations = new Map<WorkspaceId, ReturnType<typeof createOperationScope>>()
  // Insertion order is last-use order. Only containers without work can be reclaimed.
  const maxLoadedWorkspaces = config.maxLoadedWorkspaces ?? 64
  if (!Number.isSafeInteger(maxLoadedWorkspaces) || maxLoadedWorkspaces < 1) throw new Error('maxLoadedWorkspaces must be a positive integer')
  const lifecycle = createKeyedOperations<WorkspaceId>()
  let shuttingDown = false
  const build = (workspaceId: WorkspaceId): WorldWorkspaceRuntime => ({
    workspaceId,
    scenes: createSceneRegistry({
      dataDir: config.dataDir,
      workspaceId,
      storageBudget,
      sceneRuntimeResolver: config.sceneRuntimeResolver,
      preparedScenes: config.preparedScenes,
      compileScene: config.compileScene,
      runtimeAdapters: config.runtimeAdapters,
      ...(config.readGuidePromptEvidence === undefined ? {} : { readGuidePromptEvidence: config.readGuidePromptEvidence }),
      ...(config.workspaceCapabilities === undefined ? {} : { workspaceCapabilities: config.workspaceCapabilities }),
      ...(config.idleRuntimeCloseDelayMs === undefined ? {} : { idleRuntimeCloseDelayMs: config.idleRuntimeCloseDelayMs }),
      ...(config.procedureSourceService === undefined ? {} : { procedureSourceService: config.procedureSourceService }),
      // The reserved Workspace holds every session, under its own policy.
      ...(workspaceId === RESERVED_WORKSPACE.id ? { sessions: SESSIONS } : {}),
    }),
  })

  const loadNow = async (id: WorkspaceId): Promise<WorldWorkspaceRuntime> => {
    if (shuttingDown) throw new Error('World runtime registry is shutting down')
    const current = loaded.get(id)
    if (current) { loaded.delete(id); loaded.set(id, current); return current }
    if (!await config.moduleState.get(id)) throw new Error(`World Module not provisioned: ${id}`)
    while (loaded.size >= maxLoadedWorkspaces) {
      const candidate = [...loaded].find(([key, runtime]) => operations.get(key)!.activeCount() === 0 && runtime.scenes.isIdle())
      if (!candidate) throw Object.assign(new Error(`World Workspace runtime capacity (${maxLoadedWorkspaces}) is occupied by active work`), { code: 'workspace_capacity_exceeded' })
      await lifecycle.run(candidate[0], async () => {
        const runtime = loaded.get(candidate[0])
        if (runtime && operations.get(candidate[0])!.activeCount() === 0 && runtime.scenes.isIdle()) await closeLoaded(candidate[0])
      })
    }
    const runtime = build(id)
    operations.set(id, createOperationScope(`World Workspace ${id}`))
    loaded.set(id, runtime)
    return runtime
  }
  const getOrLoad = (id: WorkspaceId): Promise<WorldWorkspaceRuntime> => lifecycle.run(id, () => loadNow(id))
  const withRuntime = async <T>(id: WorkspaceId, work: (runtime: WorldWorkspaceRuntime) => Promise<T>): Promise<T> => {
    const { runtime, release } = await lifecycle.run(id, async () => {
      const runtime = await loadNow(id)
      return { runtime, release: operations.get(id)!.acquire() }
    })
    try { return await work(runtime) } finally { release() }
  }

  const provision = async (id: WorkspaceId) => {
    const provisioned = await config.moduleState.provision(id)
    return {
      runtime: loaded.get(id) ?? await getOrLoad(id),
      created: provisioned.created,
    }
  }

  const closeLoaded = async (id: WorkspaceId): Promise<boolean> => {
    const runtime = loaded.get(id)
    if (!runtime) return false
    // Waits on this Workspace's scenes end at once, so draining its requests does
    // not sit out a 20 s wait; every other request finishes before the scenes close.
    runtime.scenes.beginClose()
    await operations.get(id)!.close()
    await runtime.scenes.shutdown()
    loaded.delete(id)
    operations.delete(id)
    return true
  }
  const close = (id: WorkspaceId): Promise<boolean> => lifecycle.run(id, () => closeLoaded(id))

  const remove = (id: WorkspaceId): Promise<boolean> => lifecycle.run(id, async () => {
    await closeLoaded(id)
    return await config.moduleState.remove(id)
  })

  return {
    list: () => config.moduleState.list(),
    provision,
    getOrLoad,
    withRuntime,
    getLoaded: id => loaded.get(id),
    close,
    remove,
    shutdown: async () => {
      shuttingDown = true
      await lifecycle.drain()
      const results = await Promise.allSettled([...loaded.keys()].map(close))
      const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'World Workspace shutdown failed')
    },
  }
}
