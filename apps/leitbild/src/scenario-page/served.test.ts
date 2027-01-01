// What the Host serves of the scenarios: two folders and the guide, and nothing beside them.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { guide } from '@leitbild/scenario/guide'
import { createScenarioPage } from './served.ts'

const folder = await mkdtemp(join(tmpdir(), 'scenario-page-'))
afterAll(() => rm(folder, { recursive: true, force: true }))
await Promise.all(Object.entries({ 'page/index.html': 'the page', 'page/assets/a.js': 'code', 'views/map/index.html': 'the map', 'key.txt': 'not served', 'page-2/index.html': 'not served' }).map(([path, text]) => Bun.write(join(folder, path), text)))
const answers = createScenarioPage({ page: join(folder, 'page'), views: join(folder, 'views') })
const get = async (path: string, more: RequestInit = {}) => {
  const back = await answers(new Request(`http://127.0.0.1${path}`, more))
  return back === undefined ? undefined : { status: back.status, text: await back.text(), headers: back.headers }
}

test('the page and each view are served from their folders, the page anew each time and what it names for good', async () => {
  expect(await get('/scenarios/?session=one&role=/desk')).toMatchObject({ status: 200, text: 'the page' })
  expect(await get('/views/map/?session=one&role=/desk')).toMatchObject({ status: 200, text: 'the map' })
  expect((await get('/scenarios/'))!.headers.get('cache-control')).toBe('no-store')
  expect((await get('/scenarios/assets/a.js'))!.headers.get('cache-control')).toContain('immutable')
  const short = await get('/scenarios?scenario=try/room')
  expect([short!.status, short!.headers.get('location')]).toEqual([308, '/scenarios/?scenario=try/room'])
})

test('nothing outside the two folders is served, and no other address is answered', async () => {
  for (const path of ['/views/other/', '/scenarios/none.js', '/scenarios/..%2fkey.txt', '/scenarios/..%5ckey.txt', '/scenarios/%2e%2e%2fpage-2/']) expect((await get(path))!.status).toBe(404)
  for (const path of ['/', '/llms.txt', '/messages', '/letting-in', '/scenarios-other', '/scenarios/../key.txt', '/scenarios/%2e%2e/key.txt']) expect(await get(path)).toBeUndefined()
  expect((await get('/scenarios/', { method: 'POST' }))!.status).toBe(405)
})

test('the guide is the text of the model, after how this site is reached: by the address the reader used', async () => {
  const back = (await get('/scenarios/guide', { headers: { host: 'site.test', 'x-forwarded-proto': 'https' } }))!
  expect(back.headers.get('content-type')).toBe('text/plain; charset=utf-8')
  expect(back.text).toEndWith(guide)
  expect(back.text).toContain('curl -s https://site.test/messages -H "authorization: Bearer <your proof>"')
  expect(back.text).toContain('https://site.test/scenarios/?guide')
  // Of the tools it speaks only where they are.
  expect(back.text).not.toContain('/mcp')
  const withTools = createScenarioPage({ page: join(folder, 'page'), views: join(folder, 'views'), tools: true })
  expect(await (await withTools(new Request('http://127.0.0.1/scenarios/guide', { headers: { host: 'site.test' } })))!.text()).toContain('its tools at http://site.test/mcp, with the same proof')
  // An address alone lets nobody into a session that is not open: an AI is told so where it is told to give one.
  expect(back.text).toContain('this lets nobody in: tell the person you come for')
})
