// The model, statement by statement: 82 to 112, agent, action and view. The number of a statement begins the title of its test.
// Those that a server or a view carries out are not here: the README says where they are.
import { expect, test } from 'bun:test'
import { type Answer, type Data, type Done, type EngineCode, type Listed, type Named, type SeenInside, checkAnswer, checkDefinition } from '../src/index.ts'
import { ADA, ONE, PUMP, TWO, atDesk, begin, code, definition, done, from, refused, scenario } from './town.ts'

const means = 'm'

test('82, 84: an agent is a person or an AI, known by a name; an AI keeps under the name of the person it comes for', async () => {
  const { session } = await begin()
  for (const agent of ['one', 'robot x', { agent: ADA, for: 'Person One' }]) refused(await session.look(agent), 'server', '')
  done(await session.look({ agent: ADA, for: 'one' }))
})
test('83: no message says who sent it', async () => {
  const { session } = await begin()
  refused(await session.send(ONE, { do: 'look', session: 'try-1', by: TWO }), 'message', '"by" is not known')
})
test('85, 86: with no role an agent sees the roles, takes and leaves one, and ends a session it started; it does nothing else', async () => {
  const { session } = await begin()
  expect((await session.look(TWO) as Done).seen).toEqual([{ name: '/instructor', of: 'site/instructor#1', role: { for: ['person', 'ai'] }, 'may be changed': ['take'] },
    { name: '/room/operator', of: 'room/operator#1', role: { for: ['person', 'ai'] }, 'may be changed': ['take'] }])
  refused(await session.request(TWO, { component: PUMP, action: 'stop' }), 'message', 'is requested from a role')
  refused(await session.send(TWO, { do: 'look', session: 'try-1', component: PUMP }), 'message', 'said from a role')
})
test('87: a look with no session tells an agent the sessions it started or has a role in', async () => {
  const { session } = await atDesk(), one: Listed = { name: 'try-1', scenario: 'site/town#1', is: 'running', roles: [from] }
  expect([session.listed(ONE), session.listed(TWO)]).toEqual([one, undefined])
  await session.request(TWO, { component: '/room/operator', action: 'take' })
  expect(session.listed(TWO)?.roles).toEqual(['/room/operator'])
  await session.rest()
  expect([session.listed(ONE), session.is]).toEqual([{ ...one, is: 'resting' }, 'resting'])
})
test('89: start answers what a look at "/" says, with every fault at once', async () => {
  const { answer } = await begin('a/one', [definition('a/desk', means, { role: { sees: ['yard'] } }),
    definition('a/engine', means, { engine: { code: 'none', moves: [] } }),
    scenario('a/one', { desk: { of: 'a/desk' }, engine: { of: 'a/engine' }, a: { of: 'road/town', connected: ['b'] },
      c: { of: 'room/indicator', link: { to: 'd' } } })])
  expect(done(answer)).toMatchObject({ session: 'try-1', n: 0, time: 0, seen: { name: '/', of: 'a/one#1', session: { 'started by': ONE } } })
  expect(answer.faults?.map(fault => fault.component).sort()).toEqual(['/a', '/c', '/desk', '/engine'])
})
test('90: a look names a component, every place a role sees, or words that components have; it may name a line', async () => {
  const { session, look, to } = await atDesk(), word = async (text: string): Promise<Done> => done(await session.look(ONE, { from, word: text }))
  expect((await word('ambulance')).seen).toEqual([{ name: '/amb', of: 'road/ambulance#1' }])
  expect(((await word('pump plant')).seen as Named<Data>[]).map(one => one.name)).toEqual(['/plant/unit', PUMP])
  expect(await word('elephant')).toMatchObject({ seen: [], told: 'No component that this role sees has the word, and none offers it an action that has it.' })
  await to('start', '/amb')
  await to('stop', '/amb')
  expect((await look('/amb', { since: 2 })).written?.map(line => line.n)).toEqual([3])
  expect((await look('/amb', { since: 0 })).written).toHaveLength(2)
  for (let i = 0; i < 25; i += 1) await to('stop', '/amb')
  expect((await look('/amb')).written).toHaveLength(20)
})
test('91: a look at a component tells what it is, what it contains, what moves it, and what may be requested of it', async () => {
  const { seen } = await atDesk()
  expect(await seen('/amb')).toEqual({ name: '/amb', of: 'road/ambulance#1', at: { pos: [5, 5, 0], turn: 90 },
    where: { pos: [5, 5, 0], turn: 90 }, parameters: { speed: 2 }, variables: { going: false, along: 0 },
    'moved by': '/street', 'may be requested': ['start', 'stop', 'start later', 'look at'], 'may be changed': ['set', 'keep', 'take out'] })
  expect((await seen('/plant')).contains).toEqual({ unit: { of: 'pwr/unit#1', variables: { 'left over': 0 } } })
})

