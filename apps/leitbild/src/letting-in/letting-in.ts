// Letting in: the Host gives an agent its name and a proof of it (83). Of a visitor nothing is stored: a proof carries all it says.
//
//   POST /letting-in      a visitor with no login gets a name the Host makes. The browser holds the proof in a cookie that no
//                         page can read. Whoever comes with a proof that still holds keeps the name, and is let in for longer.
//                         With {"proof": "in the answer"} no cookie is set or read: the page holds the proof itself, and sends it as
//                         `authorization` when it comes again. So comes a page that can use no cookie: one of a listed site, and one
//                         of the Host in a frame there (elsewhere.ts, held-proof.ts).
//                         With {"proof": "for a frame", "site": "https://a.test"} a page of the Host, with its cookie, is given a proof of
//                         the same person to hand to a page of that listed site which it frames. One person is one agent in both.
//                         What the person calls themselves (me.ts) stands in no proof that a page holds: a script beside it can read that one.
//                         Of a person who signed in (account.ts) the cookie counts as long as that sign-in stands. After that the visitor comes back that
//                         this browser was before, if one waits, else a new one; and the answer says that somebody was signed out.
//   POST /letting-in/ai   {"name": "ada"} from a person: an AI that comes for that person (84). The proof is in the answer.

import { type Proven, type Refused, isPart, makeProof } from '@leitbild/scenario'
import { listedSite } from './elsewhere.ts'
import { makeHeld } from './held-proof.ts'
import { COOKIE, ENDED, type WhoComes, cookieFor, cookieOf, fromAnotherSite, fromElsewhere, refused, sentProof, visitorName } from './visitor.ts'

const DAY = 24 * 60 * 60 * 1000
/** How long a proof holds. A person's in a cookie is made anew at every visit; what they kept is found by their name, so it holds long. Of a sign-in the file
 *  of people says how long it stands. */
const HOLDS = { person: 365 * DAY, ai: DAY }
/** The cookie in which a visitor waits while somebody is signed in who is not that visitor. */
export const WAITS = 'visitor-waits'

