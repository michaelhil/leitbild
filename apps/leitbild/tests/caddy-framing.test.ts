import { expect, test } from 'bun:test'
import { RESERVED_WORKSPACE } from '@leitbild/contracts'

// Deliberately not a Caddy parser (as scripts/local-stack.ts reads the routes): the test fails when the
// snippet's format changes rather than silently checking a different split.
const caddy = await Bun.file(new URL('../deploy/sites/leitbild.caddy', import.meta.url)).text()
const site = caddy.slice(0, caddy.indexOf('\n}\n'))

const block = (opening: string): string => {
  const start = site.indexOf(`\t${opening} {\n`)
  if (start < 0) throw new Error(`No "${opening}" block in the leitbild.app site`)
  return site.slice(start, site.indexOf('\n\t}', start))
}
const single = (pattern: RegExp): string => {
  const matches = [...site.matchAll(pattern)]
  if (matches.length !== 1) throw new Error(`Expected one match of ${pattern}`)
  return matches[0]![1]!
}

test('leitbild.app sets the framing headers on every path but World\'s, which sets its own, and where the Host says none', () => {
  const siteWide = block('header')
  for (const kept of ['Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"', 'X-Content-Type-Options nosniff', 'Referrer-Policy strict-origin-when-cross-origin', '-Server']) {
    expect(siteWide).toContain(kept)
  }
  expect(siteWide).not.toContain('X-Frame-Options')
  expect(siteWide).not.toContain('Content-Security-Policy')

  const notWorld = block('header @notWorld')
  expect(notWorld).toContain('X-Frame-Options SAMEORIGIN')
  // "?": only where the answer has none. The Host says who may frame its new pages (SITES_THAT_MAY_COME), and is not overruled.
  expect(notWorld).toContain('\t?Content-Security-Policy "frame-ancestors \'self\'"')

  // The matcher is exactly the negation of World's route: no path is left without a framing policy.
  const world = single(/^\s*@world path_regexp world (.+)$/gm)
  expect(single(/^\s*@notWorld not path_regexp (.+)$/gm)).toBe(world)
  const routedToWorld = new RegExp(world)
  const session = `scene-${crypto.randomUUID()}`
  for (const path of [
    `/workspaces/${RESERVED_WORKSPACE.id}/world/scenes/${session}`, `/workspaces/${RESERVED_WORKSPACE.id}/world/embed/vignette`, '/assets/world/index.js', '/map/style.json',
    '/api/scenes', `/api/scenes/${crypto.randomUUID()}`, '/api/scenes/supply-run/sessions', `/api/scenes/supply-run/sessions/${session}`, '/api/scenes/supply-run/versions/2',
  ]) {
    expect(routedToWorld.test(path)).toBe(true)
  }
  for (const path of ['/', '/llms.txt', '/wiki', '/api/workspaces', '/api/scenesx', '/assets/index.js', `/workspaces/${RESERVED_WORKSPACE.id}/agents`]) {
    expect(routedToWorld.test(path)).toBe(false)
  }
})

test('a page opened at leitbild.app leads to leitbild.ai at the same path; programs and frames are served at both', () => {
  expect(site).toStartWith('leitbild.ai, leitbild.app {')
  const lines = block('@formerAddress').split('\n').slice(1).map(line => line.trim())
  expect(lines).toEqual(['host leitbild.app', 'method GET HEAD', 'header Sec-Fetch-Dest document'])
  // {uri} is the path with its query. Not a lasting one (301, 308): a browser would keep it after it is taken away here.
  expect(site.match(/^\s*redir .+$/gm)?.map(line => line.trim())).toEqual(['redir @formerAddress https://leitbild.ai{uri} 302'])
})
