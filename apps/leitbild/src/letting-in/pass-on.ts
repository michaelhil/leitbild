// The Host's one way to the server of the sessions: what a page sends to /messages is passed on, and what comes back is given to the
// page, both unchanged. The page sends its cookie, which that server never sees: the Host makes a proof of it for this one time.
//
//   POST /messages          the message is the body, its answer is the body that comes back
//   a socket at /messages   for one look or request that stays open; the first text sent on it is the message
//
// What a page is told on a socket is packed on its way there. From the server of the sessions, on the same machine, it comes plain: it
// would only be unpacked and packed again. After each answer that went on to the page the Host sends that server an empty text, and only
// then is it sent the next: so a look of a page on a slow way is sent less often, and nothing piles up here.

import { type Proven, type ProofKeys, type Refused, makeProof } from '@leitbild/scenario'
import { addressOf } from './came-from.ts'
import { refused, whoComes } from './visitor.ts'

export const MESSAGES = '/messages'
/** How long the proof made for one message or one socket holds, in milliseconds. It is checked when it comes, and a socket stays. */
const PROOF_HOLDS = 60_000
/** How many seconds an answer may take. */
const ANSWER_TAKES = 60
const MB = 1024 * 1024
/** What may go through here at once, so that the Host has room for all else it serves. Reckoned against the 1,024 MB of its unit, of which
 *  256 were enough for it before this: 300 sockets that each hold a text half come in (300), what waits on them (128) and the
 *  sockets themselves (75, a guess); 40 messages with their answers (200). With the 256 that is 959. */
export const PASSES = {
  /** Sockets, and how many of them from one address: as many as the server of the sessions lets one address have. */
  sockets: 300, socketsOfAddress: 20,
  /** Messages sent with POST that are not answered yet. */
  messages: 40, messagesOfAddress: 20,
  /** The bytes that wait on one socket in one direction, and on all sockets together. */
  waitsOnOne: 4 * MB, waits: 128 * MB,
}
/** The most bytes in one text of a socket, and in one message sent with POST. What is longer than the first is sent with POST. */
const IN_A_TEXT = MB, IN_A_MESSAGE = 2 * MB
/** So many more sockets of one address are opened only to be told why they are not. Beyond them none is opened. */
const TOLD_WHY = 5

/** How many there are, in all and of each address. */
const counts = () => {
  const of = new Map<string, number>()
  let all = 0
  return {
    all: (): number => all, of: (from: string): number => of.get(from) ?? 0,
    more: (from: string): void => { all += 1, of.set(from, (of.get(from) ?? 0) + 1) },
    less: (from: string): void => { all -= 1; const left = of.get(from)! - 1; if (left > 0) of.set(from, left); else of.delete(from) },
  }
}
/** The same body, and `over` once it is read to its end or given up. */
const readTo = (body: ReadableStream<Uint8Array>, over: () => void): ReadableStream<Uint8Array> => {
  const reader = body.getReader()
  return new ReadableStream({
    pull: async on => {
      try { const { done, value } = await reader.read(); if (done) on.close(), over(); else on.enqueue(value) } catch (failure) { on.error(failure), over() }
    },
    cancel: async why => { over(); await reader.cancel(why).catch(() => undefined) },
  })
}

/** What a socket of a page holds: the proof for the way on, or the refusal it is told. */
export type OfSocket = { readonly from: string; readonly proof?: string; readonly refusal?: Refused; to?: WebSocket; isBehind?: boolean; waiting: string[]; signs: number }

/** Bun opens a socket with headers; the types of a browser's sockets, which this app also has, do not say so. */
export const socketWith = (address: string, headers: Record<string, string>, perMessageDeflate = true): WebSocket => new WebSocket(address.replace(/^http/, 'ws'), { headers, perMessageDeflate } satisfies Bun.WebSocketOptions as unknown as string[])

