import { describe, expect, test } from 'bun:test'
import { BRAND_TITLE, pageTitle, withUnreadCount } from './page-title.ts'

describe('tab titles', () => {
  test('end in " · Leitbild.ai"', () => {
    expect(BRAND_TITLE).toBe('Leitbild.ai')
    expect(pageTitle('Grid study')).toBe('Grid study · Leitbild.ai')
    expect(pageTitle('  Halden: loss of offsite power ')).toBe('Halden: loss of offsite power · Leitbild.ai')
  })

  test('show the brand alone while nothing is known', () => {
    expect(pageTitle(null)).toBe('Leitbild.ai')
    expect(pageTitle(undefined)).toBe('Leitbild.ai')
    expect(pageTitle('   ')).toBe('Leitbild.ai')
  })

  test('never use the old " · Leitbild" suffix', () => {
    for (const title of [pageTitle('Scene'), pageTitle(null)]) expect(title).not.toMatch(/· Leitbild$/)
  })

  test('lead with the unread direct-message count, and only when there is one', () => {
    expect(withUnreadCount('PWR 4-loop · Leitbild.ai', 3)).toBe('(3) PWR 4-loop · Leitbild.ai')
    expect(withUnreadCount('PWR 4-loop · Leitbild.ai', 0)).toBe('PWR 4-loop · Leitbild.ai')
  })
})
