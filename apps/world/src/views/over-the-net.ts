// The four messages over HTTP and a socket: the transport of a page and of a terminal. A message is posted, and its answer is what
// comes back. A look that stays open has a socket of its own at the same address: all that is received on it are answers to it, and
// closing it ends it. The requests that stay open share one more: each message on it is answered in its turn, and a request ends when its
// last message is sent again with no `open`. So nothing is sent beside the messages and the answers.

import { type Answer, type LookMessage, type Message, type RequestMessage, checkAnswer } from '@leitbild/scenario'
import type { Transport } from './client.ts'

type Opened = ReturnType<Transport['open']>

const answerIn = (text: string): Answer => {
  let x: unknown
  try { x = JSON.parse(text) } catch { throw new Error('what came back is no answer') }
  const read = checkAnswer(x)
  if (read.faults !== undefined) throw new Error(`what came back is no answer: ${read.faults.map(fault => `${fault.in}: ${fault.why}`).join('; ')}`)
  return read.data
}

/** `address`: where messages are posted; a look that stays open is held on a socket at the same address. `proof`: who the agent is,
 *  for a program (83). A page has none to say: its browser holds it, and adds it by itself. */
export const overTheNet = (address: string, proof?: string): Transport => {
  const opened = (): WebSocket => {
    // Bun opens a socket with headers; the types of a browser's sockets do not say so.
    const at = address.replace(/^http/, 'ws')
    return proof === undefined ? new WebSocket(at) : new WebSocket(at, { headers: { authorization: `Bearer ${proof}` } } as unknown as string[])
  }
  type Held = { readonly begins: () => void; readonly lost: (why: string) => void }
  type Requests = { readonly socket: WebSocket; readonly waits: ((answer: Answer) => void)[]; readonly held: Set<Held> }
  // The one socket for requests stands open for as long as anything is open, so that a hand's first move waits for no way to be opened.
  let requests: Requests | undefined, count = 0
  const forRequests = (): Requests => {
    if (requests !== undefined && requests.socket.readyState <= WebSocket.OPEN) return requests
    const socket = opened(), one: Requests = { socket, waits: [], held: new Set() }
    let why = 'the way to the server is lost'
    socket.onopen = () => { for (const each of one.held) each.begins() }
    socket.onmessage = ({ data }) => {
      let answer: Answer
      try { answer = answerIn(String(data)) } catch (failure) { why = failure instanceof Error ? failure.message : String(failure); return socket.close() }
      one.waits.shift()?.(answer)
    }
    socket.onclose = () => { if (requests === one) requests = undefined; for (const each of [...one.held]) each.lost(why) }
    return requests = one
  }
  const more = (): void => { count += 1, forRequests() }
  const less = (): void => { if ((count -= 1) === 0) requests?.socket.close(), requests = undefined }

  const look = (message: LookMessage, told: (answer: Answer) => void, broken: (why: string) => void): Opened => {
    const socket = opened()
    let over = false
    const ends = (why?: string): void => {
      if (over) return
      over = true, socket.close(), less()
      if (why !== undefined) broken(why)
    }
    socket.onopen = () => socket.send(JSON.stringify(message))
    socket.onmessage = ({ data }) => {
      if (over) return
      let answer: Answer
      try { answer = answerIn(String(data)) } catch (failure) { return ends(failure instanceof Error ? failure.message : String(failure)) }
      told(answer)
    }
    socket.onclose = () => ends('the way to the server is lost')
    more()
    return { send: () => undefined, close: () => ends() }
  }
  const request = (message: RequestMessage, told: (answer: Answer) => void, broken: (why: string) => void): Opened => {
    more()
    const { socket, waits, held } = forRequests()
    // `isSent`: the server has it, or will. `isThere`: it was not refused at the first, so there is something to end.
    let over = false, last = message, isSent = false, isThere: boolean | undefined
    const send = (sent: Message, hears: (answer: Answer) => void): void => { waits.push(hears), socket.send(JSON.stringify(sent)) }
    const answered = (answer: Answer): void => { isThere ??= answer.done; if (!over) told(answer) }
    const one: Held = {
      // The last one not sent yet goes when the socket is open: of a request that is held only the newest data count.
      begins: () => { isSent = true, send(last, answered) },
      lost: why => { if (over) return; over = true, held.delete(one), less(), broken(why) },
    }
    held.add(one)
    if (socket.readyState === WebSocket.OPEN) one.begins()
    return {
      send: again => { if (over) return; last = again; if (isSent && socket.readyState === WebSocket.OPEN) send(again, answered) },
      close: () => {
        if (over) return
        over = true, held.delete(one)
        const { open: _open, ...ended } = last
        if (isSent && isThere !== false && socket.readyState === WebSocket.OPEN) send(ended, () => undefined)
        less()
      },
    }
  }
  return {
    send: async (message: Message) => answerIn(await (await fetch(address, {
      method: 'POST', headers: { 'content-type': 'application/json', ...(proof === undefined ? {} : { authorization: `Bearer ${proof}` }) }, body: JSON.stringify(message),
    })).text()),
    open: (message, told, broken) => (message.do === 'request' ? request(message, told, broken) : look(message, told, broken)),
  }
}

/** The two ports beside the transport, for a page and for a terminal. */
export const ofThisProgram = {
  wait: (seconds: number): Promise<void> => new Promise(done => setTimeout(done, seconds * 1000)),
  // Not `randomUUID`: a browser has it on a safe address only, and a page on a home network has none.
  newName: (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join(''),
}