/** `to`: where the server of the sessions takes messages, as `http://127.0.0.1:4583/messages`. */
export const createPassOn = (given: { readonly to: string; readonly keys: ProofKeys; readonly now?: () => number; readonly limits?: Partial<typeof PASSES> }) => {
  const { to, keys, now = Date.now } = given, limits = { ...PASSES, ...given.limits }, sockets = counts(), messages = counts(), open = new Set<Bun.ServerWebSocket<OfSocket>>()
  const proofOf = (agent: Proven): Promise<string> => makeProof(agent, now() + PROOF_HOLDS, keys.signing)
  const lost = (): Refused => refused('The server of the sessions does not answer.', 'Send it again, with the same "once" if it had one.', 'server')

  const full = (): Refused => refused('This server passes on no more at once.', 'Send it again a little later.', 'limit')
  const tooMany = (most: number, what: string): Refused => refused(`From one address at most ${most} ${what}. Others who come from yours count too.`, 'Close a page you do not need, or send it again a little later.', 'limit')

  const answers = async (request: Request, server: Bun.Server<OfSocket>): Promise<Response | undefined> => {
    const agent = await whoComes(request, keys.checking, now()), from = addressOf(request, server.requestIP(request)?.address)
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      // A page cannot read why a socket was not opened: so it is opened, told the refusal as an answer, and closed.
      const proof = 'done' in agent ? undefined : await proofOf(agent)
      if (sockets.all() >= limits.sockets || sockets.of(from) >= limits.socketsOfAddress + TOLD_WHY) return Response.json(full(), { status: 503 })
      const refusal = 'done' in agent ? agent : sockets.of(from) >= limits.socketsOfAddress ? tooMany(limits.socketsOfAddress, 'sockets are open') : undefined
      const data: OfSocket = { from, ...(refusal !== undefined ? { refusal } : { proof: proof! }), waiting: [], signs: 0 }
      // Counted before it is open, since a refused one may be closed before this goes on.
      sockets.more(from)
      if (server.upgrade(request, { data })) return undefined
      sockets.less(from)
      return new Response('No socket was opened.', { status: 400 })
    }
    if (request.method !== 'POST') return Response.json(refused('A message is sent with POST, or over a socket.', 'Send POST.', 'message'), { status: 405, headers: { allow: 'POST' } })
    if ('done' in agent) return Response.json(agent, { status: 401 })
    const long = request.headers.get('content-length')
    if (long === null || !(Number(long) <= IN_A_MESSAGE)) return Response.json(refused(`A message says how long it is, and has at most ${IN_A_MESSAGE} bytes.`, 'Send less at once.', 'limit'), { status: 413 })
    if (messages.all() >= limits.messages) return Response.json(full(), { status: 503 })
    if (messages.of(from) >= limits.messagesOfAddress) return Response.json(tooMany(limits.messagesOfAddress, 'messages wait for their answer'), { status: 429 })
    messages.more(from)
    let isOver = false
    const over = (): void => { if (!isOver) isOver = true, messages.less(from) }
    request.signal.addEventListener('abort', over, { once: true })
    server.timeout(request, ANSWER_TAKES + 5)
    try {
      const back = await fetch(to, {
        method: 'POST', body: request.body, signal: AbortSignal.any([request.signal, AbortSignal.timeout(ANSWER_TAKES * 1000)]),
        headers: { 'content-type': request.headers.get('content-type') ?? '', authorization: `Bearer ${await proofOf(agent)}`, 'came-from': from },
      })
      if (back.body === null) over()
      return new Response(back.body && readTo(back.body, over), { status: back.status, headers: { 'content-type': back.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' } })
    } catch { over(); return Response.json(lost(), { status: 502 }) }
  }

  /** The page has all that was sent to it, or its way there took it: the next may come. */
  const wentOn = (data: OfSocket): void => { if (data.to?.readyState === WebSocket.OPEN) data.to.send('') }
  const waitsOn = (socket: Bun.ServerWebSocket<OfSocket>): number => socket.getBufferedAmount() + (socket.data.to?.bufferedAmount ?? 0) + 2 * socket.data.signs
  /** Where something waits on this socket: is it too much on all together, the one with the most of it is closed. */
  const looksAt = (socket: Bun.ServerWebSocket<OfSocket>): void => {
    if (waitsOn(socket) === 0) return
    let sum = 0, most = socket
    for (const one of open) { sum += waitsOn(one); if (waitsOn(one) > waitsOn(most)) most = one }
    if (sum > limits.waits) most.close()
  }
  const websocket: Bun.WebSocketHandler<OfSocket> = {
    data: {} as OfSocket, backpressureLimit: limits.waitsOnOne, maxPayloadLength: IN_A_TEXT, closeOnBackpressureLimit: true,
    // What goes out on a socket is packed with what it sent before in mind: one answer of a look is much like the last.
    perMessageDeflate: { compress: '16KB', decompress: 'shared' },
    open: socket => {
      const { data } = socket
      open.add(socket)
      if (data.proof === undefined) return socket.send(JSON.stringify(data.refusal)), socket.close()
      const way = data.to = socketWith(to, { authorization: `Bearer ${data.proof}`, 'passes-on': 'yes', 'came-from': data.from }, false)
      way.onopen = () => { data.waiting.forEach(sent => way.send(sent)); data.waiting = [], data.signs = 0 }
      way.onmessage = ({ data: answer }) => {
        socket.send(String(answer), true)
        if (socket.getBufferedAmount() === 0) wentOn(data); else data.isBehind = true, looksAt(socket)
      }
      way.onclose = () => socket.close()
    },
    drain: socket => {
      const { data } = socket
      if (data.isBehind && socket.getBufferedAmount() === 0) data.isBehind = false, wentOn(data)
    },
    message: (socket, raw) => {
      // An empty text on the way on is the Host's own word. A page's goes on as a blank, which is no message either.
      const { data } = socket, sent = String(raw) || ' '
      if (data.to === undefined) return
      if (data.to.readyState === WebSocket.OPEN) {
        if (data.to.bufferedAmount > limits.waitsOnOne) return socket.close()
        data.to.send(sent)
        return looksAt(socket)
      }
      if (2 * (data.signs += sent.length) > limits.waitsOnOne) return socket.close()
      data.waiting.push(sent)
      looksAt(socket)
    },
    close: socket => { open.delete(socket), sockets.less(socket.data.from), socket.data.to?.close() },
  }
  return { answers, websocket }
}
