// Groups of persons, over HTTP as the page does it: making one and joining it, what it opens and to whom, and what is closed at once when somebody goes.

import { afterEach, expect, test } from 'bun:test'
import { join } from 'node:path'
import { type Answer, type Data, type Named, type Proven, checkAnswer } from '@leitbild/scenario'
import { type Running, ada, one, start, temporary, two } from './room.ts'

const three: Proven = { name: 'three', sort: 'person', called: 'Kari' }, its: Proven = { name: 'bo for two', sort: 'ai', for: 'two' }, eva: Proven = { name: 'eva', sort: 'person', administers: 'always' }
const ends: (() => Promise<unknown>)[] = []
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end() })
const server = async (folder?: string, limits = {}): Promise<Running & { readonly folder: string }> => {
  const place = folder === undefined ? await temporary() : undefined, at = folder ?? place!.folder, running = await start(at, limits)
  if (place !== undefined) ends.push(place.clean)
  ends.push(running.close)
  return { ...running, folder: at }
}
type Done = Extract<Answer, { done: true }>
const done = (answer: Answer): Done => { expect(answer).toMatchObject({ done: true }); expect(checkAnswer(answer).faults).toBeUndefined(); return answer as Done }
const refused = (answer: Answer, because: string, why: string): void => { expect(answer).toMatchObject({ done: false, because }); expect(answer.done ? '' : answer.why).toContain(why) }
const asks = (name: string, action: string, sent?: Named<Data>): Named<Data> => ({ do: 'request', name, action, ...(sent === undefined ? {} : { with: sent }) })
const take = (session: string, role = '/desk'): Named<Data> => ({ do: 'request', session, component: role, action: 'take' }), look = (session: string): Named<Data> => ({ do: 'look', session })
const made = async (on: Running, who = one, called = 'Class 2B'): Promise<string> => (done(await on.send(who, asks('group', 'call', { called }))).tells as { readonly name: string }).name
const linkTo = async (on: Running, name: string, who = one, more: Named<Data> = {}): Promise<string> => (done(await on.send(who, asks(name, 'let in', { who: 'link', may: 'use', ...more }))).tells as { readonly link: string }).link
/** A group of `one` that these have joined by one link. */
const classOf = async (on: Running, ...people: readonly Proven[]): Promise<{ readonly group: string; readonly who: string; readonly link: string }> => {
  const group = await made(on), link = await linkTo(on, group)
  for (const person of people) done(await on.send(person, asks(group, 'go in', { link })))
  return { group, who: group.replace('/', ' '), link }
}
/** A session of `one` into which nobody comes by its address. */
const closed = async (on: Running): Promise<string> => {
  const session = done(await on.send(one, { do: 'start', scenario: 'try/room' })).session!
  done(await on.send(one, asks(`session/${session}`, 'let out', { who: 'everybody' })))
  return session
}
const listed = async (on: Running, who: Proven, more: Named<Data>): Promise<readonly Named<Data>[]> => done(await on.send(who, { do: 'look', ...more })).seen as readonly Named<Data>[]

