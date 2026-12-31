// The Host's way to the assistant's app: what a page asks at /ais (AIs in roles) or at /conversations (the assistant, beside a session or outside of any), also
// what stands behind "?", is passed on, and what comes back is given to the page. Each address is there only where it is switched on.
// The page sends its cookie, which that program never sees: the Host makes a proof of it for this one time, as for a message.

import { makeProof } from '@leitbild/scenario'
import { type WhoComes, refused } from './visitor.ts'

export const AIS = '/ais', CONVERSATIONS = '/conversations'
/** How long the proof holds, in milliseconds: with it that program lets the AI in here and looks at the session, all within this one request. */
const PROOF_HOLDS = 60_000
/** How many seconds an answer may take. */
const ANSWER_TAKES = 60

/** `to`: where that program answers, as `http://127.0.0.1:3000`. `at`: the address, there as here. */
export const createPassToApp = (given: { readonly to: string; readonly at: string; readonly who: WhoComes; readonly signing: CryptoKey; readonly now?: () => number }) => {
  const { at, who, signing, now = Date.now } = given
  return async (request: Request, server: Pick<Bun.Server<unknown>, 'timeout'>): Promise<Response> => {
    if (!['GET', 'POST', 'DELETE'].includes(request.method)) return Response.json(refused(`${at} is asked with GET, POST or DELETE.`, 'Send one of these.', 'message'), { status: 405, headers: { allow: 'GET, POST, DELETE' } })
    const agent = await who.comes(request)
    if ('done' in agent) return Response.json(agent, { status: 401 })
    server.timeout(request, ANSWER_TAKES + 5)
    try {
      const back = await fetch(new URL(at + new URL(request.url).search, given.to), {
        method: request.method, ...(request.method === 'GET' ? {} : { body: await request.text() }), signal: AbortSignal.any([request.signal, AbortSignal.timeout(ANSWER_TAKES * 1000)]),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${await makeProof(agent, now() + PROOF_HOLDS, signing)}` },
      })
      return new Response(back.body, { status: back.status, headers: { 'content-type': back.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' } })
    } catch { return Response.json(refused(`The program behind ${at} does not answer.`, 'Look what is there, then ask again.', 'server'), { status: 502 }) }
  }
}
