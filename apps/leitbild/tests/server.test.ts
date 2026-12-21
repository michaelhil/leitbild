import { afterEach, describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  RESERVED_WORKSPACE,
  coreModuleIds,
  featuredDefinitionCatalogSchema,
  moduleDefinitionCollectionSchema,
  moduleActivitySchema,
  moduleFeaturedDefinitionCollectionSchema,
  moduleRegistrationSchema,
  workspaceActivityCatalogSchema,
} from '@leitbild/contracts'
import { createWorkspaceHost } from '../src/host.ts'
import type { ModuleGateway } from '../src/module-gateway.ts'
import { createWorkspaceHostServer } from '../src/server.ts'
import { createWorkspaceStore, type WorkspaceStore } from '../src/store.ts'

const servers: Array<ReturnType<typeof createWorkspaceHostServer>> = []
const stores: WorkspaceStore[] = []
afterEach(() => {
  for (const server of servers.splice(0)) server.stop(true)
  for (const store of stores.splice(0)) store.close()
})

const gateway = (): ModuleGateway => ({
  list: () => coreModuleIds.map(moduleId => moduleRegistrationSchema.parse({
    moduleId, internalBaseUrl: `http://${moduleId}.internal`, manifestPath: '/manifest',
  })),
  has: moduleId => coreModuleIds.includes(moduleId),
  provision: async () => ({ ok: true, value: undefined }),
  remove: async () => ({ ok: true, value: undefined }),
  definitions: async (moduleId, workspaceId) => ({ ok: true, value: moduleDefinitionCollectionSchema.parse({ definitions: [
    moduleId === 'world' ? {
      ref: { workspaceId, moduleId, type: 'world.prepared-scene', id: 'test-scene' },
      title: 'Test scene', currentRevisionId: 'revision-0123456789abcdef0123456789abcdef',
      capabilityIds: ['world.example.start'],
    } : {
      ref: { workspaceId, moduleId, type: 'agents.room-definition', id: 'halden-integrated-control-room' },
      title: 'Halden Integrated Control Room', currentRevisionId: 'revision-0123456789abcdef0123456789abcdef',
      capabilityIds: ['agents.room-definition.start'],
    },
  ] }) }),
  resources: async () => ({ ok: true, value: { resources: [] } }),
  capabilities: async () => ({ ok: true, value: { capabilities: [] } }),
  invoke: async () => ({ ok: true, value: { result: null } }),
  activity: async () => ({ ok: true, value: { workspaces: [] } }),
  featuredDefinitions: async moduleId => ({ ok: true, value: moduleFeaturedDefinitionCollectionSchema.parse({ definitions: moduleId === 'world' ? [{
    definition: { moduleId, type: 'world.prepared-scene', id: 'test-scene' },
    revisionId: 'revision-0123456789abcdef0123456789abcdef',
    title: 'Test scene',
    summary: 'A short test scene.',
    about: 'A short test scene that shows the featured catalogue.',
    tags: ['Test'],
    previews: [{ alt: 'Test map', width: 1600, height: 1000, sources: [{ path: '/assets/world/scene-previews/test.webp', width: 1600 }] }],
  }] : [], listed: moduleId === 'world' ? [{
    definition: { moduleId, type: 'world.prepared-scene', id: 'quiet-scene' },
    revisionId: 'revision-fedcba9876543210fedcba9876543210',
    title: 'Quiet scene',
    summary: 'A test scene where nothing is scripted.',
    tags: ['Test'],
  }] : [] }) }),
})

const startHost = (uiDistPath?: string, modules: ModuleGateway = gateway(), manualPath = '/nonexistent/llms.txt') => {
  const store = createWorkspaceStore(':memory:')
  stores.push(store)
  const host = createWorkspaceHost({ store, modules })
  const server = createWorkspaceHostServer({ host, port: 0, bindHost: '127.0.0.1', manualPath, ...(uiDistPath === undefined ? {} : { uiDistPath }) })
  servers.push(server)
  return { host, baseUrl: `http://127.0.0.1:${server.port}` }
}