/** What is told of a sign-in while it is used: until when it stands now. Left out: nobody can sign in here. */
export type SignedIn = { readonly holds: number; readonly stays: (signed: string, until: number) => void }
/** What the Host answers under /letting-in. Any other address is not its own: undefined. */
export const createLettingIn = ({ who, signing, now = Date.now, signedIn }: { readonly who: WhoComes; readonly signing: CryptoKey; readonly now?: () => number; readonly signedIn?: SignedIn | undefined }) => async (request: Request): Promise<Response | undefined> => {
  const address = new URL(request.url), forAI = address.pathname === '/letting-in/ai'
  if (!forAI && address.pathname !== '/letting-in') return undefined
  if (request.method !== 'POST') return answer(refused(`${address.pathname} is asked with POST.`, 'Send POST.', 'message'), 405)
  if (forAI) {
    const agent = await who.comes(request)
    if ('done' in agent) return answer(agent, 401)
    if (agent.sort !== 'person') return answer(refused('An AI lets no other AI in.', 'Ask the person you come for.'), 403)
    const name = await wantedName(request, agent.name)
    if (name === undefined) return answer(refused('The name of the AI is left out or is no name.', 'Send {"name": "ada"}: small letters and digits, inside it single spaces and hyphens, at most 30 signs.', 'message'), 400)
    // Where its person signed in, it stands and falls with that.
    const ai = { name, sort: 'ai', for: agent.name } as const, until = now() + HOLDS.ai, { signed } = agent
    return answer({ done: true, ...ai, until, proof: await makeProof({ ...ai, ...(signed === undefined ? {} : { signed }) }, until, signing) })
  }

  // A page of another site neither gets a name for this browser nor takes the one it has.
  const isElsewhere = fromAnotherSite(request)
  if (isElsewhere && listedSite(request, who.sites) === undefined) return answer(fromElsewhere(), 403)
  const asks = asked(await request.text()), holdsIt = asks === 'to hold it'
  if (asks === undefined) return answer(refused('What was sent with it is not understood.', `Send nothing, ${HOLDS_IT}, or {"proof": "for a frame", "site": "https://a.test"}.`, 'message'), 400)
  if (isElsewhere && !holdsIt) return answer(refused('A page of another site can use no cookie of this one.', `Send ${HOLDS_IT}, and hold the proof yourself.`), 403)
  // To a page that holds its proof the cookie's name is not told, and nothing of it: the cookie is out of the reach of every script, and stays so.
  const by = request.headers.has('authorization'), came = await who.again(holdsIt || by ? sentProof(request) : cookieOf(request))
  const agent = 'done' in came ? undefined : came.agent, held = 'done' in came ? undefined : came.held
  if (typeof asks === 'object') {
    if (by || agent?.sort !== 'person' || held !== undefined) return answer(refused('Only a page of this site with its cookie is given a proof for a frame.', 'Be let in with the cookie first, and send no "authorization".'), 401)
    if (!who.sites.includes(asks.site)) return answer(refused(`${asks.site} is not on the list of the sites that may come.`, 'Hand no proof to it.'), 403)
    return answer({ done: true, ...told(agent), ...await makeHeld(agent, 'frame', now(), signing) })
  }
  if (held === 'frame') return answer(refused('This proof was handed over by the page that frames yours.', 'Ask that page for a new one.'), 403)
  if (agent?.sort === 'ai') return answer(refused('An AI is let in by the person it comes for.', 'Ask that person for POST /letting-in/ai.'), 403)
  // What a page holds makes no cookie: it would hold for a year then.
  const isNew = agent === undefined || (!holdsIt && held !== undefined), waits = isNew && !holdsIt && !by ? await waiting(request, who) : undefined
  const person = isNew ? waits ?? { name: visitorName(), sort: 'person' } as const : agent
  if (holdsIt) return answer({ done: true, ...told(person), ...await makeHeld(person, 'page', now(), signing) })
  const { signed } = person, { cookie, until } = await cookieWith(person, request, now(), signing), cookies = [cookie]
  if (waits !== undefined) cookies.push(cookieFor(request, WAITS, '', 0))
  if (signed !== undefined) {
    signedIn?.stays(signed, now() + signedIn.holds)
    // The visitor that waits does so for as long as somebody comes.
    const still = await waiting(request, who)
    if (still !== undefined) cookies.push((await cookieWith(still, request, now(), signing, WAITS)).cookie)
  }
  return answer({ done: true, ...person.called === undefined ? {} : { called: person.called }, ...told(person), until, ...(came === ENDED ? { 'signed out': true } : {}) }, 200, cookies)
}
/** The visitor that waits in this browser, if one does. */
const waiting = async (request: Request, who: WhoComes): Promise<Proven | undefined> => {
  const came = await who.again(cookieOf(request, WAITS))
  return 'done' in came || came.held !== undefined || came.agent.sort !== 'person' || came.agent.signed !== undefined ? undefined : came.agent
}
/** What an answer says of a person: the name, and not by which sign-in they come. */
const told = ({ name }: Proven): { readonly name: string; readonly sort: 'person' } => ({ name, sort: 'person' })
/** The cookie in which a browser holds the proof of a person, made anew, and until when. What a person who signed in is called stands in the file of people alone. */
export const cookieWith = async (person: Proven, request: Request, now: number, signing: CryptoKey, name = COOKIE): Promise<{ readonly cookie: string; readonly until: number }> => {
  const until = now + HOLDS.person, { called: _called, ...rest } = person
  return { until, cookie: cookieFor(request, name, await makeProof(person.signed === undefined ? person : rest as Proven, until, signing), HOLDS.person / 1000) }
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

export const answer = (said: Refused | { readonly done: true; readonly [name: string]: unknown }, status = 200, cookies: readonly string[] = []): Response =>
  Response.json(said, { status, headers: [['cache-control', 'no-store'], ...cookies.map((cookie): [string, string] => ['set-cookie', cookie])] })
