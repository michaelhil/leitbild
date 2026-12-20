import { expect, test } from 'bun:test'
import { aimLinks } from './answer-links.ts'

// Anchors as a page gives them: an href, and its protocol and origin read against the page's address. That a browser then
// opens the whole window is checked in a browser.
const page = 'https://leitbild.example/workspaces/w/agents/?room=r'
const aimed = (...hrefs: string[]) => {
  const links = hrefs.map(href => { const { protocol, origin } = new URL(href, page); return { getAttribute: () => href, protocol, origin, target: '', rel: '' } })
  aimLinks({ querySelectorAll: () => links } as unknown as ParentNode, new URL(page).origin)
  return links.map(({ target, rel }) => [target, rel])
}

test('a link to a page of Leitbild itself opens in the whole window, whichever page it is and however it is written', () => {
  expect(aimed('/workspaces/w/world/scenes/scene-1', 'https://leitbild.example/wiki/world', '../planning/plans/p', '?room=other')).toEqual(Array(4).fill(['_top', '']))
})

test('a link to another site opens in a tab of its own', () => {
  expect(aimed('https://www.nrc.gov/docs', 'http://leitbild.example/wiki', '//example.org/a')).toEqual(Array(3).fill(['_blank', 'noopener noreferrer']))
})

test('a link within the answer and one that is no web page stay as they are', () => {
  expect(aimed('#sources', 'mailto:someone@example.org')).toEqual(Array(2).fill(['', '']))
})
