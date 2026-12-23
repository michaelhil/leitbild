import { COMPONENT_SITE } from '../core/external-screens.ts'

/**
 * A page of Synergon's in a frame of ours: the words such a page says to the
 * page round it. They are written once, in Synergon's repository:
 * wiki/50-implementation/framed-page.md.
 */
export type SiteWord = 'ready' | 'leave'

/** The word a message holds, if that very frame said it, from Synergon; else null. */
export const siteWord = (event: { readonly origin: string; readonly source: unknown; readonly data: unknown }, frame: unknown): SiteWord | null => {
  if (frame === null || frame === undefined || event.source !== frame || event.origin !== COMPONENT_SITE) return null
  const type: unknown = typeof event.data === 'object' && event.data !== null ? (event.data as { readonly type?: unknown }).type : undefined
  return type === 'ready' || type === 'leave' ? type : null
}

/** How long the page may take to say it listens before its place says it cannot be shown. */
export const SITE_PATIENCE_MS = 20_000
