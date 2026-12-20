import { expect, test } from 'bun:test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { createDeploymentRuntime } from '../core/deployment-runtime.ts'
import { workspaceModulePaths } from '../core/paths.ts'
import { createAgentsModuleState } from '../core/workspaces/module-state.ts'
import { createWorkspaceRuntimeRegistry } from '../core/workspaces/runtime-registry.ts'
import { createServer } from './server.ts'
import { createWSManager } from './ws-handler.ts'
import { makeStubGateway, makeStubSetup, stubProviderConfig } from './__fixtures__/stub-gateway.ts'

/** A page's connection: how it ended if it did, and what the server has sent it. */
const openPage = (address: string) => {
  const socket = new WebSocket(address), said: { readonly type: string; readonly rooms?: ReadonlyArray<{ readonly name: string }> }[] = []
  let opened = false, wake = () => {}
  socket.onopen = () => { opened = true }
  socket.onmessage = event => { said.push(JSON.parse(event.data as string)); wake() }
  const closed = new Promise<{ readonly code: number; readonly opened: boolean }>(resolve => { socket.onclose = event => resolve({ code: event.code, opened }) })
  const next = async () => { while (said.length === 0) await new Promise<void>(resolve => { wake = resolve }); return said.shift()! }
  return { socket, closed, next }
}

test('a chat that cannot be loaded ends what asked for it, and nothing else', async () => {
  const home = await mkdtemp(join(tmpdir(), 'leitbild-unreadable-chat-')), before = process.env.LEITBILD_HOME
  process.env.LEITBILD_HOME = home
  const moduleState = createAgentsModuleState()
  const registry = createWorkspaceRuntimeRegistry({ moduleState, deployment: createDeploymentRuntime({ providerConfig: stubProviderConfig, providerSetup: makeStubSetup(makeStubGateway()) }) })
  const wsManager = createWSManager({ getRuntime: id => registry.tryGetLive(id) })
  const server = createServer({ registry, moduleState, wsManager, port: 0, bindHost: '127.0.0.1', uiPath: home, pluginManager: {} as never,
    diagnostics: { snapshot: () => ({ workspaces: [], wsSessions: 0 }) } as never })
  const address = `127.0.0.1:${server.port}`
  const page = (id: WorkspaceId) => openPage(`ws://${address}/api/workspaces/${id}/agents/ws?session=${crypto.randomUUID()}`)
  const healthy = async () => (await fetch(`http://${address}/health`)).status === 200
  const listed = async (id: WorkspaceId) => (await fetch(`http://${address}/internal/workspaces/${id}/resources`)).status
  /** A Workspace with one saved chat, put away. */
  const withChat = async (name: string) => {
    const id = newWorkspaceId()
    await moduleState.provision(id)
    const runtime = await registry.getOrLoad(id)
    runtime.rooms.createRoom({ name, createdBy: 'test' })
    await registry.autoSaverFor(id)!.flush()
    await registry.evictOne(id)
    const file = workspaceModulePaths(id).rooms.snapshot, good = await readFile(file, 'utf8')
    expect(good).toContain(name)
    return { id, spoil: () => writeFile(file, good.replace(/"name"/g, '"nobody-reads-this"')), putRight: () => writeFile(file, good) }
  }
  try {
    const other = await withChat('Other chat'), chat = await withChat('The chat')
    const beside = page(other.id)
    expect((await beside.next()).rooms).toMatchObject([{ name: 'Other chat' }])

    await chat.spoil()
    // Two pages at once share one load: both are refused before they open.
    expect(await Promise.all([page(chat.id).closed, page(chat.id).closed])).toMatchObject([{ opened: false }, { opened: false }])
    expect(await listed(chat.id)).toBeGreaterThanOrEqual(400)
    expect(await healthy()).toBe(true)
    beside.socket.send('{"type":"nobody knows this"}')
    expect(await beside.next()).toMatchObject({ type: 'error' })
    expect(await listed(other.id)).toBe(200)

    await chat.putRight()
    const again = page(chat.id)
    expect((await again.next()).rooms).toMatchObject([{ name: 'The chat' }])

    // Put away while the page is open, then unreadable when the page next says something.
    await registry.evictOne(chat.id)
    await chat.spoil()
    again.socket.send('{"type":"nobody knows this"}')
    expect(await again.closed).toEqual({ opened: true, code: 4001 })
    expect(await healthy()).toBe(true)
    await chat.putRight()
    expect((await page(chat.id).next()).rooms).toMatchObject([{ name: 'The chat' }])
  } finally {
    await server.stop(true)
    await registry.shutdown()
    if (before === undefined) delete process.env.LEITBILD_HOME
    else process.env.LEITBILD_HOME = before
    await rm(home, { recursive: true, force: true })
  }
}, 30_000)
