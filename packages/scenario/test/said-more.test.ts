// What a definition says of an action for whoever shows it, holds it or looks for it: its label, its ends, its step, and where it goes by itself.
import { expect, test } from 'bun:test'
import { checkDefinition, endsOf, wordsOfAction } from '../src/index.ts'
import { ONE, begin, done } from './town.ts'

const means = 'm'
const faultsOf = (more: object): string[] => (checkDefinition({ form: 'definition/1', name: 'a/loader', means, ...more }).faults ?? []).map(fault => `${fault.in}: ${fault.why}`)
const sent = (lift: object): string[] => faultsOf({ actions: { move: { means, with: { lift: { means, ...lift } } } } })

test('an action and what is sent with it say how they are called, what their ends do, and where they go when they are let go', () => {
  expect(faultsOf({ actions: { move: { label: 'Drive and load', means, with: {
    lift: { label: 'Arms', means, sort: 'number', limits: [-1, 1], 'springs to': 0, says: ['Lower the arms', 'Raise the arms'], step: 0.1 },
    horn: { means, sort: 'true or false', 'springs to': false, says: ['Be quiet', 'Sound the horn'] },
    gear: { means, 'one of': ['low', 'high'], is: 'low', says: ['Slow and strong', 'Fast'] } } } } })).toEqual([])
  expect(faultsOf({ parameters: { speed: { label: 'Speed limit', means, is: 30, limits: [0, 80], step: 5, says: ['Stand', 'Go fast'] } } })).toEqual([])
})

test('"says" has one text for each end or choice, and stands only where there are some', () => {
  expect(sent({ sort: 'number', limits: [-1, 1], says: ['Raise the arms'] })).toEqual(['actions.move.with.lift.says: says 2 texts, one for each of -1, 1'])
  expect(sent({ sort: 'true or false', says: ['a', 'b', 'c'] })).toEqual(['actions.move.with.lift.says: says 2 texts, one for each of false, true'])
  expect(sent({ 'one of': ['a', 'b', 'c'], is: 'a', says: ['x', 'y'] })).toEqual(['actions.move.with.lift.says: says 3 texts, one for each of "a", "b", "c"'])
  for (const spec of [{ sort: 'number' }, { sort: 'text' }]) expect(sent({ ...spec, says: ['x', 'y'] })).toEqual(['actions.move.with.lift.says: is said of a number with "limits", of true or false, or of "one of"'])
  expect(endsOf({ means, sort: 'number', limits: [0, 5], 'one of': [1, 2, 3] })).toEqual([1, 2, 3])
})

test('where it springs to is data it may be, and only what is sent with an action can be held', () => {
  expect(sent({ sort: 'number', limits: [0, 1], 'springs to': 2 })).toEqual(['actions.move.with.lift.springs to: 2 is outside its limits: it is at least 0 and at most 1'])
  expect(sent({ sort: 'true or false', 'springs to': 0 })).toEqual(['actions.move.with.lift.springs to: 0 is not true or false'])
  for (const list of ['properties', 'parameters', 'variables']) expect(faultsOf({ [list]: { lift: { means, is: 0, 'springs to': 0 } } }))
    .toEqual([`${list}.lift.springs to: only what is sent with an action is held, and goes back when it is let go`])
})

test('a step is above 0 and for a number; a label is a text', () => {
  for (const step of [0, -1]) expect(sent({ is: 0, step })).toEqual(['actions.move.with.lift.step: a step is above 0, and for a number'])
  expect(sent({ is: 'a', step: 1 })).toEqual(['actions.move.with.lift.step: a step is above 0, and for a number'])
  expect(sent({ is: 0, label: '' })).toEqual(['actions.move.with.lift.label: is not a text'])
  expect(faultsOf({ actions: { move: { means, label: 3 } } })).toEqual(['actions.move.label: is not a text'])
})

