// Who a browser is here, and what the person at it calls themselves:
//
//   GET  /letting-in/me    the name, and what the person calls themselves
//   POST /letting-in/me    {"called": "Kari"}, or {"called": ""} for nothing. Others in a session read it. Nobody checks it, and it lets nobody in
//   POST /letting-in/out   this browser forgets who it is. A visitor cannot come back under the same name: nothing else says that they are the same
//
// All of it is the browser's own: a proof that a program or a page holds itself changes nothing here.

import { type ProofKeys, type Refused, isCalled } from '@leitbild/scenario'
import { comesAgain } from './held-proof.ts'
import { answer, cookieWith } from './letting-in.ts'
import { COOKIE, cookieOf, fromAnotherSite, fromElsewhere, refused } from './visitor.ts'

export const ME = '/letting-in/me', OUT = '/letting-in/out'

export const createMe = (keys: ProofKeys, now: () => number = Date.now) => async (request: Request): Promise<Response | undefined> => {
  const { pathname } = new URL(request.url), { method } = request
  if (pathname !== ME && pathname !== OUT) return undefined
  if (method !== 'POST' && (pathname === OUT || method !== 'GET')) return answer(refused(`${pathname} is not asked with ${method}.`, 'Send POST.', 'message'), 405)
  if (fromAnotherSite(request)) return answer(fromElsewhere(), 403)
  if (request.headers.has('authorization')) return answer(refused('Only the browser itself is asked here, by its cookie.', 'Send no "authorization".'), 401)
  if (pathname === OUT) return answer({ done: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` })
  const came = await comesAgain(cookieOf(request), keys.checking, now())
  if ('done' in came) return answer(came, 401)
  const { agent, held } = came
  if (agent.sort !== 'person' || held !== undefined) return answer(refused('This is no visitor of this page.', 'Be let in first.'), 401)
  if (method === 'GET') return answer({ done: true, ...agent })
  const sent: unknown = await request.json().catch(() => undefined), called = typeof sent === 'object' && sent !== null && Object.keys(sent).join() === 'called' ? (sent as { called: unknown }).called : undefined
  if (called !== '' && !isCalled(called)) return answer(refused('What you are called is left out, or is too long.', 'Send {"called": "Kari"}: at most 60 signs.', 'message') satisfies Refused, 400)
  const { called: _before, ...rest } = agent, person = { ...rest, called }, { cookie, until } = await cookieWith(person, request, now(), keys.signing)
  return answer({ done: true, ...person, until }, 200, { 'set-cookie': cookie })
}
