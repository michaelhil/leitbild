// Who comes into a session, over HTTP as the pages do it: the door, what is let go when a right ends, and what stays after the server began again.

import { afterEach, expect, test } from 'bun:test'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { type Answer, type Data, type Definition, type Named, type Proven, checkAnswer, isRightsAction } from '@leitbild/scenario'
import { type Running, ada, one, start, temporary, two } from './room.ts'

const three: Proven = { name: 'three', sort: 'person', called: 'Kari' }, its: Proven = { name: 'bo for two', sort: 'ai', for: 'two' }
const ends: (() => Promise<unknown>)[] = []
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end() })
const server = async (folder?: string, limits = {}, more: readonly Definition[] = []): Promise<Running & { readonly folder: string }> => {
  const place = folder === undefined ? await temporary() : undefined, at = folder ?? place!.folder
  for (const each of more) await Bun.write(join(at, 'said', `${each.name}.json`), JSON.stringify(each))
  const running = await start(at, limits)
  if (place !== undefined) ends.push(place.clean)
  ends.push(running.close)
  return { ...running, folder: at }
}
const refused = (answer: Answer, why: string): void => { expect(answer).toMatchObject({ done: false, because: 'role' }); expect(answer.done ? '' : answer.why).toContain(why) }
const done = (answer: Answer): Extract<Answer, { done: true }> => { expect(answer).toMatchObject({ done: true }); expect(checkAnswer(answer).faults).toBeUndefined(); return answer as Extract<Answer, { done: true }> }
/** Who comes in is requested of the session by its name; all else of "/" in it. */
const does = (session: string, action: string, sent?: Named<Data>): Named<Data> => ({ do: 'request', ...(isRightsAction(action) ? { name: `session/${session}` } : { session, component: '/' }), action, ...(sent === undefined ? {} : { with: sent }) })
const take = (session: string, role = '/desk'): Named<Data> => ({ do: 'request', session, component: role, action: 'take' }), look = (session: string): Named<Data> => ({ do: 'look', session })
const begun = async (on: Running, who = one, scenario = 'try/room'): Promise<string> => done(await on.send(who, { do: 'start', scenario })).session!
const rightsIn = async (on: Running, session: string, who = one) => done(await on.send(who, { do: 'look', name: `session/${session}`, rights: true }))

