import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import { createDeploymentRuntime } from '../../core/deployment-runtime.ts'
import { workspaceModulePaths } from '../../core/paths.ts'
import { loadWorkspaceModuleSnapshots } from '../../core/storage/module-snapshots.ts'
import { createAgentsModuleState } from '../../core/workspaces/module-state.ts'
import { createWorkspaceRuntimeRegistry } from '../../core/workspaces/runtime-registry.ts'
import { handleAPI } from '../http-routes.ts'
import { makeStubGateway, makeStubSetup, stubProviderConfig } from '../__fixtures__/stub-gateway.ts'

test('a posted message that could not be saved is refused, and the Workspace still saves', async () => {
  const home = await mkdtemp(join(tmpdir(), 'leitbild-posted-message-')), before = process.env.LEITBILD_HOME
  process.env.LEITBILD_HOME = home
  const moduleState = createAgentsModuleState()
  const registry = createWorkspaceRuntimeRegistry({ moduleState, deployment: createDeploymentRuntime({ providerConfig: stubProviderConfig, providerSetup: makeStubSetup(makeStubGateway()) }) })
  try {
    const id = newWorkspaceId()
    await moduleState.provision(id)
    const runtime = await registry.getOrLoad(id)
    const room = runtime.rooms.createRoom({ name: 'Talk', createdBy: 'test' })
    const post = async (change: Record<string, unknown>) => {
      const body = JSON.stringify({ target: { rooms: [room.profile.id] }, senderId: 'visitor', content: 'hello', ...change })
      const response = await handleAPI(new Request('http://local/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }), '/messages', runtime, id, {} as never, {} as never)
      return { status: response!.status, said: await response!.json() as { readonly error?: string } }
    }
    const refused: ReadonlyArray<readonly [string, Record<string, unknown>, RegExp]> = [
      ['an unknown type', { messageType: 'shout' }, /messageType/],
      ['a type that is not a string', { messageType: 7 }, /messageType/],
      ['a malformed attachment', { attachments: [{ kind: 'film' }] }, /attachments\[0\]/],
      ['attachments that are no list', { attachments: 'picture' }, /attachments/],
      ['a number as its text', { content: 5 }, /content/],
      ['a number as its sender', { senderId: 5 }, /senderId/],
      ['a number as its sender name', { senderName: 5 }, /senderName/],
      ['no target', { target: undefined }, /target/],
    ]
    for (const [what, change, says] of refused) {
      const answer = await post(change)
      expect([what, answer.status]).toEqual([what, 400])
      expect(answer.said.error).toMatch(says)
    }
    expect(room.getRecent(10)).toEqual([])

    expect((await post({ messageType: 'system', senderName: 'A visitor' })).status).toBe(201)
    await registry.autoSaverFor(id)!.flush()
    const saved = (await loadWorkspaceModuleSnapshots(workspaceModulePaths(id))).rooms!.rooms[0]!.messages
    expect(saved).toMatchObject([{ content: 'hello', type: 'system', senderId: 'visitor', senderName: 'A visitor' }])
  } finally {
    await registry.shutdown()
    if (before === undefined) delete process.env.LEITBILD_HOME
    else process.env.LEITBILD_HOME = before
    await rm(home, { recursive: true, force: true })
  }
}, 30_000)
