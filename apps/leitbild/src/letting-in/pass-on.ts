// The Host's one way to the server of the sessions: what a page sends to /messages is passed on, and what comes back is given to the
// page, both unchanged. The page sends its cookie, which that server never sees: the Host makes a proof of it for this one time.
//
//   POST /messages          the message is the body, its answer is the body that comes back
//   a socket at /messages   for one look or request that stays open; the first text sent on it is the message
//
// Whoever looks after the site is said to do so in the proof of a message that came with the cookie of this site's own page, and nowhere else: so no page of
// another site, no AI and no socket has that word.
//
// A page that holds its proof itself (elsewhere.ts) sends it as `authorization` with POST. A browser lets no page say that of a socket: there
// the first text is `Bearer <proof>`, which is not answered, and the message may be sent right behind it. The server of the sessions hears
// nothing of this: it gets a proof of the Host's own, as for a cookie.
//
// What a page is told on a socket is packed on its way there. From the server of the sessions, on the same machine, it comes plain: it
// would only be unpacked and packed again. After each answer that went on to the page the Host sends that server an empty text, and only
// then is it sent the next: so a look of a page on a slow way is sent less often, and nothing piles up here.

import { type Administers, type Proven, type Refused, makeProof } from '@leitbild/scenario'
import { listedSite } from './elsewhere.ts'
import { createLine } from './line.ts'
import { type WhoComes, fromAnotherSite, refused } from './visitor.ts'

export const MESSAGES = '/messages'
/** How long the proof made for one message or one socket holds, in milliseconds. It is checked when it comes, and a socket stays. */
export const PROOF_HOLDS = 60_000
/** After how many milliseconds each open socket is looked at anew: whether whoever it is of may still come. */
export const LOOKED_AT = 5_000
/** How many seconds an answer may take, until the server of the sessions says its own number: it does with each answer, in this header (`limits.json` there). */
const ANSWER_TAKES = 60, TAKES = 'answer-takes'
/** So many seconds more are waited here: that server says itself that an answer took too long, and why, and its words come first. */
const FOR_ITS_WORDS = 3
const MB = 1024 * 1024
/** How much may wait on one socket, in each direction, before it is closed: bytes, and signs before the way is open. */
export const MAY_WAIT = 16 * MB
/** What goes through here at once in all, so that the memory of the Host is not used up and it goes on answering all else. Nobody is counted for
 *  himself: a class of thirty sits behind one address. The heaviest page holds 19 sockets and sends 71 messages at once; thirty people
 *  with two such pages each are 1,140 sockets and 4,260 messages. Of the 1,024 MB of its unit: 3,000 sockets of 160 kB (480), the line at
 *  4.6 kB a message (46) and its bytes (32), what waits (128), and 40 answers of at most 2.5 MB (100) are 786. */
export const PASSES = {
  sockets: 3_000,
  /** Messages sent with POST that are passed on at once, those that wait for their turn, and the bytes of these. */
  messages: 40, inLine: 10_000, bytesInLine: 32 * MB,
  /** The bytes that wait on all sockets together. Past it the one with the most is closed, and its page opens it again. */
  waits: 128 * MB,
  /** How long a socket is kept that nobody has proved to be theirs, in milliseconds. */
  provesIn: 30_000,
}
/** So many sockets more are opened only to be told why they are not kept. */
export const TOLD_WHY = 200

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

/** The proof in a first text. A message is JSON, and never begins so. */
const A_PROOF = /^Bearer (\S*)$/i
/** What a socket of a page holds: who it is of, or the refusal it is told. `mayProve`: the first text may be a proof,
 *  and the refusal waits for it. `isOver`: it was refused, and nothing more on it is heard. */
export type OfSocket = { agent?: Proven; readonly refusal?: Refused; readonly mayProve: boolean; hasBegun?: boolean; isOver?: boolean; to?: WebSocket | undefined; isBehind?: boolean; waiting: string[]; signs: number }

/** Bun opens a socket with headers; the types of a browser's sockets, which this app also has, do not say so. */
export const socketWith = (address: string, headers: Record<string, string>, perMessageDeflate = true): WebSocket => new WebSocket(address.replace(/^http/, 'ws'), { headers, perMessageDeflate } satisfies Bun.WebSocketOptions as unknown as string[])

