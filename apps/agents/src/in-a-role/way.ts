// The way of one AI to the server of the sessions: one message and its answer, and a look that stays open on a socket of its own.
// The proof of who the AI is goes with each; no message says it (83).

import type { Answer, LookMessage } from '@leitbild/scenario'

export type Way = {
  /** One message, and its answer. It fails where no answer came: a refusal is an answer. */
  send(message: unknown, until?: AbortSignal): Promise<Answer>
  /** A look that stays open (92): `told` is given the first answer and each one after it. `broken` is called once, where the way is
   *  lost; after what it gives was called, neither is. */
  open(message: LookMessage, told: (answer: Answer) => void, broken: (why: string) => void): () => void
}

/** How many real seconds are waited for an answer. That server says itself when one takes too long, after 240 at the latest (`answerTakes` there): here only
 *  a server that says nothing at all is given up. */
const ANSWER_TAKES = 250

/** `address`: where that server takes messages, as `http://127.0.0.1:4583/messages`. */
export const wayTo = (address: string, proof: string): Way => {
  const authorization = `Bearer ${proof}`
  return {
    send: async (message, until) => {
      const back = await fetch(address, {
        method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify(message),
        signal: AbortSignal.any([AbortSignal.timeout(ANSWER_TAKES * 1000), ...(until === undefined ? [] : [until])]),
      })
      // The Host says by these that the server of the sessions did not answer it: whether the message was carried out nobody knows.
      if (back.status === 502 || back.status === 503) throw new Error(`the server of the sessions did not answer: ${back.status}`)
      return await back.json() as Answer
    },
    open: (message, told, broken) => {
      // Bun opens a socket with headers; the type of a browser's socket does not say so.
      const socket = new WebSocket(address.replace(/^http/, 'ws'), { headers: { authorization } } satisfies Bun.WebSocketOptions as unknown as string[])
      let isOver = false
      const ends = (why?: string): void => {
        if (isOver) return
        isOver = true
        socket.close()
        if (why !== undefined) broken(why)
      }
      socket.onopen = () => socket.send(JSON.stringify(message))
      socket.onmessage = ({ data }) => { if (!isOver) told(JSON.parse(String(data)) as Answer) }
      socket.onerror = () => ends('the server of the sessions was not reached')
      socket.onclose = () => ends('the server of the sessions closed the socket')
      return () => ends()
    },
  }
}
