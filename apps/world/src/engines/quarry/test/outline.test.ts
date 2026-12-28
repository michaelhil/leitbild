// A machine is in the stone's way: what is dropped beside a standing one and over it comes to rest outside it, not a unit of stone is lost
// or made, and when it has driven away the stone lies where it lay, but for what then slides to its own slope.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Data } from '@leitbild/scenario'
import { STEPS } from '@leitbild/workplace'
import { openQuarry, type PlaceFile, type Quarry, standsOf } from '../place.ts'

const file = await Bun.file(join(import.meta.dir, '../places/halden-quarry.json')).json() as PlaceFile
type Kind = 'loader' | 'truck'
/** What is near the ground of each, in its own metres ahead and to its left, a hand's breadth smaller than the machine is: from its tail to
 *  its front, and half its width. The loader's rear half; its front half ends in the boom. */
const NEAR: Readonly<Record<Kind, readonly [from: number, to: number, half: number]>> = { truck: [-3, 5.5, 1.1], loader: [-2.9, 2.6, 1.45] }
const point = (q: Quarry, kind: Kind, ahead: number, left: number): readonly [number, number] => {
  const { x, y, yaw } = q[kind].run.place!(), c = Math.cos(yaw), s = Math.sin(yaw)
  return [x + ahead * c - left * s, y + ahead * s + left * c]
}
/** How deep stone lies under a machine at most, m. */
const under = (q: Quarry, kind: Kind): number => {
  const [from, to, half] = NEAR[kind]
  let most = 0
  for (let ahead = from; ahead <= to; ahead += 0.05) for (let left = -half; left <= half; left += 0.05) most = Math.max(most, q.loose(...point(q, kind, ahead, left)))
  return most
}
const units = (q: Quarry): number => q.yard.ground.total() + q.truck.body.load.total() + q.loader.state.bucket + q.yard.state.air.reduce((sum, one) => sum + one.units, 0)
const drop = (q: Quarry, tonnes: number, places: readonly (readonly [number, number])[]): void => { for (const [x, y] of places) q.yard.fall(x, y, 3.5, Math.round(tonnes / q.tonne / places.length)) }
const goes = (q: Quarry, seconds: number): void => { for (let i = 0; i < seconds * STEPS; i++) q.step() }
const along = (q: Quarry, kind: Kind, left: number, from: number, to: number): (readonly [number, number])[] => Array.from({ length: 20 }, (_, i) => point(q, kind, from + (to - from) * i / 19, left))

for (const kind of ['truck', 'loader'] as const) test(`stone dropped beside a standing ${kind} and over it comes to rest outside it, and none is lost`, () => {
  const q = openQuarry(file, standsOf(file.scene))
  expect(under(q, kind)).toBe(0)
  const before = units(q), [from, to, half] = NEAR[kind]
  // along its left side; behind it; and on the machine itself: on the truck's cab, ahead of its body
  drop(q, 8, along(q, kind, half + 0.9, from + 1, to - 1)); drop(q, 3, [point(q, kind, from - 1.2, 0)]); drop(q, 2, [point(q, kind, kind === 'truck' ? 4.5 : -2, 0.1)])
  const all = units(q)
  expect((all - before) * q.tonne).toBeCloseTo(13, 1)
  for (let second = 0; second < 20; second++) { goes(q, 1); expect(under(q, kind)).toBe(0) }
  expect(q.yard.state.air).toHaveLength(0)
  expect(q.truck.body.load.total()).toBe(0)
  expect(units(q)).toBe(all)
  expect(q.yard.ground.still).toBe(true)
  // it lies against the machine: close to its side it is deep
  expect(Math.max(...along(q, kind, half + 0.6, from + 1.5, to - 1.5).map(at => q.loose(...at)))).toBeGreaterThan(0.4)
})

test('a truck drives away from the stone that lies against it: the stone stays, and slides to its own slope', () => {
  const q = openQuarry(file, standsOf(file.scene))
  const beside = along(q, 'truck', 2, -2, 3), middle = point(q, 'truck', 1, 0)
  drop(q, 12, beside)
  goes(q, 15)
  const all = units(q), deep = Math.max(...beside.map(at => q.loose(...at)))
  expect(deep).toBeGreaterThan(0.5); expect(q.loose(...middle)).toBe(0)
  const stood = q.truck.run.place!()
  q.truck.run.steer!({ go: 1 })
  // and nothing slides in under it on its way; it stops before the foot of the heap
  for (let i = 0; i < 5; i++) { goes(q, 0.5); expect(under(q, 'truck')).toBe(0) }
  q.truck.run.steer!({ brake: 1 }); goes(q, 15)
  expect(under(q, 'truck')).toBe(0)
  expect(Math.hypot(q.truck.run.place!().x - stood.x, q.truck.run.place!().y - stood.y)).toBeGreaterThan(6)
  expect(units(q)).toBe(all)
  expect(q.yard.ground.still).toBe(true)
  // where it lay it lies, a little lower, since its steep side has slid to where the truck stood; and nowhere steeper than stone holds
  const now = Math.max(...beside.map(at => q.loose(...at)))
  expect(now).toBeGreaterThan(deep * 0.5); expect(now).toBeLessThan(deep)
  const steep = Math.tan(41 * Math.PI / 180) * 0.1
  for (let ahead = -4; ahead < 5; ahead += 0.1) for (let left = -4; left < 4; left += 0.1) {
    const [x, y] = [stood.x + ahead, stood.y + left]
    expect(Math.abs(q.loose(x, y) - q.loose(x + 0.1, y))).toBeLessThan(steep + 0.05)
  }
})

test('stone that a machine has driven onto lies still under it, and is there when it has gone', () => {
  const q = openQuarry(file, standsOf(file.scene)), ahead = point(q, 'truck', 7.5, 0)
  drop(q, 0.6, [ahead])
  goes(q, 5)
  const all = units(q), lies = q.loose(...ahead)
  expect(lies).toBeGreaterThan(0.1)
  q.truck.run.steer!({ go: 0.5 })
  let over = false
  for (let i = 0; i < 12 * STEPS; i++) { q.step(); const at = q.truck.run.place!(); if (Math.hypot(at.x - ahead[0], at.y - ahead[1]) < 1) over = true }
  expect(over).toBe(true)
  expect(q.loose(...ahead)).toBeCloseTo(lies, 2)
  expect(units(q)).toBe(all)
})

test('kept while stone slides against a truck that drives off, and opened again, it goes on the same to the unit', () => {
  const one = openQuarry(file, standsOf(file.scene))
  drop(one, 12, along(one, 'truck', 2, -2, 3)); drop(one, 3, [point(one, 'truck', 4.5, 0)])
  goes(one, 0.8); one.truck.run.steer!({ go: 1 }); goes(one, 1.7)
  const other = openQuarry(file, standsOf(file.scene), JSON.parse(JSON.stringify(one.keep())) as Data)
  other.truck.run.steer!({ go: 1 })
  goes(one, 8); goes(other, 8)
  expect(Buffer.from(other.yard.ground.heights.buffer).equals(Buffer.from(one.yard.ground.heights.buffer))).toBe(true)
  expect(other.truck.run.place!()).toEqual(one.truck.run.place!())
})
