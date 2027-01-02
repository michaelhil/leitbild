// All that the Host answers for the scenarios, as one. It stands beside what the Host answered before, at addresses of its own, and is
// there only where the Host is told so in its environment:
//
//   LETTING_IN_SIGNING_KEY   the key that proofs are signed with (make-keys.ts); the Host alone has it
//   SESSION_SERVER           where the server of the sessions answers, as http://127.0.0.1:4583
//   ASK_AIS_IN               yes: a person may ask an AI in, which costs the use of a model. Anything else, or left out: /ais is not there
//   SITES_THAT_MAY_COME      sites whose pages may come and may frame the new addresses, separated by spaces; left out or empty: none (elsewhere.ts).
//                            With the design site among them the page of a session offers its view of Norway in 3D
//   ASK_THE_ASSISTANT        yes: a person may talk with the assistant, beside a session or outside of any, which costs the same. Else /conversations is not there
//   AIS_COME_WITH_TOOLS       yes: an AI in a program of its own finds the four messages as tools at /mcp, with the proof its person gave it. Else /mcp is not there,
//                            and neither the guide nor the page speaks of it
//   RESPONSIBLE              who is responsible for this site, as "Kari Nordmann <kari@example.org>": everybody reads it under "What this site keeps"
//   AIS_SERVER               where the program behind both answers, as http://127.0.0.1:3000; without it neither is there
//
//   Whether people can sign in: signing-in.ts
//
//   /letting-in and what stands under it: /ai, /me, /out, /forget, /limits, /with/ and /back/ (account.ts), /passkey and /ways (ways.ts); /messages, /mcp, /ais, /conversations, /scenarios/, /views/, and of these the files under /views/map/ are the server of the sessions' own

import { resolve } from 'node:path'
import { proofKeys } from '@leitbild/scenario'
import { PAGE, VIEWS, createScenarioPage } from '../scenario-page/served.ts'
import { BACK, WITH, createAccount } from './account.ts'
import { createArriving } from './arriving.ts'
import { forPagesElsewhere, framedBy, norwayIn, sitesIn } from './elsewhere.ts'
import { createLettingIn } from './letting-in.ts'
import { LIMITS, answersLimits } from './limits.ts'
import { MCP, createMcp } from './mcp.ts'
import { FORGET, ME, OUT, type Responsible, createMe, responsibleIn } from './me.ts'
import { MESSAGES, type OfSocket, createPassOn } from './pass-on.ts'
import { type Front, createFront, namesIn } from './front.ts'
import { AIS, CONVERSATIONS, createPassToApp } from './pass-to-app.ts'
import { createSignedInAgain } from './signed-in-again.ts'
import { type SigningIn, signingInBy } from './signing-in.ts'
import { createWhoComes } from './visitor.ts'
import { MADE, PASSKEY, USED, WAYS, createWays } from './ways.ts'

/** Where the files of the map lie: the server of the sessions has them (apps/world/src/views/map-files.ts). */
export const MAP = `${VIEWS}map/`
/** A file of the map. The address without a file is the view named map, which is built like every other. */
export const isOfTheMap = (pathname: string): boolean => pathname.startsWith(MAP) && pathname !== MAP
/** What the map is asked with. No cookie goes along: a map is the same for everybody. */
const MAP_ASKED_WITH = ['accept-encoding', 'if-none-match', 'if-modified-since', 'range']

const none = (): Response => new Response('There is nothing here.', { status: 404 })
/** The files come packed and stay so on their way through. */
export const createPassMap = (to: string) => async (request: Request): Promise<Response> => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('This is read with GET.', { status: 405, headers: { allow: 'GET, HEAD' } })
  const { pathname, search } = new URL(request.url), sent = MAP_ASKED_WITH.flatMap(name => { const said = request.headers.get(name); return said === null ? [] : [[name, said] as [string, string]] })
  // Bun asks for packed files by itself where nothing is said: so what the page can read is always said.
  const headers = { 'accept-encoding': 'identity', ...Object.fromEntries(sent) }
  try {
    const back = await fetch(new URL(pathname + search, to), { method: request.method, headers, decompress: false, signal: request.signal })
    const given = new Headers(back.headers)
    for (const ofTheWay of ['connection', 'keep-alive', 'transfer-encoding', 'date']) given.delete(ofTheWay)
    return new Response(back.body, { status: back.status, headers: given })
  } catch { return new Response('The server of the map does not answer.', { status: 502 }) }
}

export type SwitchedOn = {
  /** Whether an address is one of these. Any other is not touched here. */
  readonly has: (pathname: string) => boolean
  /** Undefined: a socket was opened, and there is nothing more to answer. */
  readonly answers: (request: Request, server: Bun.Server<OfSocket>) => Promise<Response | undefined>
  readonly websocket: Bun.WebSocketHandler<OfSocket>
  /** Where the front page and the old links lead. Left out: where they always led. */
  readonly front?: Front
  /** The file of people is closed. */
  readonly stop: () => void
}
/** `app`: where the assistant's app answers, and which of its addresses are switched on. */
type Given = { readonly signing: string; readonly sessions: string; readonly app?: { readonly to: string; readonly at: readonly string[] }; readonly sites?: readonly string[]; readonly signingIn?: SigningIn | undefined; readonly responsible?: Responsible | undefined; readonly tools?: boolean; readonly page?: string; readonly views?: string; readonly front?: Front | undefined }

