// The nets in a session in memory: three desks and a truck, a radio channel and a telephone line. Each role reads the nets its lists
// name and speaks on those it is connected with; a role that sees the net and not the desk of who speaks is told the words all the same.
import { expect, test } from 'bun:test'
import { type Answer, type Data, type Done, type Line, type Named, type Use, checkEngine, definitionsInMemory, isRefusal, readOf, startSession } from '@leitbild/scenario'
import { engine as moment } from '../moment/engine.ts'
import { engine as net } from './engine.ts'
import { spoken } from './spoken.ts'

const folder = Bun.fileURLToPath(new URL('..', import.meta.url))
const onDisk: unknown[] = await Promise.all(['net/definitions/net', 'net/definitions/radio', 'moment/definitions/card', 'moment/definitions/desk', 'moment/definitions/moment', 'moment/definitions/moments', '../scenarios/shared/definitions/people/desk'].map(file => Bun.file(`${folder}${file}.json`).json()))
const desk = (label: string, nets: readonly string[], more: object = {}) => ({ of: 'people/desk', parameters: { label }, role: { sees: nets, requests: nets, changes: [] }, ...more })
const contains = {
  control: desk('Control', ['channel', 'line']),
  harbour: desk('Harbour', ['line']),
  truck: { of: 'try/truck', parameters: { label: 'Truck 1' }, contains: { cab: { of: 'people/desk', role: { for: ['person', 'ai'], sees: ['../channel'], requests: ['../channel'], changes: [] } } } },
  leader: { of: 'people/desk' },
  channel: { of: 'talk/radio', parameters: { label: 'Channel 1' }, connected: ['control', 'truck', 'engine-desk'] },
  line: { of: 'talk/net', parameters: { label: 'Line to the harbour' }, connected: ['control', 'harbour', 'desk of the check'] },
  'engine-desk': { of: 'tools/desk' },
  tent: { of: 'try/truck', contains: { bell: { of: 'talk/net', parameters: { label: 'The bell' }, connected: ['../control'] } } },
  moments: { of: 'tools/moments', parameters: { role: 'engine-desk' }, contains: { call: { of: 'tools/moment', parameters: { time: 60, component: '../channel', action: 'say', with: { words: 'All units, wind from the south.' } } } } },
}
const definitions = () => definitionsInMemory([...onDisk,
  { form: 'definition/1', name: 'try/truck', means: 'A truck.', parameters: { label: { sort: 'text', means: 'what it is called' } }, contains: {} },
  { form: 'definition/1', name: 'try/talk', means: 'Three desks, a truck and two nets.', session: { 'when left': { it: 'runs on' } }, contains },
])
const code = { net, moment }

const start = async (from = definitions(), scenario = 'try/talk') => {
  const { session, answer } = await startSession({ definitions: from, code, name: 'try-1', by: 'person one', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  const take = (agent: string, component: string) => session.request(agent, { component, action: 'take' })
  const say = (agent: string, role: string, component: string, words: string, more: object = {}) => session.request(agent, { from: role, component, action: 'say', with: { words }, ...more })
  /** What an agent reads of a net from a role: who spoke, and the words; or why it may not. */
  const reads = async (agent: string, role: string, component: string) => {
    const answer = await session.look(agent, { from: role, component, since: 0 })
    return answer.done ? spoken(answer.written ?? [], component).map(({ by, words }) => `${by}: ${words}`) : answer.because
  }
  const at = async (component: string): Promise<Named<Data>> => ((await session.look('person one', { from: '/leader', component })) as unknown as { seen: { variables: Named<Data> } }).seen.variables
  await take('person one', '/leader')
  return { session, take, say, reads, at }
}

test('two persons and an AI speak in one session, and each reads only the nets its role names', async () => {
  const { take, say, reads, session } = await start()
  for (const [agent, role] of [['person one', '/control'], ['person two', '/harbour'], ['ai ada', '/truck/cab']] as const) expect(await take(agent, role)).toMatchObject({ done: true })
  expect(await say('person one', '/control', '/channel', 'Truck 1, go to the harbour')).toMatchObject({ done: true, told: 'Said on "Channel 1" as "Control". Somebody is there at: "Truck 1".' })
  await session.pass(3)
  expect(await say('ai ada', '/truck/cab', '/channel', 'Control, we go to the harbour')).toMatchObject({ done: true })
  expect(await say('person one', '/control', '/line', 'A truck is on its way')).toMatchObject({ done: true })
  expect(await say('person two', '/harbour', '/line', 'The gate is open')).toMatchObject({ done: true })
  const channel = ['Control: Truck 1, go to the harbour', 'Truck 1: Control, we go to the harbour'], line = ['Control: A truck is on its way', 'Harbour: The gate is open']
  expect([await reads('person one', '/control', '/channel'), await reads('ai ada', '/truck/cab', '/channel')]).toEqual([channel, channel])
  expect([await reads('person one', '/control', '/line'), await reads('person two', '/harbour', '/line')]).toEqual([line, line])
  expect([await reads('person two', '/harbour', '/channel'), await reads('ai ada', '/truck/cab', '/line')]).toEqual(['role', 'role'])
  expect(await say('person two', '/harbour', '/channel', 'Can you hear me?')).toMatchObject({ done: false, because: 'role' })
  // The cab may not see the desk of Control: it is told the words, and neither the desk nor who sits at it.
  const heard = await session.look('ai ada', { from: '/truck/cab', component: '/channel' })
  expect(heard).toMatchObject({ seen: { variables: { 'on it': ['Control', 'Truck 1', 'engine-desk'], there: ['Control', 'Truck 1'], by: 'Truck 1' } } })
  expect(JSON.stringify(heard)).not.toMatch(/person one|\/control/)
})

test('whoever holds a look at a net open is told what is said as it is said', async () => {
  const { take, say, session } = await start(), told: Answer[] = [], ends = new AbortController()
  await take('person one', '/control'); await take('person two', '/harbour')
  await session.look('person two', { from: '/harbour', component: '/line', open: true }, answer => told.push(answer), ends.signal)
  await say('person one', '/control', '/line', 'Is the gate open?')
  expect(told.flatMap(answer => (answer as Done).written ?? [])).toMatchObject([{ component: '/line', variables: { by: 'Control', words: 'Is the gate open?' } }])
  ends.abort()
})

test('who is not connected, says nothing or only tries leaves no words', async () => {
  const { take, say, reads, at } = await start()
  await take('person one', '/control')
  // The leader sees every net and is on none.
  expect(await say('person one', '/leader', '/line', 'Hello')).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('connected') })
  expect(await say('person one', '/control', '/line', '  ')).toMatchObject({ done: false, because: 'engine' })
  expect(await say('person one', '/control', '/line', 'Hello', { tried: true })).toMatchObject({ done: true, now: { variables: { words: 'Hello' } } })
  expect(await reads('person one', '/leader', '/line')).toEqual([])
  expect((await at('/line')).words).toBeUndefined()
})

