// What the lanes needed of the package while the engines were built, each held by a test.
import { expect, test } from 'bun:test'
import { type Answer, type Data, type Done, type Engine, type EngineCode, type Named, type Read, type Seen, checkDefinition, readOf } from '../src/index.ts'
import { ADA, ONE, TWO, atDesk, begin, code, definition, done, from, handOf, refused, scenario } from './town.ts'

const means = 'm'
/** It counts in its code and shows only every tenth; what it counted it gives when the session requests all it carries. */
const counting: EngineCode = read => {
  const own = read.component(read.engine)!.variables
  let count = (own.carried as Named<Data> | null | undefined)?.count as number | undefined ?? 0
  return {
    compute: (to, read) => { count += to - read.computedTo; return { variables: { [read.engine]: { tens: Math.floor(count / 10), carried: null } } } },
    carryOut: (_request, read) => { count += 5; return { done: true, variables: { [read.engine]: { carried: { count } } } } },
    carries: read => { if (count === 13) throw new Error('not at 13'); return { [read.engine]: { carried: { count } } } },
  }
}
const counter = definition('a/counter', means, { engine: { code: 'counting', moves: [] }, actions: { more: { means } },
  variables: { tens: { is: 0, means }, carried: { sort: 'data', for: ['engine'], means } } })

test('7: a definition of another may say variables and actions more, and the engine of the one moves it', async () => {
  const warm: EngineCode = () => ({ compute: (to, read) => ({ variables: Object.fromEntries(read.moves.map(name => [name, { heat: to }])) }),
    carryOut: (request, read) => ({ done: true, told: `${request.action} of ${read.component(request.component)!.ofs.join(' and ')}` }) })
  const { session, to, seen } = await atDesk('a/one', [definition('a/hot pump', means, { of: 'pwr/pump', variables: { heat: { is: 0, means } }, actions: { cool: { means } } }),
    definition('a/heater', means, { engine: { code: 'warm', moves: ['pwr/pump'] } }), scenario('a/one', { heater: { of: 'a/heater' }, p: { of: 'a/hot pump' } })], { code: { ...code, warm } })
  await session.pass(3)
  expect(await seen('/p')).toMatchObject({ 'moved by': '/heater', variables: { running: true, heat: 3 }, 'may be requested': ['start', 'stop', 'drive', 'cool'] })
  expect((await to('cool', '/p')).told).toBe('cool of a/hot pump and pwr/pump')
})

