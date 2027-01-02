// Signing in with an account of another service: a visitor becomes a person whom the site knows again in any browser. Nobody has to: every way in is open to
// a visitor as before. With a passkey: ways.ts.
//
//   GET  /letting-in/with/<service>   goes to the service. ?back=/scenarios/… says where the page goes on afterwards; &not-mine: what was made in this
//                                     browser is somebody else's, so whoever comes back does not take it over. &for=confirm: whoever is signed in shows once
//                                     more who they are (signed-in-again.ts); &for=add: this account there becomes one more way into theirs. Where somebody
//                                     else comes back from one of these two nothing changes, and the page says why
//   GET  /letting-in/back/<service>   where the service sends the browser back to
//
// Whoever comes back as somebody new has the name of the visitor from then on, with all that is under it. Whoever is known here, or said "not-mine", has a
// name of their own: then the visitor waits in a second cookie, and is there again when this sign-in ends (letting-in.ts).

import type { Arriving } from './arriving.ts'
import type { People } from './people.ts'
import { type Asked, type Service, type Way, wayTo } from './service.ts'
import type { SignedInAgain } from './signed-in-again.ts'
import { cookieFor, cookieOf, fromAnotherSite, isSafe } from './visitor.ts'

export const WITH = '/letting-in/with/', BACK = '/letting-in/back/'
/** Where the page goes on when it says no place of this site. */
const HOME = '/scenarios/'

const AGAIN_FIRST = 'Nothing was changed: for that you first sign in again, and it holds for some minutes and in this browser alone. Begin again from the page.'

/** The cookie while somebody is at a service, of its own for each time: two pages may go there at once. On a safe address a browser takes one of
 *  this name from this very site alone. */
