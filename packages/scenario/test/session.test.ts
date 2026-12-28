// A session in memory: a region with a plant of two components and one engine.
import { expect, test } from 'bun:test'
import { type Answer, type Done, type EngineCode, type Refused, type Seen, type Session, checkAnswer, definitionsInMemory,
  startSession } from '../src/index.ts'
import { definitions, pwr } from './plant.ts'

const ONE = 'person one', TWO = 'person two', ADA = 'ai ada', PUMP = '/plant/unit/rcp-a', UNIT = '/plant/unit'
const start = async (more: readonly object[] = [], scenario = 'site/region',
  code: { [name: string]: EngineCode } = { pwr }): Promise<{ answer: Answer; session: Session }> => {
  const started = await startSession({ definitions: definitionsInMemory([...definitions, ...more]), code, name: 'try-1', by: ONE, scenario })
  return { answer: started.answer, session: started.session! }
}
/** A session in which the one who started it has taken the instructor's desk. */
const atDesk = async (more: readonly object[] = [], scenario = 'site/region', code: { [name: string]: EngineCode } = { pwr }): Promise<Session> => {
  const { session } = await start(more, scenario, code)
  expect((await session.request(ONE, { component: '/instructor', action: 'take' })).done).toBe(true)
  return session
}
const from = '/instructor'
const seen = async (session: Session, component: string, agent = ONE, role = from): Promise<Seen> =>
  ((await session.look(agent, { from: role, component })) as Done).seen as Seen
const done = (answer: Answer): Done => { expect(answer).toMatchObject({ done: true }); return answer as Done }
const refused = (answer: Answer, because: string, words: string): Refused => {
  expect(answer).toMatchObject({ done: false, because })
  expect((answer as Refused).why).toContain(words)
  expect(checkAnswer(answer).faults).toBeUndefined()
  return answer as Refused
}
const scenario = (name: string, contains: object, more: object = {}): object =>
  ({ form: 'definition/1', name, means: 'A scenario for one test.', contains, ...more })

test('start answers with the name of the session and what a look at "/" says', async () => {
  const { answer, session } = await start()
  expect(answer).toEqual({ done: true, session: 'try-1', n: 0, time: 0, seen: { name: '/', of: 'site/region#1',
    session: { time: 0, speed: 1, 'when left': { it: 'rests', after: 30 }, 'keep writes': 'none', 'started by': ONE, 'runs at': 1,
    'first line': 1 } } })
  expect(checkAnswer(answer).faults).toBeUndefined()
  expect(session.name).toBe('try-1')
  expect(session.is).toBe('running')
})

test('with no role an agent sees the roles of the session, and who may take each', async () => {
  const { session } = await start()
  expect(done(await session.look(TWO)).seen).toEqual([
    { name: '/instructor', of: 'site/instructor#1', role: { for: ['person', 'ai'] }, 'may be changed': ['take'] }, { name: '/guest', of: 'site/guest#1', role: { for: ['ai'] } },
    { name: '/owner', of: 'site/owner#1', role: { for: ['whoever started'] } },
  ])
  refused(await session.look(TWO, { from }), 'role', 'You have not taken the role /instructor')
})

test('a look from a role gives a component in the one form, whole, with what only a session knows', async () => {
  const session = await atDesk()
  expect(await seen(session, PUMP)).toEqual({
    name: PUMP, of: 'pwr/pump#1', parameters: { capacity: 40 }, variables: { running: true, flow: 0 }, 'moved by': UNIT,
    'may be requested': ['start', 'stop', 'drive'], 'may be changed': ['set', 'keep', 'take out'],
  })
  expect(await seen(session, UNIT)).toMatchObject({ engine: { 'computed to': 0 },
    contains: { 'rcp-a': { of: 'pwr/pump#1' }, bus: { of: 'pwr/bus#1' } }, 'may be requested': ['sum'],
    'may be changed': ['set', 'keep', 'take in', 'take out'] })
  expect(await seen(session, '/')).toMatchObject({ name: '/', session: { time: 0, speed: 1 }, 'may be changed': ['set', 'keep', 'take in', 'end'] })
  expect(done(await session.look(ONE, { from })).seen).toEqual([{ name: '/', of: 'site/region#1' }])
  for (const component of [PUMP, UNIT, '/', '/instructor']) expect(checkAnswer(await session.look(ONE, { from, component })).faults).toBeUndefined()
})

