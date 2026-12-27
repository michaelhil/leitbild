// The Host's way to the program that runs AIs in roles: what a page asks at /ais is passed on, and what comes back is given to the page.
// The page sends its cookie, which that program never sees: the Host makes a proof of it for this one time, as for a message.

import { type ProofKeys, makeProof } from '@leitbild/scenario'
import { refused, whoComes } from './visitor.ts'

export const AIS = '/ais'
/** How long the proof holds, in milliseconds: with it that program lets the AI in here and looks at the session, all within this one request. */
const PROOF_HOLDS = 60_000
/** How many seconds an answer may take. */
const ANSWER_TAKES = 60

/** `to`: where that program answers, as `http://127.0.0.1:3000`. */
export const createPassAIs = (given: { readonly to: string; readonly keys: ProofKeys; readonly now?: () => number }) => {
  const { keys, now = Date.now } = given, to = new URL(AIS, given.to)
  return async (request: Request, server: Pick<Bun.Server<unknown>, 'timeout'>): Promise<Response> => {
    if (!['GET', 'POST', 'DELETE'].includes(request.method)) return Response.json(refused(`${AIS} is asked with GET, POST or DELETE.`, 'Send one of these.', 'message'), { status: 405, headers: { allow: 'GET, POST, DELETE' } })
    const agent = await whoComes(request, keys.checking, now())
    if ('done' in agent) return Response.json(agent, { status: 401 })
    server.timeout(request, ANSWER_TAKES + 5)
    try {
      const back = await fetch(to, {
        method: request.method, ...(request.method === 'GET' ? {} : { body: await request.text() }), signal: AbortSignal.any([request.signal, AbortSignal.timeout(ANSWER_TAKES * 1000)]),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${await makeProof(agent, now() + PROOF_HOLDS, keys.signing)}` },
      })
      return new Response(back.body, { status: back.status, headers: { 'content-type': back.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' } })
    } catch { return Response.json(refused('The program that runs the AIs does not answer.', 'Look which AIs are there, then ask again.', 'server'), { status: 502 }) }
  }
}
