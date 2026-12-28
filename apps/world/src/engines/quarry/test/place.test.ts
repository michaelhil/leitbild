// The place as the engine holds it: opened as the laws open it, and kept and opened again in the middle of digging and tipping.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Data } from '@leitbild/scenario'
import { openPlace, STEPS } from '@leitbild/workplace'
import { begins, cameTo, type Doing, hands } from '../hands.ts'
import { openQuarry, type PlaceFile, type Quarry, standsOf } from '../place.ts'

const file = await Bun.file(join(import.meta.dir, '../places/halden-quarry.json')).json() as PlaceFile
const machines = (loader: Quarry['loader']['run'], truck: Quarry['truck']['run']): string => JSON.stringify([loader.read(), loader.place!(), truck.read(), truck.place!()])
const whole = (q: Quarry): string => machines(q.loader.run, q.truck.run)
const total = (q: Quarry): number => { const { heap, ground, air, bucket, body } = q.stone(); return heap + ground + air + bucket + body }

test('the engine opens the place as the laws open it: under the same levers both go the same, step for step', () => {
  const laws = openPlace(file.scene, file.ground, is => file.values[is]!), ours = openQuarry(file, standsOf(file.scene))
  const [loader, truck] = laws.machines
  expect(whole(ours)).toBe(machines(loader!.run, truck!.run))
  // into the heap and round, the arms up, the truck's body up; and a switch
  const moved: Readonly<Record<number, readonly [Record<string, number>, Record<string, number>]>> = {
    0: [{ go: 1 }, { go: 0.5, turn: 1 }], 420: [{ go: 1, turn: -0.4 }, { go: -0.5 }], 720: [{ lift: 1, tilt: 1 }, { body: 1 }], 1080: [{}, {}],
  }
  const before = total(ours)
  for (let step = 0; step < 25 * STEPS; step++) {
    const now = moved[step]
    if (now) { loader!.run.steer!(now[0]); ours.loader.run.steer!(now[0]); truck!.run.steer!(now[1]); ours.truck.run.steer!(now[1]) }
    if (step === 600) { loader!.run.set({ carry: 'on' }); ours.loader.run.set({ carry: 'on' }) }
    laws.step(); ours.step()
    if (step % STEPS === 0) expect(whole(ours)).toBe(machines(loader!.run, truck!.run))
  }
  expect(whole(ours)).toBe(machines(loader!.run, truck!.run))
  // it dug, and no stone was lost
  expect(ours.stone().bucket).toBeGreaterThan(1)
  expect(total(ours)).toBeCloseTo(before, 9)
})

test('kept while the loader digs and the truck tips, and opened again, it goes on the same to the digit; what is kept is small', () => {
  const one = openQuarry(file, standsOf(file.scene))
  one.fills(9)
  expect(one.stone().body).toBeCloseTo(9, 2)
  const before = total(one)
  let doing: Doing | undefined
  /** One step of the place with the hands at the loader, in each of the places given: the same hands, and the same levers. */
  const step = (...places: readonly Quarry[]): void => {
    const d = doing
    for (const q of places) {
      if (d !== undefined) {
        const next = hands('loader', d, q.steps, STEPS, q.loader.run.read() as Record<string, number>, q.loader.run.settings)
        q.loader.run.steer!(next.levers)
        if (next.set) q.loader.run.set(next.set)
        doing = next.doing
      }
      q.step()
    }
  }
  // the body takes its time to rise: the loader begins to dig when the stone begins to run
  one.truck.run.steer!({ body: 1 })
  for (let i = 0; i < 20 * STEPS; i++) step(one)
  doing = begins('digs', one.steps, one.loader.run.read() as Record<string, number>, 0)
  for (let i = 0; i < 10.5 * STEPS; i++) step(one)
  // in the middle of both: the bucket is in the heap, and stone runs out of the body and falls
  expect(doing).toMatchObject({ what: 'digs' })
  expect(one.stone().bucket).toBeGreaterThan(1)
  expect(one.stone().body).toBeLessThan(8.5)
  expect(one.stone().body).toBeGreaterThan(0.5)
  expect(one.stone().air).toBeGreaterThan(0)
  const kept = JSON.stringify(one.keep())
  expect(kept.length).toBeLessThan(60_000)
  const other = openQuarry(file, standsOf(file.scene), JSON.parse(kept) as Data)
  expect(whole(other)).toBe(whole(one))
  expect(other.stone()).toEqual(one.stone())
  other.truck.run.steer!({ body: 1 })
  for (let i = 0; i < 30 * STEPS; i++) {
    step(one, other)
    if (i % STEPS === 0) expect(whole(other)).toBe(whole(one))
  }
  expect(whole(other)).toBe(whole(one))
  expect(other.stone()).toEqual(one.stone())
  expect(Buffer.from(other.yard.ground.heights.buffer).equals(Buffer.from(one.yard.ground.heights.buffer))).toBe(true)
  // the bucket came out full, the body ran empty, and no stone was lost
  expect(one.stone().bucket).toBeGreaterThan(5)
  expect(total(one)).toBeCloseTo(before, 9)
})

