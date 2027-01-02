// The model, statement by statement: 41 to 81, role and session. The number of a statement begins the title of its test.
import { expect, test } from 'bun:test'
import { type Data, type Done, type Has, type Limits, type Named, type Use, checkDefinition, definitionsInMemory } from '../src/index.ts'
import { ADA, BUS, ONE, PUMP, TWO, atDesk, begin, code, definition, done, from, handOf, refused, scenario, town } from './town.ts'

const means = 'm', role = (says: object, name = 'a/desk'): object => definition(name, means, { role: { for: ['person', 'ai'], ...says } })

test('41: a use makes nothing a role: a role is a component whose definition says so', async () => {
  refused((await begin('a/one', [scenario('a/one', { amb: { of: 'road/ambulance', role: { sees: ['.'] } } })])).answer, 'data', 'is no role')
  const { tryTo, session } = await atDesk()
  refused(await tryTo('set', '/amb', { role: { sees: ['.'] } }), 'data', '/amb is no role')
  expect(await session.request(TWO, { component: '/amb', action: 'take' })).toMatchObject({ done: false, because: 'name',
    why: 'There is no role /amb.' })
})
test('42, 47: a role has three lists, and only by whoever has taken it is what they name seen, requested and changed', async () => {
  const { session } = await atDesk('a/one', [role({ sees: ['plant', 'amb'], requests: ['plant'], changes: ['amb'] }),
    scenario('a/one', { desk: { of: 'a/desk' }, plant: { of: 'site/plant' }, amb: { of: 'road/ambulance' }, street: { of: 'road/street' } })])
  const two = handOf(session, TWO, '/desk')
  refused(await two.tryTo('stop', PUMP), 'role', 'You have not taken the role /desk')
  done(await session.request(TWO, { component: '/desk', action: 'take' }))
  expect((await session.look(TWO, { from: '/desk' }) as Done).seen).toEqual([{ name: '/plant', of: 'site/plant#1' },
    { name: '/amb', of: 'road/ambulance#1' }])
  await two.to('stop', PUMP)
  await two.to('set', '/amb', { parameters: { speed: 1 } })
  refused(await two.tryTo('start', '/amb'), 'role', 'may not request start of /amb')
  refused(await two.tryTo('set', PUMP, { parameters: { capacity: 1 } }), 'role', 'may not change')
})
test('43: what may be requested or changed from a role may be seen from it', async () => {
  expect(checkDefinition(role({ sees: ['plant'], requests: ['yard'] })).faults).toBeDefined()
  const { tryTo } = await atDesk('a/one', [role({ sees: ['plant'], requests: ['plant'] }),
    scenario('a/one', { desk: { of: 'a/desk' }, plant: { of: 'site/plant' } })])
  refused(await tryTo('set', '/desk', { role: { sees: [] } }), 'data', 'is not seen from it')
})
test('44: a place is read from where the role is, and stays as it is written when the role is put elsewhere', async () => {
  const { to, session, seen } = await atDesk('a/one', [role({ sees: ['.'] }),
    scenario('a/one', { a: { of: 'road/town', contains: { desk: { of: 'a/desk' } } }, b: { of: 'road/town' } })])
  done(await session.request(TWO, { component: '/a/desk', action: 'take' }))
  await to('take in', '/b', { name: 'desk', component: '/a/desk' })
  expect((await seen('/b/desk')).role).toMatchObject({ sees: ['.'], 'taken by': [TWO] })
  await handOf(session, TWO, '/b/desk').look('/b')
  refused(await session.look(TWO, { from: '/b/desk', component: '/a' }), 'role', 'may not see /a')
})
test('45: a role says who may take it, and one that says nothing is for whoever started the session', async () => {
  const { session } = await atDesk('a/one', [role({ for: ['person two'], sees: ['.'] }), role({ for: [], sees: ['.'] }, 'a/own'),
    scenario('a/one', { desk: { of: 'a/desk' }, own: { of: 'a/own' } })])
  refused(await session.request('person three', { component: '/desk', action: 'take' }), 'role', 'it is for person two')
  done(await session.request(TWO, { component: '/desk', action: 'take' }))
  refused(await session.request(TWO, { component: '/own', action: 'take' }), 'role', 'whoever started')
  done(await session.request(ONE, { component: '/own', action: 'take' }))
})
test('46: several may take one role; where it says how many at most, one more is refused, and is not told who has it', async () => {
  const { session, to, seen } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/crew ambulance' } })])
  const cab = { component: '/amb/cab', action: 'take' }
  expect((await session.look(ONE) as Done).seen).toContainEqual({ name: '/amb/cab', of: 'road/cab#1', role: { for: ['person', 'ai'], 'at most': 1 }, 'may be changed': ['take'] })
  done(await session.request(TWO, cab))
  const not = refused(await session.request(ADA, cab), 'role', 'at most 1 agent has it at once')
  expect(JSON.stringify(not)).not.toContain('two')
  done(await session.request(TWO, cab))
  await to('set', '/amb/cab', { role: { 'at most': 2 } })
  done(await session.request(ADA, cab))
  await to('set', '/amb/cab', { role: { 'at most': 1 } })
  expect((await seen('/amb/cab')).role?.['taken by']).toEqual([TWO, ADA])
  await to('set', '/amb/cab', { role: { 'at most': null } })
  done(await session.request('person three', cab))
})

