// Who comes to the Host: a browser with the cookie that holds its proof, or whoever sends the proof itself: a program, or a page that holds it.
// It is known here and nowhere else: each door is handed what `createWhoComes` makes, and none has the key to check a proof with.

import { type Proven, type Refused, readProof } from '@leitbild/scenario'
import { listedSite } from './elsewhere.ts'
import { type Held, comesAgain } from './held-proof.ts'

/** The name of the cookie in which a browser holds its proof. It selects no session. */
export const COOKIE = 'agent'

/** 32 signs, none easily taken for another. Twelve of them are 60 bits of chance: no two visitors get one name. */
const SIGNS = '0123456789abcdefghjkmnpqrstvwxyz'
export const visitorName = (): string =>
  `visitor ${Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => SIGNS[byte & 31]).join('').replace(/(.{4})(?=.)/g, '$1-')}`

/** A browser sends its cookie also when a page of another site asks it to: such a request is not the agent's. Of a socket a
 *  browser says only `origin`. Whoever sends neither is no page. */
export const fromAnotherSite = (request: Request): boolean => {
  const origin = request.headers.get('origin'), host = request.headers.get('host') ?? new URL(request.url).host
  if (origin !== null && (URL.canParse(origin) ? new URL(origin).host : '') !== host) return true
  return !['same-origin', 'none', null].includes(request.headers.get('sec-fetch-site'))
}

export type WhoComes = ReturnType<typeof createWhoComes>
type Again = { readonly agent: Proven; readonly held: Held | undefined }
/** `sites`: those whose pages may come, with a proof they hold themselves. `knows`: what the file of people says of a proof that was made here;
 *  left out: there is no such file, and only a proof that says no sign-in is good. */
export const createWhoComes = ({ checking, now = Date.now, sites = [], knows }: {
  readonly checking: CryptoKey; readonly now?: () => number; readonly sites?: readonly string[]; readonly knows?: ((agent: Proven) => Proven | undefined) | undefined }) => {
  /** Undefined: what the proof says does not count any more. */
  const stands = knows ?? ((agent: Proven): Proven | undefined => (agent.signed === undefined ? agent : undefined))
  const by = async (proof: string): Promise<Proven | Refused> => { const agent = await readProof(proof, checking, now()); return 'done' in agent ? agent : stands(agent) ?? ENDED }
  return {
    sites, by, stands,
    /** `alsoFrom` "the listed sites": their pages may come to this door too. A cookie that comes from there is not read. */
    comes: async (request: Request, alsoFrom?: 'the listed sites'): Promise<Proven | Refused> => {
      const isElsewhere = fromAnotherSite(request)
      if (isElsewhere && (alsoFrom === undefined || listedSite(request, sites) === undefined)) return fromElsewhere()
      return by(isElsewhere || request.headers.has('authorization') ? sentProof(request) : cookieOf(request))
    },
    /** Who comes to be let in again. */
    again: async (proof: string): Promise<Again | Refused> => {
      const came = await comesAgain(proof, checking, now())
      if ('done' in came) return came
      const agent = stands(came.agent)
      return agent === undefined ? ENDED : { ...came, agent }
    },
  }
}
/** The proof in the browser's cookie, or nothing. */
export const cookieOf = (request: Request, name = COOKIE): string => new Bun.CookieMap(request.headers.get('cookie') ?? '').get(name) ?? ''
/** The proof that is sent as `authorization`, or nothing. */
export const sentProof = (request: Request): string => /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''
export const isSafe = (request: Request): boolean => new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
/** A cookie that no page can read. `seconds` 0: the browser drops it. */
export const cookieFor = (request: Request, name: string, value: string, seconds: number): string =>
  new Bun.Cookie(name, value, { path: '/', httpOnly: true, sameSite: 'lax', maxAge: seconds, secure: isSafe(request) }).serialize()

export const fromElsewhere = (): Refused => refused('The request comes from a page of another site, which is not on the list of those that may come.', 'Request it from a page of this site.')
export const refused = (why: string, instead: string, because: Refused['because'] = 'agent'): Refused => ({ done: false, why, instead, because })
/** The one refusal of a proof that was good and counts no longer. */
export const ENDED: Refused = refused('You were signed out here, or this visitor has signed in since.', 'Load the page again. An AI is let in anew by its person.')
