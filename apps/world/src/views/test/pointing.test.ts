// Sending by pointing on the map: what may be pointed at, and what is sent, by what the definitions say and nothing else.
import { expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { inCalled, isGoalOf, senderOf, sentBy, sentInWords, waysTo } from '../scenario/pointing.ts'

const drone: Definition = { form: 'definition/1', name: 'try/drone', means: 'A drone.',
  actions: { fly: { means: 'Fly there.', with: { over: { sort: 'name', means: 'What it flies over.' }, points: { sort: 'data', means: 'Where to.' }, urgent: { sort: 'true or false', means: 'At once.' }, leaves: { sort: 'name', means: 'What it leaves.' } } } },
  visuals: { map: { symbol: 'plane', pointing: { action: 'fly', goal: 'field', component: 'over', places: 'points', hint: 'Press where {this} is to fly.', ways: [{ says: 'Fly {this} to {there}', unless: ['task', 'round'] }, { says: 'Leave it, and fly to {there}', if: ['task', 'round'], with: { urgent: true }, from: { leaves: 'task' } }] } } } }
const field: Definition = { form: 'definition/1', name: 'try/field', means: 'A field.', visuals: { map: { symbol: 'wheat', goal: 'field' } } }
const held = (name: string, variables: Held['variables'] = {}): Held => ({ name, contains: [], variables })
const yes = () => true

test('a component is sent by pointing where its visual says so and its action may be requested, and to what says the same goal', () => {
  const sender = senderOf(held('/d'), drone, yes)!
  expect(senderOf(held('/d'), drone, () => false)).toBeUndefined()
  expect(senderOf(held('/f'), field, yes)).toBeUndefined()
  expect(senderOf(undefined, undefined, yes)).toBeUndefined()
  expect([isGoalOf(sender, held('/f'), field), isGoalOf(sender, held('/e'), drone), isGoalOf(sender, held('/x'), undefined)]).toEqual([true, false, false])
  // Not to itself, also where it says the goal.
  expect(isGoalOf(sender, held('/d'), field)).toBe(false)
  expect(inCalled(sender.pointing.hint, 'D 1')).toBe('Press where D 1 is to fly.')
})
test('what is sent has the names and the sorts of the action, and the way that holds as things are', () => {
  expect(waysTo(senderOf(held('/d', { round: { list: [] } }), drone, yes)!, { name: '/f' })).toEqual([{ says: 'Fly {this} to {there}', sent: { over: '/f' } }])
  expect(waysTo(senderOf(held('/d', { task: '/g' }), drone, yes)!, { name: '/f' })).toEqual([{ says: 'Leave it, and fly to {there}', sent: { over: '/f', urgent: true, leaves: '/g' } }])
  // Busy with something that has no name: nothing is said to be left.
  expect(waysTo(senderOf(held('/d', { round: { list: [{ lon: 1, lat: 2 }] } }), drone, yes)!, { at: { lon: 10, lat: 60 } })).toEqual([{ says: 'Leave it, and fly to {there}', sent: { points: { list: [{ lon: 10, lat: 60 }] }, urgent: true } }])
})
test('what was sent where is said in short, with how long it takes; a refusal and a way without such words are said by the answer', () => {
  const sender = senderOf(held('/d', { 'there at': 100 }), drone, yes)!, way = { says: 'Fly', sent: {}, done: '{this} flies to {there}', arrives: 'there at' }
  const sent = sentBy(way, sender, { done: true, now: { variables: { 'there at': 600 } } }, 'D 1', 'this place')!
  expect(sent).toEqual({ says: 'D 1 flies to this place', arrives: 600 })
  expect([sentInWords(sent, 120), sentInWords(sent, 560), sentInWords(sent, 600)]).toEqual(['D 1 flies to this place, there in 8 min', 'D 1 flies to this place, there in 40 s', undefined])
  // Nothing changed of the time: it is the one it said already. And a way that names no time says none, however long ago it was.
  expect(sentBy(way, sender, { done: true }, 'D 1', 'F')).toEqual({ says: 'D 1 flies to F', arrives: 100 })
  expect(sentInWords(sentBy({ says: 'Fly', sent: {}, done: '{this} flies later' }, sender, { done: true }, 'D 1', 'F')!, 9000)).toBe('D 1 flies later')
  expect([sentBy(way, sender, { done: false, why: 'No.', instead: 'Wait.', because: 'engine' }, 'D 1', 'F'), sentBy({ says: 'Fly', sent: {} }, sender, { done: true }, 'D 1', 'F')]).toEqual([undefined, undefined])
})
test('what takes the last back is there while the component says that it can be, and it may be requested', () => {
  const back = { action: 'land', if: ['can turn'], says: 'Take it back', done: '{this} turns back' }, able: Definition = { ...drone, visuals: { map: { pointing: { ...drone.visuals!.map!.pointing as object, back } } } } as unknown as Definition
  const backOf = (is: Held['variables'], may = yes as (action: string) => boolean) => senderOf(held('/d', is), able, may)?.back
  expect([backOf({ 'can turn': true }), backOf({ 'can turn': false }), backOf({}), backOf({ 'can turn': true }, action => action === 'fly')]).toEqual([back, undefined, undefined, undefined])
  expect(sentBy(back, senderOf(held('/d'), able, yes)!, { done: true }, 'D 1', '')).toEqual({ says: 'D 1 turns back' })
})
test('one that says no name for places goes to none', () => {
  const { places: _, ...pointing } = drone.visuals!.map!.pointing as { readonly places: string }
  const only = { ...drone, visuals: { map: { pointing } } } as unknown as Definition
  expect(waysTo(senderOf(held('/d'), only, yes)!, { at: { lon: 10, lat: 60 } })).toEqual([])
  expect(waysTo(senderOf(held('/d'), only, yes)!, { name: '/f' })).toHaveLength(1)
})