/** Someone who sees the room and the ambulance, in a session where other matters lie outside. */
const inRoom = async (): Promise<Awaited<ReturnType<typeof atDesk>> & { readonly two: ReturnType<typeof handOf> }> => {
  const begun = await atDesk('a/one', [role({ sees: ['room', 'amb'], requests: ['room', 'amb'], changes: ['room'] }),
    scenario('a/one', { desk: { of: 'a/desk' }, room: { of: 'room/room' }, plant: { of: 'site/plant' }, street: { of: 'road/street' },
      amb: { of: 'road/ambulance', connected: ['plant'] } })])
  done(await begun.session.request(TWO, { component: '/desk', action: 'take' }))
  return { ...begun, two: handOf(begun.session, TWO, '/desk') }
}
test('48: no answer tells what is outside what the role may see: not a name, not an engine, not a request from another role', async () => {
  const { to, two, session, tryTo } = await inRoom()
  await to('set', '/room/gauge', { link: { to: '../plant/unit/rcp-a', as: { shows: 'flow' } } })
  await to('set', '/amb', { parameters: { home: 'plant' } })
  await to('stop', PUMP)
  await to('start', '/amb')
  const seen = [await two.look('/room'), await two.look('/room/gauge'), await two.look('/amb', { since: 0 }), await two.look('/'),
    await two.tryTo('set', '/amb', {}), await session.look(TWO, { from: '/desk', since: 0 }),
    await session.look(TWO, { from: '/desk', word: 'plant' })]
  for (const answer of seen) for (const word of ['plant', '/street', '/instructor', ONE]) expect(JSON.stringify(answer)).not.toContain(word)
  await to('set', '/street', { of: 'road/street' })
  expect((await tryTo('drive', '/amb') as { why: string }).why).toBe((await two.tryTo('drive', '/amb') as { why: string }).why)
  const [there, not] = [await two.tryTo('stop', PUMP), await two.tryTo('stop', '/plant/unit/rcp-z')] as { why: string }[]
  expect(there!.why.replace('rcp-a', 'rcp-z')).toBe(not!.why)
  expect(await session.request('person three', { component: PUMP, action: 'take' })).toMatchObject({ why: `There is no role ${PUMP}.` })
})
test('49: through a linked component a role sees and requests what the link passes, where it may not see the other', async () => {
  const { to, two, variables } = await inRoom()
  await to('set', '/room/pump switch', { link: { to: '../plant/unit/rcp-a', as: { 'is on': 'running', on: 'start', off: 'stop' } } })
  expect((await two.to('off', '/room/pump switch')).told).toContain('Passed on')
  expect(await two.variables('/room/pump switch')).toEqual({ 'is on': false })
  expect((await variables(PUMP)).running).toBe(false)
})
test('50: no request gives a role, a link, a connection or a name in a parameter more than the requesting role has', async () => {
  const { two } = await inRoom()
  for (const sent of [{ link: { to: '../plant/unit/rcp-a', as: { shows: 'flow' } } }, { link: { to: '../nothing', as: { shows: 'flow' } } },
    { connected: ['../plant'] }]) refused(await two.tryTo('set', '/room/gauge', sent), 'role', 'no request gives more than the role has')
  refused(await two.tryTo('take in', '/room', { name: 'spy', of: 'road/ambulance', parameters: { home: '../plant' } }), 'role', 'may not see /plant')
  refused(await two.tryTo('take in', '/room', { name: 'spy', of: 'a/desk', role: { sees: ['..'], requests: [], changes: [] } }), 'role',
    'may not see /')
  refused(await two.tryTo('set', '/room/operator', { role: { changes: ['/amb'], sees: ['.', '/amb'] } }), 'role', 'may not change /amb')
})
test('51: under another name or elsewhere, every name that led somewhere leads there still', async () => {
  const { to, seen, variables, look } = await atDesk('a/one',
    [scenario('a/one', { town: { of: 'road/town' }, plant: { of: 'site/plant' }, a: { of: 'road/town', connected: ['plant'] },
    gauge: { of: 'room/indicator', link: { to: 'plant/unit/rcp-a', as: { shows: 'flow' } } },
    amb: { of: 'road/ambulance', parameters: { home: 'plant/unit' } } })])
  const answer = await to('take in', '/town', { name: 'power plant', component: '/plant' })
  expect(answer.was).toBeNull()
  expect(await seen('/gauge')).toMatchObject({ link: { to: 'town/power plant/unit/rcp-a' }, variables: { shows: 0 } })
  expect((await seen('/amb')).parameters).toMatchObject({ home: 'town/power plant/unit' })
  expect((await seen('/town/power plant')).connected).toEqual(['../a'])
  expect((await look('/')).faults).toBeUndefined()
  await to('take in', '/', { name: 'b', component: '/gauge' })
  await to('take in', '/town', { name: 'b', component: '/b' })
  expect(await variables('/town/b')).toEqual({ shows: 0 })
})
test('52: a role that is taken is not taken out', async () => {
  const { session, tryTo, to } = await inRoom()
  done(await session.request(ADA, { component: '/room/operator', action: 'take' }))
  refused(await tryTo('take out', '/room'), 'role', '/room/operator is taken')
  refused(await tryTo('set', '/', { contains: { room: null } }), 'role', 'is taken')
  done(await session.request(ADA, { component: '/room/operator', action: 'leave' }))
  await to('take out', '/room')
})
test('53: an agent leaves a role or is let go from it by a role that may change it, or after so many seconds', async () => {
  const { session, to, seen } = await inRoom()
  refused(await session.request(ADA, { component: '/desk', action: 'leave', with: { who: TWO } }), 'role', 'only from a role that may change it')
  await to('leave', '/desk', { who: TWO })
  refused(await session.look(TWO, { from: '/desk' }), 'role', 'You have not taken')
  done(await session.request(TWO, { component: '/desk', action: 'take' }))
  await to('set', '/desk', { role: { 'when left': { it: 'let go', after: 5 } } })
  await session.pass(4)
  expect((await seen('/desk')).role?.['taken by']).toEqual([TWO])
  await session.pass(2)
  expect((await seen('/desk')).role?.['taken by']).toEqual([])
})
test('54, 55: a session runs on its own copy, under a name of one part', async () => {
  const definitions = definitionsInMemory(town), a = await atDesk('site/town', [], { definitions }),
    b = await atDesk('site/town', [], { definitions, name: 'try-2' })
  await a.to('take out', '/amb')
  expect((await b.seen('/amb')).name).toBe('/amb')
  refused((await begin('site/town', [], { name: 'try/2' })).answer, 'name', 'a name of one part')
})
test('56, 57: everything an agent can look at is a component of the copy, with one full name', async () => {
  const { look } = await atDesk()
  expect((await look('/room')).seen).toMatchObject({ name: '/room', contains: { operator: { of: 'room/operator#1' } } })
})
test('58: a session has one time, and every role sees it at "/", with nothing else that is outside what it sees', async () => {
  const { session, two } = await inRoom()
  await session.pass(3)
  const { seen, time } = await two.look('/')
  expect([time, seen]).toEqual([3, { name: '/', session: { time: 3, speed: 1, 'when left': { it: 'rests', after: 30 },
    'keep writes': 'none', 'runs at': 1, 'first line': 1 } }] as never)
  refused(await two.tryTo('set', '/', { session: { speed: 0 } }), 'role', 'may not change /')
})
test('59, 60: the session carries out what no engine does, and only on request from a role that may change the component', async () => {
  const { to, seen, two } = await inRoom()
  await to('set', '/amb', { at: { pos: [9, 9, 0] } })
  expect((await seen('/amb')).at).toEqual({ pos: [9, 9, 0] })
  refused(await two.tryTo('take out', '/amb'), 'role', 'may not change /amb')
})
test('61: requests are carried out in the order they arrive, those of engines in the order of their names', async () => {
  const wants = { form: 'definition/1', means, engine: { code: 'wants', moves: [] } }, desk = role({ for: ['engine'], sees: ['.'], requests: ['.'] })
  const own = { of: 'road/town', contains: { desk: { of: 'a/desk', role: { sees: ['/'], requests: ['/'] } }, engine: { of: 'a/engine' } } }
  const { look, session } = await atDesk('a/one', [desk, { ...wants, name: 'a/engine' },
    scenario('a/one', { b: own, a: own, amb: { of: 'road/ambulance' }, street: { of: 'road/street' } })],
    { code: { ...code, wants: () => ({ compute: (_to, read) => {
    const near = read.engine.replace('/engine', '/desk'); return { requests: read.roles.length > 0
      ? [{ from: near, component: '/amb', action: near.startsWith('/a/') ? 'start' : 'stop' }] : [{ component: near, action: 'take' }] }
  } }) } })
  await session.pass(1)
  expect((await look('/amb')).written?.map(line => line.by)).toEqual(['engine /a/engine', 'engine /b/engine'])
})
test('62: the session writes down every request with its answer, as one numbered list', async () => {
  const { to, tryTo, look } = await atDesk()
  await to('set', '/amb', { parameters: { speed: 3 } }, { once: 'mine' })
  await tryTo('fly', '/amb')
  expect((await look('/amb')).written).toMatchObject([
    { n: 2, time: 0, component: '/amb', by: ONE, from, action: 'set', with: { parameters: { speed: 3 } }, once: 'mine',
      answer: { done: true, was: { parameters: { speed: 2 } } } }, { n: 3, action: 'fly', answer: { done: false } }])
})
test('63: what is written down is told from a role as far as it may see, with how many lines there are', async () => {
  const { to, two } = await inRoom()
  await to('set', '/amb', { parameters: { speed: 3 } })
  await two.to('start', '/amb')
  const { n, written } = await two.look('/amb')
  expect([n, written?.map(line => line.n)]).toEqual([4, [4]])
})
test('64: the answer to take says what is written down, and who may read it', async () => {
  const { session } = await begin()
  expect(done(await session.request(ONE, { component: from, action: 'take' })).told).toContain('is written down as a line')
})

