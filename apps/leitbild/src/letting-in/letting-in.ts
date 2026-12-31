// Letting in: the Host gives an agent its name and a proof of it (83). Nothing is stored: a proof carries all it says.
//
//   POST /letting-in      a visitor with no login gets a name the Host makes. The browser holds the proof in a cookie that no
//                         page can read. Whoever comes with a proof that still holds keeps the name, and is let in for longer.
//                         With {"proof": "in the answer"} no cookie is set or read: the page holds the proof itself, and sends it as
//                         `authorization` when it comes again. So comes a page that can use no cookie: one of a listed site, and one
//                         of the Host in a frame there (elsewhere.ts, held-proof.ts).
//                         With {"proof": "for a frame", "site": "https://a.test"} a page of the Host, with its cookie, is given a proof of
//                         the same person to hand to a page of that listed site which it frames. One person is one agent in both.
//                         What the person calls themselves (me.ts) stands in no proof that a page holds: a script beside it can read that one.
//   POST /letting-in/ai   {"name": "ada"} from a person: an AI that comes for that person (84). The proof is in the answer.

import { type ProofKeys, type Proven, type Refused, isPart, makeProof } from '@leitbild/scenario'
import { listedSite } from './elsewhere.ts'
import { comesAgain, makeHeld } from './held-proof.ts'
import { COOKIE, cookieOf, fromAnotherSite, fromElsewhere, refused, sentProof, whoComes } from './visitor.ts'

const DAY = 24 * 60 * 60 * 1000
/** How long a proof holds. A person's in a cookie is made anew at every visit; what they kept is found by their name, so it holds long. */
const HOLDS = { person: 365 * DAY, ai: DAY }

/** 32 signs, none easily taken for another. Twelve of them are 60 bits of chance: no two visitors get one name. */
const SIGNS = '0123456789abcdefghjkmnpqrstvwxyz'
const visitorName = (): string =>
  `visitor ${Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => SIGNS[byte & 31]).join('').replace(/(.{4})(?=.)/g, '$1-')}`

/** What the Host answers under /letting-in. Any other address is not its own: undefined. */
export const createLettingIn = (keys: ProofKeys, now: () => number = Date.now, sites: readonly string[] = []) => async (request: Request): Promise<Response | undefined> => {
  const address = new URL(request.url), forAI = address.pathname === '/letting-in/ai'
  if (!forAI && address.pathname !== '/letting-in') return undefined
  if (request.method !== 'POST') return answer(refused(`${address.pathname} is asked with POST.`, 'Send POST.', 'message'), 405)
  if (forAI) {
    const agent = await whoComes(request, keys.checking, now())
    if ('done' in agent) return answer(agent, 401)
    if (agent.sort !== 'person') return answer(refused('An AI lets no other AI in.', 'Ask the person you come for.'), 403)
    const name = await wantedName(request, agent.name)
    if (name === undefined) return answer(refused('The name of the AI is left out or is no name.', 'Send {"name": "ada"}: small letters and digits, inside it single spaces and hyphens, at most 30 signs.', 'message'), 400)
    const ai = { name, sort: 'ai', for: agent.name } as const, until = now() + HOLDS.ai
    return answer({ done: true, ...ai, until, proof: await makeProof(ai, until, keys.signing) })
  }

  // A page of another site neither gets a name for this browser nor takes the one it has.
  const isElsewhere = fromAnotherSite(request)
  if (isElsewhere && listedSite(request, sites) === undefined) return answer(fromElsewhere(), 403)
  const asks = asked(await request.text()), holdsIt = asks === 'to hold it'
  if (asks === undefined) return answer(refused('What was sent with it is not understood.', `Send nothing, ${HOLDS_IT}, or {"proof": "for a frame", "site": "https://a.test"}.`, 'message'), 400)
  if (isElsewhere && !holdsIt) return answer(refused('A page of another site can use no cookie of this one.', `Send ${HOLDS_IT}, and hold the proof yourself.`), 403)
  // To a page that holds its proof the cookie's name is not told, and nothing of it: the cookie is out of the reach of every script, and stays so.
  const by = request.headers.has('authorization'), came = await comesAgain(holdsIt || by ? sentProof(request) : cookieOf(request), keys.checking, now())
  const agent = 'done' in came ? undefined : came.agent, held = 'done' in came ? undefined : came.held
  if (typeof asks === 'object') {
    if (by || agent?.sort !== 'person' || held !== undefined) return answer(refused('Only a page of this site with its cookie is given a proof for a frame.', 'Be let in with the cookie first, and send no "authorization".'), 401)
    if (!sites.includes(asks.site)) return answer(refused(`${asks.site} is not on the list of the sites that may come.`, 'Hand no proof to it.'), 403)
    const { called: _called, ...person } = agent
    return answer({ done: true, ...person, ...await makeHeld(person, 'frame', now(), keys.signing) })
  }
  if (held === 'frame') return answer(refused('This proof was handed over by the page that frames yours.', 'Ask that page for a new one.'), 403)
  if (agent?.sort === 'ai') return answer(refused('An AI is let in by the person it comes for.', 'Ask that person for POST /letting-in/ai.'), 403)
  // What a page holds makes no cookie: it would hold for a year then.
  const person = agent === undefined || (!holdsIt && held !== undefined) ? { name: visitorName(), sort: 'person' } as const : agent
  if (holdsIt) return answer({ done: true, ...person, ...await makeHeld(person, 'page', now(), keys.signing) })
  const { cookie, until } = await cookieWith(person, request, now(), keys.signing)
  return answer({ done: true, ...person, until }, 200, { 'set-cookie': cookie })
}
/** The cookie in which a browser holds the proof of a person, anew for a year, and until when. */
export const cookieWith = async (person: Proven, request: Request, now: number, signing: CryptoKey): Promise<{ readonly cookie: string; readonly until: number }> => {
  const until = now + HOLDS.person, secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
  return { until, cookie: new Bun.Cookie(COOKIE, await makeProof(person, until, signing), { path: '/', httpOnly: true, sameSite: 'lax', maxAge: HOLDS.person / 1000, secure }).serialize() }
}

const HOLDS_IT = '{"proof": "in the answer"}'
/** What a page asks beside being let in: nothing, to hold its proof, or a proof for a frame of a site. Undefined: that is not understood. */
const asked = (text: string): 'nothing' | 'to hold it' | { readonly site: string } | undefined => {
  if (text === '') return 'nothing'
  let said: unknown
  try { said = JSON.parse(text) } catch { return undefined }
  if (typeof said !== 'object' || said === null) return undefined
  const { proof, site, ...more } = said as { readonly [name: string]: unknown }
  if (Object.keys(more).length > 0) return undefined
  if (proof === 'in the answer' && site === undefined) return 'to hold it'
  return proof === 'for a frame' && typeof site === 'string' ? { site } : undefined
}

/** The name of an AI holds the name of its person, so it is of one agent on the whole site, and the same each time it comes. */
const wantedName = async (request: Request, person: string): Promise<string | undefined> => {
  const sent: unknown = await request.json().catch(() => undefined)
  const wanted = typeof sent === 'object' && sent !== null && Object.keys(sent).join() === 'name' ? (sent as { name: unknown }).name : undefined
  if (typeof wanted !== 'string' || !isPart(wanted) || wanted.length > 30) return undefined
  const name = `${wanted} for ${person}`
  return isPart(name) ? name : undefined
}

export const answer = (said: Refused | { readonly done: true } | (Proven & { readonly done: true; readonly until?: number; readonly proof?: string }), status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(said, { status, headers: { 'cache-control': 'no-store', ...headers } })
