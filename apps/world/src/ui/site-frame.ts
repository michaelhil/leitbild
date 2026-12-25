import { COMPONENT_SITE } from '../core/external-screens.ts'

/**
 * A page of Synergon's in a frame of ours: the words such a page says to the
 * page round it. They are written once, in Synergon's repository:
 * wiki/50-implementation/framed-page.md.
 */
export type SiteWord = 'ready' | 'leave'

/** What a message holds, if that very frame said it, from Synergon; else undefined. */
export const siteSaid = (event: { readonly origin: string; readonly source: unknown; readonly data: unknown }, frame: unknown): unknown =>
  frame === null || frame === undefined || event.source !== frame || event.origin !== COMPONENT_SITE ? undefined : event.data

/** The word a message holds, if that very frame said it, from Synergon; else null. */
export const siteWord = (event: { readonly origin: string; readonly source: unknown; readonly data: unknown }, frame: unknown): SiteWord | null => {
  const said = siteSaid(event, frame)
  const type: unknown = typeof said === 'object' && said !== null ? (said as { readonly type?: unknown }).type : undefined
  return type === 'ready' || type === 'leave' ? type : null
}

/** How long the page may take to say it listens before its place says it cannot be shown. */
export const SITE_PATIENCE_MS = 20_000

/** A page that listens: what it is told, and the keyboard given to it. */
export interface SitePage { readonly tell: (message: object) => void; readonly focus: () => void }
