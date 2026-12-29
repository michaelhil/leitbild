// What the front page says and where its buttons lead, once the new pages come first (letting-in/front.ts). The Host writes on the page which
// of the two it is; it writes nothing while that is switched off, and then all is as it was.

import type { GuideCard } from './guide-content.ts'
import { type HeroLink, type HeroSlide, PLAIN_LINE, heroLinkRoute } from './landing-content.ts'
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
/** What the link of a picture says and where it leads, from the page at `here`. The assistant beside a new scenario answers in words alone, and only where
 *  it is switched on: so a picture that shows it with a live display in its answer leads to the earlier demo. */
export const pictureLead = (front: Front, link: HeroLink, here: string): { readonly says: string; readonly href: string } =>
  (front === 'new' && link.kind === 'demo' && link.withAssistant === true
    ? { says: link.label.replace(/\bthe\b/, 'the earlier'), href: modalRouteUrl(heroLinkRoute(link), new URL('/?earlier', here)) }
    : { says: linkWords(front, link.label), href: modalRouteUrl(heroLinkRoute(link), here) })
/** The plain line under the title. In a few of the new scenarios an AI explains, where that is switched on, and in none it proposes yet: so it promises neither. `index.html` says the same
 *  line for whoever is sent a link to the page. */
export const plainLine = (front: Front): string => (front === 'new' ? 'Take a role in a simulation of a nuclear plant, Norway’s power grid or an emergency dispatch, in your browser, alone or with others.' : PLAIN_LINE)
/** What stands under the title of a picture, and in the guide as the limits of a card. An AI's proposal that waits for a person's yes is in the earlier demos
 *  alone, so there it says so. Once the new scenarios have it, both go. */
export const pictureSays = (front: Front, { id, blurb }: Pick<HeroSlide, 'id' | 'blurb'>): string =>
  (front === 'new' && id === 'proposes' ? 'In the earlier demos, an AI agent proposes plant operations; by default nothing happens until a person approves.' : blurb)
export const cardLimits = (front: Front, { id, limits }: Pick<GuideCard, 'id' | 'limits'>): string | undefined =>
  (front === 'new' && id === 'proposals' ? 'This is how the earlier demos work. The new scenarios do not have it yet.' : limits)
/** The way from each of the two to the other. */
export const otherFront = (front: Front): { readonly says: string; readonly link: string; readonly href: string } | undefined =>
  (front === 'new' ? { says: 'Looking for a demo you know?', link: 'The earlier demos', href: '/?earlier' }
    : front === 'earlier' ? { says: 'These are the earlier demos.', link: 'To the new scenarios', href: '/' } : undefined)
