// The four messages over HTTP, and what stays open over a socket, at one path: /messages.
// Over HTTP a message is the body of a POST, and its answer is the body that comes back. Over a socket an agent sends the same messages,
// one after the other; the server counts them from 1, and every sending back is {"count", "message", "answer"}: `count` counts the
// sendings of this socket, `message` says which message it answers. A message that stays open is answered again and again. A view that
// finds a gap in `count`, or whose socket broke, opens its look anew and is told everything first. Several looks, one from each role an
// agent has taken, share one socket.

import type { Answer, Refused } from '@leitbild/scenario'
import type { Agent, WhoIs } from './let-in.ts'
import type { Sessions } from './sessions.ts'

export type ServerGiven = {
  readonly sessions: Sessions
  readonly whoIs: WhoIs
  /** The key that proofs are checked with. */
  readonly key: CryptoKey
  readonly host: string
  readonly port: number
  /** How many signs a message may have, and how many may wait to be sent on one socket. */
  readonly request: number
  readonly behind: number
  readonly tell: (words: string) => void
}
export type Sending = { readonly count: number; readonly message: number; readonly answer: Answer }
type OfSocket = { readonly who: Agent; readonly gone: AbortController; messages: number; count: number }

export const MESSAGES = '/messages'
const no = (because: Refused['because'], why: string, instead: string): Refused => ({ done: false, why, instead, because })

export const serve = (given: ServerGiven): Bun.Server<OfSocket> => {
  const { sessions, whoIs, key, request: most, tell } = given
  /** One message as text: too long, it is not read; no JSON, it is not understood. What fails here is told, and the agent learns only that it did. */
  const answerTo = async (who: Agent, raw: string, told?: (answer: Answer) => void, until?: AbortSignal): Promise<Answer> => {
    if (raw.length > most) return no('limit', `A message has at most ${most} signs, and this one has ${raw.length}.`, 'Send less at once.')
    let message: unknown
    try { message = JSON.parse(raw) } catch { return no('message', 'The message is not JSON.', 'Send one of the four messages, as the guide writes them.') }
    try { return await sessions.send(who, message, told, until) }
    catch (failure) {
      tell(`a message of ${who.sort} ${who.name} failed: ${failure instanceof Error ? failure.stack : String(failure)}`)
      return no('server', 'The server failed while it carried this out.', 'Look at what is so now, then send it again, with the same "once" if it had one.')
    }
  }
  return Bun.serve<OfSocket>({
    hostname: given.host, port: given.port, maxRequestBodySize: 4 * most,
    fetch: async (request, server) => {
      if (new URL(request.url).pathname !== MESSAGES) return new Response('There is nothing here.', { status: 404 })
      const opens = request.headers.get('upgrade')?.toLowerCase() === 'websocket'
      if (!opens && (request.method !== 'POST' || !request.headers.get('content-type')?.startsWith('application/json')))
        return Response.json(no('message', 'A message is sent as JSON with POST, or over a socket.', 'Send POST with the content type application/json.'), { status: 405, headers: { allow: 'POST' } })
      const who = await whoIs(request, key)
      if ('done' in who) return Response.json(who, { status: 401 })
      if (!opens) return Response.json(await answerTo(who, await request.text()))
      const data: OfSocket = { who, gone: new AbortController(), messages: 0, count: 0 }
      return server.upgrade(request, { data }) ? undefined : new Response('No socket was opened.', { status: 400 })
    },
    websocket: {
      data: {} as OfSocket, maxPayloadLength: 4 * most, backpressureLimit: given.behind, closeOnBackpressureLimit: true,
      message: async (socket, raw) => {
        const { who, gone } = socket.data, message = socket.data.messages += 1, early: Answer[] = []
        const sends = (answer: Answer): void => { if (!gone.signal.aborted) socket.send(JSON.stringify({ count: socket.data.count += 1, message, answer } satisfies Sending)) }
        // The first answer is whole and goes first; what comes meanwhile waits for it.
        let first = true
        sends(await answerTo(who, String(raw), answer => { if (first) early.push(answer); else sends(answer) }, gone.signal))
        first = false
        early.forEach(sends)
      },
      close: socket => { socket.data.gone.abort() },
    },
  })
}
