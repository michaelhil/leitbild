import { describe, expect, test } from 'bun:test'
import type { OperationalObject } from '../../../core/model/index.ts'
import { minMapWidthPx, minRideWidthPx, rideLayoutFor, panelBottomClearancePx } from './dispatch-layout.ts'
import { carRideMessage, createPlaceTeller, placesMessage, RIDE_ORIGIN, rideMessage, restMessage, rideWordOf, type HandPlace } from './ride-along.ts'

const unit = (spatial: object): OperationalObject => ({ id: 'a1', kind: 'mobile_entity', label: 'A1', pluginData: { type: 'unit', side: 'blue', load: { crate: 2 } }, spatial: { frame: { kind: 'wgs84' }, ...spatial } }) as unknown as OperationalObject
const position = { point: { type: 'Point', coordinates: [11.4, 59.1] }, observedAt: '2026-12-22T10:00:00.000Z', speedMps: 14 }

describe('What the ride tells the framed page', () => {
  test('the unit\'s place, time, speed and way, and nothing else of it', () => {
    const route = { planned: { type: 'LineString', coordinates: [[11.3, 59.1, 4], [11.5, 59.1, 5]] }, source: 'simulator', progress: { segmentIndex: 1, remainingDistanceM: 9, updatedAt: position.observedAt } }
    expect(rideMessage(unit({ position, route }), true, 'some-vehicle')).toEqual({
      type: 'set',
      eye: { from: 'seat', vehicle: 'a1' },
      vehicles: [{ id: 'a1', at: [11.4, 59.1], when: Date.parse(position.observedAt), route: [[11.3, 59.1], [11.5, 59.1]], next: 1, to: [11.5, 59.1], speed: 14, flies: true, model: 'some-vehicle' }],
    })
  })
  test('off its way it has no way but where it is going; driven by hand, the eye says so', () => {
    const route = { planned: { type: 'LineString', coordinates: [[11.3, 59.1], [11.5, 59.1]] }, source: 'simulator' }
    expect(rideMessage(unit({ position, route }), false, undefined, 'waits')).toEqual({
      type: 'set',
      eye: { from: 'seat', vehicle: 'a1', hand: 'waits' },
      vehicles: [{ id: 'a1', at: [11.4, 59.1], when: Date.parse(position.observedAt), to: [11.5, 59.1], speed: 14, flies: false }],
    })
  })
  test('a standing unit has no way; one without a place is not told', () => {
    expect(rideMessage(unit({ position }), false)!.vehicles[0]).toEqual({ id: 'a1', at: [11.4, 59.1], when: Date.parse(position.observedAt), speed: 14, flies: false })
    expect(rideMessage(unit({}), false)).toBeNull()
  })
  test('that nobody looks is one word alone', () => { expect(restMessage).toEqual({ type: 'rest' }) })
  test('which sets of the special places the scene shows, by their names', () => {
    expect(placesMessage(['moss-harbour/afloat', 'moss-harbour/incident'])).toEqual({ type: 'places', sets: ['moss-harbour/afloat', 'moss-harbour/incident'] })
  })
  test('only the frame itself, at Synergon\'s address, is heard', () => {
    const frame = {}
    const said = { origin: RIDE_ORIGIN, source: frame, data: { type: 'ready' } }
    expect(rideWordOf(said, frame)).toEqual({ type: 'ready' })
    for (const other of [{ ...said, origin: 'https://example.org' }, { ...said, source: {} }, { ...said, data: 'ready' }, { ...said, data: null }, { ...said, data: { type: 'set' } }]) expect(rideWordOf(other, frame)).toBeNull()
    expect(rideWordOf({ ...said, source: null }, null)).toBeNull()
  })
  test('it says where a unit driven by hand is, or why one cannot be driven; a place that is none is not heard', () => {
    const frame = {}
    const heard = (data: unknown) => rideWordOf({ origin: RIDE_ORIGIN, source: frame, data }, frame)
    const place = { type: 'at', vehicle: 'a1', at: [11.4, 59.1], speed: 9 }
    expect(heard(place)).toEqual({ type: 'at', vehicle: 'a1', place: { at: [11.4, 59.1], speedMps: 9 } })
    expect(heard({ type: 'refused', vehicle: 'a1', why: 'No road here' })).toEqual({ type: 'refused', vehicle: 'a1', why: 'No road here' })
    for (const wrong of [{ ...place, at: [11.4] }, { ...place, at: [11.4, 95] }, { ...place, speed: -1 }, { ...place, speed: Number.NaN }, { ...place, vehicle: 7 }, { type: 'refused', vehicle: 'a1' }]) expect(heard(wrong)).toBeNull()
    expect(rideWordOf({ origin: 'https://example.org', source: frame, data: place }, frame)).toBeNull()
  })
  test('places are told one at a time, only the newest waiting', async () => {
    const told: number[] = []
    let answer: () => void = () => {}
    const teller = createPlaceTeller(async place => {
      told.push(place.speedMps)
      await new Promise<void>(resolve => { answer = resolve })
    })
    const place = (speedMps: number): HandPlace => ({ at: [11.4, 59.1], speedMps })
    for (const speed of [1, 2, 3]) teller.push(place(speed))
    expect(told).toEqual([1])
    answer()
    await Bun.sleep(0)
    expect(told).toEqual([1, 3])
    answer()
    await teller.settled()
    teller.push(place(4))
    expect(told).toEqual([1, 3, 4])
    answer()
    await teller.settled()
  })
})

describe('The ride with a car of the background traffic', () => {
  const marks = [['car1', 11.39, 59.125, 90, 10], ['car2', 11.391, 59.125, 270, 10], ['far', 11.41, 59.125, 0, 10]] as const
  const moved = { pluginId: 'traffic', at: '2026-12-23T04:00:00.000Z', marks: marks.map(mark => [...mark] as [string, number, number, number, number]), people: [['person1', 11.3901, 59.125, 0, 1.3], ['person2', 11.4, 59.125, 0, 1.3]] as [string, number, number, number, number][], labels: {} }
  test('the page is told of the cars near it, the nearest first, and which one to be behind', () => {
    expect(carRideMessage('car1', moved, [], () => undefined)).toEqual({
      type: 'set', eye: { from: 'behind', car: 'car1' }, vehicles: [], cars: { when: Date.parse(moved.at), marks: [moved.marks[0]!, moved.marks[1]!], people: [moved.people[0]!] },
    })
  })
  test('one walks along with a person as one rides along with a car', () => { expect(carRideMessage('person1', moved, [], () => undefined)!.eye).toEqual({ from: 'behind', car: 'person1' }) })
  test('nothing is told once it is gone', () => { expect(carRideMessage('car9', moved, [], () => undefined)).toBeNull() })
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
