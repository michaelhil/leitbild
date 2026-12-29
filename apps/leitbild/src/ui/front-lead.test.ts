import { expect, test } from 'bun:test'
import { frontOf, linkWords, listWords, otherFront, pictureLead } from './front-lead.ts'
import { GUIDE_PAGES } from './guide-content.ts'
import { HERO_SLIDES, heroLinkRoute } from './landing-content.ts'
import { modalRouteUrl } from './modal-url.ts'

const inTheGuide = GUIDE_PAGES.flatMap(page => (page.kind === 'chapter' ? page.cards.flatMap(({ action }) => (action?.kind === 'demo' ? [action.label] : [])) : []))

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
