import { expect, test } from 'bun:test'
import { frontOf, linkWords, listWords, otherFront } from './front-lead.ts'
import { HERO_SLIDES } from './landing-content.ts'
import { modalRouteUrl } from './modal-url.ts'

test('where the Host says nothing, or something else, the front page says what it always said', () => {
  for (const front of [undefined, frontOf('else'), frontOf('')]) {
    expect(listWords(front)).toEqual({ list: 'Demos', button: 'Try a demo' })
    expect(otherFront(front)).toBeUndefined()
    for (const { link } of HERO_SLIDES) expect(linkWords(front, link.label)).toBe(link.label)
  }
})
test('the new front page names what it leads to, and each of the two leads to the other', () => {
  expect(listWords('new').button).toBe('Try a scenario')
  expect(HERO_SLIDES.map(({ link }) => linkWords('new', link.label)).filter(label => /demo/i.test(label))).toEqual([])
  expect([otherFront('new')?.href, otherFront('earlier')?.href]).toEqual(['/?earlier', '/'])
  // The earlier page stays the earlier one while its list is open.
  expect(modalRouteUrl({ kind: 'demos', demo: 'world:halden-emergency' }, 'http://site.test/?earlier')).toBe('/?earlier=&demos=world%3Ahalden-emergency')
})
