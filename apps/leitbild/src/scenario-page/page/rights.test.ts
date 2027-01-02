// What the panel "Who is in" works out of the server's answer, and the address by which somebody comes in.
import { expect, test } from 'bun:test'
import type { Answer } from '@leitbild/scenario'
import { addressWithLink, linkIn, readAddress } from './address.ts'
import { type Messages, inOwnTime, opensIn, waitsFor } from './messages.ts'
import { type Change, type Line, type Rights, choicesOf, chosenOf, lineInWords, linkAgain, looksAtRights, mayHave, openAgain, openInWords, personInWords, questionOf, rightsIn, rolesBy, sentenceOf, timeSent } from './rights.ts'

const answer = { done: true, seen: [
  { name: 'person one', who: 'person one', may: 'in charge', by: 'one', at: '2026-12-31T10:00:00Z' }, { name: 'everybody', who: 'everybody', may: 'change', many: 12, came: 3, by: 'one', at: '2026-12-31T10:00:00Z' },
  { name: 'link abcd', who: 'link abcd', may: '/fire chief', came: 1, closed: true, by: 'one', at: '2026-12-31T10:00:00Z' }, { name: 'person visitor 4k2m-7hsx-p2wq', called: 'Kari' }, { name: 'person visitor 4k2m-7hsx-9999' },
], tells: { you: 'one', may: 'in charge', roles: [], 'in charge': true, open: true, needs: { '/desk': 'change', '/crew': 'use' }, inside: { '/crew': ['visitor 4k2m-7hsx-p2wq'] } } } as unknown as Answer
const NOON = Date.UTC(2026, 11, 31, 12)