test('a lever is a word, or one for each of the choices that have one; of an action it stands where nothing has to be sent', () => {
  expect(sent({ sort: 'number', limits: [-1, 1], 'springs to': 0, lever: 'lift' })).toEqual([])
  expect(sent({ 'one of': ['hold', 'home'], sort: 'text', lever: { home: 'own 3' } })).toEqual([])
  expect(sent({ 'one of': ['hold', 'home'], sort: 'text', lever: { land: 'own 2' } })).toEqual(['actions.move.with.lift.lever.land: is none of "one of": a lever is said for each choice, or for all of it with one word'])
  for (const not of [{ sort: 'number', limits: [0, 1] }, { sort: 'number', 'springs to': 0 }, { sort: 'text', 'one of': ['a'] }]) expect(sent({ ...not, lever: 'lift' })).toEqual([expect.stringContaining('one lever is for what is held')])
  expect(faultsOf({ parameters: { lift: { means, is: 0, lever: 'lift' } } })).toEqual(['parameters.lift.lever: only what is sent with an action is worked by a lever'])
  expect(faultsOf({ actions: { dig: { means, lever: 'own 1' }, empty: { means, lever: 'own 2', with: { deep: { means, is: 1 } } } } })).toEqual([])
  expect(faultsOf({ actions: { say: { means, lever: 'own 1', with: { text: { means, sort: 'text' } } } } })).toEqual(['actions.say.lever: one press sends nothing, and this action is sent something: say the lever there'])
})

const DEFINITIONS = [
  { form: 'definition/1', name: 'a/loader', means: 'A machine that moves stone.', actions: {
    'move the levers': { label: 'Drive and load', means: 'Holds each lever.', with: { lift: { label: 'Arms', means: 'The arms.', sort: 'number', limits: [-1, 1], says: ['Lower the arms', 'Raise the arms'] } } },
    dig: { means: 'Fills the bucket by itself.' } } },
  { form: 'definition/1', name: 'a/mover', means: 'Moves the machines.', engine: { code: 'mover', moves: ['a/loader'] } },
  { form: 'definition/1', name: 'a/yard', means: 'A yard.', contains: {
    mover: { of: 'a/mover' }, 'loader-1': { of: 'a/loader' }, 'loader-2': { of: 'a/loader' }, heap: { of: 'a/heap' },
    driver: { of: 'a/driver' }, onlooker: { of: 'a/onlooker' } } },
  { form: 'definition/1', name: 'a/heap', means: 'Loose stone to dig in.', actions: { dig: { means: 'Nobody carries this out.' } } },
  { form: 'definition/1', name: 'a/driver', means: 'Works one of them.', role: { sees: ['.'], requests: ['loader-1'] } },
  { form: 'definition/1', name: 'a/onlooker', means: 'Looks on.', role: { sees: ['.'] } },
]
test('a word finds what may be requested, by its label, its ends, its name and what it means, and says of which component', async () => {
  const { session } = await begin('a/yard', DEFINITIONS, { code: { mover: () => ({ compute: () => ({ variables: {} }) }) } })
  for (const role of ['/driver', '/onlooker']) done(await session.request(ONE, { component: role, action: 'take' }))
  const word = async (text: string, from = '/driver'): Promise<unknown> => done(await session.look(ONE, { from, word: text })).seen
  const one = (...actions: string[]): object => ({ name: '/loader-1', of: 'a/loader#1', 'may be requested': actions })
  expect(await word('raise the arms')).toEqual([one('move the levers')])
  expect(await word('drive')).toEqual(expect.arrayContaining([one('move the levers')]))
  expect(await word('fills')).toEqual([one('dig')])
  // Some of the words are the component's, the others the action's.
  expect(await word('loader dig')).toEqual([one('dig')])
  // The component's own word finds it too, also where nothing may be requested of it.
  expect(await word('stone')).toEqual([{ name: '/loader-1', of: 'a/loader#1' }, { name: '/loader-2', of: 'a/loader#1' }, { name: '/heap', of: 'a/heap#1' }])
  // What nothing carries out, and what this role may not request, is not offered.
  expect(await word('dig')).toEqual([one('dig'), { name: '/heap', of: 'a/heap#1' }])
  expect(await word('raise the arms', '/onlooker')).toEqual([])
  expect(wordsOfAction('dig', { means: 'Fills', with: { deep: { means: 'How deep', says: ['Scrape', 'Dig in'] } } })).toBe('dig\n\nfills\ndeep\n\nhow deep\nscrape\ndig in')
})
