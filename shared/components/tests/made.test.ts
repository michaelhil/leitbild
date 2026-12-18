// Made ids: what an engine makes is named by its birth, "<engine>:<source>:<step>.<n>", and read back the same.
import { expect, test } from 'bun:test'
import { isMade, made, madeOf } from '../src/index.ts'

test('a made id is made from its engine, its source, its step and its number, and read back the same', () => {
  expect(made({ engine: 'street', source: '17345-9876', step: 212, n: 4 })).toBe('street:17345-9876:212.4')
  expect(made({ engine: 'crossing', source: 'osm-n481516', step: 0, n: 0 })).toBe('crossing:osm-n481516:0.0')
  for (const id of ['street:17345-9876:212.4', 'crossing:osm-n481516:0.0', 'herd:herd-1:17.0', 'machine:quarry/loader-a:3.12']) expect(made(madeOf(id)!)).toBe(id)
  expect(madeOf('herd:herd-1:17.0')).toEqual({ engine: 'herd', source: 'herd-1', step: 17, n: 0 })
})

test('its maker may be a made thing itself', () => {
  const calf = made({ engine: 'calf', source: 'herd:herd-1:17.0', step: 30, n: 1 })
  expect(calf).toBe('calf:herd:herd-1:17.0:30.1')
  expect(madeOf(calf)).toEqual({ engine: 'calf', source: 'herd:herd-1:17.0', step: 30, n: 1 })
  expect(madeOf(madeOf(calf)!.source)).toEqual({ engine: 'herd', source: 'herd-1', step: 17, n: 0 })
})

test('the same birth gives the same id, and another birth another', () => {
  const at = (step: number, n: number) => made({ engine: 'street', source: '17345-9876', step, n })
  expect(at(212, 4)).toBe(at(212, 4))
  const ids = [at(212, 4), at(212, 5), at(213, 4), at(2124, 0), at(21, 24), made({ engine: 'street', source: '17345-9877', step: 212, n: 4 }), made({ engine: 'herd', source: '17345-9876', step: 212, n: 4 })]
  expect(new Set(ids).size).toBe(ids.length)
})

test('an arranged name is no made id, nor is a name that only looks like one', () => {
  for (const id of ['loader-a', 'quarry/loader-a', 'wall-0', 'S_screen_L', 'call-9', '17345-9876']) expect(isMade(id)).toBe(false)
  // Leitbild's names of today, "<kind>:<name>", have no step: they are arranged names, not made ids.
  for (const id of ['unit:amb-1', 'plant:halden-2', 'weather-probe:halden-complex', 'site:brekke-depot']) expect(isMade(id)).toBe(false)
  for (const id of ['street:17345-9876:212', 'street:17345-9876:212.', 'street::1.2', ':x:1.2', 'Street:x:1.2', '1street:x:1.2', 'street:x:01.2', 'street:x:1.02',
    'street:x:-1.2', 'street:x:1.5e3', 'street:x y:1.2', 'street:x:1.2:3', 'street:x:1.2 ', 'street:/x:1.2', 'street:x/:1.2', 'street:a:b:1.2']) expect(isMade(id)).toBe(false)
})

test('an engine cannot make what is no made id', () => {
  const wrong = (engine: string, source: string, step: number, n: number) => () => made({ engine, source, step, n })
  expect(wrong('Street', 'x', 1, 2)).toThrow('an engine is named'); expect(wrong('', 'x', 1, 2)).toThrow('an engine is named')
  expect(wrong('street', '', 1, 2)).toThrow('a source is'); expect(wrong('street', 'a b', 1, 2)).toThrow('a source is'); expect(wrong('street', 'unit:amb-1', 1, 2)).toThrow('a source is')
  for (const [step, n] of [[-1, 0], [1.5, 0], [0, -2], [0, 0.5], [Number.NaN, 0], [1e21, 0]] as const) expect(wrong('street', 'x', step, n)).toThrow('whole numbers')
})
