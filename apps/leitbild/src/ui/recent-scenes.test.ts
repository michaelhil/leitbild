import { describe, expect, test } from 'bun:test'
import { RECENT_LIMIT, RECENT_SCENES_KEY, createRecentScenes, recentHref } from './recent-scenes.ts'

const memoryStorage = () => {
  const items = new Map<string, string>()
  return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value) }, removeItem: (key: string) => { items.delete(key) } }
}

describe('recent scenes in this browser', () => {
  test('keeps each scene once, with its last session, newest first, at most the limit', () => {
    const storage = memoryStorage()
    const recent = createRecentScenes(storage)
    expect(recent.recent()).toEqual([])
    recent.opened({ scene: 'supply-run', session: 'scene-1', label: 'Supply run' })
    recent.opened({ scene: 'halden', session: 'scene-2', label: null })
    recent.opened({ scene: 'supply-run', session: 'scene-3', label: 'Supply run' })
    expect(recent.recent()).toEqual([
      { scene: 'supply-run', session: 'scene-3', label: 'Supply run' },
      { scene: 'halden', session: 'scene-2', label: null },
    ])
    expect(JSON.parse(storage.items.get(RECENT_SCENES_KEY)!)).toHaveLength(2)
    for (let index = 0; index < RECENT_LIMIT + 3; index++) recent.opened({ scene: `s${index}`, session: `scene-${index}`, label: null })
    expect(recent.recent()).toHaveLength(RECENT_LIMIT)
    expect(recent.recent()[0]!.scene).toBe(`s${RECENT_LIMIT + 2}`)
  })

  test('reads nothing it does not understand, and works without storage', () => {
    const storage = memoryStorage()
    storage.items.set(RECENT_SCENES_KEY, JSON.stringify([{ scene: 'a', session: 'scene-1', label: null }, { scene: 1 }, 'b']))
    expect(createRecentScenes(storage).recent()).toEqual([{ scene: 'a', session: 'scene-1', label: null }])
    storage.items.set(RECENT_SCENES_KEY, 'not json')
    expect(createRecentScenes(storage).recent()).toEqual([])
    const none = createRecentScenes(null)
    none.opened({ scene: 'a', session: 'scene-1', label: null })
    expect(none.recent()).toEqual([])
    const throwing = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => {} }
    expect(createRecentScenes(throwing).recent()).toEqual([])
    expect(() => createRecentScenes(throwing).opened({ scene: 'a', session: 'scene-1', label: null })).not.toThrow()
  })

  test('links each entry to its session', () => {
    expect(recentHref({ scene: 'supply-run', session: 'scene-1', label: null })).toBe('/?scene=supply-run&session=scene-1')
  })
})
