// The scenario with two trains on one track, in a session in memory: what each role sees and requests.
import { expect, test } from 'bun:test'
import { checkDefinition, checkEngine, type Data, type Named } from '@leitbild/scenario'
import { engine } from '../engine.ts'
import { definitions, files, scenario, signal, start, written } from './definitions.ts'

test('every definition is a definition, and every one is tried here', () => {
  for (const one of written) expect({ name: one.name, is: checkDefinition(one) }).toEqual({ name: one.name, is: { data: expect.anything() } })
  expect(files).toEqual(written.map(({ name }) => `${name.slice('rail/'.length)}.json`).sort())
})

test('it starts with no fault, and the line moves its trains and all that stands on it', async () => {
  const { answer, look, pass } = await start()
  expect(answer).toMatchObject({ done: true, seen: { of: 'two-trains-one-track#1' } })
  expect(await look('/')).not.toHaveProperty('faults')
  for (const name of ['/train-8101', signal('skjeberg-s1'), '/line/sections/skjeberg-1', '/line/trains/train-8103', '/line/crossings']) expect((await look(name)).seen).toMatchObject({ 'moved by': '/line' })
  await pass(60)
  expect(await look('/')).not.toHaveProperty('faults')
})

test('each role sees its own: the desk of the line no train, and a cab nothing but its train', async () => {
  const { session, look } = await start(), take = (by: string, component: string) => session.request(by, { component, action: 'take' })
  expect(await take('ai ada', '/line/dispatcher')).toMatchObject({ done: true })
  expect(await take('person two', '/train-8101/cab')).toMatchObject({ done: true })
  expect(await take('person three', '/train-8101/cab')).toMatchObject({ done: false, because: 'role' })
  expect(await take('ai ada', '/train-8104/cab')).toMatchObject({ done: false, because: 'role' })
  const sees = async (component: string, role: string, by: string): Promise<boolean> => (await look(component, role, by)).done
  expect(await sees('/line/trains/train-8101', '/line/dispatcher', 'ai ada')).toBe(true)
  expect(await sees('/train-8101', '/line/dispatcher', 'ai ada')).toBe(false)
  expect(await sees('/train-8101', '/train-8101/cab', 'person two')).toBe(true)
  for (const hidden of ['/line', '/train-8104', signal('skjeberg-s1')]) expect(await sees(hidden, '/train-8101/cab', 'person two')).toBe(false)
})