/** `to`: where the server of the sessions takes messages, as `http://127.0.0.1:4583/messages`. */
export const createPassOn = (given: { readonly to: string; readonly who: WhoComes; readonly signing: CryptoKey; readonly now?: () => number; readonly limits?: Partial<typeof PASSES>; readonly lookedAt?: number; readonly administers?: ((name: string) => Administers | undefined) | undefined }) => {
  const { to, who, signing, now = Date.now, lookedAt = LOOKED_AT } = given, limits = { ...PASSES, ...given.limits }, turnOf = createLine(limits), open = new Set<Bun.ServerWebSocket<OfSocket>>()
  let takes = ANSWER_TAKES
  /** Seconds after which a connection with a message on it is closed: later than whoever sent it is told that no answer came. */
  const mayTake = (): number => Math.ceil(takes + FOR_ITS_WORDS) + 5
  /** The server of the sessions is told that somebody signed in, and never by which sign-in. */
  const proofOf = ({ signed, administers: _administers, ...agent }: Proven, administers?: Administers): Promise<string> => makeProof({ ...agent, ...(signed === undefined ? {} : { signed: 'yes' }), ...(administers === undefined ? {} : { administers }) } as Proven, now() + PROOF_HOLDS, signing)
  const looksAfter = (request: Request, { sort, name, signed }: Proven): Administers | undefined => (sort !== 'person' || signed === undefined || request.headers.has('authorization') || fromAnotherSite(request) ? undefined : given.administers?.(name))
  const lost = (): Refused => refused('The server of the sessions does not answer.', 'Send it again, with the same "once" if it had one.', 'server')

  /** It may have been carried out all the same: whoever sent it is told so, and what to do. */
  const tooLate = (seconds: number): Refused => refused(`No answer came within ${seconds} seconds, with the wait for its turn. What was requested may still be carried out.`, 'Look at what is so now. If it was not done, send it again, with the same "once" if it had one.', 'limit')

  /** `because` is "server", which says that it may be so again later: a view opens its look again by itself. */
  const full = (): Refused => refused('Too many pages are open on this server just now.', 'Try again in a few minutes, or close a page you do not need.', 'server')

  const answers = async (request: Request, server: Bun.Server<OfSocket>): Promise<Response | undefined> => {
    const agent = await who.comes(request, 'the listed sites')
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      // A page cannot read why a socket was not opened: so it is opened, told the refusal as an answer, and closed.
      if (open.size >= limits.sockets + TOLD_WHY) return Response.json(full(), { status: 503 })
      const mayProve = !request.headers.has('authorization') && (!fromAnotherSite(request) || listedSite(request, who.sites) !== undefined)
      const data: OfSocket = { ...('done' in agent ? { refusal: agent } : { agent }), mayProve, waiting: [], signs: 0 }
      return server.upgrade(request, { data }) ? undefined : new Response('No socket was opened.', { status: 400 })
    }
    if (request.method !== 'POST') return Response.json(refused('A message is sent with POST, or over a socket.', 'Send POST.', 'message'), { status: 405, headers: { allow: 'POST' } })
    if ('done' in agent) return Response.json(agent, { status: 401 })
    const waits = takes + FOR_ITS_WORDS, late = AbortSignal.timeout(waits * 1000), until = AbortSignal.any([request.signal, late]), turn = turnOf(Number(request.headers.get('content-length') ?? 0), until)
    if (turn === undefined) return Response.json(full(), { status: 503 })
    server.timeout(request, mayTake())
    let over = (): void => undefined
    try {
      over = await turn
      until.addEventListener('abort', over, { once: true })
      const back = await fetch(to, {
        method: 'POST', body: request.body, signal: until,
        headers: { 'content-type': request.headers.get('content-type') ?? '', authorization: `Bearer ${await proofOf(agent, looksAfter(request, agent))}` },
      })
      const says = Number(back.headers.get(TAKES))
      if (says > 0 && says <= 240) takes = says
      if (back.body === null) over()
      return new Response(back.body && readTo(back.body, over), { status: back.status, headers: { 'content-type': back.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' } })
    } catch { over(); return late.aborted ? Response.json(tooLate(waits), { status: 504 }) : Response.json(lost(), { status: 502 }) }
  }

  /** The page has all that was sent to it, or its way there took it: the next may come. */
  const wentOn = (data: OfSocket): void => { if (data.to?.readyState === WebSocket.OPEN) data.to.send('') }
  const waitsOn = (socket: Bun.ServerWebSocket<OfSocket>): number => socket.getBufferedAmount() + (socket.data.to?.bufferedAmount ?? 0) + 2 * socket.data.signs
  const looksAt = (socket: Bun.ServerWebSocket<OfSocket>): void => {
    if (waitsOn(socket) === 0) return
    let sum = 0, most = socket
    for (const one of open) { sum += waitsOn(one); if (waitsOn(one) > waitsOn(most)) most = one }
    if (sum > limits.waits) most.close()
  }
  const refuses = (socket: Bun.ServerWebSocket<OfSocket>, why: Refused): void => { socket.data.isOver = true; socket.send(JSON.stringify(why)); socket.close() }
  /** Opens the way on, for this agent. What was sent before it is open goes first. */
  const goesOn = async (socket: Bun.ServerWebSocket<OfSocket>, agent: Proven): Promise<void> => {
    const { data } = socket, proof = await proofOf(agent)
    if (!open.has(socket) || data.agent !== agent) return
    const way = data.to = socketWith(to, { authorization: `Bearer ${proof}`, 'passes-on': 'yes' }, false)
    way.onopen = () => { if (data.to !== way) return; data.waiting.forEach(sent => way.send(sent)); data.waiting = [], data.signs = 0 }
    way.onmessage = ({ data: answer }) => {
      if (data.to !== way) return
      socket.send(String(answer), true)
      if (socket.getBufferedAmount() === 0) wentOn(data); else data.isBehind = true, looksAt(socket)
    }
    way.onclose = () => { if (data.to === way) socket.close() }
  }
  /** The first text is a proof: from here on the socket is of the agent it proves, whatever cookie came with it. */
  const proves = async (socket: Bun.ServerWebSocket<OfSocket>, held: string): Promise<void> => {
    const { data } = socket, before = data.to
    data.to = undefined, delete data.agent
    before?.close()
    const agent = await who.by(held)
    if (!open.has(socket)) return
    if ('done' in agent) return refuses(socket, agent)
    data.agent = agent
    await goesOn(socket, agent)
  }
  // Whoever signed out, was stopped, or had a sign-in until now: their sockets close. A page opens them again by itself, and is let in or told why not.
  setInterval(() => { for (const socket of open) if (socket.data.agent !== undefined && who.stands(socket.data.agent) === undefined) socket.close() }, lookedAt).unref()
  const websocket: Bun.WebSocketHandler<OfSocket> = {
    data: {} as OfSocket, backpressureLimit: MAY_WAIT, closeOnBackpressureLimit: true,
    // What goes out on a socket is packed with what it sent before in mind: one answer of a look is much like the last.
    perMessageDeflate: { compress: '16KB', decompress: 'shared' },
    open: socket => {
      const { data } = socket
      const isFull = open.size >= limits.sockets
      open.add(socket)
      if (isFull) return refuses(socket, full())
      if (data.agent !== undefined) return void goesOn(socket, data.agent)
      if (!data.mayProve) return refuses(socket, data.refusal!)
      setTimeout(() => { if (!data.hasBegun && open.has(socket)) data.hasBegun = true, refuses(socket, data.refusal!) }, limits.provesIn).unref()
    },
    drain: socket => {
      const { data } = socket
      if (data.isBehind && socket.getBufferedAmount() === 0) data.isBehind = false, wentOn(data)
    },
    message: (socket, raw) => {
      // An empty text on the way on is the Host's own word. A page's goes on as a blank, which is no message either.
      const { data } = socket, sent = String(raw) || ' '
      if (data.isOver) return
      if (!data.hasBegun) {
        data.hasBegun = true
        const proof = data.mayProve ? A_PROOF.exec(sent)?.[1] : undefined
        if (proof !== undefined) return void proves(socket, proof)
        if (data.refusal !== undefined) return refuses(socket, data.refusal)
      }
      if (data.to?.readyState === WebSocket.OPEN) {
        if (data.to.bufferedAmount > MAY_WAIT) return socket.close()
        data.to.send(sent)
        return looksAt(socket)
      }
      if ((data.signs += sent.length) > MAY_WAIT) return socket.close()
      data.waiting.push(sent)
      looksAt(socket)
    },
    close: socket => { open.delete(socket), socket.data.to?.close() },
  }
  return { answers, websocket, mayTake }
}
