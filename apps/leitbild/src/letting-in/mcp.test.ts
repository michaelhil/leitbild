// The door for an AI in a program of its own: the four messages as tools, in the newer and the older editions of MCP. Behind it stands a
// small stand-in for the server of the sessions, which writes down what came to it.
import { afterAll, beforeEach, expect, test } from 'bun:test'
import { MESSAGE_TOOLS, type Proven, makeProof, proofKeys, whoIs } from '@leitbild/scenario'
import { guide } from '@leitbild/scenario/guide'
import { makeKeys } from './make-keys.ts'
import { MCP, createMcp } from './mcp.ts'
import { MESSAGES, type OfSocket, createPassOn } from './pass-on.ts'
import { createWhoComes } from './visitor.ts'

const keys = await proofKeys((await makeKeys()).signing), who = createWhoComes({ checking: keys.checking }), came: { who: unknown; message: unknown }[] = []
const sessions = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: async request => {
  const message = await request.json() as { word?: string }
  came.push({ who: await whoIs(request, keys.checking, Date.now()), message })
  return Response.json(message.word === 'none' ? { done: false, why: 'No.', instead: 'Look.', because: 'name' } : { done: true, told: 'It is so.' })
} })
const host = (to: string) => {
  const passOn = createPassOn({ to, who, signing: keys.signing }), mcp = createMcp({ who: request => who.comes(request), sends: passOn.answers })
  return Bun.serve<OfSocket>({ hostname: '127.0.0.1', port: 0, websocket: passOn.websocket, fetch: (request, server) => mcp(request, server) })
}
const site = host(`http://127.0.0.1:${sessions.port}${MESSAGES}`), alone = host('http://127.0.0.1:1/messages')
afterAll(async () => { for (const server of [site, alone, sessions]) await server.stop(true) })
beforeEach(() => { came.length = 0 })

const ada: Proven = { name: 'ada for one', sort: 'ai', for: 'one' }, NEW = '2026-07-28', EDITION = 'io.modelcontextprotocol/protocolVersion'
const bearer = async (agent: Proven = ada, holds = 1_000_000) => ({ authorization: `Bearer ${await makeProof(agent, Date.now() + holds, keys.signing)}` })
const post = async (body: unknown, headers: Record<string, string> = {}, server = site): Promise<Response> =>
  fetch(new URL(MCP, server.url), { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...await bearer(), ...headers } })
type Back = { readonly id: unknown; readonly result?: { readonly [name: string]: any }; readonly error?: { readonly code: number; readonly data?: unknown } }
/** As a program of the older editions sends it, and as one of the newer edition does. */
const old = async (method: string, params: object = {}, server = site): Promise<[number, Back]> => { const back = await post({ jsonrpc: '2.0', id: 7, method, params }, { 'mcp-protocol-version': '2025-06-18' }, server); return [back.status, await back.json() as Back] }
const anew = async (method: string, params: { readonly name?: string } & object = {}, headers: Record<string, string> = {}): Promise<[number, Back]> => {
  const back = await post({ jsonrpc: '2.0', id: 'a', method, params: { ...params, _meta: { [EDITION]: NEW, 'io.modelcontextprotocol/clientCapabilities': {} } } },
    { 'mcp-protocol-version': NEW, 'mcp-method': method, ...(params.name === undefined ? {} : { 'mcp-name': params.name }), ...headers })
  return [back.status, await back.json() as Back]
}

test('a program of the older editions says "initialize", and is answered in the edition it asked for, or in the newest of them', async () => {
  for (const [asks, gets] of [['2025-06-18', '2025-06-18'], ['2025-03-26', '2025-03-26'], ['1999-01-01', '2025-11-25']]) {
    const back = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: asks, capabilities: {}, clientInfo: { name: 'a', version: '1' } } })
    expect(await back.json()).toMatchObject({ id: 1, result: { protocolVersion: gets, capabilities: { tools: {} }, serverInfo: { name: 'leitbild' } } })
  }
  const told = await post({ jsonrpc: '2.0', method: 'notifications/initialized' })
  expect([told.status, await told.text()]).toEqual([202, ''])
  expect((await old('ping'))[1]).toEqual({ jsonrpc: '2.0', id: 7, result: {} } as unknown as Back)
})

test('a program of the newer edition begins with nothing, and hears the edition and who answers with every answer', async () => {
  const [status, { result }] = await anew('server/discover')
  expect([status, result]).toMatchObject([200, { resultType: 'complete', supportedVersions: expect.arrayContaining([NEW, '2025-11-25']), capabilities: { tools: {} }, cacheScope: 'public', _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'leitbild' } } }])
  // Such programs cut what they are told first at about 2,000 signs.
  expect(result!.instructions.length).toBeLessThan(1_500)
  expect((await anew('ping'))[0]).toBe(404)
  expect((await anew('initialize'))[1].error?.code).toBe(-32601)
})

