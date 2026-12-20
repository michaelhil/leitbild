import { describe, expect, test } from 'bun:test'
import type { SceneId } from '../src/core/model/index.ts'
import {
  readProcessDisplayWindowBounds,
  storeProcessDisplayWindowBounds,
} from '../src/ui/process-display/process-display-layout.ts'

const createMemoryStorage = () => {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value)
    },
  }
}

describe('process display window storage', () => {
  test('stores the one window bounds per scene', () => {
    const storage = createMemoryStorage()
    const sceneId = 'scene-window-test' as SceneId
    storeProcessDisplayWindowBounds({
      sceneId,
      bounds: { x: 40, y: 50, width: 900, height: 640 },
    }, storage)

    expect(readProcessDisplayWindowBounds({ sceneId }, storage)).toEqual({ x: 40, y: 50, width: 900, height: 640 })
    expect(readProcessDisplayWindowBounds({ sceneId: 'scene-other' as SceneId }, storage)).toBeNull()
    expect([...storage.values.keys()]).toEqual(['leitbild.processDisplayWindow.v2:scene-window-test'])
  })

  test('rejects corrupted window bounds visibly', () => {
    const storage = createMemoryStorage()
    storage.setItem('leitbild.processDisplayWindow.v2:scene-window-test', '{"x":1,"y":2,"width":"wide","height":4}')

    expect(() => readProcessDisplayWindowBounds({
      sceneId: 'scene-window-test' as SceneId,
    }, storage)).toThrow('invalid coordinates')
  })
})
