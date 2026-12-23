import { expect, test } from 'bun:test'
import { addressFrom } from '../src/index.ts'

test('tiles and fonts are read from the site the style lies on', () => {
  const elsewhere = addressFrom('https://leitbild.app/map/style.json', 'https://synergon.mightwork.ai/worlds/norway/')
  expect(elsewhere('/map/tiles/current/4/8/4.mvt')).toBe('https://leitbild.app/map/tiles/current/4/8/4.mvt')
  expect(elsewhere('https://tiles.mapterhorn.com/4/8/4.webp')).toBe('https://tiles.mapterhorn.com/4/8/4.webp')
})

test('a style of the page’s own site is read as before', () => {
  const home = addressFrom('/map/style.json?theme=dark', 'https://leitbild.app/workspaces/main/world/')
  expect(home('/map/style.json?theme=dark')).toBe('https://leitbild.app/map/style.json?theme=dark')
  expect(home('/map/fonts/Noto%20Sans%20Regular/0-255.pbf?build=1')).toBe('https://leitbild.app/map/fonts/Noto%20Sans%20Regular/0-255.pbf?build=1')
})
