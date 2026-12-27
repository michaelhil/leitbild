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
import { refused, whoComes } from './visitor.ts'

export const MESSAGES = '/messages'
/** How long the proof made for one message or one socket holds, in milliseconds. It is checked when it comes, and a socket stays. */
const PROOF_HOLDS = 60_000
/** How many seconds an answer may take. */
const ANSWER_TAKES = 60
/** How much may wait on one socket, in each direction, before it is closed: bytes, and signs before the way is open. */
const MAY_WAIT = 16 * 1024 * 1024

/** What a socket of a page holds: the proof for the way on, or the refusal it is told. */
export type OfSocket = { readonly proof?: string; readonly refusal?: Refused; to?: WebSocket; isBehind?: boolean; waiting: string[]; signs: number }

/** Bun opens a socket with headers; the types of a browser's sockets, which this app also has, do not say so. */
export const socketWith = (address: string, headers: Record<string, string>, perMessageDeflate = true): WebSocket => new WebSocket(address.replace(/^http/, 'ws'), { headers, perMessageDeflate } satisfies Bun.WebSocketOptions as unknown as string[])

/** `to`: where the server of the sessions takes messages, as `http://127.0.0.1:4583/messages`. */
export const createPassOn = (given: { readonly to: string; readonly keys: ProofKeys; readonly now?: () => number }) => {
  const { to, keys, now = Date.now } = given
  const proofOf = (agent: Proven): Promise<string> => makeProof(agent, now() + PROOF_HOLDS, keys.signing)
  const lost = (): Refused => refused('The server of the sessions does not answer.', 'Send it again, with the same "once" if it had one.', 'server')

  const answers = async (request: Request, server: Bun.Server<OfSocket>): Promise<Response | undefined> => {
    const agent = await whoComes(request, keys.checking, now())
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      // A page cannot read why a socket was not opened: so it is opened, told the refusal as an answer, and closed.
      const data: OfSocket = { ...('done' in agent ? { refusal: agent } : { proof: await proofOf(agent) }), waiting: [], signs: 0 }
      return server.upgrade(request, { data }) ? undefined : new Response('No socket was opened.', { status: 400 })
    }
    if (request.method !== 'POST') return Response.json(refused('A message is sent with POST, or over a socket.', 'Send POST.', 'message'), { status: 405, headers: { allow: 'POST' } })
    if ('done' in agent) return Response.json(agent, { status: 401 })
    server.timeout(request, ANSWER_TAKES + 5)
    try {
      const back = await fetch(to, {
        method: 'POST', body: request.body, signal: AbortSignal.any([request.signal, AbortSignal.timeout(ANSWER_TAKES * 1000)]),
        headers: { 'content-type': request.headers.get('content-type') ?? '', authorization: `Bearer ${await proofOf(agent)}` },
      })
      return new Response(back.body, { status: back.status, headers: { 'content-type': back.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' } })
    } catch { return Response.json(lost(), { status: 502 }) }
  }

  /** The page has all that was sent to it, or its way there took it: the next may come. */
  const wentOn = (data: OfSocket): void => { if (data.to?.readyState === WebSocket.OPEN) data.to.send('') }
  const websocket: Bun.WebSocketHandler<OfSocket> = {
    data: {} as OfSocket, backpressureLimit: MAY_WAIT, closeOnBackpressureLimit: true,
    // What goes out on a socket is packed with what it sent before in mind: one answer of a look is much like the last.
    perMessageDeflate: { compress: '16KB', decompress: 'shared' },
    open: socket => {
      const { data } = socket
      if (data.proof === undefined) return socket.send(JSON.stringify(data.refusal)), socket.close()
      const way = data.to = socketWith(to, { authorization: `Bearer ${data.proof}`, 'passes-on': 'yes' }, false)
      way.onopen = () => { data.waiting.forEach(sent => way.send(sent)); data.waiting = [] }
      way.onmessage = ({ data: answer }) => {
        socket.send(String(answer), true)
        if (socket.getBufferedAmount() === 0) wentOn(data); else data.isBehind = true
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
      if (data.to.readyState === WebSocket.OPEN) return data.to.bufferedAmount > MAY_WAIT ? socket.close() : data.to.send(sent)
      if ((data.signs += sent.length) > MAY_WAIT) return socket.close()
      data.waiting.push(sent)
    },
    close: ({ data }) => { data.to?.close() },
  }
  return { answers, websocket }
}