test('39: what a variable is for the engine alone no look, link, log, line or other engine is told, and what is kept goes on from it', async () => {
  const read: (Named<Data> | undefined)[] = [], other: EngineCode = () => ({ compute: (_to, on) => { read.push(on.component('/it')?.variables); return {} } })
  const { session, port, to, seen, look } = await atDesk('a/one', [counter, definition('a/other', means, { engine: { code: 'other', moves: [] } }), scenario('a/one', {
    it: { of: 'a/counter' }, linked: { of: 'a/counter copy', link: { to: 'it' } }, other: { of: 'a/other' }, log: { of: 'tools/log', parameters: { of: ['it.carried', 'it.tens'] } } }),
    definition('a/counter copy', means, { variables: { tens: { is: 0, means }, carried: { sort: 'data', means } } })], { code: { ...code, counting, other } })
  const told: Answer[] = []
  told.push(await session.look(ONE, { from, component: '/', open: true }, one => told.push(one)))
  await session.pass(6)
  told.push(await to('more', '/it'), await look('/'), await look('/it'), await look('/linked'), await look('/log'))
  await session.pass(1)
  expect(JSON.stringify([told, read, await look('/', { since: 0 })])).not.toContain('"carried":')
  expect(read.at(-1)).toEqual({ tens: 0 })
  await to('keep', '/', { as: 'agent/one/a', means })
  expect((await port.read('agent/one/a'))!.contains!.it!.variables).toEqual({ tens: 1, carried: { count: 12 } })
  expect(done(await look('/it'))).not.toHaveProperty('seen.variables.carried')
  const again = await atDesk('agent/one/a', [], { definitions: port, name: 'try-2', code: { ...code, counting, other } })
  await again.session.pass(8), await session.pass(8)
  expect([(await seen('/it')).variables, (await again.seen('/it')).variables]).toEqual([{ tens: 2 }, { tens: 2 }])
})
test('39: only a variable is for the engine, and for nobody else', () => {
  const faults = (more: object): string => JSON.stringify(checkDefinition(definition('a/x', means, more)).faults ?? [])
  expect(faults({ variables: { x: { is: 0, means, for: ['person'] } } })).toContain('variables.x.for')
  for (const [list, at] of [['parameters', 'parameters.x.for'], ['properties', 'properties.x.for']] as const) expect(faults({ [list]: { x: { is: 0, means, for: ['engine'] } } })).toContain(at)
  expect(faults({ actions: { go: { means, with: { x: { sort: 'number', means, for: ['engine'] } } } } })).toContain('actions.go.with.x.for')
})
test('39, 98: what an engine carries is kept with what is taken out, and told to nobody: taken in again it goes on from it; one that cannot give it is let go all the same', async () => {
  const { session, to, variables, look, seen, port } = await atDesk('a/one', [counter, scenario('a/one', { yard: { of: 'road/town', contains: { it: { of: 'a/counter' } } } })], { code: { ...code, counting } })
  await session.pass(8)
  const out = await to('take out', '/yard')
  expect(out.was).toEqual({ name: 'yard', of: 'session/try-1/taken out 2' })
  expect(await port.read('session/try-1/taken out 2')).toMatchObject({ contains: { it: { variables: { carried: { count: 8 } } } } })
  await to('take in', '/', out.was as object)
  expect((await seen('/yard')).of).toBe('road/town#1')
  expect(JSON.stringify(await look('/', { since: 0 }))).not.toContain('"count"')
  await session.pass(3)
  expect(await variables('/yard/it')).toEqual({ tens: 1 })
  // A `set` with another "of" keeps it so too, and tells nothing of it: sent back, the component is what it was and goes on from it.
  await session.pass(9)
  const carried = JSON.stringify(await variables('/yard/it')), set = await to('set', '/yard/it', { of: 'a/counter' })
  expect([JSON.stringify(set).includes('"count"'), set.told!, (set.was as { of: string }).of]).toEqual([false, 'Now of a/counter#1. It was of a/counter#1.', expect.stringMatching(/^session\/try-1\/taken out \d+$/)])
  expect(await port.read((set.was as { of: string }).of)).toMatchObject({ variables: { carried: { is: { count: 20 } } } })
  expect(await variables('/yard/it')).not.toEqual({ tens: 2 })
  await to('set', '/yard/it', set.was as object); await session.pass(0)
  expect(JSON.stringify(await variables('/yard/it'))).toBe(carried)
  await session.pass(10)
  expect(await variables('/yard/it')).toEqual({ tens: 3 })
  await to('set', '/yard/it', { of: 'a/counter' }); await session.pass(13)
  const last = await to('take out', '/yard')
  expect(last.told).toContain('What /yard/it carried is not in what was: its code failed: not at 13.')
  expect(JSON.stringify([last.was, await port.read((last.was as { of: string }).of)])).not.toContain('"count"')
})

test('39, 76: set to a kept state, by whatever name, no answer, line or look tells what an engine carries, and the engine goes on from it', async () => {
  const much = 'x'.repeat(50_000), large: EngineCode = read => {
    let count = (read.component(read.engine)!.variables.carried as Named<Data> | null | undefined)?.count as number | undefined ?? 0
    return { compute: (to, on) => { count += to - on.computedTo; return { variables: { [on.engine]: { count, carried: null } } } }, carryOut: () => ({ done: true }),
      carries: on => ({ [on.engine]: { carried: { count, much } } }) }
  }
  const { session, port, to, tryTo, look, variables } = await atDesk('a/one', [definition('a/large', means, { engine: { code: 'large', moves: [] },
    variables: { count: { is: 0, means }, carried: { sort: 'data', for: ['engine'], means } } }), scenario('a/one', { it: { of: 'a/large' } })], { code: { ...code, large } })
  const told: Answer[] = []
  told.push(await session.look(ONE, { from, component: '/', open: true }, one => told.push(one)))
  await session.pass(60)
  expect(await session.keepItself(5)).toEqual([])
  await to('keep', '/', { as: 'session/try-1/mine', means })
  for (const name of ['session/try-1/mine', 'session/try-1/time 60']) expect(JSON.stringify(await port.read(name)).length).toBeGreaterThan(50_000)
  for (const [of, count, says] of [
    ['session/try-1/mine', 60, 'Set to session/try-1/mine#1, at 00:01:00. It was 00:01:07.'], ['session/try-1/time 60', 60, 'Went back to 00:01:00. It was 00:01:07.'],
    ['a/one', 0, 'Set to a/one#1, at 00:00:00. It was 00:01:07.'],
  ] as const) {
    await session.pass(7)
    const tried = done(await tryTo('set', '/', { of }, { tried: true })), before = (await look('/')).time!
    expect((await variables('/it')).count).toBe(67)
    const answer = await to('set', '/', { of }), all = await look('/', { since: 0 }), line = all.written!.find(({ n }) => n === answer.n)!
    expect([before, answer.told, Object.keys(answer.was as object).sort()]).toEqual([67, says, of.includes('time') ? ['session'] : ['of', 'session']])
    told.push(tried, answer, all)
    expect([tried, answer, line].map(one => JSON.stringify(one).length < 500)).toEqual([true, true, true])
    await session.pass(1)
    expect((await variables('/it')).count).toBe(count + 1)
    // Back to where the next one begins.
    if (count === 60) await to('set', '/', { of: 'session/try-1/mine' })
    else break
  }
  told.push(await tryTo('set', '/', { of: 'session/try-1/none' }), await tryTo('set', '/it', { of: 'a/large', parameters: { none: 1 } }), await to('set', '/it', { of: 'a/large' }), await look('/', { since: 0 }))
  expect(JSON.stringify(told)).not.toContain('xxxx')
})