test('the time runs when real seconds pass, and the engine computes up to it', async () => {
  const session = await atDesk()
  await session.pass(3)
  expect(await seen(session, PUMP)).toMatchObject({ variables: { running: true, flow: 28 } })
  expect(await seen(session, UNIT)).toMatchObject({ engine: { 'computed to': 3 } })
  expect(done(await session.look(ONE, { from, component: '/' })).time).toBe(3)
})

test('the time may run faster, slower, and stand', async () => {
  const session = await atDesk()
  expect(done(await session.request(ONE, { from, component: '/', action: 'set',
    with: { session: { speed: 2 } } }))).toMatchObject({ now: { session: { speed: 2 } }, was: { session: { speed: 1 } } })
  await session.pass(1.5)
  expect(done(await session.request(ONE, { from, component: '/', action: 'set', with: { session: { speed: 0 } } })).time).toBe(3)
  await session.pass(20)
  expect(done(await session.look(ONE, { from, component: '/' })).time).toBe(3)
  refused(await session.request(ONE, { from, component: PUMP, action: 'set', with: { session: { speed: 1 } } }), 'data',
    '"session" is set of "/" only')
})

test('a component\'s own action is carried out by the engine that moves it, and the answer says what is now so and what was', async () => {
  const session = await atDesk()
  await session.pass(2)
  const answer = done(await session.request(ONE, { from, component: PUMP, action: 'stop' }))
  expect(answer).toEqual({ done: true, told: 'Now: running false. It was true.', now: { variables: { running: false } },
    was: { variables: { running: true } }, n: 2, time: 2 })
  await session.pass(1)
  expect((await seen(session, PUMP)).variables).toEqual({ running: false, flow: 12 })
  expect(done(await session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns: 900 } })).told).toBe('Done: drive.')
})

test('an action may only tell: the answer carries data, and nothing is changed', async () => {
  const session = await atDesk()
  await session.pass(1)
  expect(done(await session.request(ONE, { from, component: UNIT, action: 'sum' }))).toMatchObject({ told: 'What its pumps move together.',
    tells: { sum: 8, pumps: 1 } })
})

test('a request is refused with why, what can be done instead, and because', async () => {
  const session = await atDesk()
  refused(await session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns: 1400 } }), 'engine',
    'its motor turns at most 1200 times a minute')
  refused(await session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns: 9000 } }), 'data', 'at most 1500 rpm')
  refused(await session.request(ONE, { from, component: PUMP, action: 'drive', with: { speed: 3 } }), 'data', '"speed" is not known; known: turns')
  expect(refused(await session.request(ONE, { from, component: PUMP, action: 'open' }), 'name',
    'offers no action "open"').instead).toBe('It offers: start, stop, drive.')
  refused(await session.request(ONE, { from, component: '/plant/unit/rcp-b', action: 'stop' }), 'name', 'There is no component /plant/unit/rcp-b')
  refused(await session.request(ONE, { from, component: '/plant/unit/bus', action: 'trip' }), 'name', 'offers no action')
  refused(await session.request(TWO, { from, component: PUMP, action: 'stop' }), 'role', 'You have not taken the role /instructor')
  expect((await seen(session, PUMP)).variables).toEqual({ running: true, flow: 0 })
})