test('a session of a scenario for everybody is open by its name, as ever, and writes no file', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send(two, take(session)))
  expect((await rightsIn(on, session)).tells).toMatchObject({ may: 'in charge', open: true, 'in charge': true, needs: { '/desk': 'change', '/chair': 'use' }, inside: { '/desk': ['two'] } })
  expect(await readdir(join(on.folder, 'data', 'rights'))).toEqual([])
})
test('only those I let in: whoever is not is let go at once and told why, wakes nothing, and nobody but a person in charge says it', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send(two, take(session)))
  const socket = await on.socket(two)
  socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  done(await socket.next())
  refused(await on.send(two, does(session, 'let out', { who: 'everybody' })), 'a person who is in charge')
  refused(await on.send(ada, does(session, 'let out', { who: 'everybody' })), 'An AI lets nobody')
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  refused(await socket.next(), 'You have /desk no more')
  await socket.close()
  refused(await on.send(two, look(session)), 'This session is not open to everybody')
  await on.pass(3)
  refused(await on.send(two, look(session)), 'This session is not open to everybody')
  const [mine] = done(await on.send(one, { do: 'look' })).seen as readonly Named<Data>[]
  expect(mine).toMatchObject({ name: session, is: 'resting', may: 'in charge' })
})
test('a link lets its AI in too, for the roles its word gives', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  const { link } = done(await on.send(one, does(session, 'let in', { who: 'link', may: 'use' }))).tells as { readonly link: string }
  refused(await on.send(its, does(session, 'go in', { link })), 'An AI comes in with the person it comes for')
  done(await on.send(two, does(session, 'go in', { link })))
  refused(await on.send(two, take(session)), 'You may not take the role /desk')
  done(await on.send(its, take(session, '/chair')))
  // Whoever is not in charge is told no secret.
  expect(JSON.stringify(await rightsIn(on, session, two))).not.toContain(link)
  expect(JSON.stringify(await rightsIn(on, session))).toContain(link)
  done(await on.send(one, does(session, 'let in', { who: 'person two', may: '/desk' })))
  done(await on.send(two, take(session)))
})
test('two who come at once do not both have the last place, and a place that is not taken is free again', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send(one, does(session, 'let in', { who: 'everybody', may: 'change', many: 1 })))
  refused(await on.send(two, take(session, '/chair')), 'not for you')
  const both = await Promise.all([two, three].map(who => on.send(who, take(session))))
  expect(both.map(answer => answer.done).sort()).toEqual([false, true])
  refused(both.find(answer => !answer.done)!, 'All places')
})
test('nobody new gives nobody who came by a link a leading role, and the link taken away puts them out', async () => {
  const on = await server()
  for (const most of [{ many: 2 }, {}]) {
    const session = await begun(on), seat = { do: 'request', session, component: '/chair', action: 'take' }
    done(await on.send(one, does(session, 'let in', { who: 'everybody', may: 'change', ...most })))
    const { link } = done(await on.send(one, does(session, 'let in', { who: 'link', may: 'use' }))).tells as { readonly link: string }
    done(await on.send(two, does(session, 'go in', { link }))); done(await on.send(its, seat))
    done(await on.send(one, does(session, 'nobody new')))
    expect((await rightsIn(on, session)).tells).toMatchObject({ open: 'closed', inside: { '/chair': ['two'] } })
    refused(await on.send(two, take(session)), 'You may not take the role /desk')
    done(await on.send(one, does(session, 'let out', { who: `link ${link}` })))
    refused(await on.send(two, look(session)), 'Nobody new')
  }
})
test('whoever changes the rights is told whom it puts out and how many links it closes, also where it is only tried', async () => {
  const on = await server(), session = await begun(on), both = async (action: string, sent?: Named<Data>): Promise<readonly [Data | undefined, Data | undefined]> => [done(await on.send(one, { ...does(session, action, sent), tried: true })).tells, done(await on.send(one, does(session, action, sent))).tells]
  done(await on.send(two, take(session))); done(await on.send(three, take(session))); done(await on.send(one, does(session, 'let in', { who: 'link', may: 'use' })))
  const [tried, out] = await both('let out', { who: 'everybody' })
  expect(out).toEqual({ out: [{ name: 'person two' }, { name: 'person three', called: 'Kari' }], 'links closed': 0 })
  expect(tried).toEqual(out!)
  expect((await rightsIn(on, session)).tells).not.toHaveProperty('inside./desk')
  // Of a link that is only tried there is none, and no secret is told.
  expect(done(await on.send(one, { ...does(session, 'let in', { who: 'link', may: 'use' }), tried: true })).tells).toEqual({ out: [], 'links closed': 0 })
  // Nobody new puts nobody out, and closes the link.
  expect(await both('nobody new')).toEqual([{ out: [], 'links closed': 1 }, { out: [], 'links closed': 1 }])
  // Whoever is no longer in charge is told of themselves too.
  done(await on.send(one, does(session, 'let in', { who: 'person two', may: 'in charge' }))); done(await on.send(two, take(session))); done(await on.send(one, take(session)))
  expect(await both('let in', { who: 'person one', may: 'use' })).toEqual([{ out: [{ name: 'person one' }], 'links closed': 0 }, { out: [{ name: 'person one' }], 'links closed': 0 }])
})
test('a link that was shut is opened again by its secret, and whoever came by it is in by it as before', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  const { link } = done(await on.send(one, does(session, 'let in', { who: 'link', may: 'use', many: 2 }))).tells as { readonly link: string }, who = `link ${link}`
  done(await on.send(two, does(session, 'go in', { link })))
  expect(done(await on.send(one, does(session, 'let out', { who, stay: true }))).tells).toEqual({ out: [], 'links closed': 1 })
  refused(await on.send(three, does(session, 'go in', { link })), 'Nobody new comes in by this link')
  expect(done(await on.send(one, does(session, 'let in', { who, may: 'use', many: 2 }))).tells).toEqual({ out: [], 'links closed': 0 })
  done(await on.send(three, does(session, 'go in', { link })))
  expect((await rightsIn(on, session)).seen).toContainEqual(expect.objectContaining({ name: who, may: 'use', many: 2, came: 2 }))
  expect(await on.send(one, does(session, 'let in', { who: 'link none', may: 'use' }))).toMatchObject({ done: false, because: 'name' })
})
test('whoever looks at the rights is told why nobody comes in by the address alone, and whoever tries is told the same', async () => {
  const on = await server(), session = await begun(on), inSeconds = (seconds: number): string => `${new Date(Date.now() + seconds * 1000).toISOString().slice(0, 19)}Z`
  const open = async (): Promise<unknown> => ((await rightsIn(on, session)).tells as Named<Data>).open, opens = (sent: Named<Data>) => on.send(one, does(session, 'let in', { who: 'everybody', may: 'change', ...sent }))
  expect(await open()).toBe(true)
  done(await opens({ many: 1 })); done(await on.send(two, take(session)))
  expect(await open()).toBe('full')
  refused(await on.send(three, look(session)), 'All places')
  done(await on.send(one, does(session, 'nobody new')))
  expect(await open()).toBe('closed')
  refused(await on.send(three, look(session)), 'Nobody new')
  const from = inSeconds(1_000), until = inSeconds(2_000)
  done(await opens({ from, until }))
  expect(await open()).toEqual({ opens: from })
  refused(await on.send(three, look(session)), `This session opens at ${from}`)
  on.later(3_000)
  expect(await open()).toBe('ended')
  refused(await on.send(three, look(session)), `This session was open to you until ${until}`)
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  expect(await open()).toBe(false)
  refused(await on.send(three, look(session)), 'This session is not open to everybody')
  refused(await on.send(its, look(session)), 'This session is not open to everybody')
})
test('no AI puts anybody out by a change, ends the session, opens or takes away what was kept; nor does whoever leads end it by a change', async () => {
  const on = await server(), session = await begun(on), sets = (sent: Named<Data>, component = '/') => ({ do: 'request', session, from: '/desk', component, action: 'set', with: sent }), ends = { session: { 'when left': { it: 'ends', after: 0 } } }
  // The desk here is for an AI too, so that one leads.
  done(await on.send(one, take(session)))
  done(await on.send(one, sets({ role: { for: ['person', 'ai'] } }, '/desk')))
  done(await on.send(two, take(session))); done(await on.send(ada, take(session)))
  refused(await on.send(ada, sets({ role: { 'when left': { it: 'let go', after: 0 } } }, '/desk')), 'lets nobody else go')
  refused(await on.send(ada, sets(ends)), 'would end by itself')
  refused(await on.send(two, sets(ends)), 'would end by itself')
  const keep = { do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as: 'agent/one/plan', means: 'Mine.' } }
  refused(await on.send(ada, { ...keep, with: { ...keep.with, for: 'all' } }), 'opens nothing')
  done(await on.send(ada, keep))
  // What it takes away its person can bring back.
  done(await on.send(ada, { do: 'request', name: 'agent/one/plan', action: 'take out' }))
  done(await on.send(one, { do: 'request', name: 'agent/one/plan', action: 'bring back' }))
  done(await on.send(one, sets(ends)))
})
test('a session opens and closes by the calendar, also while it rests, and is not cleared away before its day', async () => {
  const on = await server(undefined, { restsFor: 100 }), session = await begun(on), inSeconds = (seconds: number): string => `${new Date(Date.now() + seconds * 1000).toISOString().slice(0, 19)}Z`
  done(await on.send(one, does(session, 'let in', { who: 'everybody', may: 'change', from: inSeconds(1_000), until: inSeconds(2_000) })))
  refused(await on.send(two, look(session)), 'This session opens at')
  await on.pass(3)
  on.later(500)
  await on.sessions.sweep()
  refused(await on.send(two, look(session)), 'This session opens at')
  on.later(600)
  done(await on.send(two, take(session)))
  done(await on.send(two, { do: 'look', session, from: '/desk' }))
  on.later(1_000)
  await on.pass(0.2)
  // Also where they send nothing.
  expect((await rightsIn(on, session)).tells).not.toHaveProperty('inside./desk')
  refused(await on.send(two, { do: 'look', session, from: '/desk' }), 'This session was open to you until')
  await on.sessions.sweep()
  expect((await on.send(one, { do: 'look' }) as { seen: readonly unknown[] }).seen).toHaveLength(1)
})
test('after a role at rest has lost its right, nobody has it when the session wakes', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send(two, take(session)))
  await on.pass(3)
  done(await on.send(one, does(session, 'let out', { who: 'person two' })))
  done(await on.send(one, look(session)))
  expect((await rightsIn(on, session)).tells).not.toHaveProperty('inside./desk')
})
test('rights are there again when the server begins again, one that cannot be read opens nothing, and what has ended leaves no file', async () => {
  const on = await server(), closed = await begun(on), broken = await begun(on), rights = join(on.folder, 'data', 'rights')
  for (const session of [closed, broken]) done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  await on.close(); ends.splice(ends.indexOf(on.close), 1)
  await Bun.write(join(rights, 'session', `${broken}.json`), '{"form":"rights/1","rights":[{"who":"everybody"}]}')
  await Bun.write(join(rights, 'session', 'no session.json'), '{"form":"rights/1","rights":[]}')
  const again = await server(on.folder)
  expect(again.told.join()).toContain(`the rights of session/${broken} cannot be read`)
  for (const session of [closed, broken]) { refused(await again.send(two, look(session)), 'This session is not open to everybody'); done(await again.send(one, look(session))) }
  for (const session of [closed, broken]) done(await again.send(one, does(session, 'end')))
  expect((await readdir(rights, { recursive: true })).filter(file => file.endsWith('.json'))).toEqual([])
})
test('a right to a role counts for nothing in another scenario that has a role of that name, and counts again when the session comes back', async () => {
  const on = await server(), session = await begun(on), goes = (of: string) => ({ do: 'request', session, from: '/desk', component: '/', action: 'set', with: { of } })
  done(await on.send(two, look(session)))
  done(await on.send(one, does(session, 'let in', { who: 'person two', may: '/desk' })))
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  done(await on.send(one, take(session))); done(await on.send(two, take(session)))
  done(await on.send(one, goes('try/engine room')))
  refused(await on.send(two, { do: 'look', session, from: '/desk' }), 'This session is not open to everybody')
  expect((await rightsIn(on, session)).tells).toMatchObject({ of: 'try/engine room', inside: { '/desk': ['one'] } })
  await on.pass(3)
  refused(await on.send(two, take(session)), 'This session is not open to everybody')
  done(await on.send(one, goes('try/room')))
  done(await on.send(two, take(session)))
})
test('an open session does not go over to what somebody kept for themselves elsewhere; to what was kept from it, and once it is closed, it does', async () => {
  const on = await server(), first = await begun(on), second = await begun(on), keep = (session: string, name: string, more = {}) => ({ do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as: `agent/one/${name}`, means: 'Mine.', ...more } })
  const goes = (of: string, more = {}) => ({ do: 'request', session: second, from: '/desk', component: '/', action: 'set', with: { of }, ...more })
  for (const session of [first, second]) done(await on.send(one, take(session)))
  done(await on.send(one, keep(first, 'mine'))); done(await on.send(one, keep(first, 'ours', { for: 'all' }))); done(await on.send(one, keep(second, 'here')))
  for (const more of [{}, { tried: true }]) {
    const not = await on.send(one, goes('agent/one/mine', more))
    refused(not, '"mine" is not kept for everybody, and everybody with the address comes into this session.')
    expect(not).toMatchObject({ instead: 'Start a copy of it: only you come into that session. Or first let in here only those you choose, under "Who is in", and then do it again.' })
  }
  expect((await rightsIn(on, second)).tells).toMatchObject({ of: 'try/room' })
  done(await on.send(one, goes('agent/one/here#1')))
  done(await on.send(one, goes('agent/one/ours')))
  done(await on.send(one, does(second, 'let out', { who: 'everybody' })))
  done(await on.send(one, goes('agent/one/mine')))
  refused(await on.send(two, look(second)), 'This session is not open to everybody')
})
test('a session of what one kept for oneself is born closed; of what one kept for all, open', async () => {
  const on = await server(), first = await begun(on), keep = (name: string, more = {}) => ({ do: 'request', session: first, from: '/desk', component: '/', action: 'keep', with: { as: `agent/one/${name}`, means: 'Mine.', ...more } })
  done(await on.send(one, take(first)))
  done(await on.send(one, keep('mine'))); done(await on.send(one, keep('ours', { for: 'all' })))
  const mine = await begun(on, one, 'agent/one/mine'), ours = await begun(on, one, 'agent/one/ours')
  refused(await on.send(two, look(mine)), 'This session is not open to everybody')
  done(await on.send(two, look(ours)))
})
test('whoever may come into a session sees what it is made of, also what was kept for one; and through no session that they may not come into', async () => {
  const on = await server(), first = await begun(on)
  done(await on.send(one, take(first)))
  done(await on.send(one, { do: 'request', session: first, from: '/desk', component: '/', action: 'keep', with: { as: 'agent/one/mine', means: 'Mine.' } }))
  const mine = await begun(on, one, 'agent/one/mine'), asks = (session?: string, name = 'agent/one/mine#1') => ({ do: 'look at definitions', name, ...(session === undefined ? {} : { session }) })
  const not = { done: false, because: 'name' }
  expect(await on.send(two, asks())).toMatchObject(not)
  // It is born closed: "two" is not let in yet, and "first" is not made of it.
  expect(await on.send(two, asks(mine))).toMatchObject(not)
  expect(await on.send(two, asks(first))).toMatchObject(not)
  // Whoever was never in is let in by a link, and not by name.
  const { link } = done(await on.send(one, does(mine, 'let in', { who: 'link', may: 'use' }))).tells as { readonly link: string }
  done(await on.send(two, does(mine, 'go in', { link })))
  expect(done(await on.send(two, asks(mine))).seen).toMatchObject({ name: 'agent/one/mine#1', means: 'Mine.' })
  // Of the session, and of nothing else that was kept.
  done(await on.send(one, { do: 'request', session: first, from: '/desk', component: '/lamp', action: 'keep', with: { as: 'agent/one/other', means: 'Another.' } }))
  expect(await on.send(two, asks(mine, 'agent/one/other#1'))).toMatchObject(not)
  done(await on.send(one, does(mine, 'let out', { who: 'person two' })))
  expect(await on.send(two, asks(mine))).toMatchObject(not)
  expect(await on.send(two, asks())).toMatchObject(not)
})
/** `one` keeps the lamp of a session of their own, once for themselves and once for "two", and the whole of it; and leads in a second session, that everybody comes into. */
const withLamps = async (on: Running) => {
  const first = await begun(on), session = await begun(on), from = '/desk'
  const keeps = (component: string, as: string, more = {}, at = first) => ({ do: 'request', session: at, from, component, action: 'keep', with: { as: `agent/one/${as}`, means: 'Mine.', ...more } })
  const takesIn = (name: string, of: string, more = {}, at = session) => ({ do: 'request', session: at, from, component: '/', action: 'take in', with: { name, of }, ...more })
  const goes = (of: string, more = {}, at = session) => ({ do: 'request', session: at, from, component: '/', action: 'set', with: { of }, ...more })
  for (const at of [first, session]) done(await on.send(one, take(at)))
  done(await on.send(one, { do: 'request', session: first, from, component: '/lamp', action: 'set', with: { parameters: { bright: 77 } } }))
  done(await on.send(one, keeps('/lamp', 'lamp'))); done(await on.send(one, keeps('/lamp', 'for two', { for: ['two'] }))); done(await on.send(one, keeps('/', 'plan')))
  return { first, session, keeps, takesIn, goes }
}
/** The desk of the room is for persons: here is a room that an AI may lead. */
const forBoth: readonly Definition[] = [
  { form: 'definition/1', name: 'try/helm', means: 'A desk that an AI may have too.', role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } },
  { form: 'definition/1', name: 'try/bridge', means: 'A room that an AI may lead.', session: { 'when left': { it: 'rests', after: 2 } }, contains: { lamp: { of: 'try/lamp' }, desk: { of: 'try/helm' } } },
]
test('an AI sets a session that others come into to nothing its person kept; its person does, and where nobody else comes in, the AI does', async () => {
  const on = await server(undefined, {}, forBoth), { goes } = await withLamps(on), session = await begun(on, one, 'try/bridge'), set = goes('agent/one/plan', {}, session)
  done(await on.send(two, look(session)))
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  done(await on.send(one, does(session, 'let in', { who: 'person two', may: 'use' })))
  done(await on.send(ada, take(session)))
  const not = await on.send(ada, set)
  refused(not, '"plan" is not kept for everybody who comes into this session.')
  expect(not).toMatchObject({ instead: 'Tell the person you come for: they can do it themselves, and the others then see it.' })
  done(await on.send(one, does(session, 'let out', { who: 'person two' })))
  done(await on.send(ada, set))
  const other = await begun(on, one, 'try/bridge')
  done(await on.send(two, look(other)))
  done(await on.send(one, does(other, 'let out', { who: 'everybody' }))); done(await on.send(one, does(other, 'let in', { who: 'person two', may: 'use' }))); done(await on.send(one, take(other)))
  done(await on.send(one, goes('agent/one/plan', {}, other)))
})
test('an AI takes in no component its person kept, unless it is kept for all who come in', async () => {
  const on = await server(undefined, {}, forBoth), { takesIn } = await withLamps(on), session = await begun(on, one, 'try/bridge')
  done(await on.send(two, look(session))); done(await on.send(three, look(session)))
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  done(await on.send(one, does(session, 'let in', { who: 'person two', may: 'use' })))
  done(await on.send(ada, take(session)))
  refused(await on.send(ada, takesIn('mine', 'agent/one/lamp', {}, session)), '"lamp" is not kept for everybody who comes into this session')
  // Also from inside another use.
  refused(await on.send(ada, { do: 'request', session, from: '/desk', component: '/', action: 'set', with: { contains: { mine: { of: 'agent/one/lamp' } } } }), '"lamp" is not kept')
  done(await on.send(ada, takesIn('ours', 'agent/one/for two', {}, session)))
  // What is in it, whoever is let in sees already. Once it is taken out, it is one more thing they would see.
  done(await on.send(one, does(session, 'let in', { who: 'person three', may: 'use' })))
  done(await on.send(ada, takesIn('again', 'agent/one/for two', {}, session)))
  for (const component of ['/ours', '/again']) done(await on.send(ada, { do: 'request', session, from: '/desk', component, action: 'take out' }))
  refused(await on.send(ada, takesIn('ours', 'agent/one/for two', {}, session)), '"for two" is not kept')
  done(await on.send(ada, takesIn('plain', 'try/lamp', {}, session)))
})
test('a person takes what they kept into a session that they let others into by name, and not into one that everybody comes into, now or later', async () => {
  const on = await server(), { session, takesIn } = await withLamps(on), not = await on.send(one, takesIn('mine', 'agent/one/lamp'))
  refused(not, '"lamp" is not kept for everybody, and everybody with the address comes into this session.')
  expect(not).toMatchObject({ instead: 'First let in here only those you choose, under "Who is in", and then do it again.' })
  refused(await on.send(one, takesIn('mine', 'agent/one/lamp', { tried: true })), '"lamp" is not kept for everybody')
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  done(await on.send(one, does(session, 'let in', { who: 'everybody', may: 'use', from: new Date(Date.now() + 3_600_000).toISOString().replace(/\.\d+/, '') })))
  refused(await on.send(one, takesIn('mine', 'agent/one/lamp')), 'everybody with the address')
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  done(await on.send(one, does(session, 'let in', { who: 'link', may: 'use' })))
  done(await on.send(one, takesIn('mine', 'agent/one/lamp')))
})
test('what was kept from an open session goes into it again, and so does what was taken out of it', async () => {
  const on = await server(), { session, keeps, takesIn } = await withLamps(on)
  done(await on.send(one, keeps('/lamp', 'from here', {}, session)))
  done(await on.send(one, takesIn('second', 'agent/one/from here')))
  const out = done(await on.send(one, { do: 'request', session, from: '/desk', component: '/second', action: 'take out' })).was as { readonly of: string }
  done(await on.send(one, takesIn('second', out.of)))
})
test('whoever opens a session is told what is in it that was kept for fewer, also before they do; whoever is in already is shown nothing new', async () => {
  const on = await server(), { session, takesIn } = await withLamps(on), opens = does(session, 'let in', { who: 'everybody', may: 'change' })
  done(await on.send(two, look(session)))
  done(await on.send(one, does(session, 'let out', { who: 'everybody' })))
  expect(done(await on.send(one, { ...opens, tried: true })).tells).not.toHaveProperty('shows')
  done(await on.send(one, takesIn('mine', 'agent/one/lamp'))); done(await on.send(one, takesIn('ours', 'agent/one/for two')))
  expect(done(await on.send(one, { ...opens, tried: true })).tells).toMatchObject({ shows: ['agent/one/lamp', 'agent/one/for two'] })
  refused(await on.send(two, look(session)), 'This session is not open to everybody')
  expect(done(await on.send(one, does(session, 'let in', { who: 'person two', may: 'use' })))).toMatchObject({ told: 'They are let in. They can read all of "lamp" too, also what their role does not see. It was not kept for them.', tells: { shows: ['agent/one/lamp'] } })
  expect(done(await on.send(one, does(session, 'let in', { who: 'person two', may: 'change' }))).tells).not.toHaveProperty('shows')
  // Also while it rests.
  await on.pass(3)
  expect(done(await on.send(one, opens)).tells).toMatchObject({ shows: ['agent/one/lamp', 'agent/one/for two'] })
  // What is in it is no more kept from anybody: it goes in again.
  done(await on.send(one, takesIn('third', 'agent/one/lamp')))
})
test('what is kept for all is of nothing that is not for them: others start it, and whoever keeps it is told what they see', async () => {
  const on = await server(), { first, keeps, takesIn } = await withLamps(on), mine = await begun(on, one, 'agent/one/plan')
  done(await on.send(one, take(mine))); done(await on.send(one, takesIn('mine', 'agent/one/lamp', {}, mine)))
  // Only a person does it, and hears before it is done what others would see.
  done(await on.send(one, { do: 'request', session: mine, from: '/desk', component: '/desk', action: 'set', with: { role: { for: ['person', 'ai'] } } })); done(await on.send(ada, take(mine)))
  for (const whom of ['all', ['two']]) refused(await on.send(ada, keeps('/', 'by ada', { for: whom }, mine)), 'An AI opens nothing to others')
  expect(done(await on.send(one, { ...keeps('/', 'plan', { for: 'all', 'begun from': 1 }, mine), tried: true })).told).toContain('agent/one/plan, agent/one/lamp, too, which was kept for fewer')
  expect(on.definitions.find('agent/one/plan')).toBe('agent/one/plan#1')
  const kept = done(await on.send(one, keeps('/', 'plan', { for: 'all', 'begun from': 1 }, mine)))
  expect(kept.told).toContain('Whoever it is for sees what is in it of agent/one/plan, agent/one/lamp, too, which was kept for fewer.')
  expect(await on.definitions.read('agent/one/plan#2')).toMatchObject({ of: 'try/room#1', for: 'all', contains: { mine: { of: 'try/lamp#1', parameters: { bright: 77 } } } })
  const theirs = await begun(on, two, 'agent/one/plan')
  done(await on.send(three, take(theirs)))
  expect(done(await on.send(three, { do: 'look', session: theirs, from: '/desk', component: '/mine' })).seen).toMatchObject({ parameters: { bright: 77 } })
  // Kept for oneself it is of what it was made of, as ever.
  done(await on.send(one, keeps('/', 'again', {}, mine)))
  expect(await on.definitions.read('agent/one/again#1')).toMatchObject({ of: 'agent/one/plan#1' })
  done(await on.send(one, look(first)))
})
test('nobody keeps for others what another person keeps for fewer, also not by way of something of their own', async () => {
  const on = await server(), { keeps, takesIn } = await withLamps(on), theirs = await begun(on, two)
  done(await on.send(two, take(theirs)))
  done(await on.send(two, { do: 'request', session: theirs, from: '/desk', component: '/lamp', action: 'keep', with: { as: 'agent/two/lamp', means: 'For one.', for: ['one'] } }))
  const mine = await begun(on, one, 'agent/one/plan')
  done(await on.send(one, take(mine))); done(await on.send(one, takesIn('theirs', 'agent/two/lamp', {}, mine)))
  const not = await on.send(one, keeps('/', 'shown', { for: 'all' }, mine))
  refused(not, 'It has agent/two/lamp in it, which two keeps, and not for all whom this is for')
  expect(not).toMatchObject({ instead: 'two can keep it for them too: take that in, in its place. Or take agent/two/lamp out first.' })
  done(await on.send(one, keeps('/theirs', 'by way of', {}, mine))); done(await on.send(one, takesIn('by way', 'agent/one/by way of', {}, mine)))
  done(await on.send(one, { do: 'request', session: mine, from: '/desk', component: '/theirs', action: 'take out' }))
  refused(await on.send(one, keeps('/', 'shown', { for: ['three'] }, mine)), 'agent/two/lamp')
  // For oneself, and for whoever keeps it, it goes.
  done(await on.send(one, keeps('/', 'my own', {}, mine))); done(await on.send(one, keeps('/', 'for them', { for: ['two'] }, mine)))
})
test('a scenario for all in which something is kept for one starts a session that only whoever starts it comes into', async () => {
  const on = await server()
  await withLamps(on)
  const { kept } = (await on.definitions.read('agent/one/plan#1'))!
  await on.definitions.write({ form: 'definition/1', name: 'agent/one/older', kept: kept!, means: 'Written before this was looked at.', of: 'try/room', for: 'all', contains: { mine: { of: 'agent/one/lamp#1' } } })
  const session = await begun(on, one, 'agent/one/older')
  refused(await on.send(two, look(session)), 'This session is not open to everybody')
  expect((await on.send(two, { do: 'start', scenario: 'agent/one/older' })).done).toBe(false)
})
test('no AI ends a session, and its person ends one it started; the name people give is told to whoever is in charge', async () => {
  const on = await server(), session = await begun(on, ada)
  refused(await on.send(ada, does(session, 'end')), 'a person who is in charge')
  done(await on.send(three, look(session)))
  done(await on.send(one, does(session, 'let in', { who: 'person three', may: 'in charge' })))
  expect((await rightsIn(on, session)).seen).toContainEqual(expect.objectContaining({ name: 'person three', may: 'in charge', called: 'Kari' }))
  expect((await on.send(one, does(session, 'let in', { who: 'person nobody', may: 'use' }))).done).toBe(false)
  done(await on.send(three, does(session, 'end')))
})
