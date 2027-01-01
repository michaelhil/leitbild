// A small Host for one machine: it lets agents in, passes their messages on, and serves the page of the scenarios and the built views.
// With it they run on the server of the sessions with nothing else beside them. From the repository's folder:
//
//   bun apps/leitbild/src/letting-in/make-keys.ts <keys>            both keys, once, into files of a folder outside the repository
//   (cd apps/world && bun run build:views) && (cd apps/leitbild && bun run build:scenario-page)
//   bun --env-file=<keys>/sessions.env apps/world/src/session-server/main.ts --data <folder> --port 4583
//   bun --env-file=<keys>/host.env apps/leitbild/src/letting-in/local-host.ts --port 4584 --to http://127.0.0.1:4583/messages
//
//   SITES_THAT_MAY_COME in the environment: sites whose pages may come and may frame these, as in switched-on.ts
//   --norway <site>   where the design site runs on this machine, if it is among those sites: a session then offers its view of Norway in 3D
//   --map <address>   where a server has the files of the map, under /views/map/, as apps/world/src/views/map-files.ts does; left out, or
//                     where it has none: the page draws a plain ground, and says so

import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { proofKeys } from '@leitbild/scenario'
import { PAGE, VIEWS, createScenarioPage } from '../scenario-page/served.ts'
import { forPagesElsewhere, framedBy, norwayIn, sitesIn } from './elsewhere.ts'
import { createLettingIn } from './letting-in.ts'
import { MESSAGES, createPassOn } from './pass-on.ts'
import { createPassMap, isOfTheMap } from './switched-on.ts'
import { createWhoComes } from './visitor.ts'

const { values: said } = parseArgs({ options: { port: { type: 'string' }, to: { type: 'string' }, map: { type: 'string' }, norway: { type: 'string' } } })
const port = Number(said.port)
if (!Number.isInteger(port) || said.to === undefined) throw new Error('say --port <n> and --to <address of the messages>')

const keys = await proofKeys(process.env.LETTING_IN_SIGNING_KEY ?? '')
const sites = sitesIn(process.env.SITES_THAT_MAY_COME), given = { who: createWhoComes({ checking: keys.checking, sites }), signing: keys.signing }, lettingIn = createLettingIn(given), passOn = createPassOn({ ...given, to: said.to })
const passes = forPagesElsewhere(sites, passOn.answers), letsIn = forPagesElsewhere(sites, lettingIn)
const scenarioPage = createScenarioPage({ page: resolve(import.meta.dir, '../scenario-page/dist'), views: resolve(import.meta.dir, '../../../world/src/views/dist'), norway: norwayIn(sites, said.norway) })
const passMap = said.map === undefined ? undefined : createPassMap(said.map)
const none = (): Response => new Response('There is nothing here.', { status: 404 })

const server = Bun.serve({
  hostname: '127.0.0.1', port, websocket: passOn.websocket,
  fetch: async (request, server) => {
    const { pathname } = new URL(request.url)
    if (pathname === MESSAGES) return passes(request, server)
    const letIn = await (pathname === '/letting-in' ? letsIn(request, server) : lettingIn(request))
    if (letIn !== undefined) return letIn
    const back = await (isOfTheMap(pathname) ? passMap?.(request) : scenarioPage(request)) ?? none()
    back.headers.set('content-security-policy', framedBy(sites))
    return back
  },
})
console.log(`scenarios at http://127.0.0.1:${server.port}${PAGE}, a session alone at http://127.0.0.1:${server.port}${VIEWS}scenario/?session=<its name>`)
