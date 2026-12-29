// What a crew sees of the traffic near its unit, with a made-up read and no session.
import { expect, test } from 'bun:test'
import type { Read } from '@leitbild/scenario'
import { geoPointFromLonLat } from '../../../core/model/index.ts'
import { createNearby } from '../nearby.ts'

test('a crew sees the vehicles near its unit, the nearest first and twelve at the most, and reads the others once a second', () => {
  // One every 20 metres to the north, 60 of them.
  const names = Array.from({ length: 60 }, (_, i) => `/roads/car-${i}`), asked: string[] = []
  const read = (traffic?: string) => ({ engine: '/dispatch', component: (name: string) => {
    asked.push(name)
    return name === '/dispatch' ? { parameters: traffic === undefined ? {} : { traffic } } : name === '/roads' ? { contains: names } : { variables: { at: { lon: 11.39, lat: 59.125 + Number(name.slice(11)) * 20 / 111_400, turn: 0 }, speed: 9 } }
  } }) as unknown as Read
  const near = createNearby(), here = geoPointFromLonLat(11.39, 59.125), seen = (time: number): string[] => (near(read('/roads'), '/truck', here, time) as { list: { name: string }[] }).list.map(({ name }) => name)
  expect(seen(5)).toEqual(names.slice(0, 12))
  asked.length = 0; expect(seen(5.1)).toEqual(names.slice(0, 12)); expect(asked.length).toBeLessThan(15)
  asked.length = 0; seen(6.1); expect(asked.length).toBeGreaterThan(60)
  expect(near(read(), '/truck', here, 7)).toBeNull()
})
