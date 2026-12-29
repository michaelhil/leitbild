// Which page a visitor of the front page is led to, once the new pages come first. It is off until the owner says otherwise: NEW_FRONT_PAGE=yes
// in the environment of the Host. Switched off, the front page and every old link are what they were.
//
//   /                          the front page, whose buttons lead to the scenarios
//   /?scene=<name>             the scenario of the same name, where there is one; else the old page, as before
//   /?demos=world:<name>       the same; and /?demos or /?scenes alone, or with a name there is none of: the list of the scenarios
//   /?scene=…&session=…        a session that began on the old page: it opens there, as before
//   …&earlier                  the old page itself. /?earlier is the front page with the earlier demos, and what is started from it stays there
//
// Nothing is started or brought over by any of these: a scenario starts when a person presses its button.

import { readdir } from 'node:fs/promises'
import { PAGE } from '../scenario-page/served.ts'

/** The word in an address that asks for the old page. */
export const EARLIER = 'earlier'
export type Front = {
  /** Where this address leads. Undefined: to the page it always led to. */
  readonly leads: (url: URL) => Response | undefined
  /** The front page is told which of the two it is, and so what it says and where its buttons lead (ui/front-lead.ts). What it says of itself to whoever is sent
   *  a link to it stands in it twice: `data-new` is the line of the new one. */
  readonly told: (url: URL, page: Response) => Response
}

/** The names of the scenarios that are there, read from their files, so that no list of them is written anywhere. */
export const namesIn = async (folder: string): Promise<ReadonlySet<string>> =>
  new Set((await readdir(folder)).filter(file => file.endsWith('.json')).map(file => file.slice(0, -'.json'.length)))

export const createFront = (names: ReadonlySet<string>): Front => {
  // It may be switched off again, so no browser may keep it.
  const to = (name: string | undefined): Response => new Response(null, { status: 302, headers: { location: name !== undefined && names.has(name) ? `${PAGE}?scenario=${encodeURIComponent(name)}` : PAGE, 'cache-control': 'no-store' } })
  return {
    leads: ({ pathname, searchParams: said }) => {
      if (pathname !== '/' || said.has(EARLIER)) return undefined
      const scene = said.get('scene')
      // An empty name is none, as on the old page.
      if (scene) return !said.get('session') && names.has(scene) ? to(scene) : undefined
      // Where an address says the guide as well, the guide opens (ui/modal-url.ts).
      return said.has('guide') || !(said.has('demos') || said.has('scenes')) ? undefined : to(said.get('demos')?.replace(/^world:/, ''))
    },
    told: ({ pathname, searchParams }, page) => (pathname !== '/' ? page
      : new HTMLRewriter().on('html', { element: html => { html.setAttribute('data-front', searchParams.has(EARLIER) ? EARLIER : 'new') } })
        .on('meta[data-new]', { element: line => { if (!searchParams.has(EARLIER)) line.setAttribute('content', line.getAttribute('data-new')!) } }).transform(page)),
  }
}
