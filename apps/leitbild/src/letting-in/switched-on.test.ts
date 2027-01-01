// The Host with the new way in beside the old: with no key it is what it was, and with it both answer, each at its own addresses.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { coreModuleIds, moduleRegistrationSchema } from '@leitbild/contracts'
import { proofKeys, whoIs } from '@leitbild/scenario'
import { createWorkspaceHost } from '../host.ts'
import { createModuleGateway } from '../module-gateway.ts'
import { createWorkspaceHostServer } from '../server.ts'
import { createWorkspaceStore } from '../store.ts'
import { makeKeys } from './make-keys.ts'
import { type SwitchedOn, switchOn, switchedOnBy } from './switched-on.ts'

const { signing } = await makeKeys(), keys = await proofKeys(signing), folder = await mkdtemp(join(tmpdir(), 'switched-on-'))
await Promise.all(Object.entries({ 'llms.txt': 'the manual', 'ui/index.html': 'the old page', 'page/index.html': 'the new page', 'views/scenario/index.html': 'a view', 'views/map/index.html': 'the map alone' }).map(([path, text]) => Bun.write(join(folder, path), text)))
const packed = Bun.gzipSync('a tile'), came: { at: string; cookie: string | null; who?: unknown; body?: string }[] = []
/** It stands in for both: the server of the sessions with its map, and the program that runs the AIs. */
const behind = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: async request => {
  const { pathname, search } = new URL(request.url), cookie = request.headers.get('cookie')
  if (pathname.startsWith('/views/map/')) {
    came.push({ at: pathname + search, cookie })
    return request.headers.get('accept-encoding')?.includes('gzip') ? new Response(packed, { headers: { 'content-encoding': 'gzip', etag: '"one"' } }) : new Response('a tile')
  }
  came.push({ at: `${request.method} ${pathname}${search}`, cookie, who: await whoIs(request, keys.checking, Date.now()), body: await request.text() })
  return Response.json({ done: true }, { status: pathname === '/ais' && request.method === 'DELETE' ? 409 : 200 })
} })
/** The Modules the Host needs to start; none of them runs, and nothing here asks for one. */
const registrations = coreModuleIds.map(moduleId => moduleRegistrationSchema.parse({ moduleId, internalBaseUrl: 'http://127.0.0.1:1', manifestPath: '/manifest' }))
const at = behind.url.origin, store = createWorkspaceStore(':memory:'), hosts: { stop(all: boolean): unknown }[] = []
const host = (lettingIn: SwitchedOn | undefined): string => {
  const server = createWorkspaceHostServer({
    host: createWorkspaceHost({ store, modules: createModuleGateway({ registrations }) }), port: 0, uiDistPath: join(folder, 'ui'), manualPath: join(folder, 'llms.txt'), ...(lettingIn === undefined ? {} : { lettingIn }),
  })
  hosts.push(server)
  return `http://127.0.0.1:${server.port}`
}
afterAll(async () => { for (const server of [...hosts, behind]) await server.stop(true); store.close(); await rm(folder, { recursive: true, force: true }) })
const asked = async (url: string, more: RequestInit = {}): Promise<[number, string]> => { const back = await fetch(url, more); return [back.status, await back.text()] }
const NEW = ['/letting-in', '/letting-in/ai', '/letting-in/limits', '/messages', '/mcp', '/ais', '/conversations', '/scenarios', '/scenarios/', '/scenarios/guide', '/views/scenario/', '/views/map/style.json'], OLD = ['/', '/llms.txt', '/health', '/api/workspaces', '/api/modules', '/map/style.json', '/assets/none.js']

test('without its key or the server of the sessions nothing is switched on, and a key that is none is an error', async () => {
  for (const env of [{}, { LETTING_IN_SIGNING_KEY: signing }, { SESSION_SERVER: at, AIS_SERVER: at }]) expect(await switchedOnBy(env)).toBeUndefined()
  expect(await switchedOnBy({ LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: at })).toBeDefined()
  expect(switchedOnBy({ LETTING_IN_SIGNING_KEY: 'no key', SESSION_SERVER: at })).rejects.toThrow()
})

test('switched off, the Host finds none of the new addresses; switched on, it answers the old ones as before', async () => {
  const off = host(await switchedOnBy({})), on = host(await switchOn({ signing, sessions: at, app: { to: at, at: ['/ais', '/conversations'] }, tools: true, page: join(folder, 'page'), views: join(folder, 'views') }))
  for (const path of NEW) for (const method of ['GET', 'POST']) {
    const back = await fetch(off + path, { method })
    expect([path, back.status, (await back.json() as { error: { code: string } }).error.code]).toEqual([path, 404, 'route_not_found'])
  }
  for (const path of OLD) expect([path, ...await asked(on + path)]).toEqual([path, ...await asked(off + path)])
  expect(await asked(`${on}/llms.txt`)).toEqual([200, 'the manual'])
  expect(await asked(`${on}/scenarios/`)).toEqual([200, 'the new page'])
  expect(await asked(`${on}/views/scenario/?session=one`)).toEqual([200, 'a view'])
  expect((await asked(`${on}/scenarios/guide`))[1]).toContain(`${on}/messages`)
})

