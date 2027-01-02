import { expect, test } from 'bun:test'
import { COMPARES, type Data, type Named, compares, isSo } from '../src/index.ts'

test('each of the six words holds where it should, at its limit too', () => {
  const all: readonly (readonly [Data, Named<Data>, boolean])[] = [
    [5, { 'at least': 5 }, true], [4.9, { 'at least': 5 }, false], [5, { 'at most': 5 }, true], [5.1, { 'at most': 5 }, false],
    [5, { above: 5 }, false], [5.1, { above: 5 }, true], [5, { below: 5 }, false], [4.9, { below: 5 }, true],
    [true, { 'is true': true }, true], [false, { 'is true': true }, false], [false, { 'is true': false }, true],
    ['open', { 'is text': 'open' }, true], ['shut', { 'is text': 'open' }, false],
  ]
  for (const [x, said, so] of all) expect([x, said, isSo(x, said)]).toEqual([x, said, so])
  expect(new Set(all.flatMap(([, said]) => Object.keys(said)))).toEqual(new Set(COMPARES))
})

test('all that is said must hold', () => {
  expect([1, 2, 3, 4].map(x => isSo(x, { 'at least': 2, below: 4 }))).toEqual([false, true, true, false])
})

test('what is not there, not set or of another sort is not known, and never counts as little or as false', () => {
  for (const x of [undefined, null]) for (const said of [{ 'at most': 5 }, { 'at least': 0 }, { below: 1 }, { 'is true': false }, { 'is text': '' }]) expect([x, said, isSo(x, said)]).toEqual([x, said, null])
  expect([isSo('4', { 'at most': 5 }), isSo(true, { 'at least': 0 }), isSo(0, { 'is true': false }), isSo(1, { 'is text': '1' }), isSo([4], { above: 1 })]).toEqual([null, null, null, null, null])
})

test('where none of the words is said, nothing is decided', () => {
  expect([compares({}), compares({ label: 'The pump runs', 'at least': null }), compares({ below: 0 })]).toEqual([false, false, true])
  expect(isSo(5, { label: 'The pump runs' })).toBe(null)
})
