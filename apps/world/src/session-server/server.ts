// The four messages at one path: /messages. Beside them /health says that the server runs, and the files of the map lie under /views/map/.
// What is answered once is the body of a POST, and its answer is the body that comes back. What stays open goes over a socket, at the
// same path, and every text that comes back is one answer. A look with `"open": true` has a socket of its own. Another socket carries
// requests, as many as are sent, open or not: each is answered in the order they came. An open one is sent again with the same `once`
// and other data, and ends when it is sent so with no `open`; then, or beside it, the next goes on the same socket. When a socket
// closes, what it held open ends.
// What goes out on a socket is packed for everybody who asks for that when it opens (permessage-deflate, as every browser does).
// Whoever passes answers on says so with the header `passes-on`, and after each answer sends an empty text once it went on: only then is
// it sent the next. So a slow page behind it is seen here, and its look is sent less often. With `came-from` it says for which address.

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
  /** How many signs a message may have, how many an answer of a session, and how many may wait to be sent on one socket. */
  readonly request: number
  readonly answer: number
  readonly behind: number
  /** How many sockets one agent may have open, and how many one address. */
  readonly sockets: number
  readonly socketsOfAddress: number
  readonly tell: (words: string) => void
  /** The files of the map, for whoever asks: with no proof, as they are the same for everybody. */
  readonly map: (request: Request) => Promise<Response>
}
/** `refused`: it was one too many, and is told so and closed. `isFor`: what the first message on it was. `last`: the request that is carried out.
 *  `isPassedOn`: whoever opened it passes answers on, and `isOnItsWay`: it has not said yet that the last one went on. */
type OfSocket = { readonly who: Proven; readonly from?: string | undefined; readonly isPassedOn: boolean; isOnItsWay?: boolean; sends?: Sends; readonly gone: AbortController; readonly refused?: Refused; isFor?: 'look' | 'request'; last?: Promise<void> }

export const MESSAGES = '/messages'
/** The address a message came from. What comes from this machine says it in a header, as the Host does; where it says nothing, it is a program of
 *  this machine itself, and no address is counted. What comes from elsewhere is its own address, whatever it says. */
const cameFrom = (request: Request, server: Bun.Server<OfSocket>): string | undefined => {
  const socket = server.requestIP(request)?.address ?? 'unknown'
  return socket === '::1' || /^(::ffff:)?127\./i.test(socket) ? request.headers.get('came-from')?.slice(0, 64) || undefined : socket
}
/** For how many real seconds an answer may take. Whoever passes messages on waits for 60. */
const ANSWERS_WITHIN = 60
/** What goes out on a socket is packed with what it sent before in mind, as far back as this: one answer of a look is much like the last. */
const PACKED = { compress: '16KB', decompress: 'shared' } as const

export const serve = (given: ServerGiven): Bun.Server<OfSocket> => {
  const { sessions, whoIs, request: most, tell } = given, open = new Map<string, number>()
  /** Under what a socket is counted: its agent, and its address where there is one. */
  const countedAs = ({ who, from }: OfSocket): readonly string[] => [`${who.sort} ${who.name}`, ...(from === undefined ? [] : [`from ${from}`])]
  /** The text of a message: too long, it is not read; no JSON, it is not understood. */
  const readFrom = (raw: string): { readonly message: unknown } | Refused => {
    if (raw.length > most) return no('limit', `A message has at most ${most} signs, and this one has ${raw.length}.`, 'Send less at once.')
    try { return { message: JSON.parse(raw) } } catch { return no('message', 'The message is not JSON.', 'Send one of the four messages, as the guide writes them.') }
  }
  /** What fails here is told to whoever runs the server, and the agent learns only that it did. */
  const answerTo = async ({ who, from }: Pick<OfSocket, 'who' | 'from'>, message: unknown, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer> => {
    try { return await sessions.send(who, message, told, until, from) }
    catch (failure) {
      tell(`a message of ${who.sort} ${who.name} failed: ${failure instanceof Error ? failure.stack : String(failure)}`)
      return no('server', 'The server failed while it carried this out.', 'Look at what is so now, then send it again, with the same "once" if it had one.')
    }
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
    hostname: given.host, port: given.port, maxRequestBodySize: 4 * most, idleTimeout: ANSWERS_WITHIN,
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
      const from = cameFrom(request, server)
      if (opens) {
        const data = { who, from, isPassedOn: request.headers.get('passes-on') === 'yes', gone: new AbortController() }, [ofAgent, ofAddress] = countedAs(data).map(by => open.get(by) ?? 0)
        // A page cannot read why a socket was not opened: so it is opened, told the refusal, and closed.
        const instead = 'Close one, or look once and send "since".', refused = ofAgent! >= given.sockets ? { refused: no('limit', `An agent has at most ${given.sockets} sockets open.`, instead) }
          : (ofAddress ?? 0) >= given.socketsOfAddress ? { refused: no('limit', `From one address at most ${given.socketsOfAddress} sockets are open. Others who come from yours count too.`, instead) } : {}
        return server.upgrade(request, { data: { ...data, ...refused } }) ? undefined : new Response('No socket was opened.', { status: 400 })
      }
      const read = readFrom(await request.text())
      return Response.json('done' in read ? read : await answerTo({ who, from }, read.message))
    },
    websocket: {
      data: {} as OfSocket, maxPayloadLength: 4 * most, backpressureLimit: given.behind, closeOnBackpressureLimit: true, perMessageDeflate: PACKED,
      open: socket => {
        const { refused } = socket.data
        for (const by of countedAs(socket.data)) open.set(by, (open.get(by) ?? 0) + 1)
        if (refused !== undefined) return socket.send(JSON.stringify(refused)), socket.close()
        socket.data.sends = sendsOn({
          isFree: () => !socket.data.isOnItsWay && socket.getBufferedAmount() === 0,
          send: text => { socket.data.isOnItsWay = socket.data.isPassedOn; socket.send(text, true) },
          answer: given.answer, behind: given.behind, close: () => socket.close(),
        })
      },
      drain: socket => socket.data.sends?.goOn(),
      message: async (socket, raw) => {
        if (socket.data.refused !== undefined) return
        const { gone, isPassedOn } = socket.data
        if (isPassedOn && raw.length === 0) { socket.data.isOnItsWay = false; return socket.data.sends!.goOn() }
        const sends = (answer: Answer, later = false): void => { if (!gone.signal.aborted) socket.data.sends!.tell(answer, later) }
        const read = readFrom(String(raw)), not = 'done' in read ? read : wrongHere(socket.data, read.message)
        if (socket.data.isFor === 'request') {
          // Also what is refused here is answered in its turn: by the order alone the page knows which answer is whose.
          const before = socket.data.last
          return socket.data.last = (async () => { await before; sends('done' in read ? read : not ?? await answerTo(socket.data, read.message, () => undefined, gone.signal)) })()
        }
        if ('done' in read || not !== undefined) return sends(not!)
        // The first answer is whole and goes first; what comes meanwhile waits for it.
        let early: Answer[] | undefined = []
        sends(await answerTo(socket.data, read.message, answer => { if (early === undefined) sends(answer, true); else early.push(answer) }, gone.signal))
        const waited = early
        early = undefined
        for (const answer of waited) sends(answer, true)
      },
      close: socket => {
        for (const by of countedAs(socket.data)) { const left = open.get(by)! - 1; if (left > 0) open.set(by, left); else open.delete(by) }
        socket.data.gone.abort()
      },
    },
  })
}
