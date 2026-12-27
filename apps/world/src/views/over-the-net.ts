// The four messages over HTTP and a socket: the transport of a page and of a terminal. A message is posted, and its answer is what
// comes back. What stays open, a look or a request, has a socket of its own at the same address: its message is the first sent on it,
// all that is received on it are answers to it, and closing it ends it. So nothing is sent beside the messages and the answers.

import { type Answer, type Message, checkAnswer } from '@leitbild/scenario'
import type { Transport } from './client.ts'

const answerIn = (text: string): Answer => {
  let x: unknown
  try { x = JSON.parse(text) } catch { throw new Error('what came back is no answer') }
  const read = checkAnswer(x)
  if (read.faults !== undefined) throw new Error(`what came back is no answer: ${read.faults.map(fault => `${fault.in}: ${fault.why}`).join('; ')}`)
  return read.data
}

/** `address`: where messages are posted; a look that stays open is held on a socket at the same address. `proof`: who the agent is,
 *  for a program (83). A page has none to say: its browser holds it, and adds it by itself. */
export const overTheNet = (address: string, proof?: string): Transport => ({
  send: async (message: Message) => answerIn(await (await fetch(address, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(proof === undefined ? {} : { authorization: `Bearer ${proof}` }) }, body: JSON.stringify(message),
  })).text()),
  open: (message, told, broken) => {
    // Bun opens a socket with headers; the types of a browser's sockets do not say so.
    const at = address.replace(/^http/, 'ws'), socket = proof === undefined ? new WebSocket(at) : new WebSocket(at, { headers: { authorization: `Bearer ${proof}` } } as unknown as string[])
    let over = false
    const ends = (why?: string): void => {
      if (over) return
      over = true
      socket.close()
      if (why !== undefined) broken(why)
    }
    // The last one not sent yet goes when the socket is open: of a request that is held only the newest data count.
    let next: Message | undefined = message
    socket.onopen = () => { socket.send(JSON.stringify(next)); next = undefined }
    socket.onmessage = ({ data }) => {
      if (over) return
      let answer: Answer
      try { answer = answerIn(String(data)) } catch (failure) { return ends(failure instanceof Error ? failure.message : String(failure)) }
      told(answer)
    }
    socket.onclose = () => ends('the way to the server is lost')
    return {
      send: again => { if (next !== undefined) next = again; else if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(again)) },
      close: () => ends(),
    }
  },
})

/** The two ports beside the transport, for a page and for a terminal. */
export const ofThisProgram = {
  wait: (seconds: number): Promise<void> => new Promise(done => setTimeout(done, seconds * 1000)),
  // Not `randomUUID`: a browser has it on a safe address only, and a page on a home network has none.
  newName: (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join(''),
}