test('somebody makes a group and sends its link; whoever has it is told which group it is before they join, and stands in it then', async () => {
  const on = await server(), group = await made(on), link = await linkTo(on, group, one, { many: 1 }), goesIn = asks(group, 'go in', { link })
  expect(group).toMatch(/^group\/[a-z0-9-]{19}$/)
  expect(done(await on.send(two, { ...goesIn, tried: true })).tells).toMatchObject({ called: 'Class 2B', people: 1 })
  refused(await on.send(two, { do: 'look', name: group, rights: true }), 'name', 'There is no group')
  done(await on.send(two, goesIn))
  refused(await on.send(three, goesIn), 'role', 'All places of this link are taken')
  expect(await listed(on, two, { all: 'mine' })).toMatchObject([{ name: group, called: 'Class 2B', people: 2, may: 'use' }])
  // Whoever is in it is told who is in charge and how many there are, and no name and no link besides.
  const seen = done(await on.send(two, { do: 'look', name: group, rights: true }))
  expect(seen.tells).toMatchObject({ may: 'use', called: 'Class 2B', people: 2 })
  expect(JSON.stringify(seen)).not.toContain(link)
  expect((seen.seen as readonly Named<Data>[]).map(({ name }) => name)).toEqual(['person one'])
})
test('a session and something kept are opened to a group: everybody in it has them, whoever joins later too, and nobody else', async () => {
  const on = await server(), { group, who, link } = await classOf(on, two), session = await closed(on), name = 'agent/one/plan'
  done(await on.send(one, take(session)))
  done(await on.send(one, { do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as: name, means: 'A plan.' } }))
  refused(await on.send(two, look(session)), 'role', 'not open to everybody')
  expect(done(await on.send(one, asks(`session/${session}`, 'let in', { who, may: 'use' }))).told).toContain('Everybody in "Class 2B" can come in: 2 people now, and whoever joins it later.')
  done(await on.send(one, asks(name, 'let in', { who, may: 'use' })))
  done(await on.send(two, look(session))), done(await on.send(two, { do: 'start', scenario: name }))
  // The AI of somebody in it comes with them.
  done(await on.send(its, take(session, '/chair')))
  refused(await on.send(three, look(session)), 'role', 'not open to everybody')
  expect(await on.send(three, { do: 'start', scenario: name })).toMatchObject({ done: false, because: 'name' })
  done(await on.send(three, asks(group, 'go in', { link })))
  done(await on.send(three, look(session))), done(await on.send(three, { do: 'start', scenario: name }))
  // It stands on the page of the group, and not among what is their own.
  expect((await listed(on, three, { name: group })).map(one => one.name).sort()).toEqual([`${name}#1`, session].sort())
  expect((await listed(on, three, { all: 'mine' })).map(one => one.name)).not.toContain(session)
  // Use is not to lead.
  refused(await on.send(three, take(session)), 'role', 'You may not take the role /desk')
  done(await on.send(one, asks(`session/${session}`, 'let in', { who, may: 'change' })))
  done(await on.send(three, take(session)))
})
test('whoever is let out of a group loses at once what they had by it alone, also a role they hold, and does not come back by the link', async () => {
  const on = await server(), { group, who, link } = await classOf(on, two, three), session = await closed(on)
  done(await on.send(one, asks(`session/${session}`, 'let in', { who, may: 'change' })))
  done(await on.send(two, take(session)))
  const socket = await on.socket(two)
  socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  done(await socket.next())
  done(await on.send(one, asks(group, 'let out', { who: 'person two' })))
  refused(await socket.next(), 'role', 'You have /desk no more')
  await socket.close()
  refused(await on.send(two, look(session)), 'role', 'not open to everybody')
  refused(await on.send(two, asks(group, 'go in', { link })), 'role', 'Nobody new')
  done(await on.send(three, take(session)))
})
test('a time at which people are in a group ends what they have by it, also in a session that runs', async () => {
  const on = await server(), group = await made(on), until = `${new Date(Date.now() + 1_000_000).toISOString().slice(0, 19)}Z`, link = await linkTo(on, group, one, { until }), session = await closed(on)
  done(await on.send(two, asks(group, 'go in', { link })))
  done(await on.send(one, asks(`session/${session}`, 'let in', { who: group.replace('/', ' '), may: 'change' })))
  done(await on.send(two, take(session)))
  on.later(1_001)
  await on.pass(0.2)
  const inside = (done(await on.send(one, { do: 'look', name: `session/${session}`, rights: true })).tells as { readonly inside: Named<Data> }).inside
  expect(inside).not.toHaveProperty('/desk')
  refused(await on.send(two, { do: 'look', session, from: '/desk' }), 'role', '')
})
test('somebody leaves by themselves and shuts nothing; the last in charge stays until another is', async () => {
  const on = await server(), { group, link } = await classOf(on, two)
  done(await on.send(two, asks(group, 'let out', { who: 'person two' })))
  refused(await on.send(two, { do: 'look', name: group, rights: true }), 'name', 'There is no group')
  done(await on.send(three, asks(group, 'go in', { link })))
  refused(await on.send(one, asks(group, 'let out', { who: 'person one' })), 'role', 'Somebody has to be in charge')
  done(await on.send(one, asks(group, 'let in', { who: 'person three', may: 'in charge' })))
  done(await on.send(one, asks(group, 'let out', { who: 'person one' })))
  expect(done(await on.send(three, { do: 'look', name: group, rights: true })).tells).toMatchObject({ may: 'in charge', people: 1 })
})
test('a group somebody is not in is refused in the same words as one that does not exist, and nobody learns who is in it', async () => {
  const on = await server(), { group, who } = await classOf(on, three), session = done(await on.send(two, { do: 'start', scenario: 'try/room' })).session!
  const why = async (name: string): Promise<string> => { const answer = await on.send(two, asks(`session/${session}`, 'let in', { who: name, may: 'use' })); return answer.done ? 'done' : answer.why }
  expect((await why(who)).replace(who.slice(6), 'X')).toBe((await why('group none')).replace('none', 'X'))
  for (const message of [{ do: 'look', name: group }, { do: 'look', name: group, rights: true }, asks(group, 'call', { called: 'Mine' }), asks(group, 'take out'), asks(group, 'let in', { who: 'link', may: 'use' }), asks(group, 'go in', { link: 'none' })]) refused(await on.send(two, message), 'name', 'There is no group')
  // One is in charge of a session and shares it; two is put in charge of it, and is not in that group.
  const mine = await closed(on)
  done(await on.send(one, asks(`session/${mine}`, 'let in', { who, may: 'use' })))
  const byLink = (done(await on.send(one, asks(`session/${mine}`, 'let in', { who: 'link', may: 'use' }))).tells as { readonly link: string }).link
  done(await on.send(two, asks(`session/${mine}`, 'go in', { link: byLink })))
  done(await on.send(one, asks(`session/${mine}`, 'let in', { who: 'person two', may: 'in charge' })))
  const seen = done(await on.send(two, { do: 'look', name: `session/${mine}`, rights: true }))
  expect(JSON.stringify(seen)).not.toContain('Class 2B'); expect(JSON.stringify(seen)).not.toContain('person three')
  refused(await on.send(two, asks(`session/${mine}`, 'let in', { who: 'person three', may: 'use' })), 'name', 'has come to this session')
  done(await on.send(one, asks(`session/${mine}`, 'let in', { who: 'person three', may: 'use' })))
})
test('a group is in charge of nothing, holds no other group and not everybody, and says no "many"; an AI makes and changes none', async () => {
  const on = await server(), { group, who } = await classOf(on, two), session = await closed(on), to = `session/${session}`
  refused(await on.send(one, asks(to, 'let in', { who, may: 'in charge' })), 'data', 'Only a person who is named')
  refused(await on.send(one, asks(to, 'let in', { who, may: 'use', many: 3 })), 'data', 'no "many"')
  for (const inIt of ['everybody', 'group other']) expect(await on.send(one, asks(group, 'let in', { who: inIt, may: 'use' }))).toMatchObject({ done: false })
  expect(await on.send(one, asks(group, 'let in', { who: 'person two', may: 'change' }))).toMatchObject({ done: false })
  refused(await on.send(ada, asks('group', 'call', { called: 'Mine' })), 'role', 'An AI makes no group')
  refused(await on.send(ada, asks(group, 'let in', { who: 'link', may: 'use' })), 'role', 'An AI lets nobody')
  refused(await on.send(ada, asks(group, 'take out')), 'role', 'by a person who is in charge')
  // It looks at what its person has by it.
  done(await on.send(ada, { do: 'look', name: group }))
})
test('one who is let out of a session and is in a group it is open to still comes in, and the answer says so', async () => {
  const on = await server(), { who } = await classOf(on, two), session = await closed(on), to = `session/${session}`
  done(await on.send(one, asks(to, 'let in', { who, may: 'use' })))
  const answer = done(await on.send(one, asks(to, 'let out', { who: 'person two' })))
  expect(answer.told).toContain('They can still come in by "Class 2B"'); expect(answer.tells).toMatchObject({ 'still by': '"Class 2B"' })
  done(await on.send(two, look(session)))
  done(await on.send(one, asks(to, 'let out', { who })))
  refused(await on.send(two, look(session)), 'role', 'not open to everybody')
})
test('whoever is in charge of a group takes off it what somebody else opened to it, and nobody else who is in it does', async () => {
  const on = await server(), { group, who } = await classOf(on, two, three), session = done(await on.send(two, { do: 'start', scenario: 'try/room' })).session!, to = `session/${session}`
  done(await on.send(two, asks(to, 'let out', { who: 'everybody' }))), done(await on.send(two, asks(to, 'let in', { who, may: 'use' })))
  refused(await on.send(three, asks(to, 'let out', { who })), 'role', 'in charge')
  done(await on.send(one, asks(to, 'let out', { who })))
  refused(await on.send(one, look(session)), 'role', 'not open to everybody')
  expect(await listed(on, two, { name: group })).toEqual([])
})
test('a group in the bin gives nothing, and comes back with everybody and everything; its name is given to no other', async () => {
  const on = await server(undefined, { binsFor: 100 }), { group, who } = await classOf(on, two), session = await closed(on)
  done(await on.send(one, asks(`session/${session}`, 'let in', { who, may: 'use' })))
  refused(await on.send(two, asks(group, 'take out')), 'role', 'by a person who is in charge')
  done(await on.send(one, asks(group, 'take out')))
  refused(await on.send(two, look(session)), 'role', 'not open to everybody')
  expect(await listed(on, one, { all: 'bin' })).toMatchObject([{ name: group, called: 'Class 2B' }]); expect(await listed(on, two, { all: 'bin' })).toEqual([])
  done(await on.send(one, asks(group, 'bring back')))
  done(await on.send(two, look(session)))
  done(await on.send(one, asks(group, 'take out')))
  on.later(101)
  await on.sessions.sweep()
  expect(await listed(on, one, { all: 'bin' })).toEqual([])
  refused(await on.send(two, asks(group, 'call', { called: 'Mine now' })), 'name', 'There is no group')
})
test('a group is there again when the server begins again, with what people are called; who is in it stands nowhere else', async () => {
  const on = await server(), { group, who } = await classOf(on, three), session = await closed(on)
  done(await on.send(one, asks(`session/${session}`, 'let in', { who, may: 'use' })))
  await on.close(); ends.splice(ends.indexOf(on.close), 1)
  expect(await Bun.file(join(on.folder, 'data', 'rights', 'session', `${session}.json`)).text()).not.toContain('three')
  const again = await server(on.folder)
  done(await again.send(three, look(session)))
  expect(done(await again.send(one, { do: 'look', name: group, rights: true })).seen).toContainEqual({ name: 'person three', called: 'Kari' })
})
test('whoever looks after the server sees every group, puts somebody in charge who is in it already, and gives the plain names', async () => {
  const on = await server(), { group, link } = await classOf(on, two)
  expect((await listed(on, eva, { all: 'everything' })).filter(({ name }) => name === group)).toMatchObject([{ called: 'Class 2B', people: 2, whose: { person: 'one' } }])
  expect(JSON.stringify(done(await on.send(eva, { do: 'look', name: group, rights: true })))).not.toContain(link)
  refused(await on.send(eva, asks(group, 'let in', { who: 'person eva', may: 'in charge' })), 'role', 'in charge')
  refused(await on.send(eva, asks(group, 'let in', { who: 'link', may: 'use' })), 'role', 'in charge')
  done(await on.send(eva, asks(group, 'let in', { who: 'person two', may: 'in charge' })))
  expect(done(await on.send(two, { do: 'look', name: group, rights: true })).tells).toMatchObject({ may: 'in charge' })
  refused(await on.send(two, asks('group/harbour', 'call', { called: 'Harbour' })), 'name', 'There is no group harbour')
  done(await on.send(eva, asks('group/harbour', 'call', { called: 'Harbour' })))
})
test('one in charge is let out, and whoever joined by a link they made stays; the link lets in nobody new', async () => {
  const on = await server(), { group } = await classOf(on, two)
  done(await on.send(one, asks(group, 'let in', { who: 'person two', may: 'in charge' })))
  const link = await linkTo(on, group, two)
  done(await on.send(three, asks(group, 'go in', { link })))
  done(await on.send(one, asks(group, 'let out', { who: 'person two' })))
  expect((await listed(on, three, { all: 'mine' })).map(({ name }) => name)).toContain(group)
  refused(await on.send(two, asks(group, 'go in', { link })), 'role', 'Nobody new')
})
test('the name of a group that is gone is given to nobody while something is open to it', async () => {
  const on = await server(undefined, { binsFor: 100 }), session = await closed(on)
  done(await on.send(eva, asks('group/harbour', 'call', { called: 'Harbour' })))
  const link = await linkTo(on, 'group/harbour', eva)
  done(await on.send(one, asks('group/harbour', 'go in', { link })))
  done(await on.send(one, asks(`session/${session}`, 'let in', { who: 'group harbour', may: 'change' })))
  done(await on.send(eva, asks('group/harbour', 'take out')))
  expect((await listed(on, eva, { all: 'everything' })).filter(({ name }) => name === 'group/harbour')).toMatchObject([{ whose: { person: 'eva' } }])
  on.later(101)
  await on.sessions.sweep()
  refused(await on.send(eva, asks('group/harbour', 'call', { called: 'Harbour' })), 'name', 'something is open to it still')
  refused(await on.send(eva, look(session)), 'role', 'not open to everybody')
})
test('whoever is in charge of a session and in no group of it learns from no answer who is in one', async () => {
  const on = await server(), { who } = await classOf(on, three), session = await closed(on), to = `session/${session}`
  done(await on.send(one, asks(to, 'let in', { who, may: 'use' })))
  const link = (done(await on.send(one, asks(to, 'let in', { who: 'link', may: 'use' }))).tells as { readonly link: string }).link
  done(await on.send(two, asks(to, 'go in', { link }))), done(await on.send(one, asks(to, 'let in', { who: 'person two', may: 'in charge' })))
  const letsOut = async (name: string): Promise<Answer> => await on.send(two, { ...asks(to, 'let out', { who: `person ${name}` }), tried: true })
  expect(JSON.stringify(await letsOut('three'))).toBe(JSON.stringify(await letsOut('nobody')))
})
test('a server holds so many groups, and says so; switched off, any number', async () => {
  const on = await server(undefined, { groups: 1 })
  await made(on)
  refused(await on.send(two, asks('group', 'call', { called: 'Another' })), 'limit', 'no more groups: 1')
})