test('29: an engine reads the day, the names of its files and what is connected with itself; what is as it was is the same data', async () => {
  const reads: Read[] = [], asItReads: EngineCode = () => ({ compute: (_to, read) => { reads.push(read); return {} } })
  const { session, to } = await atDesk('a/one', [definition('a/reader', means, { engine: { code: 'reads', moves: ['road/ambulance'],
    files: [{ file: 'b', checksum: 'x' }, { file: 'a', checksum: 'y' }] } }), scenario('a/one', { far: { of: 'pwr/bus' },
      yard: { of: 'road/town', contains: { it: { of: 'a/reader', connected: ['../far'] }, amb: { of: 'road/ambulance' } } } }, { session: { date: '2026-12-24T18:00:00+01:00' } })],
  { code: { ...code, reads: asItReads } })
  await session.pass(1)
  const [first, last] = [reads[0]!, reads.at(-1)!], amb = (read: Read) => read.component('/yard/amb')!
  expect([last.date, last.files, last.component('/far')?.of, last.component('/instructor')]).toEqual(['2026-12-24T18:00:00+01:00', ['b', 'a'], 'pwr/bus#1', undefined])
  expect([amb(first).variables === amb(last).variables, amb(first).parameters === amb(last).parameters]).toEqual([true, true])
  await to('set', '/yard/amb', { parameters: { speed: 5 } })
  expect([amb(reads.at(-1)!).variables === amb(last).variables, amb(reads.at(-1)!).parameters]).toEqual([true, { speed: 5 }])
  expect(readOf('/it', { '/it': {} }, { date: 'x', files: { a: new Uint8Array() } })).toMatchObject({ date: 'x', files: ['a'] })
})

test('86: the list of roles says of each whether it is for the agent that looks', async () => {
  const { session } = await begin('site/region'), mine = async (agent: string): Promise<unknown[]> =>
    ((await session.look(agent) as Done).seen as Named<Data>[]).filter(one => (one['may be changed'] as string[] | undefined)?.includes('take')).map(one => one.name)
  expect([await mine(ONE), await mine(TWO), await mine(ADA)]).toEqual([['/instructor', '/owner'], ['/instructor'], ['/instructor', '/guest']])
})
test('53, 86: the list of roles says when each lets go, where it does', async () => {
  const letsGo = { it: 'let go', after: 30 }, { session } = await begin('a/one', [definition('a/wheel', means, { role: { for: ['person'], sees: ['.'], 'when left': letsGo } }),
    scenario('a/one', { wheel: { of: 'a/wheel' } })])
  expect(((await session.look(TWO) as Done).seen as Named<Data>[]).map(one => (one.role as Named<Data>)['when left'])).toEqual([undefined, letsGo])
})

