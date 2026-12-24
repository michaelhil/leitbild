import { describe, expect, test } from 'bun:test'
import { createDoublePressGuard, DOUBLE_PRESS_MS, DOUBLE_PRESS_PX } from '../src/ui/embed/vignette/double-press.ts'

describe('a double press on a card', () => {
  test('is taken only by the button its first press met: it chooses, and does not carry out what came under the finger', () => {
    const taken = createDoublePressGuard()
    expect(taken({ x: 900, y: 750, atMs: 1_000, button: 'By hand' })).toBe(true)
    expect(taken({ x: 902, y: 751, atMs: 1_180, button: 'Feedwater: By hand' })).toBe(false)
    // Nor does a third press of the same burst, though the one before it was not taken.
    expect(taken({ x: 902, y: 751, atMs: 1_500, button: 'Feedwater: By hand' })).toBe(false)
    // Pressed on purpose, it is taken.
    expect(taken({ x: 902, y: 751, atMs: 1_500 + DOUBLE_PRESS_MS, button: 'Feedwater: By hand' })).toBe(true)
  })

  test('leaves a quick hand alone: the same button again, or another one at another place', () => {
    const taken = createDoublePressGuard()
    expect(taken({ x: 900, y: 750, atMs: 0, button: 'more' })).toBe(true)
    expect(taken({ x: 900, y: 750, atMs: 90, button: 'more' })).toBe(true)
    expect(taken({ x: 900, y: 750 + DOUBLE_PRESS_PX + 1, atMs: 180, button: 'Execute' })).toBe(true)
  })
})
