import { expect, test } from 'bun:test'
import { cardLimits, frontOf, linkWords, listWords, otherFront, pictureLead, pictureSays, plainLine } from './front-lead.ts'
import { GUIDE_PAGES } from './guide-content.ts'
import { HERO_SLIDES, PLAIN_LINE, heroLinkRoute } from './landing-content.ts'
import { modalRouteUrl } from './modal-url.ts'

const inTheGuide = GUIDE_PAGES.flatMap(page => (page.kind === 'chapter' ? page.cards.flatMap(({ action }) => (action?.kind === 'demo' ? [action.label] : [])) : []))
const cards = GUIDE_PAGES.flatMap(page => (page.kind === 'chapter' ? page.cards : []))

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
test('a picture that shows the Assistant leads to the earlier demo, which has it, and every other one as the front page does', () => {
  const here = 'http://site.test/', leads = (front: 'new' | undefined) => HERO_SLIDES.map(({ link }) => pictureLead(front, link, here))
  expect(leads('new').filter(({ says, href }) => /demo/i.test(says) || href.includes('earlier'))).toEqual([
    { says: 'Try the earlier Halden demo', href: '/?earlier=&demos=world%3Ahalden-offsite-power-restoration' },
  ])
  expect(leads(undefined)).toEqual(HERO_SLIDES.map(({ link }) => ({ says: link.label, href: modalRouteUrl(heroLinkRoute(link), here) })))
})
test('the new front page promises no AI that proposes: the plain line leaves it out, the picture says that it is of an earlier demo, and the card where else it is and when', async () => {
  expect(plainLine('new')).not.toMatch(/\bAI\b|propose/)
  const said = HERO_SLIDES.filter(slide => pictureSays('new', slide) !== slide.blurb), limited = cards.filter(card => cardLimits('new', card) !== card.limits)
  expect([said.map(({ id }) => id), limited.map(({ id }) => id)]).toEqual([['proposes'], ['proposals']])
  for (const text of [...said.map(slide => pictureSays('new', slide)), ...limited.map(card => cardLimits('new', card))]) expect(text).toMatch(/\bearlier demo/)
  expect(cardLimits('new', limited[0]!)).toMatch(/In two of the new scenarios, and only where the Assistant is switched on/)
  expect(said.every(slide => pictureSays('new', slide).split(/\s+/).length <= 18)).toBe(true)
  // The earlier page, and the page while all is switched off, say what they always said.
  for (const front of [undefined, 'earlier'] as const) {
    expect(plainLine(front)).toBe(PLAIN_LINE)
    expect([HERO_SLIDES.map(slide => pictureSays(front, slide)), cards.map(card => cardLimits(front, card))]).toEqual([HERO_SLIDES.map(({ blurb }) => blurb), cards.map(({ limits }) => limits)])
  }
  // Whoever is sent a link to the page reads the same line.
  const page = await Bun.file(new URL('./index.html', import.meta.url)).text()
  expect(page.split(`content="${PLAIN_LINE}" data-new="${plainLine('new')}"`)).toHaveLength(3)
})
