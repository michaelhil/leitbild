// How large a drawing is drawn: the whole of it, or a size at which its letters are read.
import { expect, test } from 'bun:test'
import { FLOW_TEXT } from '../../../features/displays/topology/text.ts'
import { type Zoom, firstPart, fitting, larger, opensAt, partIn, scaleOf, smaller, zoomsIn } from '../zoom.ts'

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

test('it opens whole where its letters are 9 px or more then, and else as large as it is made', () => {
  for (const width of ROOMS) expect(opensAt(fitting(UNIT, { width, height: 0 }, false))).toBe(1)
  expect([0.74, 0.75, 1, 2].map(opensAt)).toEqual([1, 'fit', 'fit', 'fit'])
  // A room that is not measured yet decides nothing.
  for (const room of [{ width: 0, height: 0 }, { width: 400, height: 0 }]) expect(opensAt(fitting(UNIT, room, true))).toBe('fit')
})

test('larger than its room, it is seen first at its top left, or where its texts begin when that corner is empty', () => {
  const text = (x: number, y: number) => ({ x, y, width: 50, height: 16 }), room = { width: 200, height: 200 }
  expect(firstPart([text(10, 10), text(10, 60), text(400, 300)], room)).toEqual({ x: 0, y: 0 })
  expect(firstPart([text(500, 300), text(500, 340), text(560, 380)], room)).toEqual({ x: 492, y: 292 })
  // One text alone in the corner is not where it begins.
  expect(firstPart([text(5, 5), ...[0, 1, 2, 3, 4].map(at => text(600, 400 + 20 * at))], room)).toEqual({ x: 592, y: 392 })
  expect(firstPart([], room)).toEqual({ x: 0, y: 0 })
})

test('what a display is of is in the middle where it would not stand whole in sight, and else nothing changes', () => {
  const text = (x: number, y: number) => ({ x, y, width: 50, height: 16 }), room = { width: 200, height: 200 }, texts = [text(10, 10), text(10, 60), text(600, 300)]
  expect(firstPart(texts, room, text(10, 60))).toEqual({ x: 0, y: 0 })
  expect(firstPart(texts, room, text(600, 300))).toEqual({ x: 525, y: 208 })
  // Cut by the edge it does not stand whole; nothing is before the start of a drawing; what is larger than the room is seen from its own start.
  expect(firstPart(texts, room, { x: 150, y: 10, width: 100, height: 16 })).toEqual({ x: 100, y: 0 })
  expect(firstPart(texts, room, { x: 600, y: 300, width: 500, height: 16 })).toEqual({ x: 592, y: 208 })
})

test('the part is the first name that is drawn, with its symbol, and not where a line only leads to it', () => {
  const item = (element: string, kind: 'item' | 'group' | 'stop', x: number, width = 60) => ({ kind, x, y: 40, width: 50, lines: [{ text: 'one', kind: 'name', style: 'name' }] as const, targets: [{ element, label: element }], area: { x, y: 0, width, height: 56 } })
  const items = [item('tank', 'stop', 0), item('tank', 'item', 300), item('pump', 'group', 500), item('bus', 'item', 0, 900)], room = { width: 200, height: 200 }
  expect(partIn(items, ['nowhere', 'tank', 'pump'], room)).toEqual({ x: 300, y: 0, width: 60, height: 56 })
  // Of a long bus bar its words.
  expect(partIn(items, ['bus'], room)).toEqual({ x: 0, y: 40, width: 50, height: 16 })
  expect(partIn(items, [''], room)).toBeUndefined()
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

test('this browser remembers the size a person chose for each display, the whole of it too, whatever its edition, and nothing that is broken', () => {
  const kept = new Map<string, string>(), storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }, zooms = zoomsIn(() => storage)
  expect(zooms.of('t/overview#1')).toBeUndefined()
  zooms.keep('t/overview#1', 1.4); zooms.keep('t/core#1', 2)
  expect([zooms.of('t/overview#2'), zooms.of('t/core#1'), zooms.of(undefined)]).toEqual([1.4, 2, undefined])
  zooms.keep('t/overview#2', 'fit')
  expect([zooms.of('t/overview#1'), zooms.of('t/core#1')]).toEqual(['fit', 2])
  for (const broken of ['{', 'null', '[]', '{"t/core":7}', '{"t/core":"x"}']) { kept.set([...kept.keys()][0]!, broken); expect(zooms.of('t/core#1')).toBeUndefined() }
  const none = zoomsIn(() => { throw new Error('refused') })
  none.keep('t/core#1', 2)
  expect(none.of('t/core#1')).toBeUndefined()
})