test('a place on the earth says how far it is above the ground as the ground lies now: nought on the floor and on the heap alike', () => {
  const q = openQuarry(file, standsOf(file.scene))
  // both machines stand on the floor; to a few centimetres, since the floor is not even under their wheels
  for (const kind of ['loader', 'truck'] as const) expect(Math.abs(q.onEarth(q[kind].run.place!()).up)).toBeLessThan(0.05)
  for (let step = 0; step < 2 * STEPS; step++) q.step()
  for (const kind of ['loader', 'truck'] as const) expect(Math.abs(q.onEarth(q[kind].run.place!()).up)).toBeLessThan(0.05)
  // on top of the heap, where more than a metre of stone lies: what stands on the stone is at nought, not a metre up
  let top: { x: number; y: number } | undefined
  for (let x = 10; x <= 40 && !top; x += 0.5) for (let y = 10; y <= 40 && !top; y += 0.5) if (q.loose(x, y) > 1) top = { x, y }
  expect(top).toBeDefined()
  const on = q.yard.high(top!.x, top!.y)
  expect(q.onEarth({ ...top!, z: on, yaw: 0 }).up).toBe(0)
  expect(q.onEarth({ ...top!, z: on + 2.5, yaw: 0 }).up).toBe(2.5)
  // never metres above the sea, which the place lies at more than a hundred of
  expect(q.earth.up).toBeGreaterThan(100)
})

test('a loader that emptied says what the truck got of it, by what the truck\'s load grew by, and names no truck where none stood before it', () => {
  const emptying = (truck: boolean, body: number): Doing => ({ what: 'empties', began: 0, part: 'tip', since: 0, truck, had: 8.23, touched: 0, body })
  // all of it lies in the truck: the short sentence
  expect(cameTo('loader', emptying(true, 3), { load: 0.01 }, 11.2)).toBe('It emptied 8.2 t over the truck.')
  // some of it fell beside the truck
  expect(cameTo('loader', emptying(true, 3), { load: 0.01 }, 4.37)).toBe('It emptied 8.2 t: 1.4 t on the truck, the rest beside it.')
  // it stood before the truck and too far off, or askew: nothing landed in it, and the sentence says so
  expect(cameTo('loader', emptying(true, 3), { load: 0.01 }, 3)).toBe('It emptied 8.2 t: 0.0 t on the truck, the rest beside it.')
  // a truck that tipped meanwhile got none of it by this count
  expect(cameTo('loader', emptying(true, 3), { load: 0.01 }, 0)).toBe('It emptied 8.2 t: 0.0 t on the truck, the rest beside it.')
  // what is still in the bucket is not emptied, and is said
  expect(cameTo('loader', emptying(true, 3), { load: 2 }, 9.23)).toBe('It emptied 6.2 t over the truck. 2.0 t are still in it.')
  // no truck before it: no word of one, however the truck's load went
  expect(cameTo('loader', emptying(false, 3), { load: 0.01 }, 9)).toBe('It emptied 8.2 t where it stood.')
  expect(cameTo('truck', { ...emptying(false, 0), had: 15.7 }, { load: 0 }, 0)).toBe('It emptied 15.7 t onto the ground behind it.')
})
