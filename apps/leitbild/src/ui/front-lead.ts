// What the front page says and where its buttons lead, once the new pages come first (letting-in/front.ts). The Host writes on the page which
// of the two it is; it writes nothing while that is switched off, and then all is as it was.

import { GUIDE_PAGES, type GuideCard, type GuidePage } from './guide-content.ts'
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
/** What the link of a picture says and where it leads, from the page at `here`. The assistant beside a new scenario draws no display in its answer, and is there only where
 *  it is switched on: so a picture that shows it with a live display leads to the earlier demo. */
export const pictureLead = (front: Front, link: HeroLink, here: string): { readonly says: string; readonly href: string } =>
  (front === 'new' && link.kind === 'demo' && link.withAssistant === true
    ? { says: link.label.replace(/\bthe\b/, 'the earlier'), href: modalRouteUrl(heroLinkRoute(link), new URL('/?earlier', here)) }
    : { says: linkWords(front, link.label), href: modalRouteUrl(heroLinkRoute(link), here) })
/** The plain line under the title. In a few of the new scenarios an AI explains, and in two it proposes, but only where that is switched on: so it promises neither. `index.html` says the same
 *  line for whoever is sent a link to the page. */
export const plainLine = (front: Front): string => (front === 'new' ? 'Take a role in a simulation of a nuclear plant, Norway’s power grid or an emergency dispatch, in your browser, alone or with others.' : PLAIN_LINE)
/** What stands under the title of a picture. The picture of an AI's proposal that waits for a person's yes is of an earlier demo, and says so. */
export const pictureSays = (front: Front, { id, blurb }: Pick<HeroSlide, 'id' | 'blurb'>): string =>
  (front === 'new' && id === 'proposes' ? 'Here in an earlier demo: an AI agent proposes; by default nothing happens until a person approves.' : blurb)

/** What a card of the guide tells of the new scenarios where that differs: what it says here, in place of what it says of the earlier demos. */
const TOLD_ANEW: Readonly<Record<string, Partial<GuideCard>>> = {
  sessions: {
    title: 'Scenarios and sessions',
    body: 'A scenario is a situation as it is written, with roles in it. Choose one, then start a session of it from a role: a copy of your own, with its own clock. Send others its link, and each takes a role and sees the same session, live. No sign-in is needed.',
    why: 'One link brings people into the same situation, each with their own part in it.', media: null, wiki: [{ path: 'model/index.md', title: 'The scenario model' }],
  },
  fieldwork: {
    title: 'Emergency dispatch',
    body: 'Calls come in at the dispatch desk: an ambulance, a patrol car or a fire engine is to be sent, and there are never enough of them. Click a call to read it, choose who goes, and follow them on the map. Trucks with supplies are sent from such a desk too.',
    why: 'One way to work for emergency, supply and sea exercises, alone or as a team.', limits: 'The exercises are fictional.', media: null, wiki: [{ path: 'model/index.md', title: 'The scenario model' }],
  },
  time: {
    body: 'Time stands until you let it pass. Set the speed at the top, or let it go on to a time you choose. Where your role allows it, you can go back to an earlier time, or keep the session as it is now and start a copy from there. Try something different in the copy and compare.',
    limits: 'How fast it can go depends on the scenario.', media: null, wiki: [{ path: 'model/index.md', title: 'The scenario model' }],
  },
  plugins: {
    title: 'Components and engines',
    body: 'A scenario is put together from components: a power station, an ambulance, a ferry, a train. Engines on the server move them: one computes the grid, one a plant, one the traffic. Everybody in a session sees what the engines compute.',
    why: 'The same components and engines serve many scenarios.', media: null, wiki: [{ path: 'model/index.md', title: 'The scenario model' }],
  },
  graphs: { limits: 'This is how the earlier demos work.' },
  displays: { limits: 'This is how the earlier demos work. Every display is marked “not an operating display”.' },
  assistant: { limits: 'This is how the earlier demos work. It does not browse the web, and an answer can take up to two minutes.' },
  agents: { limits: 'This is how the earlier demos work.' },
  discovery: { limits: 'This is how the earlier demos work.' },
  proposals: { limits: 'This is how the earlier demos work. In two of the new scenarios, and only where the Assistant is switched on, it can put one step on a card. Nothing happens until a person says yes to it.' },
  inspect: { limits: 'This is how the earlier demos work.' },
}
const inNewWords = (text: string): string => text.replace(/\bscenes\b/g, 'scenarios')
/** The guide as this front page tells it. */
export const guideOf = (front: Front): readonly GuidePage[] => (front !== 'new' ? GUIDE_PAGES : GUIDE_PAGES.map(page => (page.kind !== 'chapter'
  // It is asked from no session, and sees none of the new ones.
  ? { ...page, intro: 'It answers from the Leitbild wiki and the product’s source, and shows what it used.' }
  : { ...page, cards: page.cards.map(card => ({ ...card, body: inNewWords(card.body), ...TOLD_ANEW[card.id] })) })))
/** The way from each of the two to the other. */
export const otherFront = (front: Front): { readonly says: string; readonly link: string; readonly href: string } | undefined =>
  (front === 'new' ? { says: 'Looking for a demo you know?', link: 'The earlier demos', href: '/?earlier' }
    : front === 'earlier' ? { says: 'These are the earlier demos.', link: 'To the new scenarios', href: '/' } : undefined)
