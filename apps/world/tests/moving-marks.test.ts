import { describe, expect, test } from 'bun:test'
import { marksMovedSchema, type MovingMark } from '../src/core/plugins/moving-marks.ts'
import { createMarkGlide } from '../src/ui/map-runtime/moving-marks-layer.ts'

const mark = (id: string, lon: number, lat = 59.12): MovingMark => [id, lon, lat, 90, 10]

describe('marks that move', () => {
  test('one glides from where it is drawn to where it is told, a second long', () => {
    const glide = createMarkGlide()
    glide.hear([mark('car1', 11)], 0)
    expect(glide.at(0)).toEqual([['car1', [11, 59.12], 0]])
    expect(glide.at(900)).toEqual([['car1', [11, 59.12], 1]])
    glide.hear([mark('car1', 11.0002)], 1_000)
    expect(glide.at(1_500)[0]![1][0]).toBeCloseTo(11.0001, 8)
    // The next word comes early: it goes on from where it is seen, without a jump.
    glide.hear([mark('car1', 11.0004)], 1_500)
    expect(glide.at(1_500)[0]![1][0]).toBeCloseTo(11.0001, 8)
    expect(glide.at(9_000)[0]![1][0]).toBeCloseTo(11.0004, 8)
    expect(glide.moving(9_000)).toBe(false)
  })
  test('one left out fades where it was and is gone, and one far from where it was is there at once', () => {
    const glide = createMarkGlide()
    glide.hear([mark('car1', 11), mark('car2', 11)], 0)
    glide.hear([mark('car2', 11.02)], 1_000)
    expect(glide.at(1_400)).toEqual([['car2', [11.02, 59.12], 1], ['car1', [11, 59.12], 0.5]])
    expect(glide.at(2_000)).toEqual([['car2', [11.02, 59.12], 1]])
  })
  test('a message is refused that carries anything else', () => {
    const told = { pluginId: 'traffic', at: '2026-12-23T04:00:00.000Z', marks: [mark('car1', 11)], people: [mark('person1', 11)], labels: {} }
    expect(marksMovedSchema.parse(told)).toEqual(told)
    expect(marksMovedSchema.safeParse({ ...told, marks: [['car1', 11, 59.12, 400, 10]] }).success).toBe(false)
  })
})
