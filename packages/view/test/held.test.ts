// How what differs is laid over what is held.
import { expect, test } from 'bun:test'
import type { Use } from '@leitbild/scenario'
import { allIn, between, laidOver, placeOf } from '../src/index.ts'

test('what an answer says that differs is laid over what is held', () => {
  const before: Use = { of: 'a/plant#1', contains: { a: { of: 'a/pump#1', parameters: { load: 1, of: 2 }, variables: { flow: 1, on: true }, connected: ['b'] }, b: { of: 'a/bus#1' } } }
  const now = laidOver(before, { contains: { a: { variables: { flow: 2 }, parameters: { load: null } }, b: null, c: { of: 'a/bus#1' } } })
  // Of data null is "not set"; of a component it is "not there".
  expect(now).toEqual({ of: 'a/plant#1', contains: { a: { of: 'a/pump#1', parameters: { load: null, of: 2 }, variables: { flow: 2, on: true }, connected: ['b'] }, c: { of: 'a/bus#1' } } })
  expect(between(allIn('/', before), allIn('/', now))).toEqual({ came: ['/c'], went: ['/b'], changed: ['/', '/a'] })
  // Another definition is told as far as it differs too, and what stands under "engine" is told whole.
  expect(laidOver(before, { contains: { a: { of: 'a/pump#2', variables: { flow: 3 } } } }).contains!.a).toEqual({ ...before.contains!.a, of: 'a/pump#2', variables: { flow: 3, on: true } })
  expect(laidOver({ engine: { 'computed to': 3, stands: { time: 3, why: 'it failed' } } }, { engine: { 'computed to': 4 } })).toEqual({ engine: { 'computed to': 4 } })
  expect(laidOver(before, {}).contains).toEqual(before.contains)
})

test('a component is where its engine says on the earth, or else where the look counts it', () => {
  const at = { lon: 10, lat: 60, turn: 5 }, where = { lon: 11, lat: 61 }
  expect([placeOf({ variables: { at } }), placeOf({ where }), placeOf({ variables: { at: { pos: [1, 2, 0] } }, where }), placeOf({ variables: { at: null }, where }), placeOf({})]).toEqual([at, where, where, where, undefined])
})