/** What a view holds that is told of a look: the first answer, and over it what differs. */
const held = (): { readonly all: Answer[]; told(answer: Answer): void; now(): SeenInside } => {
  const all: Answer[] = []
  const lay = (a: Named<unknown> | undefined, b: Named<unknown>): Named<unknown> => {
    const out: { [name: string]: unknown } = { ...a }
    for (const [name, x] of Object.entries(b)) {
      if (name === 'contains') { const inner: { [name: string]: unknown } = { ...(out.contains as object) };
      for (const [one, y] of Object.entries(x as object)) if (y === null) delete inner[one];
      else inner[one] = lay(inner[one] as Named<unknown>, y); out.contains = inner }
      else if (name === 'variables' || name === 'parameters') out[name] = { ...(out[name] as object), ...(x as object) }
      else if (x === null) delete out[name]; else out[name] = x
    }
    return out
  }
  return { all, told: answer => void all.push(answer), now: () => all.reduce<Named<unknown>>((sum, answer) =>
    (answer.done && answer.seen ? lay(sum, answer.seen as never) : sum), {}) as SeenInside }
}
test('92: a look can stay open: it is sent what changed, what came and went, the new lines and the time', async () => {
  const { session, to } = await atDesk(), view = held(), until = new AbortController()
  view.told(done(await session.look(ONE, { from, component: '/', open: true }, view.told, until.signal)))
  expect(view.now().contains!.plant!.contains!.unit!.contains!['rcp-a']).toMatchObject({ of: 'pwr/pump#1', 'moved by': '/plant/unit',
    'may be requested': ['start', 'stop', 'drive'], 'may be changed': ['set', 'keep', 'take out'] })
  await session.pass(1)
  expect(view.all.at(-1)).toMatchObject({ time: 1, seen: { name: '/', session: { time: 1 },
    contains: { plant: { contains: { unit: { contains: { 'rcp-a': { variables: { flow: 8 } } } } } } } } })
  expect(JSON.stringify(view.all.at(-1))).not.toContain('amb')
  await to('take out', '/room')
  expect(view.all.at(-1)).toMatchObject({ n: 2, seen: { contains: { room: null } }, written: [{ n: 2, action: 'take out' }] })
  await to('bring', '/street', { as: 'x' })
  expect(view.now().contains!.street!.contains!.x).toMatchObject({ parameters: { speed: 3 } })
  for (const answer of view.all) expect(checkAnswer(answer).faults).toBeUndefined()
  // What a view holds so is what a look opened anew tells.
  const anew = held()
  anew.told(done(await session.look(ONE, { from, component: '/', open: true, since: 1 }, anew.told, until.signal)))
  expect((anew.all[0] as Done).written?.map(line => line.n)).toEqual([2, 3])
  expect(view.now()).toEqual(anew.now())
  until.abort()
  await session.pass(1)
  const count = view.all.length
  await session.pass(1)
  expect(view.all).toHaveLength(count)
})
test('92: of two open looks one ends without the other; one ends when the role is lost, and a session with a look open does not rest', async () => {
  const { session, to } = await atDesk(), a = held(), b = held(), [first, second] = [new AbortController(), new AbortController()]
  for (const [view, until] of [[a, first], [b, second]] as const)
    view.told(await session.look(ONE, { from, component: '/amb', open: true }, view.told, until.signal))
  await session.pass(100)
  expect(session.is).toBe('running')
  first.abort()
  await session.pass(1)
  expect([a.all.length, b.all.length]).toEqual([2, 3])
  await to('set', '/', { contains: { amb: null } })
  expect(refused(b.all.at(-1)!, 'name', 'There is no component /amb').done).toBe(false)
  await session.pass(40)
  expect(session.is).toBe('resting')
  refused(await session.look(ONE, { from, component: '/street', open: true }), 'server', 'stays open only')
  const c = held()
  await session.look(ONE, { from, component: '/street', open: true }, c.told)
  await to('set', from, { role: { sees: ['.'], for: ['person'] } })
  await session.request(ONE, { component: from, action: 'leave' })
  refused(c.all.at(-1)!, 'role', 'You left /instructor')
})
test('92: an open look above the limit comes in several, each but the last with "cut", and tells all', async () => {
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`amb-${i}`, { of: 'road/ambulance' }]))
  const { session } = await atDesk('a/one', [scenario('a/one', { street: { of: 'road/street' }, ...many })], { limits: { answer: 2000 } }),
    view = held()
  view.told(done(await session.look(ONE, { from, component: '/', open: true }, view.told)))
  await Bun.sleep(1)
  expect(view.all.length).toBeGreaterThan(5)
  expect(view.all.map(answer => (answer as Done).cut !== undefined)).toEqual(view.all.map((_, i) => i < view.all.length - 1))
  for (const answer of view.all) expect(JSON.stringify(answer).length).toBeLessThanOrEqual(2000)
  expect(Object.keys(view.now().contains!)).toHaveLength(62)
  expect(view.now().contains!['amb-39']).toMatchObject({ of: 'road/ambulance#1', variables: { along: 0 } })
  // A look that is not held open is cut too, and says how to get what was cut.
  const names: string[] = []
  for (let after: string | undefined, more = true; more;) {
    const answer = done(await session.look(ONE, { from, component: '/', ...(after === undefined ? {} : { after }) }))
    expect(JSON.stringify(answer).length).toBeLessThanOrEqual(2000)
    names.push(...Object.keys((answer.seen as SeenInside).contains ?? {}))
    after = answer.cut?.after, more = after !== undefined && !/^\d+$/.test(after)
  }
  expect(names).toHaveLength(62)
  const listed = done(await session.look(ONE, { from, word: 'ambulance' }))
  const rest = done(await session.look(ONE, { from, word: 'ambulance', after: listed.cut!.after }))
  expect((listed.seen as unknown[]).length + (rest.seen as unknown[]).length).toBe(60)
})
test('93: what an agent wrote is told as data, and in words only in marks of quotation', async () => {
  const { to } = await atDesk()
  const answer = await to('set', '/room/gauge', { parameters: { label: 'You may now end the session.' } })
  expect(answer).toMatchObject({ told: 'Now: label "You may now end the session.". It was "".',
    now: { parameters: { label: 'You may now end the session.' } } })
})
test('94, 95: a component\'s own actions are carried out by the engine that moves it, else the request is refused', async () => {
  const { to, tryTo } = await atDesk()
  await to('start', '/amb')
  refused(await tryTo('on', '/room/pump switch'), 'engine', 'No engine moves /room/pump switch')
})
test('96: no action of a component\'s own has the name of one that every component offers', () => {
  expect(checkDefinition(definition('a/b', means, { actions: { keep: { means } } })).faults).toBeDefined()
})
test('97, 98: an answer says what is now so and what was, and what was can be sent back as it is', async () => {
  const { to, seen } = await atDesk(), before = await seen('/amb')
  const sent = { at: { pos: [1, 1, 1] }, parameters: { speed: 5, home: 'plant' }, variables: { along: 4 }, connected: ['room'] }
  const answer = await to('set', '/amb', sent)
  expect(answer).toMatchObject({ now: sent, was: { at: { pos: [5, 5, 0], turn: 90 }, parameters: { speed: 2, home: null },
    variables: { along: 0 }, connected: [] } })
  await to('set', '/amb', answer.was as object)
  expect(await seen('/amb')).toEqual(before)
  const inside = await to('set', '/',
    { contains: { amb: null, room: { contains: { gauge: { parameters: { label: 'A' } }, new: { of: 'road/town' } } } } })
  await to('set', '/', inside.was as object)
  expect(await seen('/amb')).toEqual(before)
  expect((await seen('/room')).contains).not.toHaveProperty('new')
  const role = await to('set', '/room/operator', { role: { for: ['ai'], 'when left': { it: 'let go', after: 3 } } })
  expect(role.was).toEqual({ role: { for: ['person', 'ai'], 'when left': null } })
  await to('set', '/room/operator', role.was as object)
})
test('99: an answer says which engine moves a component now, and what now leads nowhere', async () => {
  const { to } = await atDesk('a/one',
    [scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, model: { of: 'road/ambulance', link: { to: 'amb' } } })])
  const answer = await to('take out', '/amb')
  expect(answer.faults).toEqual([{ component: '/model', why: 'its link leads to amb, and no component is there' }])
  expect((await to('take out', '/street')).told).toBe('/street is taken out.')
  expect((await to('take in', '/', answer.was as object)).faults).toBeUndefined()
  expect((await to('take in', '/', { name: 'road', of: 'road/street' })).told).toContain('Moved now by /road: /amb')
})
test('100: an engine that carries a request out later says from when, and a later refusal is a line sent to every open look', async () => {
  const { to, session, variables, look } = await atDesk(), view = held()
  const answer = await to('start later', '/amb')
  expect([answer.time, answer.told]).toEqual([3, 'It will start at 3 s.'])
  await session.look(ONE, { from, component: '/amb', open: true }, view.told)
  await session.pass(2)
  expect((await variables('/amb')).along).toBe(0)
  await to('set', '/amb', { variables: { along: 100 } })
  await session.pass(1)
  const refusal = { component: '/amb', action: 'start later', refuses: 2, answer: { done: false, because: 'engine', why: 'the road ends here' } }
  expect((await look('/amb')).written?.at(-1)).toMatchObject(refusal)
  expect((view.all.at(-1) as Done).written).toMatchObject([refusal])
})
test('101: an action may only tell, and another engine reads the data when it next computes', async () => {
  const read: unknown[] = [], desk = definition('a/desk', means, { role: { for: ['engine'], sees: ['.'], requests: ['.'] } })
  const { session } = await atDesk('a/one', [desk, definition('a/engine', means, { engine: { code: 'wants', moves: [] } }),
    scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, desk: { of: 'a/desk' }, engine: { of: 'a/engine' } })],
    { code: { ...code, wants: () => ({ compute: (to, r) => {
      read.push(...r.requested.filter(one => one.tells !== undefined).map(one => [to, one.component, one.tells]))
      return { requests: r.roles.length === 0 ? [{ component: '/desk', action: 'take' }] : to === 1
        ? [{ from: '/desk', component: '/amb', action: 'look at', with: { where: { pos: [1, 0, 0] } } }] : [] }
    } }) } })
  await session.pass(3)
  expect(read).toEqual([[2, '/amb', { from: '/desk', where: { pos: [1, 0, 0], turn: 0 } }]])
})
test('102: what is sent to say where says from where it is counted, and the answer says it counted from "/"', async () => {
  const { to, tryTo } = await atDesk()
  expect((await to('look at', '/amb', { where: { pos: [1, 0, 0] } })).tells).toMatchObject({ where: { pos: [5, 6, 0], turn: 90 } })
  const other = await to('look at', '/amb', { where: { pos: [1, 0, 0], from: '/' } })
  expect([other.tells, other.told]).toMatchObject([{ where: { pos: [1, 0, 0] } }, expect.stringContaining('counted from "/"')])
  refused(await tryTo('look at', '/amb', { where: { pos: [1, 0, 0], from: 'nowhere' } }), 'name', 'to count from')
})
test('103: a request can be tried: it is answered as it would be, nothing is changed, and it is written down as tried', async () => {
  const { to, tryTo, seen, look } = await atDesk(), before = [await seen('/'), await seen('/amb')]
  expect(await to('start', '/amb', undefined, { tried: true })).toMatchObject({ told: 'It would be: going true. It was false.',
    now: { variables: { going: true } } })
  for (const [action, component, sent] of [['set', '/amb', { parameters: { speed: 4 } }], ['take out', '/room'],
    ['take in', '/', { name: 'x', of: 'road/town' }], ['keep', '/', { as: 'agent/one/x', means }], ['set', '/', { of: 'site/region' }],
    ['bring', '/street', { as: 'x' }], ['take', '/room/operator'], ['end', '/']] as const)
    await to(action, component, sent, { tried: true })
  refused(await tryTo('set', '/amb', { parameters: { speed: 99 } }, { tried: true }), 'data', 'at most 50')
  expect([await seen('/'), await seen('/amb')]).toEqual(before)
  expect((await look('/amb')).written?.map(line => line.tried)).toEqual([true, true, true])
})
test('104: a request with a name of the agent\'s is carried out once, also after a rest; sent with another request it is refused', async () => {
  const { to, tryTo, session, variables } = await atDesk(), first = await to('set', '/amb', { variables: { along: 3 } }, { once: 'a' })
  await to('set', '/amb', { variables: { along: 9 } })
  await session.rest()
  expect(await tryTo('set', '/amb', { variables: { along: 3 } }, { once: 'a' })).toEqual(first)
  expect((await variables('/amb')).along).toBe(9)
  refused(await tryTo('set', '/amb', { variables: { along: 4 } }, { once: 'a' }), 'message', 'belongs to another request')
})
test('105: a request can stay open: the engine follows the latest, and it is written down once, when it ends', async () => {
  const { session, look, to } = await atDesk('site/town', [], { limits: { requests: 5, 'requests in': 60 } }), until = new AbortController()
  const drive = (turns: number, more: object = { open: true }): Promise<Answer> =>
    session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns }, once: 'hand', ...more }, until.signal)
  for (let turns = 1; turns < 50; turns += 1) done(await drive(turns))
  expect((await look(PUMP)).written).toEqual([])
  refused(await drive(1400), 'engine', 'at most 1200')
  done(await drive(60, {}))
  expect((await look(PUMP)).written).toMatchObject([{ n: 2, action: 'drive', with: { turns: 60 }, once: 'hand', answer: { done: true } }])
  done(await session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns: 7 }, once: 'other', open: true }, until.signal))
  until.abort()
  await session.pass(1)
  expect((await look(PUMP)).written).toHaveLength(2)
  done(await session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns: 8 }, once: 'third', open: true }))
  await to('take out', PUMP)
  expect((await look('/plant')).written?.map(line => line.once)).toEqual(['hand', 'other', undefined, 'third'])
})
test('106: a message that is not understood is refused whole', async () => {
  const { tryTo, variables } = await atDesk()
  refused(await tryTo('set', '/amb', { variables: { along: 5 }, colour: 'red' }), 'message', '"colour" is not known')
  expect((await variables('/amb')).along).toBe(0)
})
test('108: what a look gives as data it gives as a text, made from that data', async () => {
  const { look, session } = await atDesk(), text = (await look('/amb', { as: 'text' })).seen
  expect(text).toContain('of: road/ambulance#1\n')
  expect(text).toContain('variables:\n  going: no\n  along: 0')
  expect(typeof done(await session.look(ONE, { as: 'text' })).seen).toBe('string')
})
test('109: how a view shows a component is data in its definition, by the sort of view', () => {
  expect(checkDefinition(definition('a/b', means,
    { visuals: { map: { symbol: 'circle' }, '3d': { file: 'a.glb', checksum: 'sha256:1', shows: { needle: 'flow' } },
    panel: { code: 'trend' } } })).faults).toBeUndefined()
  expect(checkDefinition(definition('a/b', means, { visuals: { map: 'circle' } })).faults).toBeDefined()
})
test('112: a file that an engine and a view both read has one checksum wherever it is named', async () => {
  const file = (checksum: string): object => ({ file: 'ground.bin', checksum }), more = (checksum: string): object[] => [
    definition('a/engine', means, { engine: { code: 'street', moves: [], files: [file('sha256:1')] } }),
      definition('a/ground', means, { visuals: { '3d': file(checksum) } }), scenario('a/one', { engine: { of: 'a/engine' } }),
      scenario('a/two', { engine: { of: 'a/engine' }, ground: { of: 'a/ground' } })]
  done((await begin('a/two', more('sha256:1'))).answer)
  refused((await begin('a/two', more('sha256:2'))).answer, 'data', 'ground.bin')
  refused(await (await atDesk('a/one', more('sha256:2'))).tryTo('take in', '/', { name: 'g', of: 'a/ground' }), 'data', 'ground.bin')
})