test('set changes parameters: data that does not fit is refused, and an engine may refuse a change it cannot go on with', async () => {
  const session = await atDesk()
  expect(done(await session.request(ONE, { from, component: PUMP, action: 'set',
    with: { parameters: { capacity: 60 } } }))).toMatchObject({ now: { parameters: { capacity: 60 } }, was: { parameters: { capacity: 40 } } })
  expect(refused(await session.request(ONE, { from, component: PUMP, action: 'set', with: { parameters: { capacity: 900 } } }), 'data',
    'at least 0 and at most 100 kg/s').instead).toContain('Send data that fits')
  refused(await session.request(ONE, { from, component: PUMP, action: 'set', with: { parameters: { size: 1 } } }), 'data',
    'the parameter "size" is not known; known: capacity')
  expect(refused(await session.request(ONE, { from, component: UNIT, action: 'set', with: { parameters: { loops: 4 } } }), 'engine',
    'it has pipes for three loops').instead).toBe('Send 1, 2 or 3.')
  expect((await seen(session, UNIT)).parameters).toEqual({ loops: 2 })
  // what an answer says was so can be sent back as it is
  const back = done(await session.request(ONE, { from, component: PUMP, action: 'set', with: { parameters: { capacity: 40 } } }))
  expect((await seen(session, PUMP)).parameters).toEqual({ capacity: 40 })
  expect(back.was).toEqual({ parameters: { capacity: 60 } })
})

test('every request is written down with its answer as a line, and a look tells the lines its role may see', async () => {
  const session = await atDesk()
  await session.pass(1)
  await session.request(ONE, { from, component: PUMP, action: 'stop' })
  await session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns: 1400 } })
  const told = done(await session.look(ONE, { from, component: PUMP }))
  expect(told.n).toBe(3)
  expect(told.written).toEqual([
    { n: 2, time: 1, component: PUMP, by: ONE, from, action: 'stop', with: {},
      answer: { done: true, told: 'Now: running false. It was true.', now: { variables: { running: false } },
      was: { variables: { running: true } } } },
    { n: 3, time: 1, component: PUMP, by: ONE, from, action: 'drive', with: { turns: 1400 },
      answer: { done: false, why: 'The engine /plant/unit refuses: its motor turns at most 1200 times a minute',
      instead: 'Send 1200 or less.', because: 'engine' } },
  ])
  expect(done(await session.look(ONE, { from, component: '/', since: 2 })).written?.map(line => line.n)).toEqual([3])
  expect(done(await session.look(ONE, { from, since: 0 })).written?.map(line => line.action)).toEqual(['take', 'stop', 'drive'])
})

test('from a role only what its lists name may be seen, requested and changed, and no answer tells what is outside', async () => {
  const session = await atDesk()
  refused(await session.request(ONE, { component: '/guest', action: 'take' }), 'role', 'The role /guest is not for you: it is for ai')
  done(await session.request(ADA, { component: '/guest', action: 'take' }))
  expect((await seen(session, PUMP, ADA, '/guest'))).toMatchObject({ variables: { flow: 0 }, 'may be requested': [], 'may be changed': [] })
  const there = refused(await session.look(ADA, { from: '/guest', component: '/plant/unit/bus' }), 'role',
    'The role /guest may not see /plant/unit/bus')
  const notThere = refused(await session.look(ADA, { from: '/guest', component: '/plant/unit/nothing' }), 'role',
    'The role /guest may not see /plant/unit/nothing')
  expect(there.instead).toBe(notThere.instead)
  refused(await session.request(ADA, { from: '/guest', component: PUMP, action: 'stop' }), 'role',
    'The role /guest may not request stop of /plant/unit/rcp-a')
  refused(await session.request(ADA, { from: '/guest', component: PUMP, action: 'set', with: { parameters: { capacity: 1 } } }), 'role',
    'The role /guest may not change')
  // the guest reads the pump's lines that came from its own role, and not a request from a role it may not see
  await session.request(ONE, { from, component: PUMP, action: 'stop' })
  expect(done(await session.look(ADA, { from: '/guest', component: PUMP })).written?.map(line =>
    [line.n, line.from])).toEqual([[4, '/guest'], [5, '/guest']])
  expect(done(await session.look(ONE, { from, component: PUMP })).written?.map(line => line.n)).toEqual([4, 5, 6])
})

