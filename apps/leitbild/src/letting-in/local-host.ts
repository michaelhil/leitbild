// A small Host for one machine: it lets agents in, passes their messages on, and serves the built pages. With it the pages run on the
// server of the sessions with nothing else beside them. From the repository's folder:
//
//   bun apps/leitbild/src/letting-in/make-keys.ts                   both keys, once
//   (cd apps/world && bun run build:views)
//   bun apps/world/src/session-server/main.ts --data <folder> --port 4583
//   bun apps/leitbild/src/letting-in/local-host.ts --port 4584 --to http://127.0.0.1:4583/messages --pages apps/world/src/views/dist
//
//   --map <address>   where a server has the files of the map, under /map/; left out: a map with nothing on it

import { join, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { proofKeys } from '@leitbild/scenario'
import { createLettingIn } from './letting-in.ts'
import { MESSAGES, createPassOn } from './pass-on.ts'

const { values: said } = parseArgs({ options: { port: { type: 'string' }, to: { type: 'string' }, pages: { type: 'string' }, map: { type: 'string' } } })
const port = Number(said.port)
if (!Number.isInteger(port) || said.to === undefined || said.pages === undefined) throw new Error('say --port <n>, --to <address of the messages> and --pages <folder>')

const keys = await proofKeys(process.env.LETTING_IN_SIGNING_KEY ?? ''), pages = resolve(said.pages)
const lettingIn = createLettingIn(keys), passOn = createPassOn({ to: said.to, keys })
const plainMap = { version: 8, sources: {}, layers: [{ id: 'water', type: 'background', paint: { 'background-color': '#cfdfe8' } }] }
const none = (): Response => new Response('There is nothing here.', { status: 404 })

const server = Bun.serve({
  hostname: '127.0.0.1', port, websocket: passOn.websocket,
  fetch: async (request, server) => {
    const { pathname, search } = new URL(request.url)
    if (pathname === MESSAGES) return passOn.answers(request, server)
    const letIn = await lettingIn(request)
    if (letIn !== undefined) return letIn
    if (pathname.startsWith('/map/')) return said.map !== undefined ? fetch(new URL(pathname + search, said.map)) : pathname === '/map/style.json' ? Response.json(plainMap) : none()
    const path = join(pages, pathname, pathname.endsWith('/') ? 'index.html' : ''), file = Bun.file(path)
    return path.startsWith(pages + sep) && await file.exists() ? new Response(file) : none()
  },
})
console.log(`pages at http://127.0.0.1:${server.port}/ferry/?scenario=horten-moss-ferry`)