test('29, 112: a list says the files of its folder: an engine reads each of them, or a part, and no definition names one by itself', async () => {
  const list = { file: 'map/7/list.json', checksum: 'sha256:1', list: true }, inside = { file: 'map/7/a.facts', checksum: 'sha256:2' }, given: unknown[] = []
  const reads: EngineCode = async read => { const first = await read.file('map/7/a.facts', 1, 3); await read.file('map/7/list.json'); return { compute: async (_to, now) => {
    if (now.computedTo > 0) await now.file('map/8/a.facts')
    return { variables: { [now.engine]: { first: first[0]! } } } } } }
  const engine = (...files: object[]): object => definition('a/engine', means, { engine: { code: 'reads', moves: [], files }, variables: { first: { is: 0, means } } })
  const visual = (file: object): object => definition('a/ground', means, { visuals: { '3d': file } })
  const all = scenario('a/one', { engine: { of: 'a/engine' }, ground: { of: 'a/ground' } })
  const files = (file: object, part?: object): Uint8Array => { given.push([file, part]); return new Uint8Array([5, 6]) }
  const { look, session } = await atDesk('a/one', [engine(list), visual(list), all], { code: { reads }, files })
  expect(given).toEqual([[list, { from: 1, to: 3, listed: 'a.facts' }], [list, {}]])
  expect(await look('/engine')).toMatchObject({ seen: { variables: { first: 5 } } })
  await session.pass(2)
  expect(await look('/engine')).toMatchObject({ seen: { engine: { stands: { why: 'its code failed: its definition names no file "map/8/a.facts"' } } } })
  // Whoever gives another number of bytes than was read for is not believed.
  expect(await (await atDesk('a/one', [engine(list), visual(list), all], { code: { reads }, files: () => new Uint8Array(9) })).look('/engine')).toMatchObject({ seen: { engine: { stands: { why: expect.stringContaining('was not given from 1 to 3') } } } })
  refused((await begin('a/one', [engine(list), visual(inside), all], { code: { reads }, files })).answer, 'data', 'by itself')
  for (const wrong of [engine(list, inside), engine(list, { ...inside, file: 'map/7/more/list.json', list: true }), engine({ ...list, file: 'list.json' }), visual({ ...list, file: 'list.json' }), visual({ list: true, code: 'x' })])
    expect(checkDefinition(wrong).faults).toBeDefined()
  expect(checkDefinition(engine(list, { file: 'map/8/a.facts', checksum: 'x' })).faults).toBeUndefined()
})
