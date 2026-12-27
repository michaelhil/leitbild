// What may go through the Host at once, in all and from one address, so that it goes on answering all else. The front is made up: it says
// the address in its header, as the real one does. The server of the sessions is a stand-in that answers when the test lets it.
import { afterAll, afterEach, expect, test } from 'bun:test'
import { makeProof, proofKeys } from '@leitbild/scenario'
import { addressOf } from './came-from.ts'
import { makeKeys } from './make-keys.ts'
import { MESSAGES, type OfSocket, PASSES, createPassOn, socketWith } from './pass-on.ts'

const keys = await proofKeys((await makeKeys()).signing), HERE = '192.0.2.1', THERE = '192.0.2.2'
const came: (string | null)[] = []
let goes = Promise.withResolvers<void>()
const sessions = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  fetch: async (request, server) => {
    came.push(request.headers.get('came-from'))
    if (server.upgrade(request)) return undefined
    await goes.promise
    return Response.json({ done: true })
  },
  websocket: { message: (socket, sent) => { if (sent !== '') socket.send(`${sent}`) } },
})
const passOn = createPassOn({ to: `http://127.0.0.1:${sessions.port}${MESSAGES}`, keys, limits: { sockets: 4, socketsOfAddress: 2, messages: 3, messagesOfAddress: 2, waitsOnOne: 100_000 } })
const site = Bun.serve<OfSocket>({
  hostname: '127.0.0.1', port: 0, websocket: passOn.websocket,
  fetch: (request, server) => (new URL(request.url).pathname === MESSAGES ? passOn.answers(request, server) : new Response('the old site')),
})
const pages: WebSocket[] = []
/** Closed by the page, and the Host has seen it. */
const closed = async (page: WebSocket): Promise<void> => {
  const others = site.pendingWebSockets - 1
  page.close()
  while (site.pendingWebSockets > others) await Bun.sleep(1)
}
afterEach(async () => { for (const page of pages.splice(0)) if (page.readyState === WebSocket.OPEN) await closed(page) })
afterAll(async () => { for (const server of [site, sessions]) await server.stop(true) })

/** Each time another name, as whoever sends no cookie is given one. */
let names = 0
const from = async (address: string): Promise<Record<string, string>> => ({ authorization: `Bearer ${await makeProof({ name: `visitor ${names += 1}`, sort: 'person' }, Date.now() + 60_000, keys.signing)}`, 'x-forwarded-for': address })
/** A page that sends "hello": the first it hears, or undefined where no socket was opened. */
const page = async (address: string): Promise<{ readonly socket: WebSocket; readonly heard: string | undefined }> => {
  const socket = socketWith(new URL(MESSAGES, site.url).href, await from(address)), heard = Promise.withResolvers<string | undefined>()
  pages.push(socket)
  socket.onopen = () => socket.send('hello')
  socket.onmessage = ({ data }) => heard.resolve(String(data))
  socket.onclose = () => heard.resolve(undefined)
  return { socket, heard: await heard.promise }
}
const post = async (address: string, body = '{}'): Promise<Response> => fetch(new URL(MESSAGES, site.url), { method: 'POST', body, headers: { 'content-type': 'application/json', ...await from(address) } })

test('the address is the last one the front says, and only what comes from this machine is believed', () => {
  const said = (told: string | undefined, socket: string | undefined): string => addressOf(new Request('http://a.test/', { headers: told === undefined ? {} : { 'x-forwarded-for': told } }), socket)
  expect(said(HERE, '127.0.0.1')).toBe(HERE)
  expect(said(`${THERE}, ${HERE}`, '::1')).toBe(HERE)
  expect(said(HERE, '::ffff:127.0.0.1')).toBe(HERE)
  // From elsewhere the header is the visitor's own word; and with no front, or where it says no address, it is the socket's.
  expect(said(HERE, THERE)).toBe(THERE)
  expect(said(undefined, '127.0.0.1')).toBe('127.0.0.1')
  expect(said('nobody', '127.0.0.1')).toBe('127.0.0.1')
  // Of IPv6 the first half counts, however it is written.
  expect(said('2001:db8:1:2:3:4:5:6', '127.0.0.1')).toBe('2001:db8:1:2::/64')
  expect(said('2001:0DB8:1:2::9', '127.0.0.1')).toBe('2001:db8:1:2::/64')
  expect(said('2001:db8::1', '127.0.0.1')).toBe('2001:db8:0:0::/64')
  expect(said(`::ffff:${HERE}`, '127.0.0.1')).toBe(HERE)
})

test('one address has so many sockets whatever its names, all together so many, and the old site answers all the while', async () => {
  came.length = 0
  const first = await page(HERE)
  expect([first.heard, (await page(HERE)).heard]).toEqual(['hello', 'hello'])
  expect(JSON.parse((await page(HERE)).heard!)).toMatchObject({ done: false, because: 'limit', why: expect.stringContaining('at most 2 sockets') })
  expect([(await page(THERE)).heard, (await page(THERE)).heard]).toEqual(['hello', 'hello'])
  // Four are open: nobody opens another, not even from a new address. The server of the sessions never heard of those refused.
  expect((await page('192.0.2.3')).heard).toBeUndefined()
  expect(came).toEqual([HERE, HERE, THERE, THERE])
  expect(await (await fetch(site.url)).text()).toBe('the old site')
  await closed(first.socket)
  expect((await page('192.0.2.3')).heard).toBe('hello')
})

test('so many messages wait for their answer at once, and one that is answered makes room', async () => {
  came.length = 0, goes = Promise.withResolvers()
  const waiting = [post(HERE), post(HERE), post(THERE)]
  while (came.length < 3) await Bun.sleep(1)
  const over = await post(HERE)
  expect(over.status).toBe(503)
  expect(await over.json()).toMatchObject({ done: false, because: 'limit' })
  expect(await (await fetch(site.url)).text()).toBe('the old site')
  goes.resolve()
  for (const back of await Promise.all(waiting)) expect(await back.json()).toEqual({ done: true })
  goes = Promise.withResolvers(), came.length = 0
  const two = [post(HERE), post(HERE)]
  while (came.length < 2) await Bun.sleep(1)
  const again = await post(HERE)
  expect(again.status).toBe(429)
  expect(await again.json()).toMatchObject({ because: 'limit', why: expect.stringContaining('at most 2 messages') })
  goes.resolve()
  await Promise.all(two.map(async back => (await back).text()))
  expect((await post(HERE)).status).toBe(200)
})

test('a message that is too long goes no further', async () => {
  came.length = 0
  expect((await post(HERE, 'x'.repeat(2 * 1024 * 1024 + 1))).status).toBe(413)
  expect(came).toEqual([])
})

test('what may go through leaves the Host room in the memory its unit has', async () => {
  const unit = await Bun.file(new URL('../../deploy/leitbild-host.service', import.meta.url)).text(), MB = 1024 * 1024
  expect(unit).toContain('MemoryMax=1G')
  expect(PASSES.socketsOfAddress).toBe(20)
  // A text half come in on every socket, what waits, a quarter of a megabyte for each socket itself, and five for each message.
  expect(PASSES.sockets * 1.25 * MB + PASSES.waits + PASSES.messages * 5 * MB).toBeLessThanOrEqual((1024 - 256) * MB)
})
