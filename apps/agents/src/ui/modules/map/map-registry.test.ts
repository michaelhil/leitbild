import { expect, test } from 'bun:test'
import { createMapHolder } from './map-registry.ts'

const page = () => {
  let sweep: (() => void) | null = null
  const maps = createMapHolder({ setInterval: work => { sweep = work; return 1 }, clearInterval: () => { sweep = null } })
  const draw = (remove: () => void = () => undefined) => {
    const container = { isConnected: true }, drawn = { container, removed: 0 }
    maps.hold({ remove: () => { drawn.removed += 1; remove() } }, container)
    return drawn
  }
  return { draw, tick: () => sweep?.(), sweeping: () => sweep !== null }
}

test('a map whose container has left the page is removed once, at the next sweep, and the others stay', () => {
  const { draw, tick } = page(), first = draw(), second = draw()
  tick()
  expect([first.removed, second.removed]).toEqual([0, 0])
  first.container.isConnected = false
  tick()
  tick()
  expect([first.removed, second.removed]).toEqual([1, 0])
})

test('the sweep runs only while there are maps, and one that fails to go does not keep the others', () => {
  const { draw, tick, sweeping } = page()
  expect(sweeping()).toBe(false)
  const gone = draw(() => { throw new Error('Map container is already removed') }), other = draw()
  expect(sweeping()).toBe(true)
  for (const map of [gone, other]) map.container.isConnected = false
  tick()
  expect([gone.removed, other.removed, sweeping()]).toEqual([1, 1, false])
  draw()
  expect(sweeping()).toBe(true)
})