const askedCookie = (request: Request, state: string): string => `${isSafe(request) ? '__Host-' : ''}signing-in-${state.slice(0, 8)}`
/** This site as the browser wrote it. */
const siteOf = (request: Request): string => `${isSafe(request) ? 'https' : 'http'}://${request.headers.get('host') ?? new URL(request.url).host}`
/** Where the page goes on: an address of this site. What stands after "#" stays with the page: it may be a link that lets somebody in. */
export const backOf = (said: string | null, site: string): string => {
  if (said === null || !said.startsWith('/') || !URL.canParse(said, site)) return HOME
  const { origin, pathname, search } = new URL(said, site)
  return origin === site && !pathname.startsWith('//') ? pathname + search : HOME
}
const inText = (asked: Asked): string => new TextEncoder().encode(JSON.stringify(asked)).toBase64({ alphabet: 'base64url', omitPadding: true })
const readAsked = (text: string): Asked | undefined => {
  try { return text === '' ? undefined : JSON.parse(new TextDecoder().decode(Uint8Array.fromBase64(text, { alphabet: 'base64url' }))) as Asked } catch { return undefined }
}
const escaped = (text: string): string => text.replace(/[&<>"]/g, sign => `&#${sign.charCodeAt(0)};`)

export type AccountGiven = {
  readonly people: People; readonly services: readonly Service[]; readonly arriving: Arriving; readonly again: SignedInAgain; readonly now?: () => number
  /** For how many milliseconds somebody may be at the service. */
  readonly takes: number; readonly tell: (words: string) => void
}
export const createAccount = ({ people, services, arriving, again, now = Date.now, takes, tell }: AccountGiven) => {
  const ways = new Map<string, Way>(services.map(service => [service.name, wayTo(service, now)]))
  const HEAD: readonly [string, string][] = [['cache-control', 'no-store'], ['referrer-policy', 'no-referrer']]
  const goesTo = (location: string, cookies: readonly string[]): Response => new Response(null, { status: 303, headers: [...HEAD, ['location', location], ...cookies.map((cookie): [string, string] => ['set-cookie', cookie])] })
  /** For a person who came here by a link of a page. Nothing that was sent stands in it. */
  const page = (status: number, words: string, cookies: readonly string[] = [], back = HOME): Response => new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sign in · Leitbild.ai</title><body style="font:16px/1.5 system-ui;max-width:34em;margin:15vh auto;padding:0 16px"><p>${escaped(words)}</p><p><a href="${escaped(back)}">Back</a></p></body></html>`,
    { status, headers: [...HEAD, ['content-type', 'text/html; charset=utf-8'], ...cookies.map((cookie): [string, string] => ['set-cookie', cookie])] })

  const goes = async (request: Request, way: Way): Promise<Response> => {
    // Only a page of this site sends somebody there: nobody is signed in by a link of another.
    if (fromAnotherSite(request)) return page(403, 'Signing in begins on a page of this site.')
    const { searchParams } = new URL(request.url), site = siteOf(request), back = backOf(searchParams.get('back'), site), said = searchParams.get('for'), purpose = said === 'confirm' || said === 'add' ? said : undefined
    if (said !== null && purpose === undefined) return page(400, 'That is nothing one goes there for. Begin again from the page.', [], back)
    const its = purpose === undefined ? undefined : await arriving.signedInHere(request)
    if (purpose !== undefined && its === undefined) return page(401, 'You are not signed in here any more, so nothing was changed. Sign in, then begin again.', [], back)
    if (purpose === 'add' && again.holds(request, its!) === undefined) return page(403, AGAIN_FIRST, [], back)
    const had = purpose !== undefined || searchParams.has('not-mine') ? undefined : (await arriving.visitorIn(request))?.name
    try {
      const { to, asked } = await way.goes(site, { back, until: now() + takes, had, for: purpose, person: its?.name })
      return goesTo(to, [cookieFor(request, askedCookie(request, asked.state), inText(asked), Math.ceil(takes / 1000))])
    } catch (failure) { tell(`nobody can be sent to ${way.service.name}: ${String(failure)}`); return page(502, `${way.service.called} does not answer just now. Try again in a while.`) }
  }

  const comesBack = async (request: Request, way: Way): Promise<Response> => {
    const { searchParams } = new URL(request.url), site = siteOf(request), state = searchParams.get('state') ?? '', cookie = /^[\w-]{43}$/.test(state) ? askedCookie(request, state) : undefined
    const asked = cookie === undefined ? undefined : readAsked(cookieOf(request, cookie)), { called, name: service } = way.service
    if (cookie === undefined || asked === undefined || asked.service !== service || asked.state !== state) return page(403, 'This answer was not asked for in this browser. Begin again from the page.')
    const { back } = asked, gone = cookieFor(request, cookie, '', 0), code = searchParams.get('code')
    if (asked.until <= now()) return page(403, 'It took longer than this site waits for. Begin again from the page.', [gone], back)
    if (code === null) return page(200, `${called} says that you did not go on. Nothing was changed.`, [gone], back)
    let number: string
    try { number = await way.cameBack(site, asked, code) }
    catch (failure) { tell(`a sign-in with ${service} came to nothing: ${String(failure)}`); return page(502, `${called} did not say who you are, so nothing was changed. Try again.`, [gone], back) }

    try {
      if (asked.for !== undefined) return await oneMore(request, asked, { service, number }, called, gone)
      // Another page of this browser may have signed in or out meanwhile: only the visitor who went is taken over.
      const came = await arriving.arrives(request, (visitor, until) => people.signIn({ service, number, until, had: asked.had === visitor?.name ? asked.had : undefined, called: visitor?.called }))
      return came === 'stopped' ? page(403, 'This account was stopped by whoever looks after this site.', [gone], back) : goesTo(`${back}#signed-in=${came.its.isNew ? 'new' : 'known'}`, [...came.cookies, gone])
    } catch (failure) { tell(`a sign-in could not be written: ${String(failure)}`); return page(503, 'This site cannot write that down now, so nothing was changed. Try again later.', [gone], back) }
  }
  /** Somebody who is signed in came back, to show who they are or to add this way. This browser never becomes somebody else by it. What the browser held
   *  meanwhile is not signed, so nothing is taken from it that is not looked up again: who is signed in here, and whose the number is. */
  const oneMore = async (request: Request, { for: purpose, person, back }: Asked, way: { readonly service: string; readonly number: string }, called: string, gone: string): Promise<Response> => {
    const its = await arriving.signedInHere(request)
    if (its === undefined || its.name !== person) return page(403, 'Meanwhile you were signed out here, or somebody else signed in. Nothing was changed. Begin again from the page.', [gone], back)
    if (purpose === 'confirm') {
      if (people.whose(way) !== its.name) return page(403, `You came back from ${called} with another account than the one that opens yours here. Nothing was changed, and you are signed in as before. Begin again, and choose the right one there.`, [gone], back)
      return goesTo(`${back}#way=confirmed`, [again.begins(request, its.signed, way), gone])
    }
    const by = again.holds(request, its)?.by, is = by === undefined ? 'not again' : people.adds(its.name, its.signed, by, way)
    if (is === 'not again') return page(403, AGAIN_FIRST, [gone], back)
    if (is === 'of another') return page(409, `That account at ${called} opens another account on this site already. Nothing was changed: two accounts are never joined. To use it here, sign in with it, and take it off there or delete that account.`, [gone], back)
    return is === 'there already' ? page(200, `That account at ${called} is one of your ways of signing in already. Nothing was changed.`, [gone], back) : goesTo(`${back}#way=added`, [gone])
  }

  /** Undefined: the address is none of these. */
  return async (request: Request): Promise<Response | undefined> => {
    const { pathname } = new URL(request.url), under = [WITH, BACK].find(each => pathname.startsWith(each))
    if (under === undefined) return undefined
    const way = ways.get(pathname.slice(under.length))
    if (way === undefined) return page(404, 'This site has no such way to sign in.')
    if (request.method !== 'GET') return page(405, 'This is opened as a page.')
    return under === WITH ? goes(request, way) : comesBack(request, way)
  }
}
