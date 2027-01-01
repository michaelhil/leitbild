// The pass-on, between a browser and a small stand-in for the server of the sessions: that server learns who sent it, and no cookie.
import { afterAll, expect, test } from 'bun:test'
import { constants, inflateRawSync } from 'node:zlib'
import { type Proven, makeProof, proofKeys, whoIs } from '@leitbild/scenario'
import { makeKeys } from './make-keys.ts'
import { MESSAGES, type OfSocket, createPassOn, socketWith } from './pass-on.ts'
import { createWhoComes } from './visitor.ts'

const keys = await proofKeys((await makeKeys()).signing)
const given = { who: createWhoComes({ checking: keys.checking }), signing: keys.signing }
/** What came to the stand-in: the names of the headers that say who sent it, and what its sockets heard. */
const came: { cookie: string | null; who: unknown }[] = []
let closed = 0
const sessions = Bun.serve<{ name: string }>({
  hostname: '127.0.0.1', port: 0,
  fetch: async (request, server) => {
    const who = await whoIs(request, keys.checking, Date.now())
    came.push({ cookie: request.headers.get('cookie'), who })
    if ('done' in who) return Response.json(who, { status: 401 })
    if (server.upgrade(request, { data: { name: who.name } })) return undefined
    return new Response(`{"done": true,  "told": ${JSON.stringify(await request.text())}}`, { headers: { 'content-type': 'application/json' } })
  },
  websocket: {
    data: {} as { name: string },
    // An empty text says that an answer went on to the page.
    message: (socket, sent) => { if (sent === '') return; if (sent === 'end') return socket.close(); socket.send(`${socket.data.name}: ${sent}`); socket.send('and more') },
    close: () => { closed += 1 },
  },
})
const host = (to: string) => {
  const { answers, websocket } = createPassOn({ to, ...given })
  return Bun.serve<OfSocket>({ hostname: '127.0.0.1', port: 0, fetch: (request, server) => answers(request, server), websocket })
}
const site = host(`http://127.0.0.1:${sessions.port}${MESSAGES}`), alone = host('http://127.0.0.1:1/messages')
afterAll(async () => { for (const server of [site, alone, sessions]) await server.stop(true) })

const one: Proven = { name: 'one', sort: 'person' }
const cookie = async (holds = 1_000_000) => `agent=${await makeProof(one, Date.now() + holds, keys.signing)}`
const post = (headers: Record<string, string>, server = site) => fetch(new URL(MESSAGES, server.url), { method: 'POST', body: '{ "do":  "look" }', headers: { 'content-type': 'application/json', ...headers } })
/** A page's socket: all it hears until it closes. It sends at once, as soon as its own side is open. */
const socket = async (headers: Record<string, string>, sends: readonly string[], server = site): Promise<string[]> => {
  const heard: string[] = [], page = socketWith(new URL(MESSAGES, server.url).href, headers), over = Promise.withResolvers<string[]>()
  page.onopen = () => sends.forEach(text => page.send(text))
  page.onmessage = ({ data }) => void heard.push(String(data))
  page.onclose = () => over.resolve(heard)
  return over.promise
}

test('a message goes on with a proof in place of the cookie, and its answer comes back unchanged', async () => {
  came.length = 0
  const back = await post({ cookie: await cookie(), origin: site.url.origin })
  expect(back.status).toBe(200)
  expect(await back.text()).toBe('{"done": true,  "told": "{ \\"do\\":  \\"look\\" }"}')
  expect(came).toEqual([{ cookie: null, who: one }])
})

test('a socket goes on in the same way: what is sent before the way is open comes first, in its order', async () => {
  came.length = 0
  expect(await socket({ cookie: await cookie(), origin: site.url.origin }, ['first', 'second', 'end'])).toEqual(['one: first', 'and more', 'one: second', 'and more'])
  expect(came).toEqual([{ cookie: null, who: one }])
})

test('a page that closes its socket closes the way on', async () => {
  const before = closed, page = socketWith(new URL(MESSAGES, site.url).href, { cookie: await cookie() }), heard = Promise.withResolvers<void>()
  page.onopen = () => page.send('first')
  page.onmessage = () => heard.resolve()
  await heard.promise
  page.close()
  while (closed === before) await Bun.sleep(5)
  expect(closed).toBe(before + 1)
})

test('with no cookie, one that has run out, or a page of another site nothing goes on, and the refusal is an answer', async () => {
  came.length = 0
  const other = { cookie: await cookie(), origin: 'http://other.test' }
  for (const [headers, why] of [[{}, 'No proof'], [{ cookie: await cookie(-1) }, 'no longer'], [other, 'another site']] as [Record<string, string>, string][]) {
    const refusal = { done: false, because: 'agent', why: expect.stringContaining(why), instead: expect.any(String) }
    const back = await post(headers)
    expect(back.status).toBe(401)
    expect(await back.json()).toEqual(refusal)
    expect((await socket(headers, ['first'])).map(text => JSON.parse(text))).toEqual([refusal])
  }
  expect(came).toEqual([])
})

test('an AI sends its own proof, and is passed on as itself', async () => {
  came.length = 0
  const ada: Proven = { name: 'ada for one', sort: 'ai', for: 'one' }
  await post({ authorization: `Bearer ${await makeProof(ada, Date.now() + 1000, keys.signing)}` })
  expect(came).toEqual([{ cookie: null, who: ada }])
})

test('where the server of the sessions does not answer, a message is refused with "server" and a socket closes', async () => {
  const back = await post({ cookie: await cookie() }, alone)
  expect(back.status).toBe(502)
  expect(await back.json()).toMatchObject({ done: false, because: 'server' })
  expect(await socket({ cookie: await cookie() }, ['first'], alone)).toEqual([])
})

test('what a page is told on a socket comes packed, and says the same', async () => {
  const wire = Promise.withResolvers<Buffer>(), url = new URL(MESSAGES, site.url), mine = await cookie()
  let bytes = Buffer.alloc(0), isOpen = false
  const page = await Bun.connect({ hostname: '127.0.0.1', port: Number(url.port), socket: { data: (socket, came) => {
    bytes = Buffer.concat([bytes, came])
    const head = bytes.indexOf('\r\n\r\n')
    if (!isOpen && head >= 0) {
      expect(bytes.subarray(0, head).toString()).toContain('permessage-deflate')
      isOpen = true, bytes = bytes.subarray(head + 4)
      // One text, "first", with a mask of zeros.
      socket.write(Buffer.concat([Buffer.from([0x81, 0x85, 0, 0, 0, 0]), Buffer.from('first')]))
    }
    if (isOpen && bytes.length >= 2 && bytes.length >= 2 + bytes[1]!) wire.resolve(bytes)
  } } })
  page.write(`GET ${url.pathname} HTTP/1.1\r\nHost: ${url.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${btoa('0123456789abcdef')}\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Extensions: permessage-deflate\r\nCookie: ${mine}\r\n\r\n`)
  const frame = await wire.promise
  page.end()
  // A whole text, and the sign that it is packed.
  expect(frame[0]).toBe(0xc1)
  expect(inflateRawSync(Buffer.concat([frame.subarray(2, 2 + frame[1]!), Buffer.from([0, 0, 0xff, 0xff])]), { finishFlush: constants.Z_SYNC_FLUSH }).toString()).toBe('one: first')
})
