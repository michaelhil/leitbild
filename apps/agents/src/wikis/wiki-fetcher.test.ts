import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { createWikiSource } from './wiki-fetcher.ts'
import type { WikiSourceBinding } from '../plugins/types.ts'

const REVISION = 'a'.repeat(40)
const BINDING: WikiSourceBinding = {
  org: 'leitbild-wikis',
  repo: 'pwr-ops',
  branch: 'main',
  manifestUrl: 'https://leitbild-wikis.github.io/pwr-ops/_manifest.json',
  citationBase: 'https://leitbild-wikis.github.io/pwr-ops/procedures/',
}
const MANIFEST = {
  version: 1,
  wiki: 'pwr-ops',
  revision: REVISION,
  procmdVersion: '0.7',
  procedures: [{
    id: 'E-0',
    title: 'Reactor Trip',
    file: 'wiki/procedures/E-0.md',
    csfsMonitored: [],
    entryTriggers: [],
    coverage: 'developed',
    stepCount: 18,
    tagDefinitionCount: 12,
  }],
  pages: [],
}

const installFetchMock = (responder: (url: string) => Response | Promise<Response>): (() => void) => {
  const original = globalThis.fetch
  globalThis.fetch = ((input: string | URL | Request) =>
    Promise.resolve(responder(typeof input === 'string' ? input : input.toString()))) as typeof fetch
  return () => { globalThis.fetch = original }
}