export const switchOn = async ({ signing, sessions, app, sites = [], signingIn, responsible, tools = false, page, views, front }: Given): Promise<SwitchedOn> => {
  const keys = await proofKeys(signing), { people, services = [], passkeys, broken, limits = [], holds = 0, takes = 0, stop = () => undefined } = signingIn ?? {}, passMap = createPassMap(sessions)
  // The one place that knows who comes. Each door is handed this, and none the key: so none forgets to ask whether somebody signed out.
  const who = createWhoComes({ checking: keys.checking, sites, knows: people?.knows }), given = { who, signing: keys.signing }
  const lettingIn = createLettingIn({ ...given, signedIn: people === undefined ? undefined : { holds, stays: people.stays } }), again = people === undefined ? undefined : createSignedInAgain({ people })
  const me = createMe({ ...given, people, services, hasPasskeys: passkeys !== undefined, again, broken, responsible }), tell = (words: string): void => console.warn(`[signing in] ${words}`)
  const shows = people === undefined || again === undefined ? undefined : { people, services, again, arriving: createArriving({ ...given, people, holds }), tell }
  const account = shows === undefined ? undefined : createAccount({ ...shows, takes }), ways = shows === undefined ? undefined : createWays({ ...shows, passkeys })
  const passOn = createPassOn({ ...given, to: new URL(MESSAGES, sessions).href, administers: people?.administers })
  const mcp = tools ? createMcp({ who: request => who.comes(request), sends: passOn.answers }) : undefined
  const toApp = new Map((app?.at ?? []).map(at => [at, createPassToApp({ ...given, to: app!.to, at })]))
  const files = createScenarioPage({ page: page ?? resolve(import.meta.dir, '../scenario-page/dist'), views: views ?? resolve(import.meta.dir, '../../../world/src/views/dist'), norway: norwayIn(sites), tools })
  const forThePages = async (request: Request, pathname: string): Promise<Response> => {
    const back = await (isOfTheMap(pathname) ? passMap(request) : files(request)) ?? none()
    back.headers.set('content-security-policy', framedBy(sites))
    return back
  }
  const letsIn = forPagesElsewhere(sites, lettingIn), passes = forPagesElsewhere(sites, passOn.answers)
  return {
    has: pathname => ['/letting-in', '/letting-in/ai', ME, OUT, FORGET, LIMITS, MESSAGES, PAGE.slice(0, -1)].includes(pathname) || (account !== undefined && [WITH, BACK].some(under => pathname.startsWith(under))) || (ways !== undefined && [PASSKEY, MADE, USED, WAYS].includes(pathname)) || (mcp !== undefined && pathname === MCP) || toApp.has(pathname) || [PAGE, VIEWS].some(under => pathname.startsWith(under)),
    answers: async (request, server) => {
      const { pathname } = new URL(request.url)
      if (pathname === MESSAGES) return passes(request, server)
      if (mcp !== undefined && pathname === MCP) return server.timeout(request, passOn.mayTake()), mcp(request, server)
      if (pathname === LIMITS) return answersLimits(request, limits)
      const asksTheApp = toApp.get(pathname)
      if (asksTheApp !== undefined) return asksTheApp(request, server)
      return pathname === '/letting-in' ? letsIn(request, server) : await lettingIn(request) ?? await me(request) ?? await account?.(request) ?? await ways?.(request) ?? forThePages(request, pathname)
    },
    websocket: passOn.websocket, stop,
    ...(front === undefined ? {} : { front }),
  }
}

/** What the environment says. Without the key or without the server of the sessions nothing is switched on, and the Host is what it was.
 *  A key that is no key is an error: the Host does not start with it. */
export const switchedOnBy = async (env: Readonly<Record<string, string | undefined>>): Promise<SwitchedOn | undefined> => {
  const { LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: sessions, AIS_SERVER: to, ASK_AIS_IN, ASK_THE_ASSISTANT, SITES_THAT_MAY_COME: sites, NEW_FRONT_PAGE, AIS_COME_WITH_TOOLS, RESPONSIBLE = '' } = env
  const at = [...(ASK_AIS_IN === 'yes' ? [AIS] : []), ...(ASK_THE_ASSISTANT === 'yes' ? [CONVERSATIONS] : [])]
  if (signing === undefined || sessions === undefined) return undefined
  // The server of the sessions reads the scenarios from the same folder.
  const front = NEW_FRONT_PAGE === 'yes' ? createFront(await namesIn(resolve(import.meta.dir, '../../../world/src/scenarios'))) : undefined
  const responsible = responsibleIn(RESPONSIBLE)
  if (RESPONSIBLE !== '' && responsible === undefined) console.warn('[this site] RESPONSIBLE is not of the form "Kari Nordmann <kari@example.org>", so the page names nobody')
  return switchOn({ signing, sessions, sites: sitesIn(sites), tools: AIS_COME_WITH_TOOLS === 'yes', front, responsible, signingIn: signingInBy(env, words => console.warn(`[signing in] ${words}`)), ...(to === undefined ? {} : { app: { to, at } }) })
}
