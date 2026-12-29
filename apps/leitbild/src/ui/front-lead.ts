// What the front page says and where its buttons lead, once the new pages come first (letting-in/front.ts). The Host writes on the page which
// of the two it is; it writes nothing while that is switched off, and then all is as it was.

import { type HeroLink, heroLinkRoute } from './landing-content.ts'
import { modalRouteUrl } from './modal-url.ts'

export type Front = 'new' | 'earlier' | undefined
export const frontOf = (said: string | undefined): Front => (said === 'new' || said === 'earlier' ? said : undefined)
/** The one the Host said, on the page that shows. */
export const frontHere = (): Front => frontOf(globalThis.document?.documentElement.dataset.front)

/** The words for the list the front page leads to. */
export const listWords = (front: Front): { readonly list: string; readonly button: string } =>
  (front === 'new' ? { list: 'Scenarios', button: 'Try a scenario' } : { list: 'Demos', button: 'Try a demo' })
/** The words of a link on a picture of the front page, and of a button in its guide: "Try the Halden demo". */
export const linkWords = (front: Front, label: string): string => (front === 'new' ? label.replace(/\bdemo\b/, 'scenario') : label)
/** What the link of a picture says and where it leads, from the page at `here`. The new scenarios have no Assistant beside them yet, so a picture that shows it
 *  leads to the earlier demo. Once they have it, `withAssistant` goes, and this with it. */
export const pictureLead = (front: Front, link: HeroLink, here: string): { readonly says: string; readonly href: string } =>
  (front === 'new' && link.kind === 'demo' && link.withAssistant === true
    ? { says: link.label.replace(/\bthe\b/, 'the earlier'), href: modalRouteUrl(heroLinkRoute(link), new URL('/?earlier', here)) }
    : { says: linkWords(front, link.label), href: modalRouteUrl(heroLinkRoute(link), here) })
/** The way from each of the two to the other. */
export const otherFront = (front: Front): { readonly says: string; readonly link: string; readonly href: string } | undefined =>
  (front === 'new' ? { says: 'Looking for a demo you know?', link: 'The earlier demos', href: '/?earlier' }
    : front === 'earlier' ? { says: 'These are the earlier demos.', link: 'To the new scenarios', href: '/' } : undefined)