test('a role that does not say for whom is for whoever started the session, and an agent leaves a role', async () => {
  const session = await atDesk()
  refused(await session.request(TWO, { component: '/owner', action: 'take' }), 'role', 'it is for whoever started')
  expect(done(await session.request(ONE, { component: '/owner', action: 'take' })).told).toContain('Every request from it is written down as a line')
  expect((await seen(session, '/owner')).role).toEqual({ for: [], sees: ['.'], requests: [], changes: ['.'], 'taken by': [ONE] })
  done(await session.request(ONE, { component: '/owner', action: 'leave' }))
  refused(await session.look(ONE, { from: '/owner' }), 'role', 'You have not taken the role /owner')
  refused(await session.request(ONE, { component: PUMP, action: 'take' }), 'name', 'is no role')
})

test('a request that carries a name is carried out once, and the name belongs to that one request', async () => {
  const session = await atDesk(), stop = { from, component: PUMP, action: 'stop', once: 'one-1' }
  const first = await session.request(ONE, stop)
  await session.request(ONE, { from, component: PUMP, action: 'start' })
  expect(await session.request(ONE, stop)).toEqual(first)
  expect((await seen(session, PUMP)).variables).toMatchObject({ running: true })
  refused(await session.request(ONE, { from, component: PUMP, action: 'start', once: 'one-1' }), 'message', 'belongs to another request')
  expect(done(await session.look(ONE, { from, component: PUMP })).written).toHaveLength(2)
})

test('a message that is not understood is refused whole, and requests are carried out in the order they arrive', async () => {
  const session = await atDesk()
  refused(await session.send(ONE, { do: 'request', session: 'try-1', from, component: PUMP, action: 'stop', by: ADA }), 'message',
    'the name "by" is not known here')
  refused(await session.send(ONE, { do: 'look', session: 'another' }), 'name', 'This is the session try-1')
  refused(await session.send(ONE, { do: 'start', scenario: 'site/region' }), 'name', 'This is the session try-1')
  refused(await session.send('one', { do: 'look', session: 'try-1' }), 'server', 'does not say an agent')
  const all = await Promise.all([session.request(ONE, { from, component: PUMP, action: 'stop' }), session.pass(1),
    session.request(ONE, { from, component: PUMP, action: 'start' }), session.look(ONE, { from, component: PUMP })])
  expect([all[0].n, all[2].n, (all[3] as Done).time]).toEqual([2, 3, 1])
  expect(((all[3] as Done).seen as Seen).variables).toEqual({ running: true, flow: 0 })
})

test('a session that nobody looks at rests, and goes on with its name, its roles and its lines when an agent comes again', async () => {
  const session = await atDesk()
  await session.pass(29)
  expect(session.is).toBe('running')
  await session.pass(5)
  expect(session.is).toBe('resting')
  await session.pass(100)
  const again = done(await session.look(ONE, { from, component: PUMP }))
  expect([session.is, again.time, (again.seen as Seen).variables?.flow]).toEqual(['running', 30, 40])
  await session.pass(2)
  expect(done(await session.look(ONE, { from, since: 0 }))).toMatchObject({ time: 32, written: [{ n: 1, action: 'take' }] })
})

test('a session ends by the request end of "/", or by itself where its scenario says so, and nothing of it runs', async () => {
  const ended: string[] = []
  const code: EngineCode = async read => ({ ...(await pwr(read)), end: () => void ended.push(read.engine) } as never)
  const session = await atDesk([], 'site/region', { pwr: code })
  refused(await session.request(TWO, { component: '/', action: 'end' }), 'role', 'A session is ended by the request end of "/"')
  refused(await session.request(ONE, { from, component: PUMP, action: 'end' }), 'role', 'A session is ended by the request end of "/"')
  expect(done(await session.request(ONE, { component: '/', action: 'end' })).told).toContain('The session try-1 has ended')
  expect([session.is, ended]).toEqual(['ended', [UNIT]])
  refused(await session.look(ONE, { from, component: PUMP }), 'name', 'There is no session try-1: it has ended')
  const left = await start([scenario('site/short', { plant: { of: 'site/plant' } },
    { session: { 'when left': { it: 'ends', after: 5 } } })], 'site/short')
  await left.session.pass(6)
  expect(left.session.is).toBe('ended')
  const on = await start([scenario('site/long', { plant: { of: 'site/plant' } }, { session: { 'when left': { it: 'runs on' } } })], 'site/long')
  await on.session.pass(600)
  expect(on.session.is).toBe('running')
})

