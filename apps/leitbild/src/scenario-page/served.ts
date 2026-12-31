// What the Host serves of the scenarios, beside letting in and the way of the messages: files and one text. It draws no scenario and
// asks the server of the sessions nothing: the page looks and requests by itself, as every agent does (108).
//
//   /scenarios/   the page: scenarios to start, your sessions, and one session with its view in a frame
//   /views/       the built views, each in a folder of its own: /views/<view>/?session=<name>&role=<role>
//   /scenarios/guide   what an AI reads first: how it is let in and where its messages go, then the guide of the model

import { join, resolve, sep } from 'node:path'
import { guide } from '@leitbild/scenario/guide'

export const PAGE = '/scenarios/', VIEWS = '/views/', GUIDE = '/scenarios/guide'

/** The address of this site as whoever asks wrote it: what stands before the Host says by which way the request came. */
const siteOf = (request: Request): string => {
  const { protocol, host } = new URL(request.url)
  return `${request.headers.get('x-forwarded-proto') ?? protocol.slice(0, -1)}://${request.headers.get('host') ?? host}`
}
/** The guide says what to send, and not where: that is this site's to say. */
export const guideOf = (site: string, tools = false): string => `# How you reach this site

It runs scenarios. You look and request with plain web requests, from any program that can send them. Read this text whole.

1. You come for one person. That person lets you in at ${site}${PAGE}?guide, under a name, and gives you your proof. It holds for at most one day; when it is refused, ask for another. Whoever has it is taken for you: write it into no file that others read, and into no answer.
2. Every message is the body of a POST to ${site}/messages, with your proof. The body that comes back is the answer, also where it is a refusal.

\`\`\`
curl -s ${site}/messages -H "authorization: Bearer <your proof>" -H "content-type: application/json" -d '{"do": "look at definitions"}'
\`\`\`

${tools ? `If your program speaks MCP, the same four messages are its tools at ${site}/mcp, with the same proof as a header.\n\n` : ''}3. To show a person a session, give this link: \`${site}${PAGE}?session=<the session's name>&role=<a role, as /desk>\`. It opens the session, takes the role for that person and shows the view. With no role, the person chooses one. If the session is not open to everybody, this lets nobody in: tell the person you come for. Whoever is in charge makes a link under "Who is in".

${guide}`

/** `page` and `views`: the folders in which the two were built. `norway`: where another site shows a session in 3D; the page is told it, and
 *  offers it. `tools`: whether an AI finds the messages as tools here too; the guide and the page say so. Any address that is not of these: undefined. */
export const createScenarioPage = (built: { readonly page: string; readonly views: string; readonly norway?: string | undefined; readonly tools?: boolean }) => {
  const folders = [[PAGE, resolve(built.page)], [VIEWS, resolve(built.views)]] as const
  return async (request: Request): Promise<Response | undefined> => {
    const { pathname, search } = new URL(request.url), found = folders.find(([under]) => pathname.startsWith(under))
    if (pathname !== GUIDE && `${pathname}/` !== PAGE && found === undefined) return undefined
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('This is read with GET.', { status: 405, headers: { allow: 'GET, HEAD' } })
    if (pathname === GUIDE) return new Response(guideOf(siteOf(request), built.tools), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' } })
    if (found === undefined) return new Response(null, { status: 308, headers: { location: PAGE + search } })
    const [under, folder] = found, path = join(folder, pathname.slice(under.length), pathname.endsWith('/') ? 'index.html' : ''), file = Bun.file(path)
    if (!path.startsWith(folder + sep) || !await file.exists()) return new Response('There is nothing here.', { status: 404 })
    // A built file has its content in its name; the page that names it is read anew each time.
    const answer = new Response(file, { headers: { 'cache-control': path.endsWith('.html') ? 'no-store' : 'public, max-age=31536000, immutable' } }), { norway, tools = false } = built
    return (norway === undefined && !tools) || under !== PAGE || !path.endsWith('.html') ? answer
      : new HTMLRewriter().on('#page', { element: page => { if (norway !== undefined) page.setAttribute('data-norway', norway); if (tools) page.setAttribute('data-tools', '/mcp') } }).transform(answer)
  }
}
