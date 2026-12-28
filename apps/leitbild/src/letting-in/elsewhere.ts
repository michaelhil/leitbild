// Pages of other sites that may come. The Host is told of them in one list, SITES_THAT_MAY_COME: their pages may ask /letting-in and
// /messages, and may show /scenarios/ and /views/ in a frame. Nothing else of the Host is opened to them.
//
// A browser sends this site's cookie to no other site's page, nor to a page of this site in a frame there. So such a page holds its proof
// itself, and sends it as `authorization`. Before that a browser asks whether it may (OPTIONS), and hands an answer to the page only
// where the answer names the page's site.

/** The sites of a text, separated by spaces. Each is written as a browser says it: https://a.test, with no path and no "/" at its end. */
export const sitesIn = (text = ''): readonly string[] => text.split(/\s+/).filter(site => site !== '').map(site => {
  if (!URL.canParse(site) || new URL(site).origin !== site || !/^https?:\/\/[\w.:[\]-]+$/.test(site)) throw new Error(`SITES_THAT_MAY_COME: ${site} is no site. Write it as https://a.test, with no path.`)
  return site
})

/** The site with the page that shows a session in 3D on the ground of Norway, and where on it that page lies. */
const DESIGN_SITE = 'https://synergon.mightwork.ai', NORWAY = '/worlds/norway/session.html'
/** Where that page is, if its site is on the list: a site that is not may not come, and its page could show no session of this Host.
 *  `site`: another address of it, on a machine where somebody tries it out. */
export const norwayIn = (sites: readonly string[], site = DESIGN_SITE): string | undefined => (sites.includes(site) ? site + NORWAY : undefined)

/** The site on the list whose page this comes from. */
export const listedSite = (request: Request, sites: readonly string[]): string | undefined => {
  const origin = request.headers.get('origin')
  return origin !== null && sites.includes(origin) ? origin : undefined
}

/** How a page of the Host may be framed: by the Host itself, and by the sites on the list. */
export const framedBy = (sites: readonly string[]): string => ['frame-ancestors', "'self'", ...sites].join(' ')

/** What answers here answers the pages of the listed sites too. For any other request it is as if this were not here. */
export const forPagesElsewhere = <Server>(sites: readonly string[], answers: (request: Request, server: Server) => Promise<Response | undefined>) =>
  async (request: Request, server: Server): Promise<Response | undefined> => {
    const site = listedSite(request, sites)
    if (site === undefined) return answers(request, server)
    // Which site it is differs from one request to the next, and nothing between may give the one's answer to the other. No cookie is asked for.
    const named = { 'access-control-allow-origin': site, vary: 'origin' }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...named, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '600' } })
    const back = await answers(request, server)
    if (back !== undefined) for (const [name, said] of Object.entries(named)) back.headers.set(name, said)
    return back
  }