test('an engine that fails while the time runs stands, everything else goes on, and a refusal because of it says what to do', async () => {
  const breaks: EngineCode = () => ({ compute: to => { if (to > 2) throw new Error('division by zero'); return {} }, carryOut: () =>
    ({ done: true }) })
  const second = [scenario('site/two plants', { instructor: { of: 'site/instructor' }, plant: { of: 'site/plant' },
    other: { of: 'site/plant', contains: { unit: { of: 'pwr/weak unit' } } } }),
    { form: 'definition/1', name: 'pwr/weak unit', means: 'A unit whose code fails.', of: 'pwr/unit', engine: { code: 'weak' } }]
  const session = await atDesk(second, 'site/two plants', { pwr, weak: breaks })
  await session.pass(4)
  expect((await seen(session, '/other/unit')).engine).toEqual({ 'computed to': 2, stands: { time: 2, why: 'its code failed: division by zero' } })
  expect((await seen(session, '/other/unit/rcp-a'))).toMatchObject({ of: 'pwr/pump#1', 'moved by': '/other/unit', variables: { flow: 0 } })
  expect((await seen(session, PUMP)).variables).toMatchObject({ flow: 40 })
  expect(done(await session.look(ONE, { from, component: '/' })).faults).toEqual([{ component: '/other/unit',
    why: 'this engine stands since 00:00:02: its code failed: division by zero' }])
  const why = refused(await session.request(ONE, { from, component: '/other/unit/rcp-a', action: 'stop' }), 'engine',
    'The engine /other/unit stands since 00:00:02: its code failed: division by zero')
  expect(why.instead).toBe('Take the engine out, set its "of" to begin that part anew, or tell whoever gave you the task.')
  // With the scenario's day it is the hour of that day, and has the day before it once that is over.
  for (const [date, since] of [['2027-01-12T08:24:03+01:00', '08:24:05'], ['2027-01-12T23:59:57+01:00', '12 Jan 23:59:59']] as const) {
    done(await session.request(ONE, { from, component: '/', action: 'set', with: { session: { date } } }))
    expect(done(await session.look(ONE, { from, component: '/' })).faults).toEqual([{ component: '/other/unit',
      why: `this engine stands since ${since}: its code failed: division by zero` }])
    refused(await session.request(ONE, { from, component: '/other/unit/rcp-a', action: 'stop' }), 'engine', `The engine /other/unit stands since ${since}: its code`)
  }
})

test('an engine whose code the server has not got stands from the start, and so does one that refuses what it is started on', async () => {
  const session = await atDesk([], 'site/region', {})
  expect((await seen(session, UNIT)).engine).toEqual({ 'computed to': 0, stands: { time: 0, why: 'the server has not got its code "pwr"' } })
  const refuses = await atDesk([], 'site/region', { pwr: () => ({ done: false, why: 'it was written for another plant' }) })
  expect((await seen(refuses, UNIT)).engine).toEqual({ 'computed to': 0, stands: { time: 0, why: 'it was written for another plant' } })
  const gives = await atDesk([], 'site/region', { pwr: () => ({ compute: () => ({ variables: { '/instructor': { flow: 1 } } }) }) })
  expect((await seen(gives, UNIT)).engine?.stands?.why).toBe('it gave variables of /instructor, which it does not move')
})

