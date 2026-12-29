// How large a drawing is drawn: the whole of it, or a size at which its letters are read.
import { expect, test } from 'bun:test'
import { FLOW_TEXT } from '../../../features/displays/topology/text.ts'
import { type Zoom, fitting, larger, scaleOf, smaller, zoomsIn } from '../zoom.ts'

/** The overview of a unit as it was measured on the page: beside the map at 1366 and 1600 px, in place of the map at 1600, and on a phone. */
const UNIT = { width: 1488, height: 936 }, ROOMS = [455, 572, 832, 358], SMALLEST = Math.min(...Object.values(FLOW_TEXT).map(({ size }) => size)), READ = 11

test('fitted beside a map no letter can be read, and one step makes all of them large enough', () => {
  for (const width of ROOMS) {
    const fits = fitting(UNIT, { width, height: 0 }, false)
    expect(SMALLEST * scaleOf('fit', fits)).toBeLessThan(READ)
    const next = larger('fit', fits)!
    expect(SMALLEST * scaleOf(next, fits)).toBeGreaterThanOrEqual(READ)
  }
})

test('it goes larger step by step to an end, and smaller to the whole of it and no further', () => {
  const steps = (from: Zoom, step: typeof larger, fits: number): readonly Zoom[] => { const next = step(from, fits); return next === undefined ? [] : [next, ...steps(next, step, fits)] }
  expect(steps('fit', larger, 0.3)).toEqual([1, 1.4, 2])
  expect(steps(2, smaller, 0.3)).toEqual([1.4, 1, 0.7, 0.5, 'fit'])
  expect(steps(2, smaller, 0.7)).toEqual([1.4, 1, 'fit'])
  // In a room where the whole of it is as large as it is made, or larger, the next step is larger still.
  expect(steps('fit', larger, 1)).toEqual([1.4, 2]); expect(steps('fit', larger, 1.5)).toEqual([2]); expect(steps('fit', larger, 2.5)).toEqual([])
  expect(smaller('fit', 0.3)).toBeUndefined()
  // On a page of its own it fills the room, beside another panel it is never larger than it is made.
  expect([fitting(UNIT, { width: 2976, height: 1872 }, true), fitting(UNIT, { width: 2976, height: 1872 }, false), fitting(UNIT, { width: 1488, height: 468 }, true), fitting(UNIT, { width: 0, height: 0 }, true)]).toEqual([2, 1, 0.5, 1])
})

test('this browser remembers the size for each display, whatever its edition, and nothing that is broken', () => {
  const kept = new Map<string, string>(), storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }, zooms = zoomsIn(() => storage)
  expect(zooms.of('t/overview#1')).toBe('fit')
  zooms.keep('t/overview#1', 1.4); zooms.keep('t/core#1', 2)
  expect([zooms.of('t/overview#2'), zooms.of('t/core#1'), zooms.of(undefined)]).toEqual([1.4, 2, 'fit'])
  zooms.keep('t/overview#2', 'fit')
  expect([zooms.of('t/overview#1'), zooms.of('t/core#1')]).toEqual(['fit', 2])
  for (const broken of ['{', 'null', '[]', '{"t/core":7}', '{"t/core":"x"}']) { kept.set([...kept.keys()][0]!, broken); expect(zooms.of('t/core#1')).toBe('fit') }
  const none = zoomsIn(() => { throw new Error('refused') })
  none.keep('t/core#1', 2)
  expect(none.of('t/core#1')).toBe('fit')
})
