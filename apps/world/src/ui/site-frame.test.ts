import { describe, expect, test } from 'bun:test'
import { COMPONENT_SITE, componentFrameHref } from '../core/external-screens.ts'
import { siteWord } from './site-frame.ts'

describe('A page of Synergon\'s in a frame', () => {
  test('is heard only from the frame itself, at Synergon\'s address, and only in its own words', () => {
    const frame = {}
    const said = { origin: COMPONENT_SITE, source: frame, data: { type: 'ready' } }
    expect(siteWord(said, frame)).toBe('ready')
    expect(siteWord({ ...said, data: { type: 'leave' } }, frame)).toBe('leave')
    for (const other of [{ ...said, origin: 'https://example.org' }, { ...said, source: {} }, { ...said, data: 'ready' }, { ...said, data: null }, { ...said, data: { type: 'set' } }]) expect(siteWord(other, frame)).toBeNull()
    expect(siteWord({ ...said, source: null }, null)).toBeNull()
  })
  test('shows a component by the id its card names', () => {
    expect(componentFrameHref('reactor-coolant-pump')).toBe(`${COMPONENT_SITE}/components/?framed#reactor-coolant-pump`)
  })
})