describe('Leitbild server', () => {
  test('retired private setup and internal invocation routes never reach Modules', async () => {
    let calls = 0
    const { host, baseUrl } = startHost(undefined, { ...gateway(), invoke: async () => { calls++; return { ok: true, value: { result: null } } } })
    const workspace = await host.ensureReserved()
    for (const path of [
      '/internal',
      `/internal/workspaces/${workspace.id}/capabilities/world.context.read/invoke`,
      `/api/workspaces/${workspace.id}/perspective-assistant`,
      `/api/workspaces/${workspace.id}/perspective-view`,
    ]) {
      for (const method of ['GET', 'POST']) {
        const response = await fetch(`${baseUrl}${path}`, { method, ...(method === 'POST' ? { body: '{}' } : {}) })
        expect(response.status).toBe(404)
      }
    }
    const forged = { input: {}, actor: { kind: 'system', id: 'world' }, perspectiveOrigin: { kind: 'owner', moduleId: 'world' } }
    expect((await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.context.read/invoke`, {
      method: 'POST', body: JSON.stringify(forged),
    })).status).toBe(400)
    expect(calls).toBe(0)
  })

  test('revalidates capability catalogs with an exact content ETag', async () => {
    const {host,baseUrl}=startHost()
    const workspace=await host.ensureReserved()
    const url=`${baseUrl}/api/workspaces/${workspace.id}/capabilities`
    const first=await fetch(url)
    const etag=first.headers.get('etag')
    expect(first.status).toBe(200)
    expect(etag).toBeTruthy()
    const repeated=await fetch(url,{headers:{'If-None-Match':etag!}})
    expect(repeated.status).toBe(304)
    expect(await repeated.text()).toBe('')
    const stale=await fetch(url,{headers:{'If-None-Match':'"old-catalog"'}})
    expect(stale.status).toBe(200)
  })
  test('serves the featured and listed catalogue in one response without a Workspace and revalidates it by ETag', async () => {
    const { host, baseUrl } = startHost()
    const first = await fetch(`${baseUrl}/api/featured-definitions`)
    expect(first.status).toBe(200)
    const catalog = featuredDefinitionCatalogSchema.parse(await first.json())
    expect(catalog.modules.map(item => [String(item.moduleId), item.status])).toEqual([['world', 'ready'], ['agents', 'ready']])
    expect(catalog.definitions.map(item => String(item.definition.id))).toEqual(['test-scene'])
    expect(catalog.listed.map(item => String(item.definition.id))).toEqual(['quiet-scene'])
    expect(host.list()).toHaveLength(0)
    const etag = first.headers.get('etag')
    expect(etag).toBeTruthy()
    const repeated = await fetch(`${baseUrl}/api/featured-definitions`, { headers: { 'If-None-Match': etag! } })
    expect(repeated.status).toBe(304)
    expect(await repeated.text()).toBe('')
  })

  test('serves every Module\'s activity per Workspace, never from a cache', async () => {
    const modules = gateway()
    const { host, baseUrl } = startHost(undefined, {
      ...modules,
      activity: async moduleId => moduleId === 'world'
        ? { ok: true, value: moduleActivitySchema.parse({ workspaces: host.list().map(workspace => ({ workspaceId: workspace.id, items: [
          { key: 'simulations-running', label: '1 simulation running', count: 1, active: true },
        ] })) }) }
        : { ok: false, failure: { code: 'module_unavailable', message: 'Lost the connection to the AI agents. Reload to reconnect.', retryable: true } },
    })
    const workspace = await host.ensureReserved()
    const response = await fetch(`${baseUrl}/api/workspace-activity`)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(workspaceActivityCatalogSchema.parse(await response.json())).toEqual({
      modules: [
        { moduleId: 'world', status: 'ready' },
        { moduleId: 'agents', status: 'failed', failure: { code: 'module_unavailable', message: 'Lost the connection to the AI agents. Reload to reconnect.', retryable: true } },
      ],
      workspaces: [{ workspaceId: workspace.id, items: [{ moduleId: 'world', key: 'simulations-running', label: '1 simulation running', count: 1, active: true }] }],
    } as never)
    expect((await fetch(`${baseUrl}/api/workspace-activity`, { method: 'POST' })).status).toBe(404)
  })

  const builtUi = async (): Promise<string> => {
    const uiDistPath = await mkdtemp(join(tmpdir(), 'leitbild-host-ui-'))
    await writeFile(join(uiDistPath, 'index.html'), '<!doctype html><title>Leitbild</title>')
    return uiDistPath
  }

  test('the root serves the page, on leitbild.ai too: the Landing page, or the scene page when the address has a scene', async () => {
    const uiDistPath = await builtUi()
    try {
      const { host, baseUrl } = startHost(uiDistPath)
      for (const [path, headers] of [['/', {}], ['/?guide=start', { Host: 'leitbild.ai' }], ['/?scene=supply-run', {}], ['/?scene=supply-run&session=scene-1', { Host: 'leitbild.ai' }]] as const) {
        const response = await fetch(`${baseUrl}${path}`, { redirect: 'manual', headers })
        expect([path, response.status, response.headers.get('content-type'), response.headers.get('cache-control')]).toEqual([path, 200, 'text/html; charset=utf-8', 'no-store'])
        expect(await response.text()).toContain('<title>Leitbild</title>')
        expect(response.headers.get('set-cookie')).toBeNull()
      }
      expect(host.list()).toHaveLength(0)
    } finally { await rm(uiDistPath, { recursive: true, force: true }) }
  })

  test('a GET of a scene link creates no session: no Module is asked anything, and the reserved Workspace lists what it listed', async () => {
    const uiDistPath = await builtUi()
    try {
      const calls: string[] = []
      const modules = gateway()
      const counted: ModuleGateway = {
        ...modules,
        invoke: async (moduleId, invocation) => { calls.push(`invoke ${moduleId}`); return modules.invoke(moduleId, invocation) },
        resources: async (moduleId, workspaceId) => { calls.push(`resources ${moduleId}`); return modules.resources(moduleId, workspaceId) },
      }
      const { host, baseUrl } = startHost(uiDistPath, counted)
      const reserved = await host.ensureReserved()
      const before = await (await fetch(`${baseUrl}/api/workspaces/${reserved.id}/resources`)).json()
      calls.length = 0
      for (const path of ['/?scene=supply-run', '/?scene=supply-run&session=scene-1', '/?scene=supply-run']) {
        expect((await fetch(`${baseUrl}${path}`)).status).toBe(200)
      }
      expect(calls).toEqual([])
      expect(await (await fetch(`${baseUrl}/api/workspaces/${reserved.id}/resources`)).json()).toEqual(before)
    } finally { await rm(uiDistPath, { recursive: true, force: true }) }
  })

  test('serves the manual at /llms.txt as plain text, read again on every request', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'leitbild-manual-'))
    try {
      const manualPath = join(folder, 'llms.txt')
      await writeFile(manualPath, 'Leitbild manual, first words\n')
      const { baseUrl } = startHost(undefined, gateway(), manualPath)
      const response = await fetch(`${baseUrl}/llms.txt`)
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8')
      expect(response.headers.get('cache-control')).toBe('no-cache')
      expect(await response.text()).toBe('Leitbild manual, first words\n')
      await writeFile(manualPath, 'Leitbild manual, changed\n')
      expect(await (await fetch(`${baseUrl}/llms.txt`)).text()).toBe('Leitbild manual, changed\n')
      expect((await fetch(`${baseUrl}/llms.txt`, { method: 'POST' })).status).toBe(404)
    } finally { await rm(folder, { recursive: true, force: true }) }
  })

  test('serves built images and fonts with their own content types', async () => {
    const uiDistPath = await mkdtemp(join(tmpdir(), 'leitbild-host-ui-'))
    try {
      await mkdir(join(uiDistPath, 'assets/host'), { recursive: true })
      const types = {
        'hero.webp': 'image/webp', 'hero.avif': 'image/avif', 'hero.jpg': 'image/jpeg', 'hero.jpeg': 'image/jpeg',
        'mark.svg': 'image/svg+xml', 'mark.png': 'image/png', 'text.woff2': 'font/woff2',
      }
      for (const file of Object.keys(types)) await writeFile(join(uiDistPath, 'assets/host', file), 'x')
      const { baseUrl } = startHost(uiDistPath)
      for (const [file, type] of Object.entries(types)) {
        const response = await fetch(`${baseUrl}/assets/host/${file}`)
        expect([file, response.headers.get('content-type')]).toEqual([file, type])
        expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
      }
    } finally { await rm(uiDistPath, { recursive: true, force: true }) }
  })

  test('the reserved Workspace is the only one: it is read, and no Workspace is made, renamed or deleted, and no Workspace page is served', async () => {
    const uiDistPath = await builtUi()
    try {
      const { host, baseUrl } = startHost(uiDistPath)
      const reserved = await host.ensureReserved()
      expect(reserved).toMatchObject({ id: RESERVED_WORKSPACE.id, name: RESERVED_WORKSPACE.name })
      expect((await fetch(`${baseUrl}/api/workspaces/${reserved.id}`)).status).toBe(200)
      const json = { headers: { 'Content-Type': 'application/json' } }
      for (const [method, path, body] of [
        ['POST', '/api/workspaces', '{}'], ['POST', '/api/workspaces', '{"name":"Exercise Alpha"}'],
        ['PATCH', `/api/workspaces/${reserved.id}`, '{"name":"Mine now"}'], ['DELETE', `/api/workspaces/${reserved.id}`, undefined],
      ] as const) {
        const response = await fetch(`${baseUrl}${path}`, { method, ...json, ...(body === undefined ? {} : { body }) })
        expect([method, path, response.status]).toEqual([method, path, 404])
        expect(await response.json()).toMatchObject({ error: { code: 'route_not_found' } })
      }
      for (const path of ['/workspaces', `/workspaces/${reserved.id}`]) expect([path, (await fetch(`${baseUrl}${path}`)).status]).toEqual([path, 404])
      expect(host.list().map(workspace => workspace.id)).toEqual([RESERVED_WORKSPACE.id])
      expect(host.get(reserved.id)?.name).toBe(RESERVED_WORKSPACE.name)
    } finally { await rm(uiDistPath, { recursive: true, force: true }) }
  })

  test('does not expose user-controlled Module provisioning routes', async () => {
    const { host, baseUrl } = startHost()
    const workspace = await host.ensureReserved()
    expect((await fetch(`${baseUrl}/api/workspaces/${workspace.id}/modules/world`, { method: 'DELETE' })).status).toBe(404)
  })

  test('does not expose a retired Combined launcher', async () => {
    const { baseUrl } = startHost()
    expect((await fetch(`${baseUrl}/api/compositions`)).status).toBe(404)
  })

  test('answers a capability invocation that takes longer than Bun\'s 10 s idle limit', async () => {
    // Test-only gateway: a Module that answers after 12 s, as a run wait may.
    const { host, baseUrl } = startHost(undefined, { ...gateway(), invoke: async () => {
      await Bun.sleep(12_000)
      return { ok: true, value: { result: { reason: 'timeout' } } }
    } })
    const workspace = await host.ensureReserved()
    const response = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.scene.wait/invoke`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: {}, actor: { kind: 'ai', id: 'waiter' } }),
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ result: { reason: 'timeout' } })
  }, 120_000)
})
