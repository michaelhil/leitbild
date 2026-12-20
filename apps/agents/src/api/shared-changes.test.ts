import { afterEach, expect, test } from 'bun:test'
import { allRoutes, handleAPI } from './http-routes.ts'

const before = process.env.LEITBILD_SHARED_CHANGES
afterEach(() => { if (before === undefined) delete process.env.LEITBILD_SHARED_CHANGES; else process.env.LEITBILD_SHARED_CHANGES = before })

// Every route that changes something and is open to whoever opens the site.
// A new route fails here until somebody has decided: does it change only the
// Workspace in the URL? Then add it. Is it one for everybody? Then give it
// changesForEverybody.
const ONLY_THIS_WORKSPACE = [
  'POST /rooms/*/engineering', 'PUT /settings', 'POST /providers/*/refresh-models',
  'POST /agents/*/triggers', 'PUT /agents/*/triggers/*', 'DELETE /agents/*/triggers/*',
  'POST /auth', 'POST /bugs', 'POST /bookmarks', 'PUT /bookmarks/*', 'DELETE /bookmarks/*',
  'POST /rooms/*/script/start', 'POST /rooms/*/script/stop', 'POST /rooms/*/script/advance', 'POST /rooms/*/prompt-deck/*/run',
  'POST /documents', 'DELETE /documents/*', 'DELETE /rooms/*/messages/*', 'DELETE /rooms/*/messages', 'DELETE /rooms/*',
  'PUT /rooms/*/prompt', 'PUT /rooms/*/plugins', 'POST /rooms/*/members', 'DELETE /rooms/*/members/*', 'PUT /rooms/*/delivery-mode',
  'PUT /rooms/*/pause', 'PUT /rooms/*/mute', 'POST /rooms/*/agents/*/activate', 'PUT /rooms/*/summary-config', 'POST /rooms/*/summary/regenerate',
  'POST /rooms/*/messages/*/comparisons', 'DELETE /rooms/*/messages/*/comparisons/*', 'POST /rooms/*/messages/*/comparisons/*/cancel',
  'POST /rooms/*/messages/*/display-request', 'POST /rooms/*/messages/*/diagram-request',
  'DELETE /agents/*/memory/*/*', 'DELETE /agents/*/memory/*', 'DELETE /agents/*/memory',
  'POST /agents', 'POST /agents/human', 'PATCH /agents/*', 'POST /agents/*/cancel', 'POST /agents/*/continue-tools', 'DELETE /agents/*', 'POST /messages',
]
const plain = (pattern: RegExp): string => pattern.source.replace(/^\^|\$$/g, '').replace(/\\\//g, '/').replace(/\((?!\?)(?:\[[^\]]*\]|[^()])*\)/g, '*')
const changing = allRoutes.filter(route => route.method !== 'GET')

test('every route that changes something is decided: this Workspace, or everybody', () => {
  expect(changing.filter(route => !route.changesForEverybody).map(route => `${route.method} ${plain(route.pattern)}`).sort()).toEqual([...ONLY_THIS_WORKSPACE].sort())
})

const attempts: Array<[string, string]> = [
  ['PUT', '/providers/order'], ['PUT', '/providers/anthropic'], ['PUT', '/providers/fallback'], ['POST', '/providers/anthropic/test'], ['POST', '/providers/anthropic/test-model'],
  ['PUT', '/ollama/urls'], ['DELETE', '/ollama/urls'], ['PUT', '/ollama/config'], ['POST', '/ollama/reset-circuit'], ['POST', '/ollama/models/x/load'], ['POST', '/ollama/models/x/unload'],
  ['POST', '/skills'], ['PUT', '/skills/x'], ['DELETE', '/skills/x'], ['POST', '/scripts'], ['POST', '/scripts/reload'], ['DELETE', '/scripts/x'],
  ['POST', '/geodata/import'], ['DELETE', '/geodata/categories/x'], ['DELETE', '/geodata/x/local/y'],
  ['POST', '/plugins/install'], ['POST', '/plugins/update/x'], ['DELETE', '/plugins/x'], ['PUT', '/logging'], ['POST', '/tools/rescan'],
]
// A runtime that fails on any touch: a refusal must come before the handler.
const untouchable = new Proxy({}, { get: (_target, key) => { throw new Error(`touched ${String(key)}`) } }) as never
const ask = (method: string, path: string) => handleAPI(new Request(`http://local${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: '{}' }), path, untouchable, 'w' as never, {} as never, {} as never)

test('a visitor can change nothing that is one for everybody', async () => {
  expect(attempts.length).toBe(changing.filter(route => route.changesForEverybody).length)
  for (const value of [undefined, '', '0', 'true']) {
    if (value === undefined) delete process.env.LEITBILD_SHARED_CHANGES; else process.env.LEITBILD_SHARED_CHANGES = value
    for (const [method, path] of attempts) {
      const response = await ask(method, path)
      expect([method, path, response?.status, (await response!.json() as { code?: string }).code]).toEqual([method, path, 403, 'shared_changes_closed'])
    }
  }
})

test('the operator can open it', async () => {
  process.env.LEITBILD_SHARED_CHANGES = '1'
  expect(ask('PUT', '/providers/order')).resolves.toMatchObject({ status: 400 })
})