describe('createWikiSource', () => {
  let restore: () => void
  beforeEach(() => { restore = () => {} })
  afterEach(() => restore())

  test('fetches an explicitly revision-pinned manifest document', async () => {
    const calls: string[] = []
    restore = installFetchMock(url => {
      calls.push(url)
      return new Response('# E-0 content', { status: 200 })
    })
    const source = createWikiSource(BINDING)
    expect(source.citationUrl('E-0')).toBe('https://leitbild-wikis.github.io/pwr-ops/procedures/E-0/')
    expect(await source.fetchDocument('wiki/procedures/E-0.md', REVISION)).toBe('# E-0 content')
    expect(calls).toEqual([
      `https://raw.githubusercontent.com/leitbild-wikis/pwr-ops/${REVISION}/wiki/procedures/E-0.md`,
    ])
  })

  test('coalesces concurrent reads and buffers repeat reads within the TTL', async () => {
    let hits = 0
    let elapsed = 0
    let finishFetch!: (response: Response) => void
    const response = new Promise<Response>(resolve => { finishFetch = resolve })
    restore = installFetchMock(() => {
      hits += 1
      return hits === 1 ? response : new Response('cached', { status: 200 })
    })
    const source = createWikiSource(BINDING, 10, () => elapsed)
    const firstRead = source.fetchDocument('wiki/procedures/E-0.md', REVISION)
    const secondRead = source.fetchDocument('wiki/procedures/E-0.md', REVISION)
    expect(hits).toBe(1)
    // Slow acquisition must not consume the completed value's cache lifetime.
    elapsed = 100
    finishFetch(new Response('cached', { status: 200 }))
    const [first, second] = await Promise.all([firstRead, secondRead])
    expect(first).toBe('cached')
    expect(second).toBe('cached')
    elapsed = 109
    expect(await source.fetchDocument('wiki/procedures/E-0.md', REVISION)).toBe('cached')
    expect(hits).toBe(1)
    elapsed = 110
    expect(await source.fetchDocument('wiki/procedures/E-0.md', REVISION)).toBe('cached')
    expect(hits).toBe(2)
  })

  test('re-fetches after the TTL', async () => {
    let hits = 0
    let elapsed = 0
    restore = installFetchMock(() => {
      hits += 1
      return new Response('fresh', { status: 200 })
    })
    const source = createWikiSource(BINDING, 10, () => elapsed)
    await source.fetchDocument('wiki/procedures/E-0.md')
    elapsed = 9
    await source.fetchDocument('wiki/procedures/E-0.md')
    expect(hits).toBe(1)
    elapsed = 10
    await source.fetchDocument('wiki/procedures/E-0.md')
    expect(hits).toBe(2)
  })

  test('manifest reads share the same completion-based elapsed TTL', async () => {
    let hits = 0
    let elapsed = 0
    restore = installFetchMock(() => { hits += 1; return Response.json(MANIFEST) })
    const source = createWikiSource(BINDING, 10, () => elapsed)
    const results = await Promise.all([source.fetchManifest(), source.fetchManifest()])
    expect(results.every(value => value.revision === REVISION)).toBe(true)
    expect(hits).toBe(1)
    elapsed = 9
    await source.fetchManifest()
    expect(hits).toBe(1)
    elapsed = 10
    await source.fetchManifest()
    expect(hits).toBe(2)
  })

  test('fetches and validates the required published manifest directly', async () => {
    let calls = 0
    restore = installFetchMock(url => {
      if (url === 'https://leitbild-wikis.github.io/pwr-ops/_manifest.json') {
        calls += 1
        return new Response(JSON.stringify(MANIFEST), { status: 200 })
      }
      return new Response('not found', { status: 404 })
    })
    const manifest = await createWikiSource(BINDING).fetchManifest()
    expect(manifest.revision).toBe(REVISION)
    expect(manifest.procedures[0]?.file).toBe('wiki/procedures/E-0.md')
    expect(calls).toBe(1)
  })

  test('rejects a malformed manifest instead of scraping a human index', async () => {
    restore = installFetchMock(() => new Response(JSON.stringify({
      version: 1,
      wiki: 'pwr-ops',
      procedures: [{ id: 'E-0' }],
      pages: [],
    }), { status: 200 }))
    await expect(createWikiSource(BINDING).fetchManifest()).rejects.toThrow(/invalid wiki manifest/)
  })

  test('never falls back to current Pages content for a pinned read', async () => {
    const calls: string[] = []
    restore = installFetchMock(url => {
      calls.push(url)
      return new Response('unavailable', { status: 503 })
    })
    await expect(
      createWikiSource(BINDING).fetchDocument('wiki/procedures/E-0.md', REVISION),
    ).rejects.toThrow(/HTTP 503/)
    expect(calls).toHaveLength(1)
  })

  test('an HTTP manifest failure does not permanently cache a rejected in-flight request', async () => {
    let calls = 0
    restore = installFetchMock(() => ++calls === 1 ? new Response('unavailable', { status: 503 }) : Response.json(MANIFEST))
    const source = createWikiSource(BINDING)
    await expect(source.fetchManifest()).rejects.toThrow('HTTP 503')
    expect((await source.fetchManifest()).revision).toBe(REVISION)
    expect(calls).toBe(2)
  })

  test('literal URL-like filenames cannot escape the pinned revision', async () => {
    const calls: string[] = []
    restore = installFetchMock(url => { calls.push(url); return new Response('literal file') })
    const source = createWikiSource(BINDING)
    for (const path of ['%2e%2e/main/wiki/x.md', 'wiki/name?query#fragment.md', 'wiki/kjøling Δ.md', 'wiki/back\\slash.md']) {
      await source.fetchDocument(path, REVISION)
      const expected = `https://raw.githubusercontent.com/${BINDING.org}/${BINDING.repo}/${REVISION}/${path.split('/').map(encodeURIComponent).join('/')}`
      expect(calls.at(-1)).toBe(expected)
      const parsed = new URL(calls.at(-1)!)
      expect(parsed.pathname.startsWith(`/${BINDING.org}/${BINDING.repo}/${REVISION}/`)).toBe(true)
      expect(parsed.search).toBe('')
      expect(parsed.hash).toBe('')
    }
    const before = calls.length
    await expect(source.fetchDocument('../main/wiki/x.md', REVISION)).rejects.toThrow('literal relative repository path')
    expect(calls).toHaveLength(before)
  })
})
