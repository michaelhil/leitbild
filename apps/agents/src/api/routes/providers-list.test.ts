import { afterEach, expect, test } from 'bun:test'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handleAPI } from '../http-routes.ts'

const before = { open: process.env.LEITBILD_SHARED_CHANGES, groq: process.env.GROQ_API_KEY }
afterEach(() => {
  if (before.open === undefined) delete process.env.LEITBILD_SHARED_CHANGES; else process.env.LEITBILD_SHARED_CHANGES = before.open
  if (before.groq === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = before.groq
})

const KEY = 'gsk_Q7zJ9vX2kP4mW8rT'

const list = async () => {
  delete process.env.GROQ_API_KEY
  const providersStorePath = join(await mkdtemp(join(tmpdir(), 'providers-list-')), 'providers.json')
  await writeFile(providersStorePath, JSON.stringify({ version: 1, providers: { groq: { apiKey: KEY } }, defaults: { modelFallback: [] } }))
  const system = {
    providersStorePath,
    llm: { getMonitorSnapshot: () => ({}), getOrder: () => ['groq', 'ollama'] },
    monitors: {},
    providerKeys: { get: (name: string) => name === 'groq' ? KEY : '', isUserEnabled: () => true },
    providerConfig: { droppedFromOrder: [], forceFailProvider: null },
  }
  const response = await handleAPI(new Request('http://local/providers'), '/providers', system as never, 'w' as never, {} as never, {} as never)
  return await response!.text()
}

test('the providers list says a key is set and sends no part of it', async () => {
  const body = await list()
  expect(JSON.parse(body).providers[0]).toMatchObject({ name: 'groq', hasKey: true })
  for (let i = 0; i + 4 <= KEY.length; i++) expect(body).not.toContain(KEY.slice(i, i + 4))
})

test('the providers list says whether this page may change anything', async () => {
  delete process.env.LEITBILD_SHARED_CHANGES
  expect(JSON.parse(await list()).sharedChangesOpen).toBe(false)
  process.env.LEITBILD_SHARED_CHANGES = '1'
  expect(JSON.parse(await list()).sharedChangesOpen).toBe(true)
})
