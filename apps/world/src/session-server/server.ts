// The four messages at one path: /messages. Beside them /health says that the server runs, and the files of the map lie under /views/map/.
// What is answered once is the body of a POST, and its answer is the body that comes back. What stays open goes over a socket, at the
// same path, and every text that comes back is one answer. A look with `"open": true` has a socket of its own. Another socket carries
// requests, as many as are sent, open or not: each is answered in the order they came. An open one is sent again with the same `once`
// and other data, and ends when it is sent so with no `open`; then, or beside it, the next goes on the same socket. When a socket
// closes, what it held open ends.
// What goes out on a socket is packed for everybody who asks for that when it opens (permessage-deflate, as every browser does).
// Whoever passes answers on says so with the header `passes-on`, and after each answer sends an empty text once it went on: only then is
// it sent the next. So a slow page behind it is seen here, and its look is sent less often.

import { type Answer, type Proven, type Refused, no } from '@leitbild/scenario'
import { type Sends, sendsOn } from './less-often.ts'
import type { Sessions } from './sessions.ts'
import { MAP } from '../views/map-files.ts'

export type ServerGiven = {
  readonly sessions: Sessions
  /** Who sent this, by the proof that came with it. Of a socket it is checked when the socket opens, and holds for as long as that is open. */
  readonly whoIs: (request: Request) => Promise<Proven | Refused>
  readonly host: string
  readonly port: number
  /** How many signs a message may have (undefined: that limit is switched off), how many an answer of a session, and how many may wait to be sent on one socket. */
  readonly request: number | undefined
  readonly answer: number
  readonly behind: number
  /** For how many real seconds a message sent with POST may be answered (`limits.ts`). */
  readonly answerTakes: number
  readonly tell: (words: string) => void
  /** The files of the map, for whoever asks: with no proof, as they are the same for everybody. */
  readonly map: (request: Request) => Promise<Response>
}
/** `isFor`: what the first message on it was. `last`: the request that is carried out.
 *  `isPassedOn`: whoever opened it passes answers on, and `isOnItsWay`: it has not said yet that the last one went on. */
type OfSocket = { readonly who: Proven; readonly isPassedOn: boolean; isOnItsWay?: boolean; sends?: Sends; readonly gone: AbortController; isFor?: 'look' | 'request'; last?: Promise<void> }

export const MESSAGES = '/messages'
/** The header that says with each answer for how many real seconds one may take: whoever passes messages on waits that long, and a little. */
export const TAKES = 'answer-takes'
/** So many more real seconds the way stays open, for the words that it took too long. */
const FOR_THE_WORDS = 10
/** The bytes one message has at most, whatever the limits say: it is read whole. */
const MOST_BYTES = 128 * 1024 * 1024
/** What goes out on a socket is packed with what it sent before in mind, as far back as this: one answer of a look is much like the last. */
const PACKED = { compress: '16KB', decompress: 'shared' } as const

