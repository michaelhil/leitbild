// What may go through the Host at once: totals, so that its memory is not used up and it goes on answering all else. Nobody is counted for
// himself. The server of the sessions is a stand-in that answers a message when the test lets it.
import { afterAll, afterEach, expect, test } from 'bun:test'
import { makeProof, proofKeys } from '@leitbild/scenario'
import { type Turn, createLine } from './line.ts'
import { makeKeys } from './make-keys.ts'
import { MESSAGES, type OfSocket, PASSES, createPassOn, socketWith } from './pass-on.ts'
import { createWhoComes } from './visitor.ts'

const keys = await proofKeys((await makeKeys()).signing)
const given = { who: createWhoComes({ checking: keys.checking }), signing: keys.signing }
let came = 0, goes = Promise.withResolvers<void>()
const sessions = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  fetch: async (request, server) => {
    came += 1
    if (server.upgrade(request)) return undefined
    await goes.promise
    return Response.json({ done: true }, { headers: { 'answer-takes': '0.2' } })
  },
  websocket: { message: (socket, sent) => { if (sent !== '') socket.send(`${sent}`) } },
})
const host = (limits: Partial<typeof PASSES>) => {
  const { answers, websocket } = createPassOn({ to: `http://127.0.0.1:${sessions.port}${MESSAGES}`, ...given, limits })
  return Bun.serve<OfSocket>({
    hostname: '127.0.0.1', port: 0, websocket,
    fetch: (request, server) => (new URL(request.url).pathname === MESSAGES ? answers(request, server) : new Response('the old site')),
  })
}
const small = host({ sockets: 2, messages: 2, inLine: 2 }), asItIs = host({})
const pages: WebSocket[] = []
const closed = (page: WebSocket): Promise<void> => new Promise(done => { if (page.readyState === WebSocket.CLOSED) return done(); page.addEventListener('close', () => done()); page.close() })
afterEach(async () => { await Promise.all(pages.splice(0).map(closed)) })
afterAll(async () => { for (const server of [small, asItIs, sessions]) await server.stop(true) })

const proofOf = async (name: string): Promise<Record<string, string>> => ({ authorization: `Bearer ${await makeProof({ name, sort: 'person' }, Date.now() + 60_000, keys.signing)}` })
const proof = await proofOf('one')
/** A socket of a page that sends "hello": the first it hears. */
const hears = async (at: typeof small, who = proof): Promise<string | undefined> => {
  const socket = socketWith(new URL(MESSAGES, at.url).href, who), heard = Promise.withResolvers<string | undefined>()
  pages.push(socket)
  socket.onopen = () => socket.send('hello')
  socket.onmessage = ({ data }) => heard.resolve(String(data))
  socket.onclose = () => heard.resolve(undefined)
  return heard.promise
}
const post = (at: typeof small, who = proof): Promise<Response> => fetch(new URL(MESSAGES, at.url), { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', ...who } })
const FULL = { done: false, because: 'server', why: 'Too many pages are open on this server just now.', instead: 'Try again in a few minutes, or close a page you do not need.' }

test('so many sockets are open in all; one more is told why in plain words, and the old site answers all the while', async () => {
  expect([await hears(small), await hears(small)]).toEqual(['hello', 'hello'])
  expect(JSON.parse((await hears(small))!)).toEqual(FULL)
  expect(await (await fetch(small.url)).text()).toBe('the old site')
  await closed(pages.shift()!)
  while (small.pendingWebSockets > 1) await Bun.sleep(1)
  expect(await hears(small)).toBe('hello')
})

test('so many messages are passed on at once, the next wait for their turn, and what finds no place in the line is told why', async () => {
  came = 0, goes = Promise.withResolvers()
  const all = [post(small), post(small), post(small), post(small), post(small)], over = await Promise.race(all)
  expect(over.status).toBe(503)
  expect(await over.json()).toEqual(FULL)
  while (came < 2) await Bun.sleep(1)
  expect(came).toBe(2)
  expect(await (await fetch(small.url)).text()).toBe('the old site')
  goes.resolve()
  expect((await Promise.all(all)).map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 503])
  expect(came).toBe(4)
})

test('thirty people at one address, each with two pages of the heaviest scenario, are not refused', async () => {
  goes = Promise.withResolvers(), goes.resolve()
  const people = await Promise.all(Array.from({ length: 30 }, (_, i) => proofOf(`person ${i}`)))
  const heard = await Promise.all(people.flatMap(who => Array.from({ length: 2 * 19 }, () => hears(asItIs, who))))
  expect(heard.filter(text => text !== 'hello')).toEqual([])
  // All at once. They are handed over in this process: it sends no more than 256 requests at a time, and the Host here is one of those who send.
  const { answers } = createPassOn({ to: `http://127.0.0.1:${sessions.port}${MESSAGES}`, ...given }), server = { timeout: () => undefined } as unknown as Bun.Server<OfSocket>
  const back = await Promise.all(people.flatMap(who => Array.from({ length: 2 * 71 }, async () => {
    const answer = await answers(new Request(new URL(MESSAGES, asItIs.url), { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', 'content-length': '2', ...who } }), server)
    await answer!.text()
    return answer!.status
  })))
  expect(back.filter(status => status !== 200)).toEqual([])
  // They fit in more than twice.
  expect([PASSES.sockets / heard.length, PASSES.inLine / back.length].every(times => times > 2)).toBe(true)
}, 60_000)

test('a line keeps its order; whoever gives up leaves it, a turn is over once, and one long message waits where nobody else does', async () => {
  const turnOf = createLine({ messages: 1, inLine: 2, bytesInLine: 10 }), stays = new AbortController().signal, gone = new AbortController(), went: string[] = []
  const first = await turnOf(1, stays)!, long = turnOf(99, gone.signal)!
  expect(turnOf(1, stays)).toBeUndefined()
  gone.abort()
  expect(await long.then(() => 'went', () => 'gave up')).toBe('gave up')
  const next = (name: string): Promise<Turn> => turnOf(5, stays)!.then(turn => { went.push(name); return turn })
  const second = next('second'), third = next('third')
  expect(turnOf(0, stays)).toBeUndefined()
  first(), first()
  const over = await second
  expect(went).toEqual(['second'])
  over();
  (await third)()
  expect(went).toEqual(['second', 'third'])
})

test('it waits as long as the server of the sessions says with its answers and a little more, and then says that no answer came and what to do', async () => {
  goes = Promise.withResolvers<void>()
  const site = host({ messages: 5 })
  try {
    goes.resolve()
    expect(await (await post(site)).json()).toEqual({ done: true })
    goes = Promise.withResolvers<void>()
    const late = await post(site)
    expect([late.status, await late.json()]).toEqual([504, { done: false, because: 'limit', why: 'No answer came within 3.2 seconds, with the wait for its turn. What was requested may still be carried out.', instead: 'Look at what is so now. If it was not done, send it again, with the same "once" if it had one.' }])
  } finally { goes.resolve(); await site.stop(true) }
}, 20_000)
