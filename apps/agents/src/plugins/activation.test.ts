import { describe, expect, test } from 'bun:test'
import { effectiveActivePlugins, effectiveActivePluginSet, isPluginActiveInRoom } from './activation.ts'

// room.activePlugins is the exact truth. Built-in and authored contributions
// are not plugins and therefore never appear here.

const room = (plugins: string[]) => ({ getActivePlugins: () => plugins })

describe('effectiveActivePlugins', () => {
  test('empty room → empty list (no implicit augmentation)', () => {
    expect(effectiveActivePlugins(room([]))).toEqual([])
  })

  test('returns exactly what the room reports', () => {
    expect(effectiveActivePlugins(room(['demos', 'pwr-ops', 'site-survey'])))
      .toEqual(['demos', 'pwr-ops', 'site-survey'])
  })

  test('preserves order verbatim', () => {
    expect(effectiveActivePlugins(room(['z', 'a', 'm']))).toEqual(['z', 'a', 'm'])
  })
})

describe('effectiveActivePluginSet', () => {
  test('mirrors room.activePlugins as a Set', () => {
    const s = effectiveActivePluginSet(room(['demos', 'site-survey']))
    expect(s.has('demos')).toBe(true)
    expect(s.has('site-survey')).toBe(true)
    expect(s.has('cafes')).toBe(false)
  })

  test('empty room → empty set', () => {
    expect(effectiveActivePluginSet(room([])).size).toBe(0)
  })
})

describe('isPluginActiveInRoom', () => {
  test('present in activePlugins → true', () => {
    expect(isPluginActiveInRoom(room(['demos', 'site-survey']), 'demos')).toBe(true)
    expect(isPluginActiveInRoom(room(['demos', 'site-survey']), 'site-survey')).toBe(true)
  })

  test('absent → false', () => {
    expect(isPluginActiveInRoom(room([]), 'demos')).toBe(false)
    expect(isPluginActiveInRoom(room(['site-survey']), 'cafes')).toBe(false)
  })
})
