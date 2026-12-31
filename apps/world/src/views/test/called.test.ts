// What a page and a text call an action, data and a parameter, and the words a definition has for data (`label`, `says`, `step`).
import { expect, test } from 'bun:test'
import type { Answer, Definition, Spec } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { amongOf, endsBeside, inChoice, isHeldBack, sentFrom, unitBeside } from '../scenario/changes.ts'
import { inLabels } from '../scenario/words.ts'
import { componentInText } from '../text-view.ts'
import { calledBy, calledNow, choiceInWords, otherViews, rowCalled } from '../visuals.ts'

const wind: Spec = { sort: 'text', means: 'the wind', label: 'Wind from the west', 'one of': ['0', '5'], says: ['None', '5 m/s'] }
const lever: Spec = { sort: 'number', means: 'how far', label: 'Loader lever', limits: [-1, 1], says: ['Lower', 'Raise'] }
const loader: Definition = {
  form: 'definition/1', name: 't/loader', means: 'A loader.', parameters: { wind, every: { is: 5, means: 'how often' } }, variables: { runs: { sort: 'true or false', means: 'whether it runs', label: 'Engine', says: ['Stop it', 'Start it'] } },
  actions: { lift: { means: 'Lifts it.', label: 'Move the arms', with: { lever } }, stop: { means: 'Stops it.' } },
  visuals: { text: { fits: { lift: [{ when: { runs: [true] }, as: 'Lift now' }, { when: { runs: [false] } }] } }, '3d': {}, help: { icons: {} } },
}
const held = (variables: Held['variables']): Held => ({ name: '/l', of: 't/loader#1', contains: [], variables: variables! })

test('what is shown is called by the word of its visual now, else by its label as it is written, else by its name with a large letter', () => {
  expect([calledBy('set rod demand'), calledBy('to', {}), calledBy('to', { label: 'pH asked for' })]).toEqual(['Set rod demand', 'To', 'pH asked for'])
  const called = (runs: boolean | null, action = 'lift') => calledNow(loader.visuals!.text, held({ runs }), action, calledBy(action, loader.actions![action]))
  expect([called(true), called(false), called(null), called(true, 'stop')]).toEqual(['Lift now', 'Move the arms', undefined, 'Stop'])
  // A row that its visual gives a name of its own keeps that.
  expect([rowCalled(loader, 'wind', 'wind'), rowCalled(loader, 'air', 'wind'), rowCalled(loader, 'every', 'every'), rowCalled(undefined, 'at', 'at')]).toEqual(['Wind from the west', 'Air', 'Every', 'At'])
})
test('a choice is read in its words and sent as its data', () => {
  expect(amongOf(wind)!.map(one => inChoice(wind, one))).toEqual(['None', '5 m/s'])
  expect(sentFrom({ wind }, { wind: '5' }, {}, false)).toEqual({ sent: { wind: '5' } })
  const notch: Spec = { sort: 'number', means: 'm', limits: [-1, 0], 'one of': [-1, 0], says: ['Brake', 'Roll'] }, on: Spec = { is: true, means: 'm', says: ['Off', 'On'] }
  expect([inChoice(notch, '-1'), inChoice(on, 'yes'), inChoice(on, 'no'), inChoice({ is: true, means: 'm' }, 'no')]).toEqual(['Brake', 'On', 'Off', 'no'])
  expect(sentFrom({ notch, on }, { notch: '-1', on: 'no' }, {}, false)).toEqual({ sent: { notch: -1, on: false } })
  expect([choiceInWords(wind, '0'), choiceInWords(on, false), choiceInWords(wind, null)]).toEqual(['None', 'Off', undefined])
  // The words of a number between limits are for its ends: of a number that stands there they say nothing.
  expect(choiceInWords(lever, 1)).toBeUndefined()
})
test('the two ends of a number say which is which, and only where a definition has words for them', () => {
  expect(endsBeside(lever)).toEqual(['-1: Lower', '1: Raise'])
  expect([endsBeside({ sort: 'number', means: 'm', limits: [0, 1] }), endsBeside({ ...lever, 'one of': [-1, 1] })]).toEqual([[], []])
  expect([unitBeside({ ...lever, unit: '1' }), unitBeside({ ...lever, unit: 'm' }), unitBeside({ sort: 'number', means: 'm', unit: '1', limits: [0, 1] })]).toEqual(['', ', m', ', between 0 and 1'])
})
test('a number between two steps is sent, and one that is none or outside its limits is not', () => {
  const none = { badInput: false, rangeUnderflow: false, rangeOverflow: false, stepMismatch: false }
  expect([{}, { stepMismatch: true }, { badInput: true }, { rangeUnderflow: true }, { rangeOverflow: true, stepMismatch: true }].map(is => isHeldBack({ ...none, ...is }))).toEqual([false, false, true, true, true])
})
test('a text says the names that are typed, and beside them what they are called and what the data do', () => {
  const rows = componentInText({ name: '/l', variables: { runs: true }, parameters: { wind: '0', every: 5 }, 'may be requested': ['lift', 'stop'] }, loader).split('\n')
  expect(rows).toContain('  runs ("Engine"): yes'); expect(rows).toContain('  wind ("Wind from the west"): 0'); expect(rows).toContain('  every: 5')
  expect(rows).toContain('    /l: lift {"lever": number}  ("Move the arms") Lifts it. "lever" ("Loader lever"): -1 ("Lower"), 1 ("Raise").')
  expect(rows).toContain('    /l: stop  Stops it.')
})
test('what changed is said by its label, and as it stands: the words of a choice say what choosing it does', () => {
  const answer: Answer = { done: true, told: 'Now: runs true.', now: { variables: { runs: true } }, was: { variables: { runs: false } } }
  expect(inLabels(answer, '/l', 'lift', new Map([['/l', held({ runs: true })]]), new Map([['t/loader#1', loader]]))).toMatchObject({ told: 'Now: Engine yes (was no).' })
})
test('the glyphs of the controls are no view that is opened', () => { expect(otherViews(loader)).toEqual(['3d']) })