const logged = (parameters: object = {}): object[] => [scenario('a/logged', {
  plant: { of: 'site/plant' }, log: { of: 'tools/log', parameters: { of: ['plant/unit/rcp-a.flow', 'plant/unit/rcp-a.running'], ...parameters } } })]
test('65, 66: a log says what is written of variables and the session numbers it; an agent takes one in, sets it and takes it out', async () => {
  const { session, look, to, seen, tryTo } = await atDesk('a/logged', logged())
  await session.pass(2)
  await to('stop', PUMP)
  await session.pass(1)
  expect((await look('/log')).written).toMatchObject([
    { n: 1, time: 0, component: PUMP, variables: { flow: 0, running: true } }, { n: 3, time: 1, variables: { flow: 8 } },
      { n: 5, time: 2, variables: { flow: 20, running: false } }])
  // Its lines are told by a look at the log alone.
  expect((await look('/', { since: 0 })).written?.map(line => line.action)).toEqual(['take', 'stop'])
  expect((await look('/log', { since: 1 })).written?.map(line => line.n)).toEqual([3, 5])
  await to('take in', '/', { name: 'other', of: 'tools/log', parameters: { of: ['plant/unit/bus.powered'] } })
  await session.pass(1)
  expect((await look('/other')).written).toMatchObject([{ component: BUS, variables: { powered: true } }])
  refused(await tryTo('set', '/other', { parameters: { of: ['plant/unit/bus.power'] } }), 'data', 'has no variable "power"')
  await to('take out', '/other')
  await to('take in', '/', { name: 'other', of: 'tools/log' })
  expect((await look('/other')).written?.filter(line => line.variables)).toEqual([])
  expect((await seen('/log')).variables).toMatchObject({ 'whole from': 1 })
})
test('67: a log cuts what is older than it goes back, and says from which line on it is whole', async () => {
  const { session, look, seen } = await atDesk('a/logged', logged({ back: 1 }))
  await session.pass(10)
  expect((await look('/log')).written!.length).toBeLessThan(4)
  expect((await seen('/log')).variables!['whole from']).toBeGreaterThan(1)
})
test('68: a session has limits: what would pass one is refused and says the limit, and a look at "/" tells them', async () => {
  const limits = { components: 14, 'far in': 3, speed: 5, text: 40, request: 400, requests: 6, 'requests in': 2 }
  const { tryTo, seen, session } = await atDesk('site/town', [], { limits: { ...limits, components: 14 } })
  expect((await seen('/')).session?.limits).toEqual(limits)
  refused(await tryTo('set', '/', { session: { speed: 9 } }), 'limit', 'at most 5 times')
  refused(await tryTo('take in', '/', { name: 'x', of: 'room/room' }), 'limit', 'at most 14 components')
  refused(await tryTo('take in', '/room', { name: 'x', of: 'site/plant' }), 'limit', '')
  refused(await tryTo('set', '/room/gauge', { parameters: { label: 'x'.repeat(41) } }), 'limit', 'A text in it has 41 signs')
  refused(await tryTo('set', '/room/gauge', { parameters: { label: 'x'.repeat(500) } }), 'limit', 'signs, and one has at most 400')
  for (const speed of [1, 2]) await tryTo('set', '/amb', { parameters: { speed } })
  refused(await tryTo('set', '/amb', { parameters: { speed: 3 } }), 'limit', 'at most 6 requests in 2 seconds')
  await session.pass(3)
  done(await tryTo('set', '/amb', { parameters: { speed: 3 } }))
  const says = (limits: object): object[] => [scenario('a/one', {}, { session: { limits } })]
  refused((await begin('a/one', says({ components: 99 }), { limits })).answer, 'limit', 'less and never more')
  refused((await begin('a/one', says({ 'requests in': 1 }), { limits })).answer, 'limit', '"requests in"')
  done((await begin('a/one', says({ components: 5 }), { limits })).answer)
})
test('68: where its logs would pass the limit their oldest lines are cut: no engine stands, and no request is refused for it', async () => {
  const { session, look, to, tryTo } = await atDesk('a/logged', logged(), { limits: { lines: 12 } })
  for (let i = 0; i < 6; i += 1) { await to(i % 2 ? 'start' : 'stop', PUMP); await session.pass(4) }
  const log = await look('/log')
  expect(log.faults).toBeUndefined()
  expect((await look('/')).faults).toBeUndefined()
  expect(log.written!.length).toBe(12 - 7)
  expect(log.written!.at(-1)!.n).toBeGreaterThan(20)
  for (let i = 0; i < 5; i += 1) await to('stop', PUMP)
  expect((await look('/log')).written).toEqual([])
  // Only the session's own lines are held against a request.
  refused(await tryTo('stop', PUMP), 'limit', 'at most 12 lines')
  await session.pass(3)
  expect((await look('/')).faults).toBeUndefined()
  done(await session.request(ONE, { component: '/', action: 'end' }))
})
const everything = async (seen: (name: string) => Promise<Use & { readonly contains?: unknown }>, name = '/'): Promise<Named<unknown>> => {
  const { session: _session, engine: _engine, written: _written, of, ...one } = await seen(name),
    out: { [name: string]: unknown } = { [name]: { ...one, of: name === '/' ? '' : of } }
  for (const inner of Object.keys(one.contains ?? {})) Object.assign(out, await everything(seen, name === '/' ? `/${inner}` : `${name}/${inner}`))
  return out
}
test('69: keep writes what differs from the first definition that is not a session\'s own, with variables and the time', async () => {
  const { to, session, port, seen } = await atDesk()
  await to('start', '/amb')
  await to('set', '/room/gauge', { link: { to: '../plant/unit/rcp-a', as: { shows: 'flow' } }, parameters: { label: 'RCP A' } })
  await to('take in', '/room', { name: 'extra', of: 'road/town', at: { pos: [1, 1, 0] } })
  await to('set', '/', { contains: { 'crew room': { of: 'room/room', contains: { gauge: null } } } })
  await session.pass(4)
  const kept = done(await session.request(ONE, { from, component: '/', action: 'keep', with: { as: 'session/try-1/a', means: 'In the middle.' } }))
  expect(kept.seen).toEqual([{ name: 'session/try-1/a#1', means: 'In the middle.' }])
  const written = (await port.read('session/try-1/a'))!
  expect(written).toMatchObject({ of: 'site/town#1', kept: true, session: { time: 4 },
    contains: { amb: { variables: { going: true, along: 8 } },
    room: { contains: { gauge: { link: { to: '../plant/unit/rcp-a' }, parameters: { label: 'RCP A' } } } },
    'crew room': { contains: { gauge: null } } } })
  expect(checkDefinition(written).faults).toBeUndefined()
  const before = await everything(seen)
  await to('set', '/', { of: 'session/try-1/a' })
  expect(await everything(seen)).toEqual(before)
  await to('keep', '/', { as: 'session/try-1/a', means, 'begun from': 1 })
  expect(await port.read('session/try-1/a')).toMatchObject({ name: 'session/try-1/a#2', of: 'site/town#1' })
  // Of a component: a definition like any other, with its variables.
  await to('keep', '/amb', { as: 'agent/one/fast one', means })
  await to('take in', '/', { name: 'second', of: 'agent/one/fast one' })
  expect((await seen('/second')).variables).toMatchObject({ going: true, along: 8 })
})
test('70: keep writes under the name of the session or of the agent, and under no other', async () => {
  const { to, tryTo, port, session } = await atDesk()
  for (const as of ['agent/two/x', 'session/try-2/x'])
    refused(await tryTo('keep', '/amb', { as, means }), 'role', 'You keep under session/try-1/ or agent/one/')
  await to('keep', '/amb', { as: 'agent/one/mine', means })
  for (const name of ['ours', 'all', 'led']) await to('keep', '/amb', { as: `agent/one/${name}`, means })
  // Whoever holds the sessions says what others may with it.
  const others = (name: string, person?: string) => (name === 'agent/one/all' || (name === 'agent/one/ours' && person === 'two') ? 'use' as const : name === 'agent/one/led' && person === 'two' ? 'change' as const : undefined)
  const other = await begin('site/town', [], { definitions: port, name: 'try-2', by: TWO, 'may with': others })
  done(await other.session.request(TWO, { component: from, action: 'take' }))
  const two = handOf(other.session, TWO)
  refused(await two.tryTo('take in', '/', { name: 'a', of: 'agent/one/mine' }), 'name', 'is not for person two')
  await two.to('take in', '/', { name: 'b', of: 'agent/one/ours' })
  await two.to('take in', '/', { name: 'c', of: 'agent/one/all' })
  refused(await two.tryTo('keep', '/b', { as: 'agent/one/ours', means, 'begun from': 1 }), 'role', 'agent/one/ours is for you to use, and not to change')
  await two.to('keep', '/b', { as: 'agent/one/led', means, 'begun from': 1 })
  expect(await port.find('agent/one/led')).toBe('agent/one/led#2')
  refused((await begin('session/try-1/x', [], { definitions: port, name: 'try-3' })).answer, 'name', '')
  // An AI keeps under the name of the person it comes for; one that comes for nobody, only under the session's.
  done(await session.request({ agent: ADA, for: 'one' }, { component: from, action: 'take' }))
  await handOf(session, { agent: ADA, for: 'one' }).to('keep', '/amb', { as: 'agent/one/of ada', means })
  refused(await handOf(session, ADA).tryTo('keep', '/amb', { as: 'agent/ada/x', means }), 'role', 'You keep under session/try-1/')
})
test('71: a scenario that would not start is not kept, and it is refused with the same words', async () => {
  const { to, tryTo, look } = await atDesk()
  await to('set', '/amb', { parameters: { home: 'room' } })
  expect((await to('take out', '/room')).faults).toEqual([{ component: '/amb', why: 'its parameter "home" names /room, and no component is there' }])
  expect((await look('/')).faults).toMatchObject([{ component: '/amb' }])
  expect(refused(await tryTo('keep', '/', { as: 'agent/one/x', means }), 'data',
    'It would not start').faults).toEqual([{ component: '/amb', why: 'its parameter "home" names /room, and no component is there' }])
  await to('keep', '/amb', { as: 'agent/one/x', means })
  await to('set', '/amb', { parameters: { home: null } })
  await to('keep', '/', { as: 'agent/one/x', means, 'begun from': 1 })
})
test('72, 73: keep of "/" takes lines along: all, none or the last seconds; a session from it tells them as written before it', async () => {
  const { to, session, port } = await atDesk()
  await to('start', '/amb')
  await session.pass(9)
  await to('stop', '/amb')
  for (const [as, written, count] of [['a', undefined, 0], ['b', 'all', 4], ['c', 5, 3], ['d', 'none', 0]] as const) {
    await to('keep', '/', { as: `agent/one/${as}`, means, ...(written === undefined ? {} : { written }) })
    expect((await port.read(`agent/one/${as}`))!.written?.length ?? 0).toBe(count)
  }
  const kept = (await port.read('agent/one/b'))!.written!
  expect([kept.every(line => line.by === undefined), kept[1]!.from]).toEqual([true, from])
  const again = await atDesk('agent/one/b', [], { definitions: port, name: 'try-2' }), all = await again.look('/', { since: 0 })
  expect([(all.seen as { session: Named<Data> }).session['first line'], all.written!.at(-1)!.n]).toEqual([kept.at(-1)!.n + 1, kept.at(-1)!.n + 1])
  const inside = await atDesk('a/one', [],
    { definitions: definitionsInMemory([...town, { ...definition('x/y', means),
    contains: { log: { of: 'tools/log', written: [{ n: 1, time: 0, component: '/amb', variables: { along: 1 } }] } } },
    scenario('a/one', { amb: { of: 'road/ambulance' } })]) })
  expect((await inside.to('take in', '/', { name: 'x', of: 'x/y' })).told).toContain('its lines are left out')
  expect((await inside.look('/x/log')).written).toEqual([])
})
test('75: to set "of" gives a component a new copy: only its name and where it is put stay, and the answer says what it was', async () => {
  const { to, seen, session } = await atDesk()
  await to('set', '/amb', { parameters: { speed: 9 } })
  await to('start', '/amb')
  await session.pass(2)
  const answer = await to('set', '/amb', { of: 'road/crew ambulance' })
  expect(await seen('/amb')).toMatchObject({ of: 'road/crew ambulance#1', at: { pos: [5, 5, 0] }, parameters: { speed: 2 },
    variables: { along: 0 }, contains: { cab: {} } })
  await to('set', '/amb', answer.was as object)
  expect(await seen('/amb')).toMatchObject({ of: 'road/ambulance#1', parameters: { speed: 9 }, variables: { along: 18 } })
})
test('76: to set "of" of "/" starts the session again: roles are still taken if they are there, the lines stay, the time is as said', async () => {
  const { to, session, look, seen } = await atDesk()
  done(await session.request(TWO, { component: '/room/operator', action: 'take' }))
  await session.pass(5)
  await to('keep', '/', { as: 'session/try-1/at five', means })
  await session.pass(5)
  await to('set', '/', { session: { speed: 2 } })
  const answer = await to('set', '/', { of: 'session/try-1/at five' })
  // What was is told by its name and time, and not whole.
  expect([answer.time, answer.now, answer.was]).toEqual([5, { of: 'session/try-1/at five#1', session: { time: 5, speed: 1 } }, { of: 'site/town#1', session: { time: 10, speed: 2 } }])
  expect((await look('/', { since: 0 })).written).toHaveLength(5)
  expect((await seen('/room/operator')).role?.['taken by']).toEqual([TWO])
  const other = await to('set', '/', { of: 'site/region' })
  expect(other.told).toContain('The role /room/operator is not there any more')
  expect([(await seen('/')).of, (await look('/')).time, (await seen(PUMP)).variables]).toEqual(['site/region#1', 0, { running: true, flow: 0 }])
  await session.pass(1)
  expect((await seen(PUMP)).variables).toMatchObject({ flow: 8 })
})
test('77: a component enters a scenario from the definitions, or as it is, with its variables and who has a role in it; and leaves it', async () => {
  const { to, session, seen, variables } = await atDesk('a/one',
    [scenario('a/one', { street: { of: 'road/street' }, town: { of: 'road/town', contains: { street: { of: 'road/street' } } },
    amb: { of: 'road/crew ambulance' } })])
  done(await session.request(TWO, { component: '/amb/cab', action: 'take' }))
  await to('start', '/amb')
  await session.pass(2)
  await to('take in', '/town', { name: 'amb', component: '/amb' })
  expect(await seen('/town/amb')).toMatchObject({ variables: { going: true, along: 4 }, 'moved by': '/town/street' })
  expect((await seen('/town/amb/cab')).role?.['taken by']).toEqual([TWO])
  await session.pass(1)
  expect((await variables('/town/amb')).along).toBe(6)
  done(await session.request(TWO, { component: '/town/amb/cab', action: 'leave' }))
  const out = await to('take out', '/town/amb')
  expect(out).toMatchObject({ told: '/town/amb is taken out.', now: null, was: { name: 'amb' } })
  expect((out.was as Use).of).toMatch(/^session\/try-1\/taken out \d+$/)
  await to('take in', '/town', out.was as object)
  expect((await variables('/town/amb')).along).toBe(6)
  expect((await seen('/town/amb')).of).toBe('road/crew ambulance#1')
})
test('77, 98: what is taken out is kept by the session for a while: with where it was, its link and what it was connected with; nothing is of it', async () => {
  const { to, tryTo, seen, port, session } = await atDesk()
  await to('take in', '/', { name: 'one', of: 'road/ambulance', at: { pos: [1, 2, 0] }, parameters: { speed: 5 }, connected: ['amb'] })
  await to('take in', '/', { name: 'two', of: 'room/indicator', link: { to: 'plant/unit/rcp-a', as: { shows: 'flow' } } })
  const was = [await seen('/one'), await seen('/two')], outs = [await to('take out', '/one'), await to('take out', '/two')]
  expect(outs.map(out => (out.was as Use).of)).toEqual(['session/try-1/taken out 4', 'session/try-1/taken out 5'])
  for (const out of outs) await to('take in', '/', out.was as object)
  expect([await seen('/one'), await seen('/two')]).toEqual(was)
  // Several in one `set` are kept each, and one `set` takes it back.
  const both = await to('set', '/', { contains: { one: null, two: null } })
  expect(both.was).toMatchObject({ contains: { one: { of: 'session/try-1/taken out 8' }, two: { of: 'session/try-1/taken out 8 2' } } })
  await to('set', '/', both.was as object)
  expect([await seen('/one'), await seen('/two')]).toEqual(was)
  // Tried or refused, nothing is kept.
  const names = () => port.names('session/try-1', true), before = await names()
  done(await tryTo('take out', '/one', undefined, { tried: true }))
  refused(await tryTo('set', '/', { contains: { one: null, none: { parameters: { x: 1 } } } }), 'data', 'of')
  expect([await names(), before.length]).toEqual([before, 4])
  // It is taken in by its session alone, and no agent keeps under such a name.
  const of = 'session/try-1/taken out 4'
  refused(await tryTo('set', '/', { of }), 'name', 'kept of itself')
  refused(await tryTo('take in', '/', { name: 'three', of: 'session/try-2/taken out 4' }), 'name', 'kept of itself')
  refused(await tryTo('keep', '/amb', { as: 'session/try-1/taken out 40', means }), 'name', 'under such a name')
  // After a rest it is there; once it is let go of, the refusal says so.
  await session.rest()
  await to('take out', '/one')
  await to('take in', '/', { name: 'one', of, at: { pos: [9, 9, 0] } })
  expect(await seen('/one')).toMatchObject({ at: { pos: [9, 9, 0] }, parameters: { speed: 5 } })
  await port.takeAway(`${of}#1`)
  refused(await tryTo('take in', '/', { name: 'four', of }), 'name', 'kept for a while')
})
test('78, 79: a session that is left rests, is written whole, and is the same session when an agent comes, also on another server', async () => {
  const { to, session, port, look } = await atDesk('a/logged', logged())
  done(await session.request(TWO, { component: from, action: 'take' }))
  await to('stop', PUMP)
  await to('set', '/', { session: { speed: 0.5 } })
  const before = await everything(async name => (await look(name)).seen as Use), lines = (await look('/log', { since: 0 })).written
  await session.rest()
  expect([session.is, session.listed(TWO)]).toEqual(['resting', { name: 'try-1', scenario: 'a/logged#1', is: 'resting', roles: [from] }])
  expect(checkDefinition(await port.read('session/try-1')).faults).toBeUndefined()
  // On another server the same definitions are all there is.
  const again = await begin('session/try-1', [], { definitions: port, by: TWO }), one = handOf(again.session)
  done(again.answer)
  expect(await everything(one.seen)).toEqual(before)
  expect([(await one.seen('/')).session, (await one.look('/log', { since: 0 })).written]).toMatchObject([{ speed: 0.5, 'started by': ONE,
    'first line': 1 }, lines])
  expect((await one.look('/', { since: 0 })).written?.map(line => [line.n, line.by])).toEqual([[2, ONE], [3, TWO], [4, ONE], [5, ONE]])
  await session.look(ONE, { from })
  expect(session.is).toBe('running')
  await session.pass(29)
  await session.look(ONE)
  await session.pass(29)
  expect(session.is).toBe('running')
  await session.pass(2)
  expect(session.is).toBe('resting')
  expect(await port.names('session/try-1', true)).toHaveLength(1)
})
test('78: whoever lost their right to a role while the session rested has it no more when it goes on, also on another server', async () => {
  const out = new Set<string>(), may = (agent: string): Has => (out.has(agent) ? { roles: [] } : { word: agent === ONE ? 'in charge' : 'change', roles: [] })
  const { session, port } = await atDesk('a/logged', logged(), { may })
  done(await session.request(TWO, { component: from, action: 'take' }))
  await session.rest()
  out.add(TWO)
  const again = await begin('session/try-1', [], { definitions: port, may })
  expect(again.session.roles()?.get(from)?.['taken by']).toEqual([ONE])
  done(await session.look(ONE, { from }))
  expect(session.roles()?.get(from)?.['taken by']).toEqual([ONE])
})
test('80, 81: end is requested by a person who is in charge; what it kept for itself is gone, and the answer names what stays', async () => {
  const ADAS = { agent: ADA, for: 'one' }, { session, port, to } = await atDesk('site/town', [], { by: ONE })
  await to('keep', '/amb', { as: 'session/try-1/x', means })
  await to('keep', '/amb', { as: 'agent/one/x', means })
  refused(await session.request(TWO, { component: '/', action: 'end' }), 'role', 'Only a person who is in charge')
  expect(done(await session.request(ONE, { from, component: '/', action: 'end' })).stays).toEqual(['agent/one/x#1'])
  expect(await port.names('session')).toEqual([])
  expect(session.is).toBe('ended')
  // No AI ends a session, not even one it started: whoever lets agents in says that its person is in charge.
  const its = await begin('site/town', [], { by: ADAS, may: agent => ({ word: agent === ONE ? 'in charge' : 'change', roles: [] }) })
  refused(await its.session.request(ADAS, { component: '/', action: 'end' }), 'role', 'Only a person who is in charge')
  done(await its.session.request(ONE, { component: '/', action: 'end' }))
})
test('68: a limit that whoever runs the server lowers holds in a session that goes on, and the session is not refused for it', async () => {
  const { session, port, to } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' } }, { session: { speed: 20, limits: { lines: 400, speed: 30 } } })])
  await to('keep', '/', { as: 'session/try-1/mine', means: 'm' })
  await session.rest()
  const limits = { lines: 50, speed: 5, components: 14 }, again = await begin('session/try-1', [], { definitions: port, limits }), one = handOf(again.session)
  expect((await one.seen('/')).session).toMatchObject({ speed: 5, 'runs at': 5, limits })
  // What is said anew is held to what holds now, and only that.
  await one.to('set', '/', { session: { speed: 4 } })
  refused(await one.tryTo('set', '/', { session: { limits: { lines: 60 } } }), 'limit', 'holds 50 at most')
  // Its own says 20, and goes as fast as it may now.
  await one.to('set', '/', { of: 'session/try-1/mine' })
  expect((await one.seen('/')).session).toMatchObject({ speed: 5, 'runs at': 5, limits })
  // What is kept now starts here, and says no more than what holds now.
  await one.to('keep', '/', { as: 'agent/one/now', means: 'm' })
  const fresh = (limits: Limits) => atDesk('agent/one/now', [], { definitions: port, limits, name: 'try-2' })
  expect((await (await fresh(limits)).seen('/')).session?.limits).toEqual(limits)
  expect((await (await fresh({})).seen('/')).session?.limits).toEqual({ lines: 50, speed: 5 })
  // One that is switched off is not there, and the scenario's own holds.
  await again.session.rest()
  expect((await handOf((await begin('session/try-1', [], { definitions: port, limits: {} })).session).seen('/')).session?.limits).toEqual({ lines: 400, speed: 30 })
  refused((await begin('a/one', [], { definitions: port, limits })).answer, 'limit', 'less and never more')
})