test('the tools are the four messages and the guide, the same in both editions, and only what reads is marked so', async () => {
  const [, { result: before }] = await old('tools/list'), [, { result: now }] = await anew('tools/list')
  expect(now!.tools).toEqual(before!.tools)
  expect(before!.tools.map((tool: { name: string }) => tool.name)).toEqual(['guide', ...MESSAGE_TOOLS.map(({ name }) => name)])
  expect(before!.tools.filter((tool: any) => tool.annotations.readOnlyHint).map((tool: any) => tool.name)).toEqual(['guide', 'look_at_definitions', 'look'])
  for (const tool of before!.tools) expect([tool.name, tool.inputSchema.type]).toEqual([tool.name, 'object'])
  expect([before!.ttlMs, typeof now!.ttlMs, now!.cacheScope]).toEqual([undefined, 'number', 'public'])
})

test('a tool that is called is the message it stands for, sent as the AI, and what comes back is the answer word for word', async () => {
  expect((await old('tools/call', { name: 'look', arguments: { session: 's', word: 'loader dig', do: 'start' } }))[1].result).toEqual({ content: [{ type: 'text', text: '{"done":true,"told":"It is so."}' }], isError: false })
  expect(came).toEqual([{ who: ada, message: { session: 's', word: 'loader dig', do: 'look' } }])
  expect((await anew('tools/call', { name: 'look_at_definitions', arguments: { word: 'none' } } as object))[1].result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('"instead":"Look."') }] })
  expect(came[1]!.message).toEqual({ word: 'none', do: 'look at definitions' })
  expect((await old('tools/call', { name: 'guide' }))[1].result!.content[0].text).toBe(guide)
  expect(came.length).toBe(2)
})

test('where no answer came it says what is not known now', async () => {
  const [, { result }] = await old('tools/call', { name: 'request', arguments: { action: 'dig' } }, alone)
  expect([result!.isError, result!.content[0].text]).toEqual([true, expect.stringContaining('Whether the request was carried out is not known')])
})

test('only an AI with a proof that holds comes in, and from no page of another site', async () => {
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' }, bare = (headers: Record<string, string>) => fetch(new URL(MCP, site.url), { method: 'POST', body: JSON.stringify(list), headers })
  const cookie = { cookie: `agent=${await makeProof(ada, Date.now() + 1000, keys.signing)}` }
  for (const headers of [{}, cookie, await bearer(ada, -1), { authorization: 'Bearer made.up' }]) {
    const back = await bare(headers as Record<string, string>)
    expect([back.status, back.headers.get('www-authenticate'), (await back.json() as { instead: string }).instead]).toEqual([401, 'Bearer', expect.stringContaining('/scenarios/?guide')])
  }
  expect((await bare(await bearer({ name: 'one', sort: 'person' }))).status).toBe(403)
  expect((await bare({ ...await bearer(), origin: 'https://a.test' })).status).toBe(403)
  expect((await bare({ ...await bearer(), origin: site.url.origin })).status).toBe(200)
  for (const method of ['GET', 'DELETE']) expect((await fetch(new URL(MCP, site.url), { method, headers: await bearer() })).status).toBe(405)
})

test('what is no request is refused, with the code of the protocol', async () => {
  const code = async (body: unknown, headers = {}): Promise<unknown[]> => { const back = await post(body, headers); return [back.status, (await back.json() as Back).error?.code] }
  expect(await code('{')).toEqual([400, -32700])
  for (const body of [[], [{ jsonrpc: '2.0', id: 1, method: 'ping' }], { id: 1, method: 'ping' }, { jsonrpc: '2.0', id: null, method: 'ping' }, 'null']) expect(await code(body)).toEqual([400, -32600])
  expect(await code({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'mcp-protocol-version': '1999-01-01' })).toEqual([400, -32022])
  expect(await old('resources/list')).toMatchObject([200, { error: { code: -32601 } }])
  expect(await anew('resources/list')).toMatchObject([404, { error: { code: -32601 } }])
  expect(await old('tools/call', { name: 'fly' })).toMatchObject([200, { error: { code: -32602 } }])
  expect(await old('tools/call', { name: 'look', arguments: [] })).toMatchObject([200, { error: { code: -32602 } }])
  // In the newer edition the headers say the same as the body.
  expect(await anew('tools/list', {}, { 'mcp-method': 'tools/call' })).toMatchObject([400, { error: { code: -32020 } }])
  expect(await anew('tools/call', { name: 'look' }, { 'mcp-name': 'request' })).toMatchObject([400, { error: { code: -32020 } }])
  expect(came).toEqual([])
})