test('92: a look waits for no engine that computes, but for what its agent requested before; what stays open goes in turn', async () => {
  let goes: () => void = () => undefined, waits = false
  const slow: EngineCode = () => ({ compute: (to, read) => new Promise(tell => { const does = (): void => tell({ variables: { [read.engine]: { at: to } } } as never); if (waits) goes = does; else does() }) })
  const at: EngineCode = async read => { const made = await slow(read) as Engine
    return { compute: async (to, now) => { await made.compute(to, now); return { variables: { [now.engine]: { tens: to } } } } } }
  const { session, look, to } = await atDesk('a/one', [definition('a/slow', means, { engine: { code: 'at', moves: [] }, variables: { tens: { is: 0, means } } }),
    scenario('a/one', { it: { of: 'a/slow' }, amb: { of: 'road/ambulance' } })], { code: { ...code, at } })
  done(await session.request(TWO, { component: from, action: 'take' }))
  await session.pass(1)
  waits = true
  // Sent while nothing computes yet, and while it computes: both are answered before it is done.
  const passes = session.pass(1), early = look('/it')
  expect([(await early).time, (await look('/it')).seen]).toMatchObject([1, { variables: { tens: 1 } }])
  const order: string[] = [], note = (name: string) => (answer: Answer): void => void order.push(`${name} ${(answer as Done).time}`)
  const all = [to('set', '/amb', { parameters: { speed: 3 } }).then(note('set')), look('/amb').then(note('mine')),
    session.look(ONE, { from, component: '/it', open: true }, () => undefined).then(note('open'))]
  await session.look(TWO, { from, component: '/amb' }).then(note('other'))
  expect(order).toEqual(['other 1'])
  waits = false
  goes()
  await Promise.all([passes, ...all])
  expect(order).toEqual(['other 1', 'set 2', 'mine 2', 'open 2'])
})

test('105: an engine reads that a request held open has ended, with its last data, however it ended', async () => {
  const heard: object[] = [], rider: EngineCode = () => ({
    compute: (_to, read) => { heard.push(...read.requested.filter(one => one.component !== from).map(({ component, action, with: sent, done }) => ({ component, action, sent, done }))); return {} },
    carryOut: () => ({ done: true }) })
  const { session } = await atDesk('a/one', [definition('a/rider', means, { engine: { code: 'rider', moves: [] }, actions: { steer: { means, with: { go: { sort: 'number', means } } } } }),
    definition('a/lever', means, { actions: { push: { means, with: { go: { sort: 'number', means } } } } }),
    scenario('a/one', { it: { of: 'a/rider' }, lever: { of: 'a/lever', link: { to: 'it', as: { push: 'steer' } } } })], { code: { ...code, rider } })
  const steer = (go: number, component = '/it', open = true, until?: AbortSignal): Promise<Answer> => session.request(ONE, { from, component,
    action: component === '/it' ? 'steer' : 'push', with: { go }, once: component.slice(1), ...(open ? { open: true } : {}) }, until)
  const gone = new AbortController()
  for (const go of [1, 2]) done(await steer(go, '/it', true, gone.signal)), await session.pass(1)
  expect(heard).toEqual([])
  // Whoever held it is cut off.
  gone.abort()
  await session.pass(1)
  expect(heard).toEqual([{ component: '/it', action: 'steer', sent: { go: 2 }, done: true }])
  done(await steer(3, '/lever'))
  await session.pass(1)
  done(await steer(4, '/lever', false))
  await session.pass(1)
  expect(heard.slice(1)).toContainEqual({ component: '/it', action: 'steer', sent: { go: 4 }, done: true })
  // What is not held open the engine carried out itself, and it is not told it again.
  done(await handOf(session).to('steer', '/it', { go: 5 }))
  const { length } = heard
  await session.pass(1)
  expect(heard).toHaveLength(length)
})

