// The four messages at one path: /messages.
// What is answered once is the body of a POST, and its answer is the body that comes back. What stays open has a socket of its own, at
// the same path: the first that is sent on it is the look or the request with `"open": true`, and every text that comes back is one
// answer. An open request is sent again on its socket, with the same `once` and other data. When the socket closes, what it held open ends.

import { type Answer, type Proven, type Refused, no } from '@leitbild/scenario'
import type { Sessions } from './sessions.ts'

export type ServerGiven = {
  readonly sessions: Sessions
  /** Who sent this, by the proof that came with it. Of a socket it is checked when the socket opens, and holds for as long as that is open. */
  readonly whoIs: (request: Request) => Promise<Proven | Refused>
  readonly host: string
  readonly port: number
  /** How many signs a message may have, and how many may wait to be sent on one socket. */
  readonly request: number
  readonly behind: number
  /** How many sockets one agent may have open. */
  readonly sockets: number
  readonly tell: (words: string) => void
}
/** `refused`: it was one too many, and is told so and closed. `holds`: what the socket holds open, once that was sent: a look, or a request by its `once`. */
type OfSocket = { readonly who: Proven; readonly gone: AbortController; readonly refused?: Refused; holds?: { readonly do: unknown; readonly once: unknown } }

export const MESSAGES = '/messages'
/** For how many real seconds an answer may take. Whoever passes messages on waits for 60. */
const ANSWERS_WITHIN = 60

export const serve = (given: ServerGiven): Bun.Server<OfSocket> => {
  const { sessions, whoIs, request: most, tell } = given, open = new Map<string, number>()
  const agentOf = ({ who }: OfSocket): string => `${who.sort} ${who.name}`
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
  /** Whether a message belongs on this socket: the first opens what it holds, and only an open request is sent again. */
  const wrongHere = (socket: OfSocket, message: unknown): Refused | undefined => {
    const sent = (typeof message === 'object' && message !== null ? message : {}) as { readonly do?: unknown; readonly once?: unknown; readonly open?: unknown }, { holds } = socket
    if (holds === undefined) {
      if (sent.open !== true) return no('message', 'A socket is for one look or request that stays open, and this does not say "open".', 'Send it with POST, or with "open": true.')
      socket.holds = { do: sent.do, once: sent.once }
      return undefined
    }
    return holds.do === 'request' && sent.do === 'request' && sent.once === holds.once ? undefined
      : no('message', 'This socket already holds something else open.', 'Open one socket for each look and each request that stays open.')
  }
  return Bun.serve<OfSocket>({
    hostname: given.host, port: given.port, maxRequestBodySize: 4 * most, idleTimeout: ANSWERS_WITHIN,
    fetch: async (request, server) => {
      if (new URL(request.url).pathname !== MESSAGES) return new Response('There is nothing here.', { status: 404 })
      const opens = request.headers.get('upgrade')?.toLowerCase() === 'websocket'
      if (!opens && (request.method !== 'POST' || !request.headers.get('content-type')?.startsWith('application/json')))
        return Response.json(no('message', 'A message is sent as JSON with POST, or over a socket.', 'Send POST with the content type application/json.'), { status: 405, headers: { allow: 'POST' } })
      const who = await whoIs(request)
      if ('done' in who) return Response.json(who, { status: 401 })
      if (opens) {
        const data = { who, gone: new AbortController() }, over = (open.get(agentOf(data)) ?? 0) >= given.sockets
        // A page cannot read why a socket was not opened: so it is opened, told the refusal, and closed.
        const refused = over ? { refused: no('limit', `An agent has at most ${given.sockets} sockets open.`, 'Close one, or look once and send "since".') } : {}
        return server.upgrade(request, { data: { ...data, ...refused } }) ? undefined : new Response('No socket was opened.', { status: 400 })
      }
      const read = readFrom(await request.text())
      return Response.json('done' in read ? read : await answerTo(who, read.message))
    },
    websocket: {
      data: {} as OfSocket, maxPayloadLength: 4 * most, backpressureLimit: given.behind, closeOnBackpressureLimit: true,
      open: socket => {
        const { refused } = socket.data, by = agentOf(socket.data)
        open.set(by, (open.get(by) ?? 0) + 1)
        if (refused !== undefined) socket.send(JSON.stringify(refused)), socket.close()
      },
      message: async (socket, raw) => {
        if (socket.data.refused !== undefined) return
        const { who, gone } = socket.data, sends = (answer: Answer): void => { if (!gone.signal.aborted) socket.send(JSON.stringify(answer)) }
        const read = readFrom(String(raw)), not = 'done' in read ? read : wrongHere(socket.data, read.message)
        if ('done' in read || not !== undefined) return sends(not!)
        // The first answer is whole and goes first; what comes meanwhile waits for it.
        let early: Answer[] | undefined = []
        sends(await answerTo(who, read.message, answer => { if (early === undefined) sends(answer); else early.push(answer) }, gone.signal))
        const waited = early
        early = undefined
        waited.forEach(sends)
      },
      close: socket => {
        const by = agentOf(socket.data), left = open.get(by)! - 1
        if (left > 0) open.set(by, left); else open.delete(by)
        socket.data.gone.abort()
      },
    },
  })
}
