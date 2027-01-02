// Who a browser is here, and what the person at it calls themselves:
//
//   GET  /letting-in/me      the name, and what the person calls themselves; where one can sign in here: with what, and whether this person did; who is
//                            responsible for this site, where the environment names somebody; and whether this person looks after it
//   POST /letting-in/me      {"called": "Kari"}, or {"called": ""} for nothing. Others in a session read it. Nobody checks it, and it lets nobody in
//   POST /letting-in/out     this browser forgets who it is. A visitor cannot come back under the same name: nothing else says that they are the same.
//                            Whoever signed in signs in again. {"all": true}: every browser in which they signed in forgets it
//   POST /letting-in/forget  {"account": "all of it"}: nothing is known here any more of whoever signed in, and nobody can come under that name again. They
//                            first sign in again (signed-in-again.ts): the cookie alone does not do, for somebody may have a copy of it
//
// All of it is the browser's own: a proof that a program or a page holds itself changes nothing here.

import { type Proven, type Refused, isCalled } from '@leitbild/scenario'
import { WAITS, answer, cookieWith } from './letting-in.ts'
import type { People } from './people.ts'
import { HOLDS_AGAIN, type SignedInAgain } from './signed-in-again.ts'
import { COOKIE, type WhoComes, cookieFor, cookieOf, fromAnotherSite, fromElsewhere, refused } from './visitor.ts'

export const ME = '/letting-in/me', OUT = '/letting-in/out', FORGET = '/letting-in/forget'

/** Who is responsible for this site, and where one writes to them. Everybody who comes may read it. */
export type Responsible = { readonly called: string; readonly address: string }
/** As the environment says it: "Kari Nordmann <kari@example.org>". Undefined: it is not said in that form. */
export const responsibleIn = (said: string): Responsible | undefined => {
  const [, called, address] = /^([^<>]*[^<>\s])\s*<([^<>\s@]+@[^<>\s@]+)>$/.exec(said.trim()) ?? []
  return called === undefined || address === undefined ? undefined : { called, address }
}

/** `people` left out: there is no file of them. `services`: with what one can sign in, and `hasPasskeys`: with a passkey too. `broken`: why nobody can now, where somebody should.
 *  `again`: who signed in again a moment ago. */
export type MeGiven = { readonly who: WhoComes; readonly signing: CryptoKey; readonly now?: () => number; readonly people?: People | undefined
  readonly services?: readonly { readonly name: string; readonly called: string }[]; readonly hasPasskeys?: boolean; readonly again?: SignedInAgain | undefined; readonly broken?: string | undefined; readonly responsible?: Responsible | undefined }
