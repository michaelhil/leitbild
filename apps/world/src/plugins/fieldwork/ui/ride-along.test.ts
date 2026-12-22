import { describe, expect, test } from 'bun:test'
import type { OperationalObject } from '../../../core/model/index.ts'
import { minMapWidthPx, minRideWidthPx, rideLayoutFor, panelBottomClearancePx } from './dispatch-layout.ts'
import { isRideReady, RIDE_ORIGIN, rideMessage } from './ride-along.ts'

const unit = (spatial: object): OperationalObject => ({ id: 'a1', kind: 'mobile_entity', label: 'A1', pluginData: { type: 'unit', side: 'blue', load: { patient: 2 } }, spatial: { frame: { kind: 'wgs84' }, ...spatial } }) as unknown as OperationalObject
const position = { point: { type: 'Point', coordinates: [11.4, 59.1] }, observedAt: '2026-12-22T10:00:00.000Z', speedMps: 14 }

describe('What the ride tells the framed page', () => {
  test('the unit\'s place, time, speed and way, and nothing else of it', () => {
    const route = { planned: { type: 'LineString', coordinates: [[11.3, 59.1, 4], [11.5, 59.1, 5]] }, source: 'simulator', progress: { segmentIndex: 1, remainingDistanceM: 9, updatedAt: position.observedAt } }
    expect(rideMessage(unit({ position, route }), true, 'emergency-ambulance')).toEqual({
      type: 'set',
      eye: { from: 'seat', vehicle: 'a1' },
      vehicles: [{ id: 'a1', at: [11.4, 59.1], when: Date.parse(position.observedAt), route: [[11.3, 59.1], [11.5, 59.1]], next: 1, speed: 14, flies: true, model: 'emergency-ambulance' }],
    })
  })
  test('a standing unit has no way; one without a place is not told', () => {
    expect(rideMessage(unit({ position }), false)!.vehicles[0]).toEqual({ id: 'a1', at: [11.4, 59.1], when: Date.parse(position.observedAt), speed: 14, flies: false })
    expect(rideMessage(unit({}), false)).toBeNull()
  })
  test('only the frame itself, at Synergon\'s address, can say it is ready', () => {
    const frame = {}
    const said = { origin: RIDE_ORIGIN, source: frame, data: { type: 'ready' } }
    expect(isRideReady(said, frame)).toBe(true)
    for (const other of [{ ...said, origin: 'https://example.org' }, { ...said, source: {} }, { ...said, data: 'ready' }, { ...said, data: null }, { ...said, data: { type: 'set' } }]) expect(isRideReady(other, frame)).toBe(false)
    expect(isRideReady({ ...said, source: null }, null)).toBe(false)
  })
})

describe('Where the ride lies', () => {
  const none = { top: 0, right: 0, bottom: 0, left: 0 }
  test('beside the map where at least the least width of map stays clear', () => {
    for (const [width, right] of [[1440, 372], [1920, 372], [1280, 372]] as const) {
      const ride = rideLayoutFor({ width, height: 900 }, { ...none, right })
      expect(width - ride.cover.left - right).toBeGreaterThanOrEqual(minMapWidthPx)
      expect(ride.widthPx).toBeGreaterThanOrEqual(minRideWidthPx)
      expect(ride.widthPx).toBeLessThanOrEqual(width / 2)
      expect(ride.cover).toMatchObject({ top: 0, right })
    }
  })
  test('across the top where it is narrower, with as much map below it', () => {
    for (const [size, panel] of [[{ width: 1024, height: 700 }, { ...none, right: 332 }], [{ width: 390, height: 800 }, { ...none, bottom: 300 }]] as const) {
      const ride = rideLayoutFor(size, panel)
      expect(ride.cover.left).toBe(0)
      expect(size.height - ride.cover.top - Math.max(panel.bottom, panelBottomClearancePx)).toBeGreaterThanOrEqual(ride.heightPx)
      expect(ride.leftPx + ride.widthPx).toBeLessThan(size.width - panel.right)
    }
  })
})