test('the rights are told as people, links and everybody', () => {
  const rights = rightsIn(answer)!
  expect(rights).toMatchObject({ inCharge: true, open: true, has: { word: 'in charge', roles: [] }, people: [{ called: 'You', isYou: true, word: 'in charge' }, { called: 'Kari', has: ['/crew'], roles: [] }, { called: 'A visitor (9999)', has: [] }] })
  expect([rights.everybody, rights.links].map(lines => lines.map(lineInWords))).toEqual([['take part and lead, 3 of 12 came'], ['take /fire chief, 1 came']])
  expect([...rights.everybody, ...rights.links].map(line => sentenceOf(line, NOON))).toEqual(['Everybody with the address may take part and lead, 3 of 12 came.', 'This link is shut: nobody new comes in. 1 came before. They stay, and may take /fire chief.'])
  expect(rights.people.map(personInWords)).toEqual(['in charge', 'came by the address or by a link', 'came by the address or by a link'])
  expect([rolesBy('use', rights.needs, ['/desk', '/crew']), rolesBy('change', rights.needs, ['/desk', '/crew'])]).toEqual([['/crew'], ['/desk', '/crew']])
  expect(rightsIn({ done: false, why: 'no', instead: 'no', because: 'role' })).toBeUndefined()
})
test('one that ended or lies in the bin is told in the words of the server, and only silence is no answer', async () => {
  const from = (because: string) => looksAtRights({ send: async () => ({ done: false, because, why: 'There is no session try-1.', instead: 'Look.' }) as Answer } as unknown as Messages, 'session/try-1')
  expect(await from('name')).toEqual({ out: 'There is no session try-1.' })
  expect(await from('role')).toMatchObject({ out: expect.stringContaining('no longer in this session') })
  expect(await from('server')).toBeUndefined()
})
test('two who call themselves the same are told apart, and what was closed opens as it was', () => {
  const same = rightsIn({ ...answer, seen: [{ name: 'person visitor 1111', called: 'Kari' }, { name: 'person visitor 2222', called: 'Kari' }, { name: 'everybody', who: 'everybody', may: 'use', until: '2026-12-31T16:00:00Z', many: 9, closed: true, by: 'one', at: '2026-12-31T10:00:00Z' }] } as unknown as Answer)!
  expect(same.people.map(({ called }) => called)).toEqual(['Kari (1111)', 'Kari (2222)'])
  // The number and the times that stood there stay, as far as they are ahead.
  const shut = { ...same, open: 'closed' as const }
  expect(openAgain(shut, NOON)).toEqual({ who: 'everybody', may: 'use', until: '2026-12-31T16:00:00Z', many: 9 })
  expect(openAgain({ ...same, open: 'ended' }, Date.UTC(2026, 11, 31, 17))).toEqual({ who: 'everybody', may: 'use', many: 9 })
  expect(openAgain({ open: false, everybody: [] }, NOON)).toEqual({ who: 'everybody', may: 'change' })
  // Where it is open, opens by itself, or has no place left, there is nothing to open again.
  expect(([true, 'full', { opens: '2026-12-31T14:00:00Z' }] as const).map(open => openAgain({ ...same, open }, NOON))).toEqual([undefined, undefined, undefined])
})
test('who can come in stands on the button, for each way that it is so', () => {
  const rights = rightsIn(answer)!, link: Line = { name: 'link abcd', may: 'use' }, says = (more: Partial<Rights>): string => openInWords({ ...rights, links: [], ...more }, NOON), alone = rights.people.slice(0, 1)
  expect([says({}), says({ open: 'full' }), says({ open: 'closed' }), says({ open: 'closed', links: [link] }), says({ open: false, links: [{ ...link, closed: true }] }), says({ open: false, people: alone }), says({ open: 'ended' }), says({ open: false, people: alone, inCharge: false })])
    .toEqual(['open to everybody', 'all places taken', 'nobody new', 'only with a link', 'only those let in', 'only you can come in', 'only those let in', 'only those let in'])
  expect(says({ open: { opens: '2026-12-31T14:00:00Z' } })).toStartWith('opens ')
})
test('a link that is shut is opened again as it was, and not one that is over or for another scenario', () => {
  const line: Line = { name: 'link abcd', may: '/crew', many: 4, came: 1, closed: true, until: '2026-12-31T16:00:00Z', by: 'one' }, { closed: _closed, ...used } = line
  expect(linkAgain(line, NOON)).toEqual({ who: 'link abcd', may: '/crew', many: 4, until: '2026-12-31T16:00:00Z' })
  expect([linkAgain(used, NOON), linkAgain(line, Date.UTC(2026, 11, 31, 17)), linkAgain({ ...line, isElsewhere: true }, NOON)]).toEqual([undefined, undefined, undefined])
})
test('the form begins with the first word that gives a role, one that gives none cannot be chosen, and a role by its name can', () => {
  const leads = { needs: { '/desk': 'change' } } as const, choices = choicesOf(leads, ['/desk'])
  expect(choices).toEqual([{ may: 'use', words: 'take part (gives no role here)', not: true }, { may: 'change', words: 'take part and lead (/desk)' }, { may: '/desk', words: 'take /desk' }])
  expect([undefined, 'use', '/desk'].map(chosen => chosenOf(choices, chosen))).toEqual(['change', 'change', '/desk'])
  // A choice is one line, however many roles there are.
  const crews = ['/a', '/b', '/c', '/d', '/e'], many = choicesOf({ needs: Object.fromEntries(crews.map(role => [role, 'use'])) } as never, crews)
  expect(many[0]).toEqual({ may: 'use', words: 'take part (/a, /b and 3 more)' })
  // While the session rests it does not say what a role needs: nothing is held back.
  expect(chosenOf(choicesOf({ needs: {} }, ['/desk']), undefined)).toBe('use')
  expect([mayHave({ has: { word: 'use', roles: [] }, ...leads }, '/desk'), mayHave({ has: { word: 'use', roles: ['/desk'] }, ...leads }, '/desk'), mayHave({ has: { word: 'change', roles: [] }, ...leads }, '/desk'), mayHave({ has: { word: 'change', roles: [] }, needs: {} }, '/desk')]).toEqual([false, true, true, false])
})
test('a change that puts somebody out, closes links, or puts in or out of charge is asked with names; every other is sent at once', () => {
  const rights = rightsIn({ ...answer, seen: [...(answer as unknown as { readonly seen: readonly object[] }).seen, { name: 'person two', who: 'person two', may: 'in charge', called: 'Ole', by: 'one', at: '2026-12-31T10:00:00Z' }] } as unknown as Answer)!
  const asks = (change: Change, tells: object = {}): string | undefined => questionOf(rights, change, { done: true, tells: { out: [], 'links closed': 0, ...tells } } as Answer)?.words
  const KARI = { name: 'person visitor 4k2m-7hsx-p2wq', called: 'Kari' }, others = ['a001', 'a002', 'a003'].map(last => ({ name: `person visitor ${last}` })), lets = (who: string, may = 'use'): Change => ({ action: 'let in', sent: { who, may } }), out = (who: string, more = {}): Change => ({ action: 'let out', sent: { who, ...more } })
  expect([asks(lets('link')), asks(lets('everybody')), asks(lets(KARI.name)), asks(out('everybody')), asks({ action: 'nobody new' })]).toEqual([undefined, undefined, undefined, undefined, undefined])
  expect(asks(out('everybody'), { out: [KARI] })).toBe('Kari loses their role at once. To keep them, choose “Nobody new”.')
  expect(asks(out('everybody'), { out: [KARI, ...others] })).toContain('Kari, A visitor (a001) and 2 others lose their role at once.')
  expect(asks({ action: 'nobody new' }, { 'links closed': 2 })).toBe('2 links let nobody in any more.')
  // A link that is shut by its own button is opened again beside it: that is not asked. For good it is.
  expect(asks(out('link abcd', { stay: true }), { 'links closed': 1 })).toBeUndefined()
  expect(asks(out('link abcd'), { 'links closed': 1 })).toContain('This link is gone for good.')
  // The one who is let out is named once.
  expect(asks(out(KARI.name), { out: [KARI], 'links closed': 1 })).toBe('Kari is out at once. Nobody new can come in until the session is opened again. If it is opened to everybody, they can come back too. One link lets nobody in any more.')
  expect(asks(lets(KARI.name, 'in charge'))).toContain('Kari can then take any role')
  expect(asks(lets('person two'))).toBe('Ole is then no longer in charge.')
  // Of oneself it is said in words of its own.
  expect(asks(lets('person one'), { out: [{ name: 'person one' }] })).toBe('You are then no longer in charge, and cannot put yourself in charge again. You lose your role at once.')
  expect(asks(out('person one'))).toBe('You leave this session, and come back only if everybody can, or if Ole lets you in.')
  // What was kept for fewer is called by its own name.
  expect(asks(lets('everybody'), { shows: ['agent/one/lamp', 'agent/one/for two'] })).toBe('Not kept for everybody: “lamp”, “for two”. Whoever comes in can then read all of it, also what their role does not see.')
  expect(asks(lets(KARI.name), { shows: ['agent/one/lamp'] })).toBe('Not kept for them: “lamp”. Kari can then read all of it, also what their role does not see.')
  expect(questionOf(rights, out('everybody'), { done: false, why: 'no', instead: 'no', because: 'role' })).toBeUndefined()
})
test('a link stands after "#", and is read as it was written', () => {
  const [search, hash] = addressWithLink('7kq2-m4x9', 'display', 'ab12-cd34').split('#')
  expect([readAddress(search!), linkIn(`#${hash}`), linkIn(''), linkIn('#other')]).toEqual([{ session: '7kq2-m4x9', view: 'display' }, 'ab12-cd34', undefined, undefined])
  // One for a role says it, so that whoever opens it does not have to choose.
  expect(readAddress(addressWithLink('7kq2-m4x9', 'display', 'ab12-cd34', '/van/cab').split('#')[0]!)).toEqual({ session: '7kq2-m4x9', role: '/van/cab', view: 'display' })
})
test('a session that opens later says when, in the time of whoever reads', () => {
  const later: Answer = { done: false, why: 'It opens at 2026-12-31T14:30:00Z.', instead: 'Come back then.', because: 'role' }
  expect(opensIn(later)).toBe(Date.UTC(2026, 11, 31, 14, 30))
  expect(inOwnTime(later.why)).not.toContain('Z')
  // Another time in a refusal is not when it opens: the page does not come again for it.
  expect(['This session is not open to everybody.', 'This session was open to you until 2026-12-31T14:30:00Z.', 'This link let people in until 2026-12-31T14:30:00Z.'].map(why => opensIn({ ...later, why }))).toEqual([undefined, undefined, undefined])
  // By a clock that is fast it is that time already, and the server says it is not: then the page waits, and does not come each second.
  expect([waitsFor(10_000, 4_000), waitsFor(10_000, 10_000), waitsFor(10_000, 70_000), waitsFor(1e13, 0)]).toEqual([7_000, 30_000, 30_000, 2_000_000_000])
  expect(inOwnTime('From 2026-12-31T14:30:00Z until 2027-01-07T14:30:00Z.')).not.toMatch(/\dZ/)
  expect([timeSent(''), timeSent('2026-12-31T15:30')?.endsWith(':00Z')]).toEqual([undefined, true])
})
test('of what somebody kept it is said who can use it, and each opening is asked, with all that goes along', () => {
  const name = 'agent/one/quarry at night', lines = [{ name: 'person one', may: 'in charge', by: 'one' }, { name: 'person two', called: 'Ola' }, { name: 'link ab12', may: 'use', by: 'one' }]
  const rights = rightsIn({ done: true, seen: lines, tells: { you: 'one', may: 'in charge', roles: [], 'in charge': true, open: false, of: '', inside: {} } } as unknown as Answer, name)!, kept = { called: 'quarry at night', earlier: true, isNamed: true }
  expect(rights.links.map(line => sentenceOf(line, 0))).toEqual(['Whoever has this link may start it, see inside it and copy it.'])
  expect([rights.people.map(({ called }) => called), personInWords(rights.people[1]!), openInWords({ ...rights, links: [], people: [rights.people[0]!] }, 0)]).toEqual([['You', 'Ola'], 'came by a link', 'only you have it'])
  expect(choicesOf(rights, [])).toEqual([{ may: 'use', words: 'start it, see inside it and copy it' }, { may: 'change', words: 'use it and keep new versions of it' }])
  const asks = (change: object, tells = {}) => questionOf(rights, change as never, { done: true, tells } as unknown as Answer, kept)?.words
  expect(asks({ action: 'let in', sent: { who: 'everybody', may: 'use' } }, { shows: ['agent/one/tall crane'] })).toBe('Everybody with the address will be able to start “quarry at night”, see inside it and copy it. With it go its earlier versions, and what lies in it: “tall crane”. The search names it, with what you call yourself.')
  expect(asks({ action: 'let in', sent: { who: 'person two', may: 'change' } })).toContain('Ola will be able to start “quarry at night”, see inside it, copy it, and keep new versions of it')
  expect(asks({ action: 'let out', sent: { who: 'everybody' } })).toContain('What they started or copied stays theirs.')
  expect([openAgain(rights, 0), asks({ action: 'nobody new' })]).toEqual([{ who: 'everybody', may: 'use' }, undefined])
})