test('5: what is not sent with an action is as its definition says, for the engine; the line has what was sent', async () => {
  const told: Data[] = [], heard: Data[] = [], refuses: { component: string; action: string; with: Named<Data>; from: string; done: false; why: string }[] = []
  const works: EngineCode = () => ({ compute: () => ({ refuses: refuses.splice(0) }),
    carryOut: request => { told.push(request.with); if (request.action === 'later') refuses.push({ ...request, from: request.from!, done: false, why: 'it broke' }); return { done: true, time: 9 } } })
  const hears: EngineCode = () => ({ compute: (_to, read) => { heard.push(...read.requested.filter(one => one.component !== from).map(one => one.with)); return {} } })
  const data = { hard: { is: 3, limits: [0, 5], means }, home: { is: '../far', sort: 'name', means }, note: { sort: 'text', means } }
  const { session, to, look, tryTo } = await atDesk('a/one', [definition('a/works', means, { engine: { code: 'works', moves: [] }, actions: { push: { means, with: data }, later: { means, with: data } } }),
    definition('a/hears', means, { engine: { code: 'hears', moves: [] } }), definition('a/lever', means, { actions: { pull: { means, with: { note: { is: 'pulled', means } } } } }),
    scenario('a/one', { far: { of: 'pwr/bus' }, ear: { of: 'a/hears' }, yard: { of: 'road/town', contains: { it: { of: 'a/works' } } }, lever: { of: 'a/lever', link: { to: 'yard/it', as: { pull: 'push' } } } })],
  { code: { ...code, works, hears } })
  await to('push', '/yard/it')
  await to('push', '/yard/it', { hard: 4, note: 'mine' })
  await to('push', '/yard/it', { hard: null })
  await to('pull', '/lever')
  expect(told).toEqual([{ hard: 3, home: '/far' }, { hard: 4, home: '/far', note: 'mine' }, { hard: null, home: '/far' }, { hard: 3, home: '/far', note: 'pulled' }])
  await session.pass(1)
  // Of a request that a link passed on another engine reads both: as it was requested of the one, and of the other.
  expect(heard).toEqual([...told.slice(0, 3), { note: 'pulled' }, told[3]!])
  expect([...(await look('/yard/it')).written!, ...(await look('/lever')).written!].map(line => line.with)).toEqual([{}, { hard: 4, note: 'mine' }, { hard: null }, {}])
  expect((await tryTo('push', '/yard/it', { hard: 9 })).done).toBe(false)
  const { n } = await to('later', '/yard/it')
  await session.pass(1)
  expect((await look('/yard/it')).written!.at(-1)).toMatchObject({ refuses: n, answer: { done: false, why: 'it broke' } })
})

test('92: a look waits for no engine that carries out an action, but for one that its own agent requested', async () => {
  let goes: () => void = () => undefined
  const slow: EngineCode = () => ({ compute: () => ({}), carryOut: async (_request, read) => {
    await new Promise<void>(tell => { goes = tell })
    return { done: true, variables: { [read.engine]: { tens: 5 } } } } })
  const { session, to, look } = await atDesk('a/one', [definition('a/slow', means, { engine: { code: 'slow', moves: [] }, actions: { work: { means } }, variables: { tens: { is: 0, means } } }),
    scenario('a/one', { it: { of: 'a/slow' } })], { code: { ...code, slow } })
  done(await session.request(TWO, { component: from, action: 'take' }))
  const working = to('work', '/it'), mine = look('/it'), order: string[] = []
  void mine.then(() => order.push('mine'))
  const tens = (answer: Answer): unknown => (answer as { seen?: { variables?: Named<Data> } }).seen?.variables?.tens
  expect(tens(await session.look(TWO, { from, component: '/it' }))).toBe(0)
  // One that comes in the middle of it, too.
  expect([tens(await session.look(TWO, { from, component: '/it' })), order]).toEqual([0, []])
  goes()
  expect([done(await working).now, tens(await mine)]).toEqual([{ variables: { tens: 5 } }, 5])
})

test('102: a look leaves `where` out where the variable `at` is a place on the earth, and an engine still reads it', async () => {
  const reads: unknown[] = [], drives: EngineCode = () => ({ compute: (to, read) => { reads.push(read.component('/amb')!.where); return { variables: { '/amb': { at: { lon: 11 + to, lat: 59 } } } } } })
  const { look, session } = await atDesk('a/one', [definition('a/drives', means, { engine: { code: 'drives', moves: ['road/ambulance'] } }),
    scenario('a/one', { drives: { of: 'a/drives' }, amb: { of: 'road/ambulance' }, far: { of: 'pwr/bus', at: { lon: 10, lat: 60 } } })], { code: { ...code, drives } })
  const told: Answer[] = []
  expect((await look('/far')).seen).toMatchObject({ where: { lon: 10, lat: 60 } })
  const first = (await look('/amb')).seen as Named<Data>
  expect([first.where, (first.variables as Named<Data>).at]).toEqual([undefined, { lon: 11, lat: 59 }])
  await session.look(ONE, { from, component: '/amb', open: true }, answer => void told.push(answer))
  await session.pass(1)
  expect(reads.at(-1)).toMatchObject({ lon: 11, lat: 59 })
  expect(told).toMatchObject([{ seen: { variables: { at: { lon: 12, lat: 59 } } } }])
  expect(JSON.stringify(told)).not.toContain('where')
})

