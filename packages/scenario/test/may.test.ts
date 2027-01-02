// Rights by themselves: who comes in, until when, by which link, and what is left once somebody is let out. No session is needed for it.

import { expect, test } from 'bun:test'
import { type HasRole, type LetIn, type May, type Now, type Right, comesIn, goIn, hasNow, isOpen, letIn, letOut, nextChange, nobodyNew, onlyFor, openTo, othersIn, whyNotIn } from '../src/index.ts'

const at = (hour: number): string => `2026-12-31T${hour}:00:00Z`, then = (hour: number, of = 'try/room'): Now => ({ time: Date.parse(at(hour)), of }), NOW = then(12)
const closed = onlyFor('one', at(10)), open = openTo('one', at(10))
let secrets = 0
/** Persons who have a role now: a leading one, unless another is said. */
const inRole = (...persons: string[]): readonly HasRole[] => persons.map(person => ({ person, role: '/desk', needs: 'change' })), has = (person: string, role: string, needs: May): HasRole => ({ person, role, needs })
const given = { now: NOW, inside: [] as readonly HasRole[], secret: () => `secret ${secrets += 1}`, most: { rights: 5, beginsWithin: 86_400 } }
const so = <T extends object>(made: T): Exclude<T, { done: false }> => { expect(made).not.toHaveProperty('done'); return made as Exclude<T, { done: false }> }
const lets = (rights: readonly Right[], sent: LetIn, inside: readonly HasRole[] = []): readonly Right[] => so(letIn(rights, 'one', sent, { ...given, inside })).rights
const not = (made: object, why: string): void => { expect(made).toMatchObject({ done: false }); expect((made as { why: string }).why).toContain(why) }
/** The rights with one new link, and its secret. */
const linked = (rights: readonly Right[], more: Omit<LetIn, 'who'>): readonly [readonly Right[], string] => { const made = so(letIn(rights, 'one', { who: 'link', ...more }, given)); return [made.rights, made.right.who.slice(5)] }

