import { expect, test } from 'bun:test'
import { askedIn, BUTTONS, createDeskKeys, handleAt, HORN, stepped } from './hand.ts'

const key = (code: string, repeat = false, more = {}) => ({ code, repeat, ctrlKey: false, metaKey: false, altKey: false, ...more })
test('W and S go one notch a press and on while held, and never into the emergency brake', () => {
  let ms = 1_000
  const read = createDeskKeys(() => ms)
  expect(read(key('KeyW'))).toBe('up')
  ms += 100; expect(read(key('KeyW', true))).toBeUndefined()
  ms += 150; expect(read(key('KeyW', true))).toBe('up')
  expect(read(key('KeyS'))).toBe('down'); expect(read(key('KeyS'))).toBe('down')
  expect(stepped(0, 'up')).toBe(1); expect(stepped(5, 'up')).toBe(5); expect(stepped(-5, 'down')).toBe(-5); expect(stepped(-6, 'down')).toBe(-6); expect(stepped(-6, 'up')).toBe(-5)
})
test('a button has its key and is asked once however long it is held; A, D and a key with Ctrl are nobody\'s', () => {
  const read = createDeskKeys()
  for (const { id, key: code } of BUTTONS) { expect(read(key(code))).toBe(id); expect(read(key(code, true))).toBeUndefined() }
  for (const other of [key('KeyA'), key('KeyD'), key('KeyS', false, { ctrlKey: true })]) expect(read(other)).toBeNull()
})
test('the picture is heard for the train it shows, and only in words the desk has', () => {
  expect(askedIn({ type: 'hand', body: 't', does: 'up' }, 't')).toBe('up')
  for (const said of [null, 'up', { type: 'hand', body: 'u', does: 'up' }, { type: 'hand', body: 't', does: 'fly' }, { type: 'ready' }]) expect(askedIn(said, 't')).toBeUndefined()
  expect(askedIn({ type: 'hand', body: 't', does: 'sound' }, 't')).toBe('sound'); expect(askedIn({ type: 'hand', body: 't', does: HORN.id }, 't')).toBeUndefined()
  expect([handleAt(5), handleAt(0), handleAt(-6)]).toEqual([1, 0, -1])
})
