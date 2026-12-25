import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { createDeploymentRuntime } from '../core/deployment-runtime.ts'
import type { WSOutbound } from '../core/types/ws-protocol.ts'
import { createAgentsModuleState } from '../core/workspaces/module-state.ts'
import { createWorkspaceRuntimeRegistry } from '../core/workspaces/runtime-registry.ts'
import { handleUnscopedAPI } from './http-routes.ts'
import { wireWorkspaceRuntimeEvents } from './wire-workspace-runtime-events.ts'
import { createWSManager } from './ws-handler.ts'
import type { WSManager } from './ws-types.ts'
import { makeStubGateway, makeStubSetup, stubProviderConfig } from './__fixtures__/stub-gateway.ts'

test('a Workspace that cannot be saved shows in the health answer and on its pages, and no longer once it saves', async () => {
  const home = await mkdtemp(join(tmpdir(), 'leitbild-failed-save-')), before = process.env.LEITBILD_HOME
  process.env.LEITBILD_HOME = home
  const moduleState = createAgentsModuleState()
  const toPages: { readonly workspaceId: WorkspaceId; readonly msg: WSOutbound }[] = []
  let wsManager!: WSManager, tellPages!: () => void
  const registry = createWorkspaceRuntimeRegistry({
    moduleState, deployment: createDeploymentRuntime({ providerConfig: stubProviderConfig, providerSetup: makeStubSetup(makeStubGateway()) }),
    onWorkspaceRuntimeCreated: (system, workspaceId, saver) => {
      // The saver itself gives up only after four seconds of tries (module-autosaver.test.ts); here its word is taken directly.
      wireWorkspaceRuntimeEvents(system, wsManager, { ...saver, setOnSaveFailed: listener => { tellPages = listener } }, workspaceId)
    },
  })
  wsManager = { ...createWSManager({ getRuntime: workspaceId => registry.tryGetLive(workspaceId) }),
    broadcastToWorkspace: (workspaceId, msg) => { toPages.push({ workspaceId, msg }) } }
  // As bootstrap.ts builds it: the registry's own word on each loaded Workspace.
  const diagnostics = { snapshot: () => ({ workspaces: registry.list().map(meta => ({ id: meta.id, wired: true, agentCount: 0, generatingAgentCount: 0, lastBroadcastAt: null, saveFailed: meta.saveFailed })), wsSessions: 0 }) }
  const health = async () => (await handleUnscopedAPI(new Request('http://local/health'), '/health', { diagnostics }))!.json() as Promise<{ readonly status: string; readonly failedSaves: number }>
  const originalWrite = Bun.write, logged = console.error
  let broken = false, failed!: () => void
  const failureSeen = new Promise<void>(resolve => { failed = resolve })
  Bun.write = (async (...args: Parameters<typeof Bun.write>) => {
    if (broken && String(args[0]).startsWith(home)) { failed(); throw new Error('injected disk failure') }
    return originalWrite(...args)
  }) as typeof Bun.write
  try {
    const id = newWorkspaceId(), other = newWorkspaceId()
    await moduleState.provision(id)
    await moduleState.provision(other)
    await registry.getOrLoad(id)
    await registry.getOrLoad(other)
    expect(await health()).toMatchObject({ status: 'ok', failedSaves: 0 })
    expect(registry.list().map(meta => meta.saveFailed)).toEqual([false, false])

    broken = true
    console.error = () => {}
    const saving = registry.autoSaverFor(id)!.flush()
    await failureSeen
    // The saver marks the failure a moment after the write throws; every try fails until `broken` is lifted, so the mark stays.
    for (let i = 0; i < 300 && !registry.list().some(meta => meta.saveFailed); i++) await Bun.sleep(10)
    expect(await health()).toMatchObject({ status: 'degraded', failedSaves: 1 })
    expect(registry.list().filter(meta => meta.saveFailed).map(meta => meta.id)).toEqual([id])

    broken = false
    await saving // The next try, a quarter of a second later, writes.
    expect(await health()).toMatchObject({ status: 'ok', failedSaves: 0 })

    tellPages() // The saver of the Workspace loaded last.
    expect(toPages.filter(sent => sent.msg.type === 'save_failed')).toEqual([{ workspaceId: other, msg: { type: 'save_failed' } }])
  } finally {
    console.error = logged
    Bun.write = originalWrite
    await registry.shutdown()
    if (before === undefined) delete process.env.LEITBILD_HOME
    else process.env.LEITBILD_HOME = before
    await rm(home, { recursive: true, force: true })
  }
}, 30_000)
