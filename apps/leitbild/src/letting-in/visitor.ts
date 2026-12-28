// Who comes to the Host: a browser with the cookie that holds its proof, or whoever sends the proof itself: a program, or a page that holds it.

import { type Proven, type Refused, readProof, whoIs } from '@leitbild/scenario'
import { listedSite } from './elsewhere.ts'

/** The name of the cookie in which a browser holds its proof. It selects no session. */
export const COOKIE = 'agent'

/** A browser sends its cookie also when a page of another site asks it to: such a request is not the agent's. Of a socket a
 *  browser says only `origin`. Whoever sends neither is no page. */
export const fromAnotherSite = (request: Request): boolean => {
  const origin = request.headers.get('origin'), host = request.headers.get('host') ?? new URL(request.url).host
  if (origin !== null && (URL.canParse(origin) ? new URL(origin).host : '') !== host) return true
  return !['same-origin', 'none', null].includes(request.headers.get('sec-fetch-site'))
}

/** `sites`: those whose pages may come here, with a proof they hold themselves. A cookie that comes from there is not read. */
export const whoComes = async (request: Request, checking: CryptoKey, now: number, sites: readonly string[] = []): Promise<Proven | Refused> => {
  const isElsewhere = fromAnotherSite(request)
  if (isElsewhere && listedSite(request, sites) === undefined) return fromElsewhere()
  if (isElsewhere || request.headers.has('authorization')) return whoIs(request, checking, now)
  return readProof(cookieOf(request), checking, now)
}
/** The proof in the browser's cookie, or nothing. */
export const cookieOf = (request: Request): string => new Bun.CookieMap(request.headers.get('cookie') ?? '').get(COOKIE) ?? ''
/** The proof that is sent as `authorization`, or nothing. */
export const sentProof = (request: Request): string => /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''

export const fromElsewhere = (): Refused => refused('The request comes from a page of another site, which is not on the list of those that may come.', 'Request it from a page of this site.')
export const refused = (why: string, instead: string, because: Refused['because'] = 'agent'): Refused => ({ done: false, why, instead, because })
