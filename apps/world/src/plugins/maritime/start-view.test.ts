import { expect, test } from 'bun:test'
import { builtinScene } from '../../scenes/definitions.ts'

test('the ferry\'s whole route stands clear of the map\'s edges when the scene opens in a small window, beside the open list', () => {
  const { opens, parts } = builtinScene('horten-moss-ferry').arranged as unknown as { opens: { lon: number; lat: number; zoom: number }; parts: { ferry: { set: { route: ReadonlyArray<{ at: readonly [number, number] }> } } } }
  // 1024 × 768: the list takes 360 px on the left, the bar 42 px above.
  const width = 1024 - 360, height = 768 - 42, world = 512 * 2 ** opens.zoom
  const x = (lon: number): number => (lon + 180) / 360 * world
  const y = (lat: number): number => (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2 * world
  for (const { at: [lon, lat] } of parts.ferry.set.route) {
    const right = x(lon) - x(opens.lon) + width / 2, down = y(lat) - y(opens.lat) + height / 2
    expect(Math.min(right, width - right)).toBeGreaterThanOrEqual(48)
    expect(Math.min(down, height - down)).toBeGreaterThanOrEqual(48)
  }
})