export const serve = (given: ServerGiven): Bun.Server<OfSocket> => {
  const { sessions, whoIs, request: most = Infinity, tell } = given, mostBytes = Math.min(4 * most, MOST_BYTES)
  /** The text of a message: too long, it is not read; no JSON, it is not understood. */
  const readFrom = (raw: string): { readonly message: unknown } | Refused => {
    if (raw.length > most) return no('limit', `A message has at most ${most} signs, and this one has ${raw.length}.`, 'Send less at once.')
    try { return { message: JSON.parse(raw) } } catch { return no('message', 'The message is not JSON.', 'Send one of the four messages, as the guide writes them.') }
  }
  /** What fails here is told to whoever runs the server, and the agent learns only that it did. */
  const answerTo = async (who: Proven, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer> => {
    try { return await sessions.send(who, message, told, until) }
    catch (failure) {
      tell(`a message of ${who.sort} ${who.name} failed: ${failure instanceof Error ? failure.stack : String(failure)}`)
      return no('server', 'The server failed while it carried this out.', 'Look at what is so now, then send it again, with the same "once" if it had one.')
    }
  }
  /** The answer, or after its time the words that there is none: what was sent is not taken back, and may still be carried out. */
  const inTime = async (who: Proven, message: unknown): Promise<Answer> => {
    let clock: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<Answer>(gives => { clock = setTimeout(() => {
      tell(`a message of ${who.sort} ${who.name} was not answered within ${given.answerTakes} seconds`)
      gives(no('limit', `No answer was there within ${given.answerTakes} seconds, the most one may take on this server. What was requested may still be carried out.`, 'Look at what is so now. If it was not done, send it again, with the same "once" if it had one.'))
    }, given.answerTakes * 1000) })
    try { return await Promise.race([answerTo(who, message), late]) } finally { clearTimeout(clock) }
  }
  /** Whether a message belongs on this socket: the first says whether it is for one look or for requests. An answer does not say which
   *  message it is of, so what an open look is told and the answers to requests never share one. */
  const wrongHere = (socket: OfSocket, message: unknown): Refused | undefined => {
    const sent = (typeof message === 'object' && message !== null ? message : {}) as { readonly do?: unknown; readonly open?: unknown }
    if (socket.isFor === undefined) {
      if (sent.do !== 'request' && sent.open !== true) return no('message', 'A socket is for a look that stays open or for requests, and this is neither.', 'Send it with POST, or a look with "open": true.')
      if (sent.do === 'look' || sent.do === 'request') socket.isFor = sent.do
      return undefined
    }
    return socket.isFor === 'request' && sent.do === 'request' ? undefined
      : no('message', socket.isFor === 'look' ? 'This socket holds a look open.' : 'This socket is for requests.', 'Open one socket for each look that stays open, and another for requests.')
  }
  return Bun.serve<OfSocket>({
    hostname: given.host, port: given.port, maxRequestBodySize: mostBytes, idleTimeout: Math.ceil(given.answerTakes) + FOR_THE_WORDS,
    fetch: async (request, server) => {
      const { pathname } = new URL(request.url)
      if (pathname === '/health') return Response.json({ status: 'ok' })
      if (pathname.startsWith(MAP)) return given.map(request)
      if (pathname !== MESSAGES) return new Response('There is nothing here.', { status: 404 })
      const opens = request.headers.get('upgrade')?.toLowerCase() === 'websocket'
      if (!opens && (request.method !== 'POST' || !request.headers.get('content-type')?.startsWith('application/json')))
        return Response.json(no('message', 'A message is sent as JSON with POST, or over a socket.', 'Send POST with the content type application/json.'), { status: 405, headers: { allow: 'POST' } })
      const who = await whoIs(request)
      if ('done' in who) return Response.json(who, { status: 401 })
      if (opens) {
        return server.upgrade(request, { data: { who, isPassedOn: request.headers.get('passes-on') === 'yes', gone: new AbortController() } }) ? undefined : new Response('No socket was opened.', { status: 400 })
      }
      const read = readFrom(await request.text())
      return Response.json('done' in read ? read : await inTime(who, read.message), { headers: { [TAKES]: String(given.answerTakes) } })
    },
    websocket: {
      data: {} as OfSocket, maxPayloadLength: mostBytes, backpressureLimit: given.behind, closeOnBackpressureLimit: true, perMessageDeflate: PACKED,
      open: socket => {
        socket.data.sends = sendsOn({
          isFree: () => !socket.data.isOnItsWay && socket.getBufferedAmount() === 0,
          send: text => { socket.data.isOnItsWay = socket.data.isPassedOn; socket.send(text, true) },
          answer: given.answer, behind: given.behind, close: () => socket.close(),
        })
      },
      drain: socket => socket.data.sends?.goOn(),
      message: async (socket, raw) => {
        const { who, gone, isPassedOn } = socket.data
        if (isPassedOn && raw.length === 0) { socket.data.isOnItsWay = false; return socket.data.sends!.goOn() }
        const sends = (answer: Answer, later = false): void => { if (!gone.signal.aborted) socket.data.sends!.tell(answer, later) }
        const read = readFrom(String(raw)), not = 'done' in read ? read : wrongHere(socket.data, read.message)
        if (socket.data.isFor === 'request') {
          // Also what is refused here is answered in its turn: by the order alone the page knows which answer is whose.
          const before = socket.data.last
          return socket.data.last = (async () => { await before; sends('done' in read ? read : not ?? await answerTo(who, read.message, () => undefined, gone.signal)) })()
        }
        if ('done' in read || not !== undefined) return sends(not!)
        // The first answer is whole and goes first; what comes meanwhile waits for it.
        let early: Answer[] | undefined = []
        sends(await answerTo(who, read.message, answer => { if (early === undefined) sends(answer, true); else early.push(answer) }, gone.signal))
        const waited = early
        early = undefined
        for (const answer of waited) sends(answer, true)
      },
      close: socket => socket.data.gone.abort(),
    },
  })
}
