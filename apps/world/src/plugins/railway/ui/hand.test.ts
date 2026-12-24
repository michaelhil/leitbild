import { expect, test } from 'bun:test'
import { arrivedAt, askedIn, braked, BUTTONS, createDeskKeys, handleAt, holdsTo, HORN, keyOf, protectionSays, soundKey, standingSays, stepped } from './hand.ts'

const key = (code: string, repeat = false, more = {}) => ({ code, repeat, ctrlKey: false, metaKey: false, altKey: false, ...more })
test('W and S go one notch a press and on while held, and never into the emergency brake', () => {
  let ms = 1_000
  const read = createDeskKeys(() => 3, () => ms)
  expect(read(key('KeyW'))).toBe('up')
  ms += 100; expect(read(key('KeyW', true))).toBeUndefined()
  ms += 150; expect(read(key('KeyW', true))).toBe('up')
  expect(read(key('KeyS'))).toBe('down'); expect(read(key('KeyS'))).toBe('down')
  expect(stepped(0, 'up')).toBe(1); expect(stepped(5, 'up')).toBe(5); expect(stepped(-5, 'down')).toBe(-5); expect(stepped(-6, 'down')).toBe(-6); expect(stepped(-6, 'up')).toBe(-5)
})
test('S held from power rests at rolling before it brakes; a press there brakes at once', () => {
  let ms = 1_000, notch = 2
  const read = createDeskKeys(() => notch, () => ms), press = (repeat: boolean) => { const does = read(key('KeyS', repeat)); if (does === 'down') notch = stepped(notch, does) }, at: number[] = []
  press(false)
  for (let k = 0; k < 16; k++) { ms += 100; press(true); at.push(notch) }
  expect(at.filter(n => n === 0).length * 100).toBeWithin(900, 1_300); expect(at.at(-1)).toBeLessThan(0)
  notch = 0; ms += 1_000; press(false); expect(notch).toBe(-1)
  ms += 250; press(true); expect(notch).toBe(-2)
})
test('a button has its key and is asked once however long it is held; A, D and a key with Ctrl are nobody\'s', () => {
  const read = createDeskKeys(() => 0)
  for (const { id, key: code } of BUTTONS) { expect(read(key(code))).toBe(id); expect(read(key(code, true))).toBeUndefined() }
  expect([key('KeyM'), key('KeyM', true), key('KeyM', false, { ctrlKey: true }), key('KeyN')].map(soundKey)).toEqual([true, false, false, false])
  for (const other of [key('KeyA'), key('KeyD'), key('KeyS', false, { ctrlKey: true })]) expect(read(other)).toBeNull()
})
test('Space brakes to a stand and never lets the emergency brake go; Awake has another key, which is named when it is asked for', () => {
  const read = createDeskKeys(() => 0)
  expect(read(key('Space'))).toBe('brake'); expect(read(key('KeyQ'))).toBe('awake')
  expect([5, 0, -3, -5, -6].map(braked)).toEqual([-5, -5, -5, -5, -6])
  const says = (speedKmh: number, awake: 'warns' | 'brakes', notch = -5) => protectionSays({ stop: { state: 'quiet', shows: null, creepKmh: 30, past: false }, awake, speedKmh, notch })
  expect(says(80, 'warns')).toBe('Press Awake: Q, or the train brakes')
  // How to go on is said once it can be done.
  expect(says(80, 'brakes')).toBe('Nobody touched the controls: braking'); expect(says(0, 'brakes')).toBe('Nobody touched the controls. Let the brake go: R'); expect(says(0, 'brakes', 5)).toBe('Nobody touched the controls. Take the handle out of power: S')
  expect(BUTTONS.map(b => keyOf(b.id))).toEqual(['Space', 'Q', 'Backspace', 'R'])
})
test('the picture is heard for the train it shows, and only in words the desk has', () => {
  expect(askedIn({ type: 'hand', body: 't', does: 'up' }, 't')).toBe('up')
  for (const said of [null, 'up', { type: 'hand', body: 'u', does: 'up' }, { type: 'hand', body: 't', does: 'fly' }, { type: 'ready' }]) expect(askedIn(said, 't')).toBeUndefined()
  expect(askedIn({ type: 'hand', body: 't', does: 'sound' }, 't')).toBe('sound'); expect(askedIn({ type: 'hand', body: 't', does: HORN.id }, 't')).toBeUndefined()
  expect([handleAt(5), handleAt(0), handleAt(-6)]).toEqual([1, 0, -1])
})
test('who leaves on green before the train stop knows of it is told what it still holds the train to', () => {
  const main = (aspect: 'stop' | 'proceed') => ({ main: { label: 'Berg S1', kind: 'exit' as const, aspect, size: 1 }, distant: null }), stop = (shows: number | null) => ({ state: 'quiet' as const, shows, creepKmh: 30, past: false })
  expect(holdsTo({ stop: stop(0), lamps: main('proceed') })).toBe('at most 30 km/h until past Berg S1')
  expect(holdsTo({ stop: stop(0), lamps: main('stop') })).toBe('expects a stop at the next signal')
  expect(holdsTo({ stop: stop(40), lamps: main('proceed') })).toBe('at most 40 km/h at the next signal'); expect(holdsTo({ stop: stop(null), lamps: main('proceed') })).toBeUndefined()
  expect([standingSays({ speedKmh: 0, lamps: main('stop') }, -3, false), standingSays({ speedKmh: 0, lamps: main('proceed') }, -3, false), standingSays({ speedKmh: 0, lamps: main('proceed') }, 2, false), standingSays({ speedKmh: 20, lamps: main('stop') }, -3, false)]).toEqual(['The signal is at stop: wait here', 'The signal is clear: W to go', undefined, undefined])
})
test('at the last station, and only standing there, the driver is told that the trip is over, whatever the signal shows', () => {
  const timetable = [{ station: 'berg', at: 1 }, { station: 'halden', at: 2 }] as never, at = (station: string, km: number) => ({ station, at: 1, stops: true, km }), lamps = { main: { aspect: 'stop', label: 'Halden S2' }, distant: null } as never
  expect([arrivedAt({ speedKmh: 0, next: at('halden', 0), timetable }), arrivedAt({ speedKmh: 5, next: at('halden', 0), timetable }), arrivedAt({ speedKmh: 0, next: at('halden', 0.4), timetable }), arrivedAt({ speedKmh: 0, next: at('berg', 0), timetable })]).toEqual([true, false, false, false])
  expect([standingSays({ speedKmh: 0, lamps }, -3, true), standingSays({ speedKmh: 0, lamps }, -3, false)]).toEqual(['The trip is over: you have arrived', 'The signal is at stop: wait here'])
})
