// The levers of a train that go back by themselves: let go, it keeps the speed it has; what brakes it by force is stronger, and it keeps what is left.
import { expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import type { TrainKind } from '../laws/engine/country.ts'
import { advance, keeping, type Motion } from '../laws/engine/train.ts'
import { files } from './country.ts'
import { alone } from './definitions.ts'

const TRAIN = '/train-1', CAB = '/train-1/cab'
/** A train on the made-up trip, in somebody's hands, before a signal that is clear. */
const begin = async (from = 'vest-3a', to = 'as') => {
  const line = alone({ 'train-1': { label: '1', direction: 'down', from, driver: 'hand', timetable: { list: [{ station: to, stands: 60 }] } } }, { line: { line: null, from: 'Vest', to: 'Øst' }, files })
  await line.compute(0); line.take(CAB)
  const is = (): Named<Data> => line.own[TRAIN]!, speed = (): number => is().speed as number
  for (let left = 240; left > 0 && is()['devices say'] !== 'The signal is clear.'; left--) await line.pass(1)
  expect(is()).toMatchObject({ 'devices say': 'The signal is clear.', handle: -3 })
  const drive = (sent: Named<Data>, back?: 'let go' | 'gone') => line.request(TRAIN, 'drive', sent, CAB, false, back), does = (action: string, sent: Named<Data> = {}) => line.request(TRAIN, action, sent, CAB)
  return { line, is, speed, drive, does }
}

test('a speed is kept within a kilometre an hour for minutes, slow and fast, and also after the brake', () => {
  const kind = { massKg: 230_000, turning: 1.05, powerW: 4_500_000, pullN: 240_000, topKmh: 200, resistance: [1.5, 0.013, 0.00039], service: 0.9, emergency: 1.25, buildUpS: 4.8, emergencyBuildUpS: 2.8 } as unknown as TrainKind
  const from = (kmh: number, brake: number, seconds: number): { least: number; most: number; last: number } => {
    const m = { speed: kmh / 3.6, brake, acceleration: 0, demand: 0 } as Motion, seen: number[] = []
    for (let n = 0; n < seconds * 10; n++) { advance(m, kind, keeping(m.speed, kind, kmh / 3.6), 0.1); seen.push(m.speed * 3.6) }
    return { least: Math.min(...seen), most: Math.max(...seen), last: seen.at(-1)! }
  }
  for (const kmh of [5, 30, 120, 199]) { const { least, most } = from(kmh, 0, 300); expect(least).toBeGreaterThan(kmh - 1); expect(most).toBeLessThan(kmh + 1) }
  // The brake needs its time to let go, and the train comes back to what it had when the lever was let go.
  const after = from(80, 1, 120)
  expect(after.least).toBeGreaterThan(65); expect(after.most).toBeLessThan(81); expect(Math.abs(after.last - 80)).toBeLessThan(1)
  const still = { speed: 0, brake: 0.6, acceleration: 0, demand: 0 } as Motion
  for (let n = 0; n < 600; n++) advance(still, kind, keeping(still.speed, kind, 0), 0.1)
  expect([still.speed, still.brake]).toEqual([0, 0.6])
})

test('pushed it goes faster, pulled slower, and let go it keeps the speed it has; the handle ends that', async () => {
  const { line, is, speed, drive, does } = await begin()
  expect(await drive({ go: 1 })).toMatchObject({ done: true }); expect(is()).toMatchObject({ handle: 0, pushed: 1, keeps: null })
  await line.pass(12)
  const fast = speed(); expect(fast).toBeGreaterThan(15)
  expect(await drive({ go: 0 }, 'let go')).toMatchObject({ done: true, told: expect.stringContaining('keeps') })
  expect(is().pushed).toBeNull(); expect(Math.abs((is().keeps as number) - fast)).toBeLessThan(0.2)
  await line.pass(20); expect(Math.abs(speed() - fast)).toBeLessThan(1)
  await drive({ go: -0.5 }); await line.pass(3); expect(speed()).toBeLessThan(fast - 1)
  const slow = speed(); await drive({ go: 0 }, 'let go'); await line.pass(25)
  expect(Math.abs(speed() - slow)).toBeLessThan(1)
  expect(await does('set handle', { notch: -2 })).toMatchObject({ done: true }); expect(is()).toMatchObject({ handle: -2, keeps: null })
  await line.pass(30); expect(speed()).toBe(0)
  // The brake beside it is the stronger of the two; let go where it stands, it is held there.
  await drive({ go: 1, brake: 1 }); expect(is().pushed).toBe(-1); await line.pass(5); expect(speed()).toBe(0)
  await drive({ go: 0, brake: 0 }, 'let go'); expect(is().keeps).toBe(0); await line.pass(10); expect(speed()).toBe(0)
  expect(await drive({})).toMatchObject({ done: false, why: 'Neither "go" nor "brake" was sent.' })
}, 30_000)

test('a train that comes to a stand on the brake that is still letting go stays there', async () => {
  const { line, is, speed, drive } = await begin()
  await drive({ go: 1 }); await line.pass(12); await drive({ go: 0, brake: 1 })
  for (let left = 300; left > 0 && speed() > 2; left--) await line.pass(0.1, 0.1)
  expect(speed()).toBeWithin(1.2, 2.01)
  await drive({ go: 0, brake: 0 }, 'let go'); expect(is().keeps).toBeGreaterThan(1)
  await line.pass(20); expect([speed(), is().keeps]).toEqual([0, 0])
}, 30_000)

test('a person\'s doors are open while the train stands at a platform, and not while a lever pulls it', async () => {
  const { line, is, speed, drive } = await begin('as-2', 'ost')
  const open = (): boolean => { const { own, bodies } = is().sight as unknown as { own: string; bodies: readonly { id: string; open?: true }[] }; return bodies.find(({ id }) => id === own)!.open === true }
  expect([speed(), open()]).toEqual([0, true])
  await drive({ go: 0.5 }); await line.pass(0.2, 0.1); expect([speed(), open()]).toEqual([0, false])
  await drive({ brake: 1 }); await line.pass(0.2, 0.1); expect([speed(), open()]).toEqual([0, true])
}, 30_000)

test('whoever held a lever and is gone leaves a train that rolls, or that goes on braking; the emergency brake is not let go by a lever', async () => {
  const { line, is, speed, drive, does } = await begin()
  await drive({ go: 1 }); await line.pass(12); await drive({ go: 0 }, 'gone')
  expect(is()).toMatchObject({ handle: 0, pushed: null, keeps: null })
  await drive({ brake: 1 }); await drive({ brake: 0 }, 'gone'); expect(is()).toMatchObject({ handle: -5, keeps: null })
  // Half a step of the handle is never less brake than the hand had on.
  await drive({ go: -0.5 }); await drive({ go: 0 }, 'gone'); expect(is().handle).toBe(-3)
  await line.pass(2); await drive({ go: 1 }); expect(speed()).toBeGreaterThan(0)
  await does('set handle', { notch: -6 })
  expect(await drive({ go: 0.9 })).toMatchObject({ done: false, why: expect.stringContaining('emergency brake') }); expect(is()).toMatchObject({ handle: -6, pushed: null })
  // To let go is never refused, and changes nothing once the handle was moved.
  expect(await drive({ go: 0 }, 'let go')).toMatchObject({ done: true }); expect(is()).toMatchObject({ handle: -6, keeps: null })
  await line.pass(30); expect(speed()).toBe(0); expect(await drive({ go: 0.5 })).toMatchObject({ done: true })
}, 30_000)

test('who keeps a lever still, or a speed, is asked whether somebody drives; braked by force, it does not go on by itself', async () => {
  const { line, is, speed, drive, does } = await begin()
  await drive({ go: 0.1 })
  for (let n = 0; n < 8; n++) { await line.pass(10); await drive({ go: 0.1 }) }
  expect(is().vigilance).toBe('brakes')
  for (let left = 90; left > 0 && speed() > 0; left--) await line.pass(1)
  expect(await does('release brake')).toMatchObject({ done: false, why: 'Let go of the lever for power first.' })
  await drive({ go: 0 }, 'let go'); expect(await does('release brake')).toMatchObject({ done: true })
  await drive({ go: 1 }); await line.pass(12); await drive({ go: 0 }, 'let go'); expect(is().keeps).toBeGreaterThan(10)
  await line.pass(70); expect(is().vigilance).toBe('brakes')
  for (let left = 90; left > 0 && speed() > 0; left--) await line.pass(1)
  expect(await does('release brake')).toMatchObject({ done: true })
  await line.pass(20); expect([speed(), is().keeps]).toEqual([0, 0])
}, 30_000)

test('slowed down since it was too fast, it keeps the speed that is left', async () => {
  const { line, is, speed, drive } = await begin()
  await drive({ go: 1 })
  for (let left = 120; left > 0 && is()['train stop'] !== 'slows'; left--) await line.pass(1)
  expect(is()['train stop']).toBe('slows')
  const before = speed(); await drive({ go: 0 }, 'let go')
  for (let left = 60; left > 0 && is()['train stop'] === 'slows'; left--) await line.pass(1)
  const left = is().keeps as number; expect(left).toBeLessThan(before - 5)
  await line.pass(20); expect(speed()).toBeLessThan(left + 1); expect(is().keeps as number).toBeLessThanOrEqual(left)
}, 30_000)

test('kept while a lever was held, it goes on with nobody\'s hand on it', async () => {
  const { line, drive } = await begin()
  await drive({ go: 1 }); await line.pass(12)
  const again = alone({ 'train-1': { label: '1', direction: 'down', from: 'vest-3a', driver: 'hand', timetable: { list: [{ station: 'as', stands: 60 }] } } }, { variables: await line.keep(), from: line.time, built: line.built, line: { line: null, from: 'Vest', to: 'Øst' }, files })
  again.take(CAB); await again.pass(1)
  expect(again.own[TRAIN]).toMatchObject({ handle: 0, pushed: null, keeps: null, 'by hand': true })
}, 30_000)
