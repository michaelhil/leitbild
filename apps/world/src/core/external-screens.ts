import { RESERVED_WORKSPACE } from '@leitbild/contracts'

// Other sites show scenes of the reserved Workspace on their own screens: each
// screen is a frame of one scene page (`/workspaces/<reserved>/world/scenes/scene-ext-…`).
// These are the sites allowed to frame those pages, and the only parents a
// framed page greets (ui/external-screen/greeting.ts). The list is a constant
// here, not a setting: the server's frame-ancestors and the page's greeting
// read the same words.

/** The site that shows components on their own: facts, shape, jobs (the component library's shared descriptions, packages/components). */
const COMPONENT_SITE = 'https://synergon.mightwork.ai'
/** A shared component's own page there. */
export const componentPageHref = (component: string): string => `${COMPONENT_SITE}/components/#${encodeURIComponent(component)}`

/** CSP source expressions of the sites that may frame an external screen's page, besides Leitbild itself. */
export const SCREEN_PARENT_SOURCES = [COMPONENT_SITE, 'http://127.0.0.1:*', 'http://localhost:*'] as const

/** A scene another site shows: `scene-ext-` and 26 base32 characters of the name that site derived. */
export const EXTERNAL_SCENE_ID_PATTERN = /^scene-ext-[a-z2-7]{26}$/

const framedPage = new RegExp(`^/workspaces/${RESERVED_WORKSPACE.id}/world/(?:scenes/scene-ext-[a-z2-7]{26}|embed/.*)$`)

/**
 * The frame-ancestors directive for a page World serves: the reserved
 * Workspace's external scene pages, and the display pages they frame (every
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

/**
 * The sentences World refuses an external screen's request with (scenes/shared-screens.ts). They are written
 * for the person at the screen, so the page passes them on to the site as they are; every other failure is said in a
 * plain sentence of its own (ui/external-screen/refusal-text.ts), never as a raw error.
 */
export const SHARED_SCREENS_SENTENCES = Object.freeze({
  otherScene: 'Another simulation already runs under this name. Join it as it is, or start a new one.',
  realtimeOnly: 'Shared screens play in real time only: background execution and maximum pace are not available to a screen\'s scene.',
})
