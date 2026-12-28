// Letting in: the Host gives an agent its name and a proof of it (83). Nothing is stored: a proof carries all it says.
//
//   POST /letting-in      a visitor with no login gets a name the Host makes. The browser holds the proof in a cookie that no
//                         page can read. Whoever comes with a proof that still holds keeps the name, and is let in for longer.
//                         With {"proof": "in the answer"} no cookie is set or read: the page holds the proof itself, and sends it as
//                         `authorization` when it comes again. So comes a page that can use no cookie: one of a listed site, and one
//                         of the Host in a frame there (elsewhere.ts).
//   POST /letting-in/ai   {"name": "ada"} from a person: an AI that comes for that person (84). The proof is in the answer.

import { type ProofKeys, type Proven, type Refused, isPart, makeProof, whoIs } from '@leitbild/scenario'
import { listedSite } from './elsewhere.ts'
import { COOKIE, fromAnotherSite, fromElsewhere, refused, whoComes } from './visitor.ts'

const DAY = 24 * 60 * 60 * 1000
/** How long a proof holds. A person's is made anew at every visit; what they kept is found by their name, so it holds long. */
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
  const said = await request.text(), holdsIt = said !== '' && asksForProof(said)
  if (said !== '' && !holdsIt) return answer(refused('What was sent with it is not understood.', `Send nothing, or ${HOLDS_IT}.`, 'message'), 400)
  if (isElsewhere && !holdsIt) return answer(refused('A page of another site can use no cookie of this one.', `Send ${HOLDS_IT}, and hold the proof yourself.`), 403)
  // The cookie is not read here: its proof is out of the reach of every script, and stays so.
  const agent = holdsIt ? await whoIs(request, keys.checking, now()) : await whoComes(request, keys.checking, now())
  if (!('done' in agent) && agent.sort === 'ai') return answer(refused('An AI is let in by the person it comes for.', 'Ask that person for POST /letting-in/ai.'), 403)
  const person = 'done' in agent ? { name: visitorName(), sort: 'person' } as const : agent, until = now() + HOLDS.person
  const proof = await makeProof(person, until, keys.signing)
  if (holdsIt) return answer({ done: true, ...person, until, proof })
  const cookie = new Bun.Cookie(COOKIE, proof, {
    path: '/', httpOnly: true, sameSite: 'lax', maxAge: HOLDS.person / 1000,
    secure: address.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
  })
  return answer({ done: true, ...person, until }, 200, { 'set-cookie': cookie.serialize() })
}

const HOLDS_IT = '{"proof": "in the answer"}'
const asksForProof = (text: string): boolean => { try { return JSON.stringify(JSON.parse(text)) === JSON.stringify(JSON.parse(HOLDS_IT)) } catch { return false } }

/** The name of an AI holds the name of its person, so it is of one agent on the whole site, and the same each time it comes. */
const wantedName = async (request: Request, person: string): Promise<string | undefined> => {
  const sent: unknown = await request.json().catch(() => undefined)
  const wanted = typeof sent === 'object' && sent !== null && Object.keys(sent).join() === 'name' ? (sent as { name: unknown }).name : undefined
  if (typeof wanted !== 'string' || !isPart(wanted) || wanted.length > 30) return undefined
  const name = `${wanted} for ${person}`
  return isPart(name) ? name : undefined
}

const answer = (said: Refused | (Proven & { readonly done: true; readonly until: number; readonly proof?: string }), status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(said, { status, headers: { 'cache-control': 'no-store', ...headers } })