test('whoever started it is in charge; everybody else comes in where it is open, and not where it is not', () => {
  expect(hasNow(closed, 'one', NOW).word).toBe('in charge')
  expect(hasNow(closed, 'two', NOW)).toEqual({ roles: [] })
  expect(whyNotIn(closed, 'two', NOW)).toBe('not let in')
  expect(hasNow(open, 'two', NOW).word).toBe('change')
})
test('the highest word counts, and roles come beside it', () => {
  const rights = lets(lets(lets(closed, { who: 'everybody', may: 'use' }), { who: 'person two', may: 'change' }), { who: 'person two', may: '/fire chief' })
  expect(hasNow(rights, 'two', NOW)).toEqual({ word: 'change', roles: ['/fire chief'] })
  expect(hasNow(rights, 'three', NOW)).toEqual({ word: 'use', roles: [] })
})
test('a right holds from its first moment and no longer at its last', () => {
  const rights = lets(closed, { who: 'everybody', may: 'use', from: at(14), until: at(16) })
  expect([13, 14, 15, 16].map(hour => hasNow(rights, 'two', then(hour)).word)).toEqual([undefined, 'use', 'use', undefined])
  expect(whyNotIn(rights, 'two', NOW)).toEqual({ opens: at(14) })
  // Once it is over it says until when it was: to everybody, and to one who was let in by name. Closed before that, it was not open until then.
  expect(whyNotIn(rights, 'two', then(17))).toEqual({ ended: at(16) })
  expect(['two', 'three'].map(name => whyNotIn(lets(closed, { who: 'person two', may: 'use', until: at(16) }), name, then(17)))).toEqual([{ ended: at(16) }, 'not let in'])
  expect(whyNotIn(nobodyNew(rights, [], then(15)), 'two', then(17))).toBe('not let in')
  expect([NOW, then(14), then(16)].map(now => nextChange(rights, now.time))).toEqual([then(14).time, then(16).time, Infinity])
})
test('a link lets in whoever has it, as many as it says, and those who came stay in when it is closed', () => {
  const [rights, secret] = linked(closed, { may: 'use', many: 2 }), two = so(goIn(rights, 'two', secret, NOW, 100)).rights, three = so(goIn(two, 'three', secret, NOW, 100)).rights
  expect(so(goIn(three, 'two', secret, NOW, 100)).rights).toBe(three)
  not(goIn(three, 'four', secret, NOW, 100), 'All places of this link are taken')
  not(goIn(three, 'four', 'another', NOW, 100), 'lets nobody in')
  const stays = so(letOut(two, `link ${secret}`, [], NOW, true)).rights
  not(goIn(stays, 'three', secret, NOW, 100), 'Nobody new')
  expect(hasNow(stays, 'two', NOW).word).toBe('use')
  expect(hasNow(so(letOut(two, `link ${secret}`, [], NOW)).rights, 'two', NOW).word).toBeUndefined()
})
test('a link that was shut is opened again, and changed, by its secret: those who came by it are in by it, and it is no second one', () => {
  const [rights, secret] = linked(closed, { may: 'use', many: 1 }), who = `link ${secret}`, two = so(goIn(rights, 'two', secret, NOW, 100)).rights, shut = so(letOut(two, who, [], NOW, true)).rights
  const again = so(letIn(shut, 'three', { who, may: 'change', many: 2, until: at(16) }, given))
  expect(again.rights.filter(right => right.who === who)).toEqual([{ who, may: 'change', many: 2, until: at(16), came: ['two'], by: 'three', at: at(12) }])
  expect(again.rights.length).toBe(shut.length)
  expect(hasNow(again.rights, 'two', NOW).word).toBe('change')
  const full = so(goIn(again.rights, 'four', secret, NOW, 100)).rights
  not(goIn(full, 'five', secret, NOW, 100), 'All places')
  not(goIn(full, 'five', secret, then(17), 100), `until ${at(16)}`)
  not(letIn(shut, 'one', { who: 'link another', may: 'use' }, given), 'There is no such link')
})
test('whoever comes too early by a link is told when it opens, in the same words as with none', () => {
  const [rights, secret] = linked(closed, { may: 'use', from: at(14) })
  expect(goIn(rights, 'two', secret, NOW, 100)).toMatchObject({ done: false, why: `It opens at ${at(14)}.`, instead: 'Come back then.' })
})
test('open until it is full: those who are in count, whoever comes takes the last place, and who came before comes again', () => {
  const rights = lets(open, { who: 'everybody', may: 'change', many: 2 }, inRole('two'))
  expect(hasNow(rights, 'three', NOW).word).toBe('change')
  const full = so(comesIn(rights, inRole('three')[0]!, NOW)).rights
  expect(['two', 'three', 'four'].map(name => hasNow(full, name, NOW).word)).toEqual(['change', 'change', undefined])
  expect(whyNotIn(full, 'four', NOW)).toBe('full')
  not(comesIn(full, inRole('four')[0]!, NOW), 'All places')
  expect(so(comesIn(full, inRole('one')[0]!, NOW)).rights).toBe(full)
})
test('whoever is in by another right takes no place of the many, and is given nothing more when nobody new comes', () => {
  const [rights, secret] = linked(closed, { may: 'use' }), four = so(goIn(rights, 'four', secret, NOW, 100)).rights, sits = has('four', '/crew', 'use')
  const some = lets(four, { who: 'everybody', may: 'change', many: 2 }, [sits]), shut = nobodyNew(some, [sits], NOW)
  expect(shut.find(({ who }) => who === 'everybody')?.came).toEqual([])
  expect(hasNow(shut, 'four', NOW).word).toBe('use')
  expect(hasNow(so(letOut(shut, `link ${secret}`, [sits], NOW)).rights, 'four', NOW).word).toBeUndefined()
  // For a role that leads they are one of the many, though they were in before.
  const leads = so(comesIn(some, has('four', '/desk', 'change'), NOW)).rights
  expect(leads.find(({ who }) => who === 'everybody')?.came).toEqual(['four'])
})
test('a role that is open to one of everybody counts whoever has that role, and nobody else who is in', () => {
  const some = lets(lets(open, { who: 'everybody', may: '/chief', many: 1 }, inRole('two', 'three')), { who: 'everybody', may: 'use' })
  expect(some.find(({ may }) => may === '/chief')?.came).toEqual([])
  const chief = so(comesIn(some, has('two', '/chief', 'change'), NOW)).rights
  expect(hasNow(chief, 'two', NOW).roles).toEqual(['/chief'])
  expect(hasNow(chief, 'three', NOW).roles).toEqual([])
  // Another role that is counted by itself uses up no place of this one.
  const both = lets(some, { who: 'everybody', may: '/desk', many: 3 }), desk = so(comesIn(both, has('three', '/desk', 'change'), NOW)).rights
  expect(desk.map(({ may, came }) => [may, came?.length])).toContainEqual(['/chief', 0])
})
test('a right to a role holds in the scenario it was given for, and in no other; a word holds in all', () => {
  const [linkedTo, secret] = linked(lets(lets(closed, { who: 'person two', may: '/desk' }), { who: 'person three', may: 'use' }), { may: '/desk' }), other = then(12, 'try/engine room')
  const rights = so(goIn(linkedTo, 'four', secret, NOW, 100)).rights
  expect(['two', 'three', 'four'].map(name => hasNow(rights, name, NOW))).toEqual([{ roles: ['/desk'] }, { word: 'use', roles: [] }, { roles: ['/desk'] }])
  expect(['two', 'three', 'four'].map(name => hasNow(rights, name, other))).toEqual([{ roles: [] }, { word: 'use', roles: [] }, { roles: [] }])
  not(goIn(rights, 'five', secret, other, 100), 'lets nobody in')
  // Given for the other one too, both stand, and each holds in its own.
  const both = so(letIn(rights, 'one', { who: 'person two', may: '/desk' }, { ...given, now: other })).rights
  expect([NOW, other].map(now => hasNow(both, 'two', now).roles)).toEqual([['/desk'], ['/desk']])
})
test('a session is open where everybody comes in, also later or when all places are taken', () => {
  expect([open, closed, nobodyNew(open, [], NOW), lets(closed, { who: 'everybody', may: 'use', from: at(14) }), lets(open, { who: 'everybody', may: 'change', many: 1 }, inRole('two'))].map(rights => isOpen(rights, NOW))).toEqual([true, false, false, true, true])
})
test('nobody new: whoever is in stays, nobody else comes, and everybody comes again once that is said', () => {
  const rights = nobodyNew(open, inRole('two'), NOW)
  expect(['two', 'three'].map(name => hasNow(rights, name, NOW).word)).toEqual(['change', undefined])
  expect(whyNotIn(rights, 'three', NOW)).toBe('closed')
  // Said twice it lets nobody in who was refused between.
  expect(hasNow(nobodyNew(rights, inRole('two', 'three'), NOW), 'three', NOW).word).toBeUndefined()
  expect(hasNow(lets(rights, { who: 'everybody', may: 'change' }), 'three', NOW).word).toBe('change')
})
test('whoever is let out is out by every way, with the links they made', () => {
  const both = lets(open, { who: 'person two', may: 'in charge' }), made = so(letIn(both, 'two', { who: 'link', may: 'use' }, given)), secret = made.right.who.slice(5)
  const out = so(letOut(so(goIn(made.rights, 'three', secret, NOW, 100)).rights, 'person two', inRole('two', 'four'), NOW))
  expect(['two', 'three', 'four'].map(name => hasNow(out.rights, name, NOW).word)).toEqual([undefined, undefined, 'change'])
  not(goIn(out.rights, 'two', secret, NOW, 100), 'lets nobody in')
  // Or the links are only shut, and whoever else came by them stays.
  const stays = so(letOut(so(goIn(made.rights, 'three', secret, NOW, 100)).rights, 'person two', [], NOW, true)).rights
  expect(['two', 'three'].map(name => hasNow(stays, name, NOW).word)).toEqual([undefined, 'use']); not(goIn(stays, 'two', secret, NOW, 100), 'Nobody new')
})
test('somebody is always in charge, by name and with no end', () => {
  not(letOut(open, 'person one', [], NOW), 'Somebody has to be in charge')
  not(letIn(open, 'one', { who: 'person one', may: 'use' }, given), 'Somebody has to be in charge')
  not(letIn(open, 'one', { who: 'everybody', may: 'in charge' }, given), 'Only a person who is named')
  not(letIn(open, 'one', { who: 'person two', may: 'in charge', until: at(14) }, given), 'Only a person who is named')
})
test('what makes no sense or is above a limit is refused, and says so', () => {
  not(letIn(open, 'one', { who: 'everybody', may: 'use', until: at(11) }, given), 'would end before')
  not(letIn(open, 'one', { who: 'everybody', may: 'use', from: '2027-01-03T12:00:00Z' }, given), 'at most 1 days')
  let rights = closed
  for (let i = 0; i < 4; i += 1) rights = lets(rights, { who: 'link', may: 'use' })
  not(letIn(rights, 'one', { who: 'link', may: 'use' }, given), 'at most 5 rights')
})
test('a right of a group gives its word to whoever is in it, and is told to others as the group', () => {
  const made = so(letIn(closed, 'one', { who: 'group class', may: 'use' }, { ...given, inGroup: ['two'] })).rights
  expect([hasNow(made, 'two', NOW).word, hasNow(made, 'three', NOW).word, hasNow(made, 'group/class', NOW).word, hasNow(made, 'group class', NOW).word]).toEqual(['use', undefined, 'use', undefined])
  expect(othersIn(made, 'one', NOW)).toEqual(['group/class'])
  // Letting one of them out, and nobody new, leave the group as it is: who is in it is said there.
  const out = so(letOut(made, 'person two', [], NOW)).rights
  expect(hasNow(out, 'two', NOW).word).toBe('use')
  expect(hasNow(nobodyNew(made, [], NOW), 'two', NOW).word).toBe('use')
  not(letIn(closed, 'one', { who: 'group class', may: 'in charge' }, given), 'Only a person')
  not(letIn(closed, 'one', { who: 'group class', may: 'use', many: 2 }, given), 'no "many"')
})