test('an engine takes a role in the scenario it is in, and requests from it as an agent does; it reads what was requested, and the role, not the agent', async () => {
  const read: object[] = []
  // A guard that stops a pump once its flow has reached 16, and reads every request of the plant.
  const guard: EngineCode = () => ({
    compute: (_to, r) => {
      read.push(...r.requested)
      const taken = r.component('/plant/desk')?.taken === true, flow = r.component('/plant/unit/rcp-a')?.variables.flow as number
      return { requests: !taken ? [{ component: '/plant/desk', action: 'take' }] : flow >= 16 && flow < 24
        ? [{ from: '/plant/desk', component: '/plant/unit/rcp-a', action: 'stop' }] : [] }
    },
  })
  const more = [
    { form: 'definition/1', name: 'site/guard', means: 'It stops a pump that moves too much.', engine: { code: 'guard', moves: [] } },
    { form: 'definition/1', name: 'site/desk', means: 'The desk of the guard.', role: { for: ['engine'], sees: ['unit'], requests: ['unit'] } },
    { form: 'definition/1', name: 'site/guarded plant', means: 'A plant with a guard.', of: 'site/plant',
      contains: { guard: { of: 'site/guard' }, desk: { of: 'site/desk' } } },
    scenario('site/guarded', { instructor: { of: 'site/instructor' }, plant: { of: 'site/guarded plant' } }),
  ]
  const session = await atDesk(more, 'site/guarded', { pwr, guard })
  expect((await seen(session, '/plant/desk')).role?.['taken by']).toEqual(['engine /plant/guard'])
  await session.request(ONE, { from, component: PUMP, action: 'drive', with: { turns: 100 } })
  await session.pass(6)
  // each engine reads the variables as they were before: the guard reads 16 one step after the pump has it
  expect(done(await session.look(ONE, { from, component: PUMP })).written).toMatchObject([
    { n: 3, action: 'drive', by: ONE, from }, { n: 4, time: 3, by: 'engine /plant/guard', from: '/plant/desk', action: 'stop',
      answer: { done: true } }])
  expect(read).toEqual([
    { component: '/plant/desk', action: 'take', with: {}, done: true }, { component: '/plant/unit/rcp-a', action: 'drive',
      with: { turns: 100 }, done: true, from },
    { component: '/plant/unit/rcp-a', action: 'stop', with: {}, done: true, from: '/plant/desk' },
  ])
})

test('an agent is let go from a role that says so, after so many real seconds with no look and no request from that role', async () => {
  const watch = { form: 'definition/1', name: 'site/watch', means: 'A chair that is given up when nobody sits on it.',
    role: { for: ['person'], sees: ['plant'], 'when left': { it: 'let go', after: 30 } } }
  const session = await atDesk([watch, scenario('site/watched',
    { instructor: { of: 'site/instructor' }, watch: { of: 'site/watch' }, plant: { of: 'site/plant' } },
    { session: { 'when left': { it: 'runs on' } } })], 'site/watched')
  done(await session.request(TWO, { component: '/watch', action: 'take' }))
  await session.pass(20)
  done(await session.look(TWO, { from: '/watch', component: PUMP }))
  await session.pass(20)
  expect((await seen(session, '/watch')).role).toMatchObject({ 'when left': { it: 'let go', after: 30 }, 'taken by': [TWO] })
  await session.pass(30)
  expect((await seen(session, '/watch')).role?.['taken by']).toEqual([])
  refused(await session.look(TWO, { from: '/watch', component: PUMP }), 'role', 'You have not taken the role /watch')
  // a role that says nothing of it is had until its agent leaves or the session ends
  await session.pass(600)
  expect((await seen(session, '/instructor')).role?.['taken by']).toEqual([ONE])
})

test('an engine is given the files its definition names, and no others', async () => {
  const reads: EngineCode = async read => {
    const table = await read.file('tables.bin')
    return { compute: async (_to, r) =>
      ({ variables: { [r.engine]: { first: table[0]!, ...(r.computedTo >= 1 ? { second: (await r.file('other.bin'))[0]! } : {}) } } }) }
  }
  const more = [{ form: 'definition/1', name: 'site/reader', means: 'It reads a table.',
    engine: { code: 'reads', moves: [], files: [{ file: 'tables.bin', checksum: 'sha256:9f2c' }] },
    variables: { first: { is: 0, means: 'the first number of its table' }, second: { is: 0, means: 'a number it cannot have' } } },
    scenario('site/reading', { instructor: { of: 'site/instructor' }, reader: { of: 'site/reader' } })]
  const given: object[] = [], files = (file: object): Uint8Array => { given.push(file); return new Uint8Array([42]) }
  const started = await startSession({ definitions: definitionsInMemory([...definitions, ...more]), code: { reads }, files, name: 'try-1',
    by: ONE, scenario: 'site/reading' }), session = started.session!
  await session.request(ONE, { component: '/instructor', action: 'take' })
  expect(given).toEqual([{ file: 'tables.bin', checksum: 'sha256:9f2c' }])
  expect(await seen(session, '/reader')).toMatchObject({ variables: { first: 42, second: 0 }, engine: { 'computed to': 0 } })
  await session.pass(2)
  expect((await seen(session, '/reader')).engine?.stands).toEqual({ time: 1, why: 'its code failed: its definition names no file "other.bin"' })
  const none = await atDesk(more, 'site/reading', { reads })
  expect((await seen(none, '/reader')).engine?.stands?.why).toBe('its code failed: no way was given to read its file "tables.bin"')
})

