// What to reach is shown as its author wrote it, and nothing where there is none.
import { expect, test } from 'bun:test'
import { goalsIn } from '../src/index.ts'

test('the goals are the texts of the list, in its order; anything else is no goal', () => {
  expect(goalsIn(['Hold the train.', '', 7, 'Put the fire out.'])).toEqual(['Hold the train.', 'Put the fire out.'])
  for (const none of [undefined, null, 'Hold the train.', {}]) expect(goalsIn(none)).toEqual([])
})
