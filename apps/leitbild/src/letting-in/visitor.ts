// Who comes to the Host: a browser with the cookie that holds its proof, or whoever sends the proof itself.

import { type Proven, type Refused, readProof, whoIs } from '@leitbild/scenario'

/** The name of the cookie in which a browser holds its proof. It selects no session. */
export const COOKIE = 'agent'

/** A browser sends its cookie also when a page of another site asks it to: such a request is not the agent's. Of a socket a
 *  browser says only `origin`. Whoever sends neither is no page. */
export const fromAnotherSite = (request: Request): boolean => {
  const origin = request.headers.get('origin'), host = request.headers.get('host') ?? new URL(request.url).host
  if (origin !== null && (URL.canParse(origin) ? new URL(origin).host : '') !== host) return true
  return !['same-origin', 'none', null].includes(request.headers.get('sec-fetch-site'))
}

export const whoComes = async (request: Request, checking: CryptoKey, now: number): Promise<Proven | Refused> => {
  if (request.headers.has('authorization')) return whoIs(request, checking, now)
  if (fromAnotherSite(request)) return refused('The request comes from a page of another site.', 'Request it from a page of this site.')
  return readProof(new Bun.CookieMap(request.headers.get('cookie') ?? '').get(COOKIE) ?? '', checking, now)
}

export const refused = (why: string, instead: string, because: Refused['because'] = 'agent'): Refused => ({ done: false, why, instead, because })
