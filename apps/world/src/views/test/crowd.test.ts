// What is many and alike becomes dots on the map, and what is few among it stays as it is.
import { expect, test } from 'bun:test'
import type { Visual } from '@leitbild/scenario'
import car from '../../engines/traffic/definitions/traffic/car.json' with { type: 'json' }
import call from '../../engines/dispatch/definitions/dispatch/call.json' with { type: 'json' }
import unit from '../../engines/dispatch/definitions/dispatch/unit.json' with { type: 'json' }
import { MANY, dotsAmong, kindOf } from '../scenario/crowd.ts'

const [cars, units, calls] = [car, unit, call].map(({ visuals }) => visuals.map as unknown as Visual) as [Visual, Visual, Visual]
const marks = (visual: Visual, count: number) => Array.from({ length: count }, () => ({ visual }))
const dots = (...inSight: readonly { readonly visual: Visual }[][]) => [...dotsAmong(inSight.flat())]

test('among many cars the units and the calls stay as they are, also where the cars alone are not too many', () => {
  expect(dots(marks(units, 10), marks(cars, 200), marks(calls, 5))).toEqual([kindOf({ visual: cars })])
  expect(dots(marks(units, 35), marks(cars, 20), marks(calls, 6))).toEqual([kindOf({ visual: cars })])
})
test('while few enough are in sight nothing is a dot, and of two kinds with no name the larger goes first', () => {
  const lorries = { ...cars, symbol: 'truck' } as Visual
  expect(dots(marks(units, 10), marks(cars, MANY - 10))).toEqual([])
  expect(dots(marks(lorries, 5), marks(cars, MANY))).toEqual([kindOf({ visual: cars })])
  expect(dots(marks(lorries, MANY + 1), marks(cars, MANY + 2))).toHaveLength(2)
})
test('what has names is dots only where one kind alone is too many, and two visuals that say the same are one kind', () => {
  expect(dots(marks(units, 40), marks(calls, 40))).toEqual([])
  expect(dots(marks(units, MANY + 1), marks(calls, 5))).toEqual([kindOf({ visual: units })])
  expect(kindOf({ visual: { ...units } })).toBe(kindOf({ visual: units }))
})
