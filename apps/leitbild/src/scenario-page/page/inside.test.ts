// The picture from inside a vehicle beside the view: what the address says of it, what the frame is given, and whose word opens it.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Definition, definitionsInMemory, startSession } from '@leitbild/scenario'
import { asksInside } from '@leitbild/view'
import { insideAddress, insideIn, ofInside, readAddress, viewAddress, writeAddress } from './address.ts'
import { asksForInside, givesProofs, isFrameIn } from './for-frames.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })
const session = '7kq2-m4x9', PAGE = 'https://b.test/worlds/norway/session.html', OWN = 'https://a.test'

test('the address of the page keeps the session, the role and the component of the picture, so that a link opens the same', () => {
  for (const from of [{ role: '/van/cab' }, { role: '/desk', component: '/van' }]) {
    const read = readAddress(writeAddress({ session, role: '/desk', view: 'scenario', ...ofInside(from) }))
    expect(insideIn(read)).toEqual(from)
    expect(read).toMatchObject({ session, role: '/desk', view: 'scenario' })
  }
  expect(writeAddress({ session, ...ofInside(undefined) })).toBe(`?session=${session}`)
  // What is no name is left out, and so is a picture of no session.
  expect(readAddress(`?session=${session}&inside=van&component=/van`)).toEqual({ session })
  expect(readAddress(`?session=${session}&inside=/van/cab&component=../x`)).toEqual({ session, inside: '/van/cab' })
  expect(readAddress('?scenario=region&inside=/van/cab')).toEqual({ scenario: 'region' })
})

test('the frame is told the session, the role and the component, and that it is framed; never who comes', () => {
  expect(insideAddress(PAGE, session, { role: '/van/cab' })).toBe(`${PAGE}?session=${session}&role=/van/cab&framed`)
  expect(insideAddress(PAGE, session, { role: '/desk', component: '/van a' })).toBe(`${PAGE}?session=${session}&role=/desk&component=/van%20a&framed`)
})

test('the view in the frame opens it, by the names it says; no other frame, no other site and no other word does', () => {
  const heard: { source: unknown; origin: string; data: unknown }[] = [], view = {}
  const asks = asksInside({ location: { origin: OWN, href: OWN + viewAddress('scenario', session, '/desk', true), reload: () => undefined }, parent: { postMessage: (data: unknown, origin: string) => { heard.push({ source: view, origin, data }) } } })!
  asks({ role: '/desk', component: '/van' })
  const one = heard[0]!
  expect(asksForInside(one, view, OWN)).toEqual({ role: '/desk', component: '/van' })
  for (const other of [{ source: {} }, { origin: 'https://b.test' }, { data: { asks: 'proof' } }, { data: { asks: 'inside', role: 'van' } }, { data: { asks: 'inside', role: '/desk', component: '//b.test' } }])
    expect(asksForInside({ ...one, ...other }, view, OWN)).toBeUndefined()
  expect(asksForInside({ ...one, source: undefined }, undefined, OWN)).toBeUndefined()
})

test('the frame of the picture is given a proof as the frame of the view is; a window that is no frame of this page is not', async () => {
  const sent: unknown[] = [], windowOf = (name: string) => ({ postMessage: (_: unknown, site: string) => { sent.push([name, site]) } })
  const view = windowOf('view'), picture = windowOf('picture'), page = { querySelectorAll: () => [{ contentWindow: view }, { contentWindow: picture }, { contentWindow: null }] }
  const hears = givesProofs({ lettingIn: '/letting-in', isFrame: isFrameIn(page), ask: async () => Response.json({ done: true, proof: 'p', name: 'visitor 1', until: 5 }) }), data = { asks: 'proof' }, origin = 'https://b.test'
  await hears({ source: picture, origin, data })
  for (const source of [windowOf('another'), null, undefined]) await hears({ source, origin, data })
  expect(sent).toEqual([['picture', origin]])
})

test('a role that only one may have is taken again by the same person, as the frame does, and by nobody else', async () => {
  const cab: Definition = { form: 'definition/1', name: 'try/cab', means: 'A cab.', role: { for: ['person'], sees: ['.'], 'at most': 1 } }, region: Definition = { form: 'definition/1', name: 'region', means: 'A region.', session: {}, contains: { cab: { of: 'try/cab' } } }
  const { session: its } = await startSession({ definitions: definitionsInMemory([cab, region]), name: 'try-1', by: 'person one', scenario: 'region' })
  const take = (agent: string) => its!.send(agent, { do: 'request', session: 'try-1', component: '/cab', action: 'take' })
  expect([(await take('person one')).done, (await take('person one')).done]).toEqual([true, true])
  expect(await take('person two')).toMatchObject({ done: false, because: 'role' })
  await its!.send('person one', { do: 'request', session: 'try-1', component: '/', action: 'end' })
})

test('the picture is drawn with a button that closes it and one that sets its width', async () => {
  const { default: Inside } = await import('./Inside.svelte') as { default: Parameters<typeof render>[0] }
  const { body } = render(Inside, { props: { address: insideAddress(PAGE, session, { role: '/van/cab' }), share: 40, sized: () => undefined, closes: () => undefined } as never })
  expect(body).toContain(`src="${PAGE}?session=${session}&amp;role=/van/cab&amp;framed"`)
  expect(body).toMatch(/<input[^>]*type="range"[^>]*value="40"/)
  expect(body).toContain('Close the picture</button>')
  // A page of another site may sound in a frame only where this one lets it.
  expect(body).toContain('allow="fullscreen; autoplay"')
})

test('where that page is not let in, the view is told nothing and so offers nothing, and one sentence says it to who opens a link', async () => {
  const address = viewAddress('scenario', session, '/desk'), { default: NoPicture } = await import('./NoPicture.svelte') as { default: Parameters<typeof render>[0] }
  expect(address).toBe(`/views/scenario/?session=${session}&role=/desk`)
  expect(asksInside({ location: { origin: OWN, href: OWN + address, reload: () => undefined }, parent: {} })).toBeUndefined()
  const { body } = render(NoPicture, { props: { closes: () => undefined } as never })
  expect(body).toContain('The picture from inside a vehicle is not let in on this server.')
  expect(body).not.toContain('<iframe')
})