test('one speaks at a time on a radio channel, a telephone line is never busy, and a moment speaks too', async () => {
  const { take, say, at, reads, session } = await start()
  await take('person one', '/control'); await take('ai ada', '/truck/cab'); await take('person two', '/harbour')
  expect(await say('person one', '/control', '/channel', 'one two three four five')).toMatchObject({ done: true, now: { variables: { 'free at': 2 } } })
  expect(await say('ai ada', '/truck/cab', '/channel', 'Control?')).toMatchObject({ done: false, why: expect.stringContaining('"Control" is speaking until time 2'), instead: 'Say it again from then on.' })
  // Who speaks may go on.
  expect(await say('person one', '/control', '/channel', 'six seven eight nine ten')).toMatchObject({ now: { variables: { 'free at': 4 } } })
  await session.pass(5)
  expect((await at('/channel'))['free at'] ?? null).toBeNull()
  expect(await say('ai ada', '/truck/cab', '/channel', 'Control?')).toMatchObject({ done: true })
  expect(await say('person one', '/control', '/line', 'Hello')).toMatchObject({ done: true })
  expect(await say('person two', '/harbour', '/line', 'Hello')).toMatchObject({ done: true })
  await session.pass(60)
  expect((await reads('ai ada', '/truck/cab', '/channel') as string[]).at(-1)).toBe('engine-desk: All units, wind from the south.')
})

test('a net follows who is connected and who is there', async () => {
  const { take, at, session } = await start()
  expect(await at('/line')).toMatchObject({ 'on it': ['Control', 'Harbour', 'desk of the check'], there: [] })
  await take('person two', '/harbour'); await take('person one', '/control')
  await session.pass(1)
  expect((await at('/line')).there).toEqual(['Control', 'Harbour'])
  // One further in names who is connected from outside.
  expect(await at('/tent/bell')).toMatchObject({ 'on it': ['Control'], there: ['Control'] })
  expect(await session.request('person one', { from: '/leader', component: '/line', action: 'set', with: { connected: ['control'] } })).toMatchObject({ done: true })
  await session.pass(1)
  expect(await at('/line')).toMatchObject({ 'on it': ['Control'], there: ['Control'] })
})

test('what was said is kept with the lines, and left out without them', async () => {
  const held = definitions(), { take, say, session } = await start(held)
  await take('person one', '/control')
  await say('person one', '/control', '/line', 'Before it was kept')
  for (const [as, written] of [['with', 'all'], ['less', 'none']] as const) expect(await session.request('person one', { from: '/leader', component: '/', action: 'keep', with: { as: `agent/one/${as}`, means: 'Kept.', written } })).toMatchObject({ done: true })
  const lines = async (name: string): Promise<readonly Line[] | undefined> => ((await held.read(name))!.contains!.line as Use).written
  expect(await lines('agent/one/with')).toMatchObject([{ variables: { by: 'Control', words: 'Before it was kept' } }])
  expect(await lines('agent/one/less')).toBeUndefined()
  const again = await start(held, 'agent/one/with')
  expect(await again.reads('person one', '/leader', '/line')).toEqual(['Control: Before it was kept'])
})

test('kept while somebody speaks, it goes on the same', async () => {
  const requests = [{ time: 2, component: '/line', action: 'say', with: { words: 'one two three four five six seven eight nine ten' } }]
  const slow: Named<Use> = { ...contains, line: { ...contains.line, parameters: { ...contains.line.parameters, 'words a second': 1 } } }
  const held = definitionsInMemory([...onDisk, { form: 'definition/1', name: 'try/truck', means: 'A truck.', parameters: { label: { sort: 'text', means: 'its label' } }, contains: {} }, { form: 'definition/1', name: 'try/slow', means: 'A slow line.', contains: slow }])
  for (const further of [3, 20]) expect(await checkEngine({ definitions: held, code, scenario: 'try/slow', 'kept at': 5, further, requests })).toEqual([])
})

test('what is connected and may not be read is called by the last part of its name', async () => {
  const alone = await net(readOf('/a/net', { '/a/net': { connected: ['/tower', '/a/desk'] }, '/a/desk': { taken: true, parameters: { label: ' ' } } }))
  if (isRefusal(alone)) throw new Error(alone.why)
  expect(await alone.compute(1, readOf('/a/net', { '/a/net': { connected: ['/tower', '/a/desk'] }, '/a/desk': { taken: true, parameters: { label: ' ' } } }))).toEqual({ variables: { '/a/net': { 'on it': ['tower', 'desk'], there: ['desk'] } } })
})