export const createMe = ({ who, signing, now = Date.now, people, services = [], hasPasskeys = false, again, broken, responsible }: MeGiven) => async (request: Request): Promise<Response | undefined> => {
  const { pathname } = new URL(request.url), { method } = request
  if (pathname !== ME && pathname !== OUT && pathname !== FORGET) return undefined
  if (method !== 'POST' && (pathname !== ME || method !== 'GET')) return answer(refused(`${pathname} is not asked with ${method}.`, 'Send POST.', 'message'), 405)
  if (fromAnotherSite(request)) return answer(fromElsewhere(), 403)
  if (request.headers.has('authorization')) return answer(refused('Only the browser itself is asked here, by its cookie.', 'Send no "authorization".'), 401)
  const came = await who.again(cookieOf(request)), its = 'done' in came || came.agent.sort !== 'person' || came.held !== undefined ? undefined : came.agent, { signed } = its ?? {}
  const looksAfter = ({ name, signed }: Proven): object => { const administers = signed === undefined ? undefined : people?.administers(name); return administers === undefined ? {} : { administers, ...(hasPasskeys ? { 'accounts with a passkey alone': people!.withPasskeysAlone() } : {}) } }
  const told = (person: Proven): { readonly done: true; readonly [name: string]: unknown } => ({
    done: true, name: person.name, sort: person.sort, ...(person.called === undefined ? {} : { called: person.called }),
    ...(services.length === 0 && !hasPasskeys && broken === undefined && signed === undefined ? {} : { 'signed in': signed !== undefined, 'sign in with': services.map(({ name, called }) => ({ name, called })), ...(hasPasskeys ? { 'with a passkey': true } : {}), ...(broken === undefined ? {} : { broken }) }),
    ...(responsible === undefined ? {} : { responsible }), ...looksAfter(person),
  })
  if (method === 'GET') return its === undefined ? nobody(came) : answer(told(its))

  const sent = readNamed(await request.text())
  if (pathname === OUT) {
    const all = sent?.all === true
    if (sent === undefined || (Object.keys(sent).join() !== '' && !(all && Object.keys(sent).length === 1))) return answer(refused('What was sent with it is not understood.', 'Send nothing, or {"all": true}.', 'message'), 400)
    const drops = [cookieFor(request, COOKIE, '', 0)]
    // Where the sign-in has ended already nothing else can be ended by it, and a visitor that waits goes on waiting.
    if (its === undefined) return answer({ done: true, ...(all ? { told: 'You were signed out here already. To sign out everywhere, sign in first.' } : {}) }, 200, drops)
    if (signed === undefined) return answer({ done: true }, 200, drops)
    // The cookie goes in any case. If the file takes nothing, a copy of it would still be good.
    try { if (all) people!.endsAll(its.name); else people!.ends(signed) } catch { return answer({ done: true, told: 'You are signed out in this browser. The server could not write it down: sign out again later if somebody may have a copy of its cookie.' }, 200, drops) }
    return answer({ done: true }, 200, drops)
  }
  if (its === undefined) return nobody(came)
  if (pathname === FORGET) {
    if (signed === undefined) return answer(refused('You did not sign in here, so nothing is written down of you that could be deleted.', 'To be nobody here any more, sign out.', 'message'), 409)
    if (sent === undefined || Object.keys(sent).join() !== 'account' || sent.account !== 'all of it') return answer(refused('An account that is deleted does not come back.', 'Send {"account": "all of it"} if that is what you want.', 'message'), 400)
    if (again?.holds(request, its) === undefined) return answer(refused('Before an account is deleted you sign in again. It is still there.', `Sign in again on the page of your account, then delete it within ${HOLDS_AGAIN / 60_000} minutes.`), 403)
    try { people!.forgets(its.name) } catch { return answer(refused('It could not be written down now, so the account is still there.', 'Try again later.', 'server'), 503) }
    return answer({ done: true }, 200, [cookieFor(request, COOKIE, '', 0)])
  }
  const called = sent !== undefined && Object.keys(sent).join() === 'called' ? sent.called : undefined
  if (called !== '' && !isCalled(called)) return answer(refused('What you are called is left out, or is too long.', 'Send {"called": "Kari"}: at most 60 signs.', 'message') satisfies Refused, 400)
  const person = { ...its, called } as Proven
  if (signed !== undefined) {
    try { people!.call(its.name, called) } catch { return answer(refused('It could not be written down now.', 'Try again later.', 'server'), 503) }
    return answer(told(person))
  }
  const { cookie, until } = await cookieWith(person, request, now(), signing)
  return answer({ ...told(person), until }, 200, [cookie])
}
const nobody = (came: object): Response => answer('done' in came ? came as Refused : refused('This is no visitor of this page.', 'Be let in first.'), 401)
/** An object, or nothing for an empty text. Undefined: it is neither. */
export const readNamed = (text: string): { readonly [name: string]: unknown } | undefined => {
  if (text === '') return {}
  try { const said: unknown = JSON.parse(text); return typeof said === 'object' && said !== null && !Array.isArray(said) ? said as { readonly [name: string]: unknown } : undefined } catch { return undefined }
}