const guest = definition('a/guest', means, { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], 'at most': 2 } })
test('53, 92: a look says who of those that have a role is away, and an open look is told when that changes', async () => {
  const { session, look, port } = await atDesk('a/one', [guest, scenario('a/one', { guest: { of: 'a/guest' } }, { session: { 'when left': { it: 'runs on' } } })])
  for (const agent of [TWO, ADA]) done(await session.request(agent, { component: '/guest', action: 'take' }))
  const roles: unknown[] = [], roleOf = (answer: Answer): unknown => ((answer as Done).seen as Seen | undefined)?.role
  await session.look(ONE, { from, component: '/guest', open: true }, answer => { const role = roleOf(answer); if (role !== undefined) roles.push(role) })
  await session.look(ADA, { from: '/guest', component: '/', open: true }, () => undefined)
  await session.pass(29)
  expect(roles).toEqual([])
  expect(((await look('/guest')).seen as Seen).role).not.toHaveProperty('away')
  await session.pass(1)
  expect(roles).toMatchObject([{ 'taken by': [TWO, ADA], away: [TWO] }])
  await session.look(TWO, { from: '/guest', component: '/' })
  await session.pass(1)
  expect(roles).toHaveLength(2)
  expect(roles[1]).not.toHaveProperty('away')
  // It is not written, and begins anew when the session goes on; nobody is let go.
  await session.pass(40)
  expect((await look('/guest')).seen).toMatchObject({ role: { away: [TWO] } })
  refused(await session.request(ONE, { from, component: '/guest', action: 'set', with: { role: { away: [] } } }), 'message', '"away" is not known')
  await session.rest()
  expect(JSON.stringify(await port.read('session/try-1'))).not.toContain('away')
  expect((await look('/guest')).seen).toMatchObject({ role: { 'taken by': [TWO, ADA] } })
  expect(((await look('/guest')).seen as Seen).role).not.toHaveProperty('away')
})

test('86: the list of roles offers `take` only where there is room, or the agent has the role', async () => {
  const one = definition('a/one guest', means, { role: { for: ['person'], sees: ['.'], 'at most': 1 } }), { session } = await atDesk('a/one', [one, scenario('a/one', { guest: { of: 'a/one guest' } })])
  const may = async (agent: string): Promise<unknown> => ((await session.look(agent) as Done).seen as Named<Data>[]).find(({ name }) => name === '/guest')!['may be changed']
  expect(await may(TWO)).toEqual(['take'])
  done(await session.request(ONE, { component: '/guest', action: 'take' }))
  expect([await may(TWO), await may(ONE)]).toEqual([undefined, ['take']])
})

test('53, 92: a look whose role is lost ends with how it was lost, and names no request that the role was not told', async () => {
  const bridge = definition('a/bridge', means, { role: { for: ['person'], sees: ['.'], 'when left': { it: 'let go', after: 30 } } }), desk = definition('a/desk', means, { role: { for: ['person'], sees: ['.'], changes: ['.'] } })
  const { session } = await atDesk('a/one', [bridge, desk, scenario('a/one', { boat: { of: 'road/town', contains: { bridge: { of: 'a/bridge' }, desk: { of: 'a/desk' } } } }, { session: { 'when left': { it: 'runs on' } } })])
  const loses = async (how: () => Promise<unknown>, until?: AbortSignal): Promise<unknown> => {
    let last: Answer | undefined
    done(await session.request(TWO, { component: '/boat/bridge', action: 'take' }))
    done(await session.look(TWO, { from: '/boat/bridge', component: '/boat', open: true }, answer => { last = answer }, until))
    await how()
    return refused(last!, 'role', '').why
  }
  const sends = (role: string) => () => session.request(ONE, { from: role, component: '/boat/bridge', action: 'leave', with: { who: TWO } })
  done(await session.request(ONE, { component: '/boat/desk', action: 'take' }))
  expect(await loses(() => session.request(TWO, { component: '/boat/bridge', action: 'leave' }))).toBe('You left /boat/bridge.')
  expect(await loses(sends('/boat/desk'))).toBe(`${ONE} let you go from /boat/bridge, from the role /boat/desk.`)
  // The role on the bridge does not see the instructor, and is not told of requests from there.
  expect(await loses(sends(from))).toBe('You were let go from /boat/bridge.')
  // An open look counts as one that comes: only where the role waits for nothing is one let go while it looks.
  done(await session.request(ONE, { from, component: '/boat/bridge', action: 'set', with: { role: { 'when left': { it: 'let go', after: 0 } } } }))
  expect(await loses(() => session.pass(1))).toBe('You were let go from /boat/bridge: for 0 seconds nothing came from you.')
})
