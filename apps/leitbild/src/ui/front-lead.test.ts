import { expect, test } from 'bun:test'
import { frontOf, guideOf, linkWords, listWords, otherFront, pictureLead, pictureSays, plainLine, slidesOf, type Front } from './front-lead.ts'
import { GUIDE_PAGES } from './guide-content.ts'
import { HERO_SLIDES, NEW_FIRST_SLIDE, PLAIN_LINE, heroLinkRoute } from './landing-content.ts'
import { modalRouteUrl } from './modal-url.ts'

const inTheGuide = GUIDE_PAGES.flatMap(page => (page.kind === 'chapter' ? page.cards.flatMap(({ action }) => (action?.kind === 'demo' ? [action.label] : [])) : []))
const cardsOf = (front: Front) => guideOf(front).flatMap(page => (page.kind === 'chapter' ? page.cards : [])), cards = cardsOf(undefined)

test('where the Host says nothing, or something else, the front page says what it always said', () => {
  for (const front of [undefined, frontOf('else'), frontOf('')]) {
    expect(listWords(front)).toEqual({ list: 'Demos', button: 'Try a demo' })
    expect(otherFront(front)).toBeUndefined()
    for (const label of [...HERO_SLIDES.map(({ link }) => link.label), ...inTheGuide]) expect(linkWords(front, label)).toBe(label)
  }
})
test('the new front page names what it leads to, and each of the two leads to the other', () => {
  expect(listWords('new').button).toBe('Try a scenario')
  expect(inTheGuide.map(label => linkWords('new', label))).toContain('Try a scenario')
  expect(inTheGuide.filter(label => /demo/i.test(linkWords('new', label)))).toEqual([])
  expect([otherFront('new')?.href, otherFront('earlier')?.href]).toEqual(['/?earlier', '/'])
  // The earlier page stays the earlier one while its list is open.
  expect(modalRouteUrl({ kind: 'demos', demo: 'world:halden-emergency' }, 'http://site.test/?earlier')).toBe('/?earlier=&demos=world%3Ahalden-emergency')
})
test('the new front page begins with a picture of a new scenario and leads there, and none of its pictures leads to an earlier demo', () => {
  const here = 'http://site.test/', leads = (front: Front) => slidesOf(front).map(({ link }) => pictureLead(front, link, here))
  expect(leads('new')[0]).toEqual({ says: 'Try the LFR-01 scenario', href: '/?demos=world%3Alfr-01' })
  expect(leads('new').filter(({ says, href }) => /demo/i.test(says) || href.includes('earlier'))).toEqual([])
  expect(slidesOf('new').slice(1)).toEqual(HERO_SLIDES.slice(1))
  for (const front of [undefined, 'earlier'] as const) expect(slidesOf(front)).toBe(HERO_SLIDES)
  expect(leads(undefined)).toEqual(HERO_SLIDES.map(({ link }) => ({ says: link.label, href: modalRouteUrl(heroLinkRoute(link), here) })))
})
test('the new front page promises no AI that proposes: the plain line leaves it out, the picture says that it is of an earlier demo, and the card where else it is and when', async () => {
  expect(plainLine('new')).not.toMatch(/\bAI\b|propose/)
  const said = slidesOf('new').filter(slide => pictureSays('new', slide) !== slide.blurb), proposals = cardsOf('new').find(({ id }) => id === 'proposals')!.limits!
  expect(said.map(({ id }) => id)).toEqual(['proposes'])
  for (const text of [...said.map(slide => pictureSays('new', slide)), proposals]) expect(text).toMatch(/\bearlier demo/)
  expect(proposals).toMatch(/In two of the new scenarios, and only where the Assistant is switched on/)
  expect(said.every(slide => pictureSays('new', slide).split(/\s+/).length <= 18)).toBe(true)
  // The earlier page, and the page while all is switched off, say what they always said.
  for (const front of [undefined, 'earlier'] as const) {
    expect(plainLine(front)).toBe(PLAIN_LINE)
    expect(HERO_SLIDES.map(slide => pictureSays(front, slide))).toEqual(HERO_SLIDES.map(({ blurb }) => blurb))
    expect(guideOf(front)).toBe(GUIDE_PAGES)
  }
  // Whoever is sent a link to the page reads the same line.
  const page = await Bun.file(new URL('./index.html', import.meta.url)).text()
  expect(page.split(`content="${PLAIN_LINE}" data-new="${plainLine('new')}"`)).toHaveLength(3)
})
test('the guide of the new front page tells of the new scenarios, or says that a card is of the earlier demos', () => {
  const anew = cardsOf('new'), ofEarlier = anew.filter(({ limits }) => limits?.startsWith('This is how the earlier demos work.'))
  expect(anew.map(({ id }) => id)).toEqual(cards.map(({ id }) => id))
  expect(ofEarlier.map(({ id }) => id)).toEqual(['graphs', 'displays', 'assistant', 'agents', 'discovery', 'proposals', 'inspect'])
  for (const { title, body, why, limits } of anew.filter(card => !ofEarlier.includes(card))) {
    expect([title, body, why, limits].join(' ')).not.toMatch(/\bscenes?\b|\bdemos?\b|Dispatch panel|Assistant is/i)
    expect(title.length).toBeLessThanOrEqual(40)
  }
  // No old picture of a page that looks different now stands beside new words.
  expect(anew.filter((card, at) => card.title !== cards[at]!.title && card.media !== null)).toEqual([])
})