test('before a session rests or ends, only an engine that has not yet read everything requested computes once more', async () => {
  const computed: number[] = []
  const counts: EngineCode = async read => { const engine = await pwr(read); return 'compute' in engine
    ? { ...engine, compute: (to, r) => { computed.push(r.requested.length); return engine.compute(to, r) } } : engine }
  const session = await atDesk([], 'site/region', { pwr: counts })
  await session.pass(30)
  expect([session.is, computed.length, computed.slice(0, 2)]).toEqual(['resting', 31, [0, 0]])
  done(await session.request(ONE, { from, component: PUMP, action: 'stop' }))
  done(await session.request(ONE, { component: '/', action: 'end' }))
  // what an engine carried out itself it has read: it does not compute once more
  expect(computed.slice(31)).toEqual([])
})

test('a scenario that cannot start is refused with every fault at once', async () => {
  const twice = { form: 'definition/1', name: 'pwr/second unit', means: 'Another engine for pumps.', engine: { code: 'pwr', moves: ['pwr/pump'] } }
  const faulty = scenario('site/faulty', {
    a: { of: 'pwr/unit' }, b: { of: 'pwr/second unit' }, loose: { of: 'pwr/pump', parameters: { capacity: 900, size: 1 } },
      gone: { of: 'pwr/turbine' }, more: { parameters: { loops: 1 } },
    self: { of: 'site/faulty' }, wrong: { of: 'pwr/unit', contains: { desk: { of: 'site/instructor' } } },
  })
  const { answer } = await start([twice, faulty], 'site/faulty')
  expect(refused(answer, 'data', 'The scenario site/faulty does not start').faults).toEqual([
    { component: '/loose', why: 'capacity: 900 is outside its limits: it is at least 0 and at most 100 kg/s' },
    { component: '/loose', why: 'it says "size" under parameters, and its definition has no such name' },
    { component: '/gone', why: 'there is no definition pwr/turbine' },
    { component: '/more', why: 'it is a component more than its definition contains, and says no "of"' },
    { component: '/self', why: 'the scenario site/faulty contains itself' },
    { component: '/wrong/desk', why: '/wrong takes only pwr/pump, pwr/bus' },
    { component: '/loose', why: 'two engines are equally near to it, and both move it: /a and /b and /wrong' },
  ])
  refused((await start([], 'site/nowhere')).answer, 'name', 'there is no definition site/nowhere')
  const circle = [{ form: 'definition/1', name: 'a/one', means: 'm', of: 'a/two' }, { form: 'definition/1', name: 'a/two', means: 'm', of: 'a/one' }]
  refused((await start(circle, 'a/one')).answer, 'name', 'the definition a/one is of itself')
  const adds = [{ form: 'definition/1', name: 'pwr/big pump', means: 'A larger pump.', of: 'pwr/pump',
    variables: { capacity: { is: 0, means: 'how warm it is' } } }, scenario('site/big', { p: { of: 'pwr/big pump' } })]
  refused((await start(adds, 'site/big')).answer, 'name', 'the definition pwr/big pump, with what it has of pwr/pump, uses a name twice: capacity')
  expect((await startSession({ definitions: definitionsInMemory(definitions), name: 'Try 1', by: ONE,
    scenario: 'site/region' })).answer).toMatchObject({ done: false, because: 'name' })
})