test('a dispatcher and a driver bring 8101 to Ingedal; the cab is left, and it goes on by itself', async () => {
  const { session, does, pass, variables, desk } = await start(), ada = does('ai ada', '/line/dispatcher'), two = does('person two', '/train-8101/cab')
  const adas = ['ai ada', '/line/dispatcher'] as const, twos = ['person two', '/train-8101/cab'] as const
  await session.request('ai ada', { component: '/line/dispatcher', action: 'take' }); await session.request('person two', { component: '/train-8101/cab', action: 'take' })
  expect(await desk(signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') })).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('/line/dispatcher') })
  expect(await ada(signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') })).toMatchObject({ done: true, now: { variables: { route: 'setting' } } })
  // A name is read from where the signal stands, too.
  expect(await ada(signal('ingedal-a'), 'set route', { to: 'ingedal-s1' })).toMatchObject({ done: true, now: { variables: { 'route to': signal('ingedal-s1') } } })
  expect(await ada('/line/trains/train-8101', 'say', { text: 'You meet 8104 at Ingedal' })).toMatchObject({ done: true })
  await pass(10, adas, twos)
  expect(await two('/train-8101', 'set handle', { notch: 4 })).toMatchObject({ done: true, now: { variables: { handle: 4 } } })
  expect(await two('/train-8101', 'set handle', { notch: 9 })).toMatchObject({ done: false, because: 'data' })
  await pass(20, adas, twos)
  expect(await variables('/train-8101')).toMatchObject({ does: 'runs', 'by hand': true, messages: { list: [{ from: 'the dispatcher', text: 'You meet 8104 at Ingedal' }] } })
  await session.request('person two', { component: '/train-8101/cab', action: 'leave' }); await pass(400, adas)
  expect(await variables('/train-8101')).toMatchObject({ does: 'stands', 'by hand': false, station: 'Ingedal' })
  // The desk is left too, and the routes are set by themselves again.
  await session.request('ai ada', { component: '/line/dispatcher', action: 'leave' }); await pass(1_200)
  expect(await variables('/train-8101')).toMatchObject({ station: 'Halden' })
})

test('a line runs with the trains it began with, and whole', async () => {
  const { desk, session, variables, pass } = await start()
  await pass(5)
  expect(await desk('/train-8104', 'set', { parameters: { mass: 300 } })).toMatchObject({ done: false, instead: expect.stringContaining('begins anew') })
  expect(await session.request('person one', { from: '/desk', component: signal('skjeberg-s1'), action: 'take out' })).toMatchObject({ done: false, why: expect.stringContaining('not whole') })
  await pass(5)
  expect(await variables('/train-8104')).toMatchObject({ does: 'stands' })
})

test('the standard check of an engine: kept while a train is told to wait, while points move and long after, it goes on as it was', async () => {
  const requests: { time: number; component: string; action: string; with?: Named<Data> }[] = [
    { time: 5, component: '/line/trains/train-8104', action: 'hold' }, { time: 40, component: signal('skjeberg-s1'), action: 'set route', with: { to: signal('ingedal-a') } }, { time: 60, component: '/line/trains/train-8104', action: 'depart' },
  ]
  for (const at of [41, 420]) expect({ at, faults: await checkEngine({ definitions: definitions(), code: { rail: engine }, scenario: scenario.name, 'kept at': at, further: 400, requests: requests.filter(({ time }) => time <= at) }) }).toEqual({ at, faults: [] })
}, 30_000)

test('a session that rests goes on where it was', async () => {
  const from = definitions(), one = await start(from)
  await one.pass(200)
  const before = await one.variables('/train-8104')
  await one.session.rest()
  const again = await start(from, 'session/try-1', 'try-1')
  expect(again.answer).toMatchObject({ done: true })
  expect(await again.variables('/train-8104')).toEqual(before)
  await again.pass(5)
  expect((await again.look('/')).faults).toBeUndefined()
})

test('a guide points at signals, which are there only once the line has computed; a signal the line has not refuses the start', async () => {
  const { start: whole, definitions: all } = await import('../../../scenarios/test/run-through.ts'), { ENGINES } = await import('../../../scenarios/test/engines.ts')
  const { at } = await whole('two-trains-one-track', ENGINES)
  expect((await at('/guide/card')).show).toEqual(['/line/signals/skjeberg-s1', '/line/signals/ingedal-a'])
  const { startSession } = await import('@leitbild/scenario'), said = await all.read('two-trains-one-track') as unknown as { contains: { guide: { contains: { dispatcher: { parameters: { show: string[] } } } } } }
  const wrong = structuredClone(said)
  wrong.contains.guide.contains.dispatcher.parameters.show = ['../line/signals/nowhere']
  const { answer, session } = await startSession({ definitions: { ...all, read: async name => (name === 'two-trains-one-track' ? wrong : await all.read(name)) } as typeof all, code: ENGINES, name: 'two', by: 'person one', scenario: 'two-trains-one-track' })
  expect(session).toBeUndefined()
  expect(answer).toMatchObject({ done: false, faults: [{ component: '/guide/dispatcher', why: expect.stringContaining('/line/signals/nowhere') }] })
}, 30_000)

test('who looks on at the two trains sees all of it, requests and changes nothing, and stands where the horn is heard', async () => {
  const { start: whole } = await import('../../../scenarios/test/run-through.ts'), { ENGINES } = await import('../../../scenarios/test/engines.ts'), { onEarth } = await import('../../../views/scenario/shown.ts')
  const { session } = await whole('two-trains-one-track', ENGINES), from = '/looks-on', by = 'person two'
  expect(await session.request(by, { component: from, action: 'take' })).toMatchObject({ done: true })
  for (const component of ['/train-8101', '/line', '/line/trains/train-8104', '/trains-log']) expect(await session.look(by, { from, component })).toMatchObject({ done: true, seen: { 'may be requested': [], 'may be changed': [] } })
  for (const [component, action, sent] of [['/train-8101', 'press awake'], [signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') }], ['/', 'set', { session: { speed: 2 } }]] as const)
    expect(await session.request(by, { from, component, action, ...(sent === undefined ? {} : { with: sent }) })).toMatchObject({ done: false, because: 'role' })
  const own = await session.look(by, { from, component: from }) as { seen: Parameters<typeof onEarth>[0] & object }
  expect(onEarth({ ...own.seen, name: from, contains: [] })).toMatchObject({ lon: 11.2377, lat: 59.1615 })
}, 30_000)
