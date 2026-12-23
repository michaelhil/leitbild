import { RESERVED_WORKSPACE } from '@leitbild/contracts'

// Other sites show sessions of the reserved Workspace on their own screens: each
// screen is a frame of one session page (`/workspaces/<reserved>/world/scenes/scene-<uuid>?scene=…`,
// ui/external-screen/screen-address.ts). These are the sites allowed to frame those pages, and the only parents a
// framed page greets (ui/external-screen/greeting.ts). The list is a constant
// here, not a setting: the server's frame-ancestors and the page's greeting
// read the same words.

/** The site that shows components on their own: facts, shape, jobs (the component library's shared descriptions, packages/components),
 *  and plays the scenes of rooms, which World does not (scene-store.ts, other_site). */
export const COMPONENT_SITE = 'https://synergon.mightwork.ai'
/** A shared component's own page there. */
export const componentPageHref = (component: string): string => `${COMPONENT_SITE}/components/#${encodeURIComponent(component)}`
/** That page as a page for another page's frame: the 3D model alone (its words: Synergon's wiki/50-implementation/framed-page.md; ours: ui/site-frame.ts). */
export const componentFrameHref = (component: string): string => `${COMPONENT_SITE}/components/?framed#${encodeURIComponent(component)}`
/** The Norwegian landscape there as a page for another page's frame: it shows the seat of the unit it is told of
 *  (its words: Synergon's wiki/50-implementation/framed-page.md; ours: plugins/fieldwork/ui/ride-along.ts). */
export const LANDSCAPE_FRAME = `${COMPONENT_SITE}/worlds/norway/?framed`

/** CSP source expressions of the sites that may frame a session page, besides Leitbild itself; their pages may also read the map (core/api/server.ts). */
export const SCREEN_PARENT_SOURCES = [COMPONENT_SITE, 'http://127.0.0.1:*', 'http://localhost:*'] as const

/** A session of the reserved Workspace: `scene-` and a lower-case v4 uuid (core/api/scene-store-api.ts). */
export const SESSION_ID_PATTERN = /^scene-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const framedPage = new RegExp(`^/workspaces/${RESERVED_WORKSPACE.id}/world/(?:scenes/${SESSION_ID_PATTERN.source.slice(1, -1)}|embed/.*)$`)

/**
 * The frame-ancestors directive for a page World serves: the reserved
 * Workspace's session pages, and the display pages they frame (every
 * ancestor is checked), may be framed by the listed sites; every other page
 * only by Leitbild.
 */
export const frameAncestorsFor = (pathname: string): string =>
  framedPage.test(pathname) ? `frame-ancestors 'self' ${SCREEN_PARENT_SOURCES.join(' ')}` : "frame-ancestors 'self'"

const loopbackHosts = new Set(['127.0.0.1', 'localhost'])

/** Whether an origin matches one of SCREEN_PARENT_SOURCES exactly as a browser would match the CSP source. */
export const isScreenParentOrigin = (origin: string): boolean => {
  let url: URL
  try { url = new URL(origin) } catch { return false }
  if (url.origin !== origin) return false
  if (url.protocol === 'https:' && url.port === '') return SCREEN_PARENT_SOURCES.includes(url.origin as typeof SCREEN_PARENT_SOURCES[number])
  return url.protocol === 'http:' && loopbackHosts.has(url.hostname)
}
