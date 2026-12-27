// A small server for looking at the views without the server of the sessions: it serves the built pages, and passes the four
// messages on to sessions in memory with the stand-in ferry. bun run build:views first, then
//   bun src/views/test/serve.ts [--port 4584] [--map <the address of a server that has /map/>]
// Each browser is a person of its own by a cookie; a terminal says who it is: http://127.0.0.1:4584/messages?as=ai+ada
import { type Answer, checkMessage, definitionsInMemory } from '@leitbild/scenario'
import { definitions, sea } from './ferry.ts'
import { sessionsInMemory } from './in-memory.ts'

const said = (name: string): string | undefined => { const at = process.argv.indexOf(name); return at < 0 ? undefined : process.argv[at + 1] }
const sessions = sessionsInMemory({ definitions: definitionsInMemory(definitions), listed: definitions.map(each => (each as { name: string }).name), code: { sea } })
const dist = new URL('../dist/', import.meta.url), mapFrom = said('--map')
let visitors = 0
/** The map with nothing on it: water in one colour, where no server with a map was named. */
const plainMap = { version: 8, sources: {}, layers: [{ id: 'water', type: 'background', paint: { 'background-color': '#cfdfe8' } }] }
const whoSent = (request: Request, url: URL): string | undefined => url.searchParams.get('as') ?? /(?:^|; )visitor=([a-z0-9-]+)/.exec(request.headers.get('cookie') ?? '')?.[1]?.replace(/^/, 'person ')
const refusal = (why: string): Answer => ({ done: false, why, instead: 'Send one of the four messages, as the guide writes them.', because: 'message' })

const server = Bun.serve<{ readonly agent: string; close?: () => void }>({
  hostname: '127.0.0.1', port: Number(said('--port') ?? 4584),
  fetch: async (request, server) => {
    const url = new URL(request.url), agent = whoSent(request, url)
    if (url.pathname === '/messages') {
      if (agent === undefined) return new Response('open a page first, or say who you are with ?as=', { status: 403 })
      if (server.upgrade(request, { data: { agent } })) return undefined
      const read = checkMessage(await request.json())
      return Response.json(read.data === undefined ? refusal(read.faults.map(fault => fault.why).join('; ')) : await sessions.of(agent).send(read.data))
    }
    if (url.pathname.startsWith('/map/')) return mapFrom !== undefined ? fetch(new URL(url.pathname + url.search, mapFrom)) : url.pathname === '/map/style.json' ? Response.json(plainMap) : new Response(null, { status: 404 })
    const file = Bun.file(new URL(`.${url.pathname}${url.pathname.endsWith('/') ? 'index.html' : ''}`, dist))
    if (!(await file.exists())) return new Response('not here', { status: 404 })
    return new Response(file, { headers: agent === undefined ? { 'set-cookie': `visitor=visitor-${++visitors}; Path=/; SameSite=Lax` } : {} })
  },
  websocket: {
    message: (socket, text) => {
      const read = checkMessage(JSON.parse(String(text))), look = read.data
      if (look?.do !== 'look' || look.component === undefined) return void socket.send(JSON.stringify(refusal('a socket takes one look at a component that stays open')))
      socket.data.close = sessions.of(socket.data.agent).open(look, answer => void socket.send(JSON.stringify(answer)), () => undefined)
    },
    close: socket => socket.data.close?.(),
  },
})
let passing = false
setInterval(() => { if (!passing) { passing = true; void sessions.pass(1).finally(() => { passing = false }) } }, 1000)
console.log(`http://127.0.0.1:${server.port}/ferry/?scenario=sea/horten-moss`)
