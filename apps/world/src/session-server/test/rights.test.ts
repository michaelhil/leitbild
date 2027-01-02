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
/** The same of what somebody kept, by its name. And it opened to everybody, or to one who comes by a link. */
const ofKept = (name: string, action: string, sent?: Named<Data>): Named<Data> => ({ do: 'request', name, action, ...(sent === undefined ? {} : { with: sent }) })
const opened = async (on: Running, name: string, to: 'everybody' | Proven, may = 'use', by = one): Promise<void> => {
  const { tells } = done(await on.send(by, ofKept(name, 'let in', { who: to === 'everybody' ? to : 'link', may })))
  if (to !== 'everybody') done(await on.send(to, ofKept(name, 'go in', { link: (tells as { readonly link: string }).link })))
}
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
  refused(await on.send(three, look(session)), `It opens at ${from}`)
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
  done(await on.send(ada, keep))
  refused(await on.send(ada, ofKept('agent/one/plan', 'let in', { who: 'everybody', may: 'use' })), 'An AI lets nobody')
  // What it takes away its person can bring back.
  done(await on.send(ada, { do: 'request', name: 'agent/one/plan', action: 'take out' }))
  done(await on.send(one, { do: 'request', name: 'agent/one/plan', action: 'bring back' }))
  done(await on.send(one, sets(ends)))
})
test('a session opens and closes by the calendar, also while it rests, and is not cleared away before its day', async () => {
  const on = await server(undefined, { restsFor: 100 }), session = await begun(on), inSeconds = (seconds: number): string => `${new Date(Date.now() + seconds * 1000).toISOString().slice(0, 19)}Z`
  done(await on.send(one, does(session, 'let in', { who: 'everybody', may: 'change', from: inSeconds(1_000), until: inSeconds(2_000) })))
  refused(await on.send(two, look(session)), 'It opens at')
  await on.pass(3)
  on.later(500)
  await on.sessions.sweep()
  refused(await on.send(two, look(session)), 'It opens at')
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
  done(await on.send(one, keep(first, 'mine'))); done(await on.send(one, keep(first, 'ours'))); await opened(on, 'agent/one/ours', 'everybody'); done(await on.send(one, keep(second, 'here')))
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
  done(await on.send(one, keep('mine'))); done(await on.send(one, keep('ours'))); await opened(on, 'agent/one/ours', 'everybody')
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
  done(await on.send(one, keeps('/lamp', 'lamp'))); done(await on.send(one, keeps('/lamp', 'for two'))); await opened(on, 'agent/one/for two', two); done(await on.send(one, keeps('/', 'plan')))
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
test('what one kept is opened to everybody: others start it, and what lies in it goes with it; taken back it is theirs no more, and what runs goes on', async () => {
  const on = await server(), { keeps, takesIn } = await withLamps(on), mine = await begun(on, one, 'agent/one/plan'), name = 'agent/one/plan'
  done(await on.send(one, take(mine))); done(await on.send(one, takesIn('mine', 'agent/one/lamp', {}, mine)))
  done(await on.send(one, keeps('/', 'plan', { 'begun from': 1 }, mine)))
  expect(await on.send(two, { do: 'start', scenario: name })).toMatchObject({ done: false, because: 'name' })
  expect(await on.send(two, { do: 'look', name, rights: true })).toMatchObject({ done: false, because: 'name' })
  const before = await begun(on, one, name), opens = ofKept(name, 'let in', { who: 'everybody', may: 'use' })
  // Tried first: told what goes along, and nothing is written.
  expect(done(await on.send(one, { ...opens, tried: true }))).toMatchObject({ tells: { shows: ['agent/one/lamp'] } })
  expect(on.rights.of(name)).toBeUndefined()
  expect(done(await on.send(one, opens)).told).toContain('With it they get "lamp", which lies in it.')
  const theirs = await begun(on, two, name)
  done(await on.send(two, take(theirs))); done(await on.send(three, take(theirs)))
  expect(done(await on.send(three, { do: 'look', session: theirs, from: '/desk', component: '/mine' })).seen).toMatchObject({ parameters: { bright: 77 } })
  // What lies in it is read by its number, and is not theirs by its name.
  done(await on.send(two, { do: 'look at definitions', name: 'agent/one/lamp#1' }))
  expect(await on.send(two, { do: 'look at definitions', name: 'agent/one/lamp' })).toMatchObject({ done: false, because: 'name' })
  // To use it is not to change it.
  refused(await on.send(two, { do: 'request', session: theirs, from: '/desk', component: '/', action: 'keep', with: { as: name, means: 'Theirs.', 'begun from': 2 } }), 'is for you to use, and not to change')
  // A session that was begun before stays as it was.
  refused(await on.send(two, look(before)), 'This session is not open to everybody')
  done(await on.send(one, ofKept(name, 'let out', { who: 'everybody' })))
  expect(await on.send(two, { do: 'start', scenario: name })).toMatchObject({ done: false, because: 'name' })
  expect(await on.send(two, { do: 'look at definitions', name: 'agent/one/lamp#1' })).toMatchObject({ done: false, because: 'name' })
  done(await on.send(three, { do: 'look', session: theirs, from: '/desk', component: '/mine' }))
})
test('one who came by a link uses it, also in its later numbers and after the server began again; one let in to change keeps under its name', async () => {
  const on = await server(), { keeps } = await withLamps(on), name = 'agent/one/plan'
  await opened(on, name, two)
  expect(await on.send(three, { do: 'start', scenario: name })).toMatchObject({ done: false, because: 'name' })
  const list = async (who: Proven) => (done(await on.send(who, { do: 'look', all: 'mine' })).seen as readonly Named<Data>[]).filter(each => String(each.name).startsWith('agent/'))
  expect(await list(two)).toMatchObject([{ name: 'agent/one/for two#1', may: 'use', whose: { person: 'one' } }, { name: 'agent/one/plan#1', may: 'use' }])
  expect(await list(one)).toMatchObject([{ name: 'agent/one/for two#1', 'open to': 'some' }, { name: 'agent/one/lamp#1' }, { name: 'agent/one/plan#1', 'open to': 'some' }])
  done(await on.send(one, keeps('/', 'plan', { 'begun from': 1 })))
  const theirs = await begun(on, two, name)
  // It is for some: so the session is for whoever started it.
  refused(await on.send(three, look(theirs)), 'This session is not open to everybody')
  done(await on.send(two, take(theirs)))
  const keep = (more: object) => ({ do: 'request', session: theirs, from: '/desk', component: '/', action: 'keep', with: { as: name, means: 'Changed by two.', ...more } })
  refused(await on.send(two, keep({ 'begun from': 2 })), 'not to change')
  expect(await on.send(two, { do: 'request', name, action: 'take out' })).toMatchObject({ done: false, because: 'name' })
  done(await on.send(one, ofKept(name, 'let in', { who: 'person two', may: 'change' })))
  done(await on.send(two, keep({ 'begun from': 2 })))
  expect(on.definitions.find(name)).toBe(`${name}#3`)
  // Whoever keeps it stays in charge of it, and nobody else says who may.
  refused(await on.send(two, ofKept(name, 'let in', { who: 'everybody', may: 'use' })), 'in charge of it')
  refused(await on.send(one, ofKept(name, 'let out', { who: 'person one' })), 'they stay in charge of it')
  await on.close()
  const again = await server(on.folder)
  done(await again.send(two, { do: 'start', scenario: name }))
  expect(await again.send(three, { do: 'start', scenario: name })).toMatchObject({ done: false, because: 'name' })
})
test('nobody opens what another person keeps for fewer, also not by keeping it under a name that is open', async () => {
  const on = await server(), { keeps, takesIn } = await withLamps(on), theirs = await begun(on, two)
  done(await on.send(two, take(theirs)))
  done(await on.send(two, { do: 'request', session: theirs, from: '/desk', component: '/lamp', action: 'keep', with: { as: 'agent/two/lamp', means: 'For one.' } }))
  await opened(on, 'agent/two/lamp', one, 'use', two)
  const mine = await begun(on, one, 'agent/one/plan')
  done(await on.send(one, take(mine))); done(await on.send(one, takesIn('theirs', 'agent/two/lamp', {}, mine)))
  done(await on.send(one, keeps('/', 'shown', {}, mine)))
  const not = await on.send(one, ofKept('agent/one/shown', 'let in', { who: 'everybody', may: 'use' }))
  refused(not, 'It has "lamp" in it, which')
  expect(on.rights.of('agent/one/shown')).toBeUndefined()
  await opened(on, 'agent/one/plan', 'everybody')
  refused(await on.send(one, keeps('/', 'plan', { 'begun from': 1 }, mine)), 'It has "lamp" in it, which')
  expect(on.definitions.find('agent/one/plan')).toBe('agent/one/plan#1')
  // Once two opens it, it goes.
  await opened(on, 'agent/two/lamp', 'everybody', 'use', two)
  expect(done(await on.send(one, keeps('/', 'plan', { 'begun from': 1 }, mine))).told).toContain('It is open to others: they have this one now')
})
test('an AI keeps under no name that is open to others; its person is told that they have it', async () => {
  const on = await server(undefined, {}, forBoth), { keeps } = await withLamps(on), session = await begun(on, one, 'try/bridge')
  done(await on.send(ada, take(session)))
  done(await on.send(ada, keeps('/', 'by ada', {}, session)))
  await opened(on, 'agent/one/by ada', 'everybody')
  for (const more of [{}, { tried: true }]) refused(await on.send(ada, { ...keeps('/', 'by ada', { 'begun from': 1 }, session), ...more }), 'An AI shows nothing to others')
  done(await on.send(one, take(session)))
  expect(done(await on.send(one, keeps('/', 'by ada', { 'begun from': 1 }, session))).told).toContain('It is open to others')
})
test('the search names what somebody who signed in opened to everybody, and whose it is; of anybody else it is there by its address alone', async () => {
  const on = await server(), kari: Proven = { name: 'kari', sort: 'person', called: 'Kari', signed: 'a service' }, finds = async (who: Proven) => (done(await on.send(who, { do: 'look at definitions', word: 'harbour' })).seen as readonly Named<Data>[]).map(({ name, by }) => [name, by])
  for (const who of [one, kari]) {
    const session = await begun(on, who)
    done(await on.send(who, take(session)))
    done(await on.send(who, { do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as: `agent/${who.name}/harbour`, means: 'A harbour.' } }))
  }
  expect(await finds(two)).toEqual([])
  expect(done(await on.send(one, ofKept('agent/one/harbour', 'let in', { who: 'everybody', may: 'use' }))).told).toContain('The search does not name it')
  expect(done(await on.send(kari, ofKept('agent/kari/harbour', 'let in', { who: 'everybody', may: 'use' }))).told).toContain('The search names it.')
  expect(await finds(two)).toEqual([['agent/kari/harbour#1', 'Kari']])
  done(await on.send(two, { do: 'start', scenario: 'agent/one/harbour' }))
  expect(await finds(one)).toEqual([['agent/kari/harbour#1', 'Kari'], ['agent/one/harbour#1', undefined]])
})
test('what is taken away is there for nobody, and comes back with those who had it; kept anew under the name it is for nobody else', async () => {
  const on = await server(), { keeps } = await withLamps(on), name = 'agent/one/plan', starts = () => on.send(two, { do: 'start', scenario: name })
  await opened(on, name, two)
  done(await on.send(one, { do: 'request', name, action: 'take out' }))
  expect((await starts()).done).toBe(false)
  await on.sessions.sweep()
  done(await on.send(one, { do: 'request', name, action: 'bring back' }))
  done(await starts())
  done(await on.send(one, { do: 'request', name, action: 'take out' }))
  done(await on.send(one, keeps('/', 'plan')))
  expect((await starts()).done).toBe(false)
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

/** A session in which somebody has a role, and something kept from it. */
const inRole = async (on: Running, who = one, scenario = 'try/room'): Promise<string> => { const session = await begun(on, who, scenario); done(await on.send(who, take(session))); return session }
const keep = (session: string, as: string, component = '/', more: Named<Data> = {}): Named<Data> => ({ do: 'request', session, from: '/desk', component, action: 'keep', with: { as, means: 'M.', ...more } })
const takeIn = (session: string, name: string, of: string): Named<Data> => ({ do: 'request', session, from: '/desk', component: '/', action: 'take in', with: { name, of } })
const read = (name: string): Named<Data> => ({ do: 'look at definitions', name }), starts = (scenario: string): Named<Data> => ({ do: 'start', scenario })
const PLAN = 'agent/one/plan', LAMP = 'agent/two/lamp'

test('whoever was let in goes by themselves, and shuts nothing behind them; the last in charge stays, and so does whoever keeps it', async () => {
  const on = await server(), session = await inRole(on)
  done(await on.send(one, keep(session, PLAN)))
  await opened(on, PLAN, two); await opened(on, PLAN, 'everybody')
  expect(done(await on.send(two, { do: 'look', all: 'mine' })).seen).toMatchObject([{ name: `${PLAN}#1` }])
  expect(done(await on.send(two, ofKept(PLAN, 'let out', { who: 'person two' }))).told).toBe('What was given to you alone is gone. Everybody with the address can use it, and so can you.')
  expect(done(await on.send(two, { do: 'look', all: 'mine' })).seen).toEqual([])
  expect(await on.send(two, ofKept(PLAN, 'let out', { who: 'person two' }))).toMatchObject({ done: false, because: 'name' })
  refused(await on.send(two, ofKept(PLAN, 'let out', { who: 'everybody' })), 'Who can use it is said by a person who is in charge of it.')
  // One who was in charge too goes, and everybody still uses it.
  await opened(on, PLAN, two); done(await on.send(one, ofKept(PLAN, 'let in', { who: 'person two', may: 'in charge' })))
  expect(done(await on.send(two, ofKept(PLAN, 'let out', { who: 'person two' }))).tells).toMatchObject({ 'links closed': 0 })
  done(await on.send(three, starts(PLAN)))
  refused(await on.send(one, ofKept(PLAN, 'let out', { who: 'person one' })), 'they stay in charge of it')
  refused(await on.send(one, does(session, 'let out', { who: 'person one' })), 'Somebody has to be in charge')
})
test('what comes back from the bin, or is kept again from it, opens nothing that another person keeps for fewer', async () => {
  const on = await server(), theirs = await inRole(on, two)
  done(await on.send(two, keep(theirs, LAMP, '/lamp'))); await opened(on, LAMP, one, 'use', two)
  done(await on.send(one, keep(await inRole(on), PLAN)))
  const with2 = await inRole(on, one, PLAN)
  done(await on.send(one, takeIn(with2, 'theirs', LAMP))); done(await on.send(one, keep(with2, PLAN, '/', { 'begun from': 1 })))
  const from2 = await inRole(on, one, PLAN)
  done(await on.send(one, ofKept(`${PLAN}#2`, 'take out'))); await opened(on, PLAN, 'everybody')
  refused(await on.send(one, ofKept(`${PLAN}#2`, 'bring back')), 'It has "lamp" in it, which somebody else keeps')
  refused(await on.send(one, keep(from2, PLAN, '/', { 'begun from': 1 })), 'It has "lamp" in it, which somebody else keeps')
  expect(await on.send(three, read(`${LAMP}#1`))).toMatchObject({ done: false, because: 'name' })
  // With none of it there nobody can say who may: it comes back for whoever keeps it alone.
  done(await on.send(one, ofKept(PLAN, 'take out')))
  expect(done(await on.send(one, ofKept(PLAN, 'bring back'))).told).toContain('It is open to nobody else now')
  expect(await on.send(three, starts(PLAN))).toMatchObject({ done: false, because: 'name' })
  done(await on.send(one, starts(PLAN)))
})
test('a keep that is refused takes nobody\'s right to what lies in the bin', async () => {
  const on = await server(), session = await inRole(on)
  done(await on.send(one, keep(session, PLAN))); await opened(on, PLAN, 'everybody'); done(await on.send(one, ofKept(PLAN, 'take out')))
  expect((await on.send(three, keep(await inRole(on, three), PLAN))).done).toBe(false)
  expect((await on.send(one, keep(session, PLAN, '/', { 'begun from': 9 }))).done).toBe(false)
  done(await on.send(one, { ...keep(session, PLAN, '/', { 'begun from': 1 }), tried: true }))
  done(await on.send(one, ofKept(PLAN, 'bring back'))); done(await on.send(two, starts(PLAN)))
})
test('what lies in the bin nobody else uses by its number either, and what is theirs they still see whole', async () => {
  const on = await server(), session = await inRole(on)
  done(await on.send(one, keep(session, 'agent/one/lamp', '/lamp'))); await opened(on, 'agent/one/lamp', two)
  const own = await inRole(on, two); done(await on.send(two, does(own, 'let out', { who: 'everybody' })))
  done(await on.send(two, takeIn(own, 'x', 'agent/one/lamp'))); done(await on.send(two, keep(own, 'agent/two/mine')))
  const other = await inRole(on, three)
  done(await on.send(one, ofKept('agent/one/lamp', 'take out')))
  expect((await on.send(two, takeIn(own, 'y', 'agent/one/lamp#1'))).done).toBe(false)
  expect((await on.send(three, takeIn(other, 'y', 'agent/one/lamp#1'))).done).toBe(false)
  // What was made with it goes on, and is read with all that lies in it.
  done(await on.send(two, read('agent/one/lamp#1'))); done(await on.send(two, starts('agent/two/mine')))
  expect(await on.send(three, read('agent/one/lamp#1'))).toMatchObject({ done: false, because: 'name' })
})
test('a link that is none tells nobody that there is something of that name; a name taken back is gone from the search', async () => {
  const on = await server(), kari: Proven = { name: 'kari', sort: 'person', called: 'Kari', signed: 'yes' }, session = await inRole(on, kari), name = 'agent/kari/harbour'
  done(await on.send(kari, keep(session, name)))
  const why = async (who: Proven, of: string) => { const answer = await on.send(who, ofKept(of, 'go in', { link: 'aaaa-bbbb' })); return answer.done ? '' : answer.why.replace(of, '…') }
  for (const who of [two, its]) expect(await why(who, name)).toBe(await why(who, 'agent/kari/nothing'))
  await opened(on, name, 'everybody', 'use', kari)
  const by = async () => (done(await on.send(two, { do: 'look at definitions', word: 'harbour' })).seen as readonly { readonly by?: string }[]).map(({ by }) => by)
  expect(await by()).toEqual(['Kari'])
  done(await on.send({ ...kari, called: '' }, { do: 'look' }))
  expect(await by()).toEqual(['somebody who gave no name'])
})
