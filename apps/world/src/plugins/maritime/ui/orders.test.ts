import { expect, test } from 'bun:test'
import type { VesselData } from '../model.ts'
import { buttonsFor, canBeTaken, orderly, stepped } from './orders.ts'

const now = (does: VesselData['now']['does'], waits?: 'here' | 'berth'): VesselData['now'] => ({ does, berth: 'Moss', astern: false, ...(waits === undefined ? {} : { waits }) })
const labels = (of: VesselData['now']): string[] => buttonsFor(of).map(b => `${b.order}: ${b.label}`)

test('only the buttons that would do something are offered', () => {
  expect(labels(now('lies'))).toEqual(['leave: Leave now', 'hold: Hold']); expect(labels(now('lies', 'berth'))).toEqual(['leave: Leave now'])
  expect(labels(now('sails'))).toEqual(['hold: Hold']); expect(labels(now('sails', 'here'))).toEqual(['leave: Sail on']); expect(labels(now('sails', 'berth'))).toEqual(['leave: Cancel hold'])
  expect(labels(now('guided-out', 'here'))).toEqual(['leave: Cancel hold']); expect(labels(now('hand'))).toEqual([]); expect(labels(now('stopped'))).toEqual([])
  expect((['lies', 'guided-out', 'sails', 'guided-in', 'undocks', 'docks', 'stopped', 'hand'] as const).filter(does => canBeTaken(now(does)))).toEqual(['sails', 'stopped'])
})
test('a step goes to the next whole one, round north, and between nothing and the top speed', () => {
  expect([stepped(83.4, 5, 1), stepped(83.4, 5, -1), stepped(85, 5, 1), stepped(85, 5, -1), stepped(13.5, 1, 1), stepped(13.5, 1, -1)]).toEqual([85, 80, 90, 80, 14, 13])
  expect(orderly({ course: stepped(0, 5, -1), knots: 16 }, 15.2)).toEqual({ course: 355, knots: 15.2 }); expect(orderly({ course: 360, knots: -1 }, 15)).toEqual({ course: 0, knots: 0 }); expect(orderly({ course: 359.97, knots: 5 }, 15).course).toBe(0)
})
