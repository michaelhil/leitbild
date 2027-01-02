// What the page says of a group of people, and of a session or something kept that is open to one.
import { expect, test } from 'bun:test'
import type { Answer } from '@leitbild/scenario'
import { deletesAll, goesOnAt, goesOnLater } from './account.ts'
import { groupWithLink } from './address.ts'
import { invitedTo, inviteInWords, looksAtGroup, madeIn } from './groups.ts'
import type { Messages } from './messages.ts'
import { type Line, groupSentence, openInWords, questionOf, rightsIn } from './rights.ts'

const NOON = Date.UTC(2026, 11, 31, 12), by = { by: 'one', at: '2026-12-31T10:00:00Z' }
const line = { name: 'group k7m2', may: 'use', called: 'Class 2B', people: 14, ...by } as Line
const answer = { done: true, seen: [{ name: 'person one', may: 'in charge', ...by }, line], tells: { you: 'one', may: 'in charge', roles: [], 'in charge': true, open: false, called: 'Class 2B', people: 2 } } as unknown as Answer
const saying = (its: Answer): Messages => ({ send: async () => its, list: async () => its, definition: async () => undefined })

test('a session that is open to a group says so, and of a group one is not in no name', () => {
  const rights = rightsIn(answer)!
  expect(openInWords(rights, NOON)).toBe('open to “Class 2B”')
  expect(groupSentence(rights.groups[0]!, NOON)).toBe('Everybody in “Class 2B” may take part: 14 people now, and whoever joins later.')
  const { called: _called, people: _people, ...unknown } = line
  expect(groupSentence(unknown, NOON)).toBe('Everybody in a group you are not in may take part.')
})
test('what is asked before a group is let in or shut out speaks of the group, and not of a link', () => {
  const rights = { ...rightsIn(answer)!, kept: true as const }, tried = { done: true, tells: {} } as Answer, kept = { called: 'plan', earlier: false, isNamed: true }
  const opens = questionOf(rights, { action: 'let in', sent: { who: 'group k7m2', may: 'use' } }, tried, kept)!, shuts = questionOf(rights, { action: 'let out', sent: { who: 'group k7m2' } }, tried, kept)!
  expect([opens.yes, shuts.yes]).toEqual(['Share it', 'Stop sharing'])
  expect(opens.words).toContain('Everybody in this group'); expect(`${opens.words}${shuts.words}`).not.toContain('link')
  const still = questionOf(rightsIn({ ...answer, seen: [...(answer as { seen: readonly object[] }).seen, { name: 'person two', called: 'Ola' }] } as unknown as Answer)!, { action: 'let out', sent: { who: 'person two' } }, { done: true, tells: { 'still by': '"Class 2B"' } } as Answer)!
  expect(still.words).toContain('Ola can still come in by "Class 2B"'); expect(still.words).not.toContain('out at once')
})
test('the page of a group knows who is in it, whoever only looks after the server, and whoever is invited', async () => {
  expect(await looksAtGroup(saying(answer), 'k7m2')).toMatchObject({ called: 'Class 2B', many: 2, isIn: true, looksAfter: false })
  expect(await looksAtGroup(saying({ ...answer, tells: { you: 'eva', may: null, roles: [], 'in charge': false, called: 'Class 2B', people: 2, 'looks after': true } } as unknown as Answer), 'k7m2')).toMatchObject({ isIn: false, looksAfter: true })
  expect(await looksAtGroup(saying({ done: false, because: 'name', why: 'There is no group.', instead: '' }), 'k7m2')).toEqual({ out: 'There is no group.' })
  expect(await invitedTo(saying({ done: true, tells: { called: 'Class 2B', people: 2, 'in charge': 'Kari' } } as Answer), 'k7m2', 'abcd')).toEqual({ called: 'Class 2B', people: 2, inCharge: 'Kari' })
  expect(madeIn({ done: true, tells: { name: 'group/k7m2' } } as Answer)).toBe('k7m2')
})
test('a link to join says how many came by it, and that it is shut', () => {
  expect(inviteInWords({ many: 30, came: 12 }, NOON)).toBe('Whoever has this link can join. 12 of 30 joined by it.')
  expect(inviteInWords({ came: 1, closed: true }, NOON)).toBe('This link is shut: nobody new joins by it. 1 person joined by it, and stays.')
  expect(inviteInWords({ until: '2026-12-31T11:00:00Z' }, NOON)).toContain('That is over.')
})
test('whoever goes to sign in before they join comes back to the group with its link', () => {
  const held = new Map<string, string>(), holds = { getItem: (name: string) => held.get(name) ?? null, setItem: (name: string, is: string) => void held.set(name, is), removeItem: (name: string) => void held.delete(name) }
  const address = groupWithLink('k7m2', 'abcd'), at = address.indexOf('#')
  goesOnLater(holds, address.slice(0, at), address.slice(at))
  expect(goesOnAt(holds)).toEqual({ address, byLink: true })
})
/** A site at which somebody signed in again just now. */
const ask = async (): Promise<Response> => Response.json({ done: true, name: 'one', 'signed in again for': 500 })
test('an account that is deleted lays a group that nobody else is in into the bin, and leaves every other', async () => {
  const sent: object[] = [], own = [{ name: 'group/mine', called: 'Mine', people: 1, may: 'in charge', bytes: 0, last: by.at }, { name: 'group/theirs', called: 'Theirs', people: 3, may: 'use', bytes: 0, last: by.at }]
  const messages: Messages = { send: async message => { sent.push(message); return { done: true } as Answer }, list: async () => ({ done: true, seen: own }) as unknown as Answer, definition: async () => undefined }
  expect(await deletesAll({ messages, conversations: { all: async () => [], end: async () => ({ done: true }) } as never, ask, ais: '/ais', lettingIn: '/in' }, () => undefined)).toEqual([])
  expect(sent).toEqual([{ do: 'request', name: 'group/mine', action: 'take out' }, { do: 'request', name: 'group/theirs', action: 'let out', with: { who: 'person one' } }])
})
test('whoever is alone in charge of a group with others in it is told so before anything of their account is taken away', async () => {
  const sent: object[] = [], own = [{ name: 'agent/one/plan', means: 'A plan.', bytes: 1, last: by.at }, { name: 'group/class', called: 'Class 2B', people: 3, may: 'in charge', bytes: 0, last: by.at }]
  const messages: Messages = { send: async message => { sent.push(message); return { done: false, because: 'role', why: 'Somebody has to be in charge, and nobody else is.', instead: 'Put somebody else in charge first.' } as Answer }, list: async () => ({ done: true, seen: own }) as unknown as Answer, definition: async () => undefined }
  const left = await deletesAll({ messages, conversations: { all: async () => [], end: async () => ({ done: true }) } as never, ask, ais: '/ais', lettingIn: '/in' }, () => undefined)
  expect(left).toHaveLength(1); expect(left[0]).toContain('Class 2B: Somebody has to be in charge')
  expect(sent).toEqual([{ do: 'request', name: 'group/class', action: 'let out', with: { who: 'person one' }, tried: true }])
})