test('a scenario starts with a link that leads nowhere and a place with nothing there, and tells them as faults', async () => {
  const room = [
    { form: 'definition/1', name: 'room/indicator', means: 'It shows one number.',
      parameters: { label: { sort: 'text', means: 'what stands on it' } } },
    { form: 'definition/1', name: 'site/operator', means: 'A desk.', role: { for: ['person'], sees: ['plant', 'yard'], requests: ['plant'] } },
    scenario('site/with room', { operator: { of: 'site/operator' }, plant: { of: 'site/plant' },
      'flow-a': { of: 'room/indicator', parameters: { label: 'RCP A flow' }, link: { to: 'plant/unit/rcp-x', as: { shows: 'flow' } } } }),
  ]
  const { answer, session } = await start(room, 'site/with room')
  expect(done(answer).faults).toEqual([
    { component: '/operator', why: '"yard" in its list "sees" names a place with nothing there' },
    { component: '/flow-a', why: 'its link leads to plant/unit/rcp-x, and no component is there' },
  ])
  done(await session.request(ONE, { component: '/operator', action: 'take' }))
  refused(await session.look(ONE, { from: '/operator', component: '/flow-a' }), 'role', 'may not see /flow-a')
})

test('started from a scenario that says the time and the variables a look tells, a session goes on as the one they are from', async () => {
  const one = await atDesk(), all = async (session: Session) => Promise.all([UNIT, PUMP].map(async name => (await seen(session, name)).variables!))
  // The flow is on its way from 0 to 40, and between two inner steps of its engine.
  await one.pass(2.5)
  const [unit, pump] = await all(one)
  expect(pump!.flow).toBeGreaterThan(20); expect(pump!.flow).toBeLessThan(30); expect(unit!['left over']).toBeGreaterThan(0)
  const other = await atDesk([scenario('site/later', { plant: { contains: { unit: { variables: unit, contains: { 'rcp-a': { variables: pump } } } } } },
    { of: 'site/region', session: { time: 2.5 } })], 'site/later')
  expect((await other.look(ONE, { from, component: PUMP }) as Done).time).toBe(2.5)
  expect(await all(other)).toEqual([unit!, pump!])
  for (const seconds of [0.5, 1, 5]) { await one.pass(seconds); await other.pass(seconds); expect(await all(other)).toEqual(await all(one)) }
})

test('a definition written again gets the next number, and a definition that is of another says only what differs', async () => {
  const again = { form: 'definition/1', name: 'pwr/pump', means: 'A pump of the plant, mended.',
    parameters: { capacity: { is: 50, limits: [0, 120], means: 'what it moves while it runs' } },
    variables: { running: { is: false, means: 'whether it runs' }, flow: { is: 0, means: 'what it moves now' } },
      actions: { start: { means: 'start it' } } }
  const large = { form: 'definition/1', name: 'pwr/large pump', means: 'A larger pump.', of: 'pwr/pump#1',
    parameters: { capacity: { is: 80, limits: [0, 100], means: 'what it moves while it runs' } } }
  const mixed = scenario('site/mixed', { instructor: { of: 'site/instructor' },
    unit: { of: 'pwr/unit', contains: { 'rcp-a': { of: 'pwr/pump#1' }, 'rcp-b': { of: 'pwr/large pump' }, 'rcp-c': { of: 'pwr/pump' },
    bus: null } } })
  const session = await atDesk([again, large, mixed], 'site/mixed')
  expect(await seen(session, '/unit')).toMatchObject({ contains: { 'rcp-a': { of: 'pwr/pump#1' }, 'rcp-b': { of: 'pwr/large pump#1' },
    'rcp-c': { of: 'pwr/pump#2' } } })
  expect(await seen(session, '/unit/rcp-b')).toMatchObject({ parameters: { capacity: 80 }, variables: { running: true },
    'moved by': '/unit', 'may be requested': ['start', 'stop', 'drive'] })
  expect(await seen(session, '/unit/rcp-c')).toMatchObject({ parameters: { capacity: 50 }, variables: { running: false },
    'may be requested': ['start'] })
  refused(await session.look(ONE, { from, component: '/unit/bus' }), 'name', 'There is no component /unit/bus')
})
