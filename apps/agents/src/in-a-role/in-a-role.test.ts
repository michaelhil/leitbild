// What wakes an AI in a role, how often, and what it does at rest: in a session held here in memory, with a scripted mind and a clock
// the test moves. The whole way, with the real servers, is `packages/integration-tests/tests/ai-in-a-role.test.ts`.
import { expect, test } from 'bun:test'
import { type Answer, type Definition, type EngineCode, type Line, type Proven, definitionsInMemory, startSession } from '@leitbild/scenario'
import { type LetIn, createAIs } from './all.ts'
import { createAsking } from './asking.ts'
import { LIMITS, type Limits } from './limits.ts'
import type { MindGiven } from './mind.ts'
import { createCauses, wakes } from './waking.ts'
import type { Way } from './way.ts'

const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'For a test.', ...more })
const hall = [
  definition('try/lamp', { actions: { shine: { means: 'It shines.', with: { how: { is: 1, means: 'how bright' } } } }, variables: { how: { is: 0, means: 'how bright' } }, engine: { code: 'lamp', moves: [] } }),
  definition('try/wire', { actions: { say: { means: 'It says it.', with: { words: { is: '', means: 'the words' } } } }, variables: { words: { is: '', means: 'the last words' } }, engine: { code: 'wire', moves: [] } }),
  definition('try/clerk', { role: { for: ['person', 'ai'], sees: ['wire', 'lamp', 'desk'], requests: ['wire', 'lamp'], 'at most': 1 } }),
  definition('try/desk', { role: { for: ['person'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  definition('try/hall', {
    session: { speed: 1, 'when left': { it: 'rests', after: 30 } },
    contains: { lamp: { of: 'try/lamp' }, wire: { of: 'try/wire' }, clerk: { of: 'try/clerk' }, second: { of: 'try/clerk' }, desk: { of: 'try/desk' } },
  }),
]
const codes: Record<string, EngineCode> = {
  lamp: () => ({ compute: () => ({}), carryOut: ({ with: sent, component }) => ({ done: true, variables: { [component]: { how: sent.how ?? 0 } } }) }),
  wire: () => ({ compute: () => ({}), carryOut: ({ with: sent, component }) => ({ done: true, variables: { [component]: { words: sent.words ?? '' } }, writes: { [component]: { words: sent.words ?? '' } } }) }),
}
const one: Proven = { name: 'one', sort: 'person' }
/** An agent as the session is told of it. */
const asAgent = (who: Proven) => (who.sort === 'ai' ? { agent: `ai ${who.name}`, for: who.for } : `person ${who.name}`)
/** Everything that is under way has come to its end: only turns of the program, no time. */
const settled = async (): Promise<void> => { for (let i = 0; i < 40; i += 1) await new Promise(done => setImmediate(done)) }

type Turn = { readonly name: string; readonly from: string; readonly told: string }
/** `does`: what the script requests in a turn. */
const begin = async (does: (turn: Turn, given: MindGiven) => Promise<unknown> = async () => undefined, limits: Partial<Limits> = {}) => {
  const started = await startSession({ name: 'hall-1', scenario: 'try/hall', by: asAgent(one), definitions: definitionsInMemory(hall), code: codes })
  if (started.session === undefined) throw new Error(JSON.stringify(started))
  const { session } = started, turns: Turn[] = [], openNow = { looks: 0 }
  let now = 0, waits: { readonly at: number; readonly does: () => void }[] = []
  const wayOf = (who: Proven, agent = asAgent(who)): Way => ({
    send: async message => {
      const sent = message as { readonly do: string; readonly session?: string }
      if (sent.do === 'look' && sent.session === undefined) { const listed = session.listed(agent); return { done: true, seen: listed === undefined ? [] : [listed] } as unknown as Answer }
      return session.send(agent, message)
    },
    open: (message, told) => {
      const closes = new AbortController()
      openNow.looks += 1
      const gives = (answer: Answer): void => { if (!closes.signal.aborted) told(answer) }
      void session.send(agent, message, gives, closes.signal).then(gives)
      return () => { if (!closes.signal.aborted) openNow.looks -= 1; closes.abort() }
    },
  })
  const ais = createAIs({
    clock: { now: () => now, after: (seconds, act) => { const wait = { at: now + seconds, does: act }; waits.push(wait); return () => { waits = waits.filter(other => other !== wait) } } },
    limits: { ...LIMITS, ...limits }, tell: () => undefined,
    makeMind: given => ({ close: () => undefined, wake: async (from, told) => { const turn = { name: given.name, from, told }; turns.push(turn); await does(turn, given); return { said: 'Done.' } } }),
  })
  const person = { name: 'one', way: wayOf(one) }
  const letIn = async (name: string): Promise<LetIn> => { const who = { name: `${name} for one`, sort: 'ai', for: 'one' } as const; return { who, way: wayOf(who), until: now + 86_400 } }
  const request = (component: string, action: string, sent: object = {}, from: string | undefined = '/desk'): Promise<Answer> => session.request(asAgent(one), { component, action, from, with: sent } as never)
  expect(await session.request(asAgent(one), { component: '/desk', action: 'take' })).toMatchObject({ done: true })
  return {
    session, ais, turns, openNow, person, letIn, request,
    askIn: (name: string, role: string, task?: string) => ais.askIn(person, () => letIn(name), { session: 'hall-1', role, ...(task === undefined ? {} : { task }) }),
    /** Real seconds pass, for the session and for whoever runs the AIs. */
    pass: async (seconds: number, step = 1): Promise<void> => {
      for (let passed = 0; passed < seconds; passed += step) {
        now += step
        await session.pass(step)
        for (const wait of waits.filter(({ at }) => at <= now)) { waits = waits.filter(other => other !== wait); wait.does() }
        await settled()
        await ais.tick()
        await settled()
      }
    },
  }
}
const says = (given: MindGiven, words: string, role = '/clerk'): Promise<Answer> => given.send({ do: 'request', session: 'hall-1', from: role, component: '/wire', action: 'say', with: { words } } as never)

test('it is woken by what is said and by what others do where it may do it too; its own words and the passing of time ask no model', async () => {
  const { turns, askIn, request, pass, ais, session } = await begin(async ({ told }, given) => { if (told.includes('hello')) await says(given, 'I am here') })
  expect(await askIn('ada', '/clerk')).toMatchObject({ name: 'ada for one', is: 'listening', turns: 0 })
  await pass(120)
  expect(turns).toEqual([])
  await request('/wire', 'say', { words: 'hello' })
  await pass(3)
  expect(turns).toHaveLength(1)
  expect(turns[0]!.told).toContain('"words":"hello"')
  // It heard its own answer, and that did not wake it.
  await pass(60)
  expect(turns).toHaveLength(1)
  await request('/lamp', 'shine', { how: 3 })
  await request('/lamp', 'shine', { how: 4 })
  await pass(3)
  // Both together are one turn, and its own words are not given to it again.
  expect(turns).toHaveLength(2)
  expect(turns[1]!.told).toContain('"how":4')
  expect(turns[1]!.told).not.toContain('I am here')
  expect(await ais.sendOut('one', 'hall-1', 'ada for one')).toMatchObject({ is: 'out', why: 'person one sent it out' })
  expect(session.listed('ai ada for one')).toBeUndefined()
  await request('/wire', 'say', { words: 'hello' })
  await pass(3)
  expect(turns).toHaveLength(2)
})

test('two AIs do not answer each other without end, and a person wakes them again', async () => {
  const { turns, askIn, request, pass } = await begin(async (turn, given) => { await says(given, `again ${turns.length}`, turn.name.startsWith('ada') ? '/clerk' : '/second') })
  await askIn('ada', '/clerk')
  await askIn('bob', '/second')
  await request('/wire', 'say', { words: 'talk to each other' })
  await pass(60)
  const before = turns.length
  expect(before).toBeLessThanOrEqual(2 * (1 + LIMITS.inARow))
  expect(before).toBeGreaterThan(2)
  await pass(120)
  expect(turns).toHaveLength(before)
  await request('/wire', 'say', { words: 'go on' })
  await pass(5)
  expect(turns.length).toBeGreaterThan(before)
})

test('left by everybody else the session rests with the AI in it, and it goes on when somebody comes', async () => {
  const { turns, askIn, request, pass, session, openNow, ais } = await begin()
  await askIn('ada', '/clerk')
  expect(openNow.looks).toBeGreaterThan(0)
  await pass(LIMITS.quiet + 5, 5)
  expect([openNow.looks, ais.of('one')[0]!.is]).toEqual([0, 'dozing'])
  await pass(60, 5)
  expect(session.is).toBe('resting')
  await pass(300, 5)
  expect([session.is, turns.length]).toEqual(['resting', 0])
  // What is said before it listens again is not missed.
  await request('/wire', 'say', { words: 'good morning' })
  await pass(LIMITS.looksAgain + 5, 1)
  expect(turns).toHaveLength(1)
  expect(turns[0]!.told).toContain('good morning')
})

test('let go by somebody else, or with its session ended, it is out and stays out', async () => {
  const { askIn, request, pass, ais, session, openNow } = await begin()
  await askIn('ada', '/clerk')
  expect(await request('/clerk', 'leave', { who: 'ai ada for one' })).toMatchObject({ done: true })
  await pass(LIMITS.looksAgain + 2)
  expect(ais.of('one')).toMatchObject([{ is: 'out' }])
  expect(openNow.looks).toBe(0)
  expect(session.listed('ai ada for one')).toBeUndefined()
  // Asked in again it comes with a clean start, and goes with the session.
  expect(await askIn('ada', '/clerk')).toMatchObject({ is: 'listening' })
  await request('/', 'end')
  await pass(2)
  expect(ais.of('one').map(({ is }) => is)).toEqual(['out', 'out'])
})

test('a turn that sends without end is stopped, and what comes too often waits', async () => {
  const answers: Answer[] = [], { askIn, pass, request, turns } = await begin(async ({ told }, given) => {
    if (told === 'send') for (let i = 0; i < 5; i += 1) answers.push(await given.send({ do: 'look', session: 'hall-1', from: '/clerk' } as never))
  }, { sends: 3, turns: 2, 'turns in': 100 })
  await askIn('ada', '/clerk', 'send')
  await settled()
  expect(turns[0]).toMatchObject({ from: 'person one', told: 'send' })
  expect(answers.map(({ done }) => done)).toEqual([true, true, true, false, false])
  for (const words of ['a', 'b', 'c']) { await request('/wire', 'say', { words }); await pass(3) }
  expect(turns).toHaveLength(2)
  await pass(100)
  expect(turns).toHaveLength(3)
  expect(turns[2]!.told).toContain('"words":"b"')
  expect(turns[2]!.told).toContain('"words":"c"')
})

test('which lines wake it, by what they say and by no name', () => {
  const causes = createCauses(), me = 'ai ada for one', line = (more: object): Line => ({ n: 9, time: 1, component: '/a', ...more }) as Line
  const does = (more: object, may = true): boolean => { const it = line(more); return wakes(it, me, causes.of(it), () => may) }
  const done = { action: 'steer', answer: { done: true } }
  expect(does({ variables: { words: 'hi' } })).toBe(true)
  causes.note({ n: 10, time: 1, component: '/a', by: me })
  causes.note({ n: 8, time: 1, component: '/a', by: me })
  expect(does({ variables: { words: 'hi' } })).toBe(false)
  expect(does({ component: '/b', variables: { words: 'hi' } })).toBe(true)
  // An alarm that came just before its own request is not of that request: its time is an earlier one.
  expect(does({ time: 0, variables: { words: 'hi' } })).toBe(true)
  expect(does({ ...done, by: 'person one' })).toBe(true)
  expect(does({ ...done, by: 'person one' }, false)).toBe(false)
  expect(does({ ...done, by: 'engine /guide' })).toBe(false)
  expect(does({ ...done, by: me })).toBe(false)
  expect(does({ ...done, by: 'person one', tried: true })).toBe(false)
  expect(does({ action: 'steer', by: 'person one', answer: { done: false } })).toBe(false)
  expect(does({ action: 'take', by: 'person one', answer: { done: true } })).toBe(false)
  expect(does({ action: 'steer', refuses: 8, answer: { done: false } })).toBe(true)
})

test('only a person asks an AI in, into a session in which they are, and sees and sends out only their own', async () => {
  const { ais, person, letIn, askIn } = await begin()
  const asks = (who: Proven, method: string, sent?: object) => createAsking({
    ais, whoIs: async () => who as never, letIn: name => letIn(name), wayOf: () => (who.name === 'one' ? person.way : { ...person.way, send: async () => ({ done: true, seen: [] }) }),
  })(new Request('http://here/ais', { method, headers: { authorization: 'Bearer x' }, ...(sent === undefined ? {} : { body: JSON.stringify(sent) }) }))
  const sent = { session: 'hall-1', role: '/clerk', name: 'ada' }, two: Proven = { name: 'two', sort: 'person' }
  expect((await asks({ name: 'eve for one', sort: 'ai', for: 'one' }, 'POST', sent))!.status).toBe(403)
  expect((await asks(two, 'POST', sent))!.status).toBe(409)
  expect((await asks(one, 'POST', { ...sent, more: 'x' }))!.status).toBe(400)
  expect(await (await asks(one, 'POST', sent))!.json()).toMatchObject({ done: true, ai: { name: 'ada for one', role: '/clerk' } })
  expect(await askIn('bob', '/desk')).toMatchObject({ done: false, because: 'role' })
  expect(await (await asks(two, 'GET'))!.json()).toEqual({ done: true, ais: [] })
  expect((await asks(two, 'DELETE', { session: 'hall-1', name: 'ada for one' }))!.status).toBe(409)
  expect(await (await asks(one, 'DELETE', { session: 'hall-1', name: 'ada for one' }))!.json()).toMatchObject({ ai: { is: 'out' } })
})
