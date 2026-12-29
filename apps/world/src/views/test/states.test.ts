// The state of a mark is what its visual says of its data, with a sign beside the colour; and the page explains those that are there.
import { expect, test } from 'bun:test'
import type { Definition, Visual } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { isGoalOf, senderOf } from '../scenario/pointing.ts'
import { eachOnce, legendOf, stateOf } from '../scenario/states.ts'

const visual = { symbol: 'lamp', shows: { state: 'is' }, states: {
  burns: { says: 'Lamp burns', sign: '●', colour: '#8a5a00' }, flickers: { says: 'Lamp burns', sign: '●', colour: '#8a5a00' }, dark: { says: 'Lamp is dark', sign: '○', colour: '#4a4f57', over: true } } } as unknown as Visual
const told = (state?: string) => ({ visual, follows: state === undefined ? {} : { state } })

test('a state is told by its data, and what has no sign tells none', () => {
  expect(stateOf(told('burns'))).toEqual({ says: 'Lamp burns', sign: '●', colour: '#8a5a00' })
  expect([stateOf(told()), stateOf(told('toString')), stateOf({ visual: { symbol: 'lamp' }, follows: { state: 'burns' } })]).toEqual([undefined, undefined, undefined])
})
test('the page explains the signs that are on the map, each once, in the order of the visual', () => {
  expect(legendOf([told('dark'), told('flickers'), told('burns'), told()]).map(({ says }) => says)).toEqual(['Lamp burns', 'Lamp is dark'])
  expect(legendOf([told('burns')]).map(({ says }) => says)).toEqual(['Lamp burns'])
  expect(legendOf([{ visual: {}, follows: {} }])).toEqual([])
})
test('what two drawings explain alike is explained once, and the rings of the sides come last', () => {
  const ofSide = (state?: string) => ({ visual, follows: { ...told(state).follows, side: 'Red', 'side colour': '#dc2626' } }), marks = legendOf([ofSide('burns')]), contacts = legendOf([ofSide('dark')])
  expect(eachOnce([...marks, ...contacts]).map(({ says }) => says)).toEqual(['Lamp burns', 'Lamp is dark', 'Side: Red'])
})
test('one that is over is sent nowhere, and nothing is sent to it', () => {
  const its: Definition = { form: 'definition/1', name: 'try/lamp', means: 'A lamp.', actions: { go: { means: 'Go.', with: { to: { sort: 'name', means: 'Where to.' } } } },
    visuals: { map: { ...visual, goal: 'lamp', pointing: { action: 'go', goal: 'lamp', component: 'to', hint: 'Press a lamp.', ways: [{ says: 'Go' }] } } } }
  const lamp = (name: string, is: string): Held => ({ name, contains: [], variables: { is } }), sender = senderOf(lamp('/a', 'burns'), its, () => true)!
  expect(senderOf(lamp('/a', 'dark'), its, () => true)).toBeUndefined()
  expect([isGoalOf(sender, lamp('/b', 'burns'), its), isGoalOf(sender, lamp('/b', 'dark'), its)]).toEqual([true, false])
})
test('a state that says "if" goes before what the data tells, while one of the data it names is set, and is explained like any other', () => {
  const held = { ...visual, states: { held: { says: 'Lamp is held', sign: '■', colour: '#9c3d00', if: ['held', 'locked'] }, ...visual.states as object } } as unknown as Visual
  const now = (more: object) => ({ visual: held, follows: { state: 'burns', ...more } })
  expect([now({ held: true }), now({ held: false }), now({ held: false, locked: 'by hand' }), now({})].map(one => stateOf(one)?.says)).toEqual(['Lamp is held', 'Lamp burns', 'Lamp is held', 'Lamp burns'])
  expect(legendOf([now({ held: true }), now({})]).map(({ says }) => says)).toEqual(['Lamp is held', 'Lamp burns'])
})