test('with the keys alone nobody asks an AI in: /ais is an address that does not exist, and it is there once that is said', async () => {
  const env = { LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: at, AIS_SERVER: at }
  for (const more of [{}, { ASK_AIS_IN: '' }, { ASK_AIS_IN: 'no' }]) {
    const site = host(await switchedOnBy({ ...env, ...more }))
    expect((await fetch(`${site}/letting-in`, { method: 'POST' })).status).toBe(200)
    for (const method of ['GET', 'POST', 'DELETE']) expect(await asked(`${site}/ais`, { method })).toEqual(await asked(`${site}/no-such-address`, { method }))
  }
  // The assistant outside a session has a switch of its own: neither brings the other.
  for (const [more, there, away] of [[{ ASK_AIS_IN: 'yes' }, '/ais', '/conversations'], [{ ASK_THE_ASSISTANT: 'yes' }, '/conversations', '/ais']] as const) {
    const site = host(await switchedOnBy({ ...env, ...more }))
    came.length = 0
    expect([(await asked(site + there))[0], await asked(`${site}${away}?name=one`)]).toEqual([401, await asked(`${site}/no-such-address`)])
    expect(came).toEqual([])
  }
  // Asked by nobody who was let in, it says so.
  expect((await asked(`${host(await switchedOnBy({ ...env, ASK_AIS_IN: 'yes' }))}/ais`))[0]).toBe(401)
})

test('an AI finds the tools only where that is said by name: else /mcp is an address that does not exist, and nobody is told of it', async () => {
  const env = { LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: at, AIS_SERVER: at, ASK_AIS_IN: 'yes' }
  for (const more of [{}, { AIS_COME_WITH_TOOLS: '' }, { AIS_COME_WITH_TOOLS: 'no' }]) {
    const site = host(await switchedOnBy({ ...env, ...more }))
    for (const method of ['GET', 'POST']) expect(await asked(`${site}/mcp`, { method })).toEqual(await asked(`${site}/no-such-address`, { method }))
    expect((await asked(`${site}/scenarios/guide`))[1]).not.toContain('/mcp')
  }
  const site = host(await switchedOnBy({ ...env, AIS_COME_WITH_TOOLS: 'yes' }))
  expect((await asked(`${site}/mcp`, { method: 'POST' }))[0]).toBe(401)
  expect((await asked(`${site}/scenarios/guide`))[1]).toContain(`${site}/mcp`)
})

test('let in, a visitor asks for messages and for AIs with a proof in place of the cookie, and for the map with neither', async () => {
  const on = host(await switchOn({ signing, sessions: at, app: { to: at, at: ['/ais', '/conversations'] }, page: join(folder, 'page'), views: join(folder, 'views') })), back = await fetch(`${on}/letting-in`, { method: 'POST' }), { name } = await back.json() as { name: string }
  const cookie = back.headers.get('set-cookie')!.split(';')[0]!, who = { name, sort: 'person' }, body = '{"session":"one","name":"ada"}'
  came.length = 0
  expect(await asked(`${on}/messages`, { method: 'POST', body: '{"do":"look"}', headers: { cookie, 'content-type': 'application/json' } })).toEqual([200, '{"done":true}'])
  expect((await asked(`${on}/ais`, { headers: { cookie } }))[0]).toBe(200)
  expect((await asked(`${on}/ais`, { method: 'DELETE', body, headers: { cookie } }))[0]).toBe(409)
  expect((await asked(`${on}/conversations?name=talk%20one&since=2`, { headers: { cookie } }))[0]).toBe(200)
  expect((await asked(`${on}/ais`))[0]).toBe(401)
  expect((await asked(`${on}/ais`, { headers: { cookie, origin: 'http://other.test' } }))[0]).toBe(401)
  expect((await asked(`${on}/ais`, { method: 'PUT', body, headers: { cookie } }))[0]).toBe(405)
  // The view named map is a page like the others; only the files under its address are the map's.
  expect(await asked(`${on}/views/map/?session=one&role=/desk`)).toEqual([200, 'the map alone'])
  // The page unpacks the tile itself: it is not unpacked on its way, nor said to be packed when it is not.
  const tile = await fetch(`${on}/views/map/tiles/current/1/1/1.mvt?build=2`, { headers: { cookie } }), plain = await fetch(`${on}/views/map/style.json`, { headers: { 'accept-encoding': 'identity' } })
  expect([await tile.text(), tile.headers.get('etag'), await plain.text(), plain.headers.get('content-encoding')]).toEqual(['a tile', '"one"', 'a tile', null])
  expect(came).toEqual([
    { at: 'POST /messages', cookie: null, who, body: '{"do":"look"}' }, { at: 'GET /ais', cookie: null, who, body: '' }, { at: 'DELETE /ais', cookie: null, who, body },
    { at: 'GET /conversations?name=talk%20one&since=2', cookie: null, who, body: '' },
    { at: '/views/map/tiles/current/1/1/1.mvt?build=2', cookie: null }, { at: '/views/map/style.json', cookie: null },
  ])
  expect((await asked(`${host(await switchOn({ signing, sessions: 'http://127.0.0.1:1' }))}/views/map/style.json`))[0]).toBe(502)
})
