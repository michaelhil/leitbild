// The grid in a session in memory: what a person or an AI sees and requests, and that it goes on as it was.
import { afterAll, expect, spyOn, test } from 'bun:test'
import { checkEngine, type Data, type Definition, definitionsInMemory, type EngineCode, isRefusal, type Named, startSession } from '@leitbild/scenario'
import * as solver from '../laws/runtime/solver.ts'
import { codeInWorker } from '../../../session-server/in-worker.ts'
import { CODE, onDisk, sooner, start } from './start.ts'

const disk = await onDisk(), { definitions } = disk
afterAll(disk.close)
const NORWAY = '/exercise/norway', running = async (scenario: string) => { const one = await start(sooner(definitions, scenario), scenario); await one.act('/', 'set', { session: { speed: 1 } }); return one }

test('the largest station trips: the frequency falls, is held and comes back, and the log says so by the names of variables', async () => {
  const { at, look, pass } = await running('nordic-frequency-event')
  expect((await look('/')).faults).toBeUndefined()
  expect(await at(`${NORWAY}/balance`)).toMatchObject({ frequency: 50, 'not-served': 0, islands: 1 })
  const unit = await at(`${NORWAY}/generators/nve-hydro-222`)
  expect(unit).toMatchObject({ sort: 'hydro', is: 'online' }); expect(unit.output as number).toBeGreaterThan(1000)
  await pass(70)
  expect(await at(`${NORWAY}/generators/nve-hydro-222`)).toMatchObject({ is: 'tripped', output: 0, why: 'it was requested' })
  const low = (await at(`${NORWAY}/balance`)).frequency as number
  expect(low).toBeGreaterThan(49.5); expect(low).toBeLessThan(49.8)
  expect(((await at(`${NORWAY}/islands`)).stages as unknown as { list: Named<Data>[] }).list[0]).toMatchObject({ stage: 'stage-1', below: 48.8, is: 'armed', off: 0 })
  await pass(150)
  expect((await at(`${NORWAY}/balance`)).frequency as number).toBeGreaterThan(low + 0.01)
  const lines = (await look(`${NORWAY}/log`, 0)).written! as unknown as { time: number; component: string; variables: Named<Data> }[]
  expect(lines.length).toBeGreaterThan(50)
  const balance = lines.filter(line => line.component === `${NORWAY}/balance` && typeof line.variables.frequency === 'number')
  expect(balance.find(line => line.time > 60 && line.time < 80)!.variables.frequency as number).toBeLessThan(49.8)
  expect((await look('/')).faults).toBeUndefined()
}, 60_000)

test('one action changes what many components show, in one computing', async () => {
  const { at, act, look } = await running('engineering-grid'), lines = async () => (await look('/engineering/lines')).seen!.contains as Named<{ variables: Named<Data> }>
  const before = await lines(), corridor = 'osm-ac345cb49df196e1'
  expect(before[corridor]!.variables).toMatchObject({ is: 'closed' })
  expect(await act(`/engineering/lines/${corridor}`, 'open', undefined, { tried: true })).toMatchObject({ done: true, now: { variables: { is: 'open', flow: 0 } } })
  expect((await at(`/engineering/lines/${corridor}`)).is).toBe('closed'); expect(await lines()).toEqual(before)
  expect(await act(`/engineering/lines/${corridor}`, 'open')).toMatchObject({ done: true })
  const after = await lines(), other = Object.keys(after).filter(name => after[name]!.variables.flow !== before[name]!.variables.flow)
  expect(other.length).toBeGreaterThan(50)
  expect(await act(`/engineering/lines/${corridor}`, 'open')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining(`lines/${corridor} is already open`) })
  expect(await act(`/engineering/lines/${corridor}`, 'close')).toMatchObject({ done: true })
}, 30_000)

test('the weak corridor is found, a remedy is tried, and with it the trip leaves the loads served', async () => {
  const outage = 'lines/osm-ac345cb49df196e1', studies = `${NORWAY}/studies`, tie = 'lines/osm-0fb54dfbafcab6d8'
  // At its real time: the station at Svartisen is raised first, and only then does the loss cut loads off.
  const atItsTime = async () => { const one = await start(definitions, 'nordland-corridor-security'); await one.act('/', 'set', { session: { speed: 1 } }); return one }
  const alone = await atItsTime(), remedied = await atItsTime()
  await remedied.pass(2)
  expect(await remedied.at(`${NORWAY}/${tie}`)).toMatchObject({ is: 'closed' })
  const screened = await remedied.act(studies, 'screen outages', { outages: [outage] })
  expect(screened).toMatchObject({ done: true, tells: { screened: 1, 'with overloads': 1, outages: [{ of: 'lines/osm-ac345cb49df196e1' }] } })
  const tried = await remedied.act(studies, 'try remedies', { outages: [outage], remedies: { first: { component: tie, action: 'open' } } }) as unknown as { tells: { before: { overloads: number }; after: { overloads: number } } }
  expect(tried.tells.after.overloads).toBeLessThan(tried.tells.before.overloads)
  expect(await remedied.act(studies, 'try remedies', { remedies: { first: { component: 'lines/none', action: 'open' } } })).toMatchObject({ done: false, why: expect.stringContaining('no component "lines/none"') })
  expect(await remedied.act(`${NORWAY}/${tie}`, 'open')).toMatchObject({ done: true })
  await alone.pass(595); await remedied.pass(593)
  for (const one of [alone, remedied]) expect(await one.at(`${NORWAY}/balance`)).toMatchObject({ alarms: 0, 'not-served': 0 })
  await alone.pass(45); await remedied.pass(45)
  const tripped = async (one: typeof alone) => Object.values((await one.look(`${NORWAY}/lines`)).seen!.contains as Named<{ variables: Named<Data> }>).filter(({ variables }) => variables.is === 'tripped').length
  expect(await remedied.at(`${NORWAY}/balance`)).toMatchObject({ 'not-served': 0 }); expect(await tripped(remedied)).toBe(0)
  expect((await alone.at(`${NORWAY}/balance`))['not-served'] as number).toBeGreaterThan(0); expect(await tripped(alone)).toBeGreaterThan(0)
}, 60_000)

test('the assistant of the northern grid has the studies asked, which change nothing; no line, no unit and nothing else is its to change, and the desk is not for an AI', async () => {
  const { session, at, act, look } = await running('nordland-corridor-security'), ai = 'ai ada', from = '/assistant', line = `${NORWAY}/lines/osm-ac345cb49df196e1`, tie = 'lines/osm-0fb54dfbafcab6d8'
  for (const component of ['/desk', '/instructor']) expect(await session.request(ai, { component, action: 'take' })).toMatchObject({ done: false, because: 'role', why: expect.stringContaining('it is for person') })
  // Its place is not for a person either.
  expect(await session.request('person two', { component: from, action: 'take' })).toMatchObject({ done: false, because: 'role' })
  expect(await session.request(ai, { component: from, action: 'take' })).toMatchObject({ done: true })
  const asks = (component: string, action: string, sent?: Named<Data>) => session.request(ai, { from, component, action, ...(sent && { with: sent }) })
  const grid = async () => { const all = (await look(`${NORWAY}/lines`)).seen!.contains; return [all, await at(`${NORWAY}/balance`)] }, before = await grid()
  expect(await asks(`${NORWAY}/studies`, 'screen outages', { outages: [line] })).toMatchObject({ done: true, tells: { screened: 1 } })
  expect(await asks(`${NORWAY}/studies`, 'try remedies', { outages: [line], remedies: { first: { component: tie, action: 'open' } } })).toMatchObject({ done: true, tells: { after: { screened: 1 } } })
  expect(await asks(`${NORWAY}/studies`, 'leaves out')).toMatchObject({ done: true })
  expect(await grid()).toEqual(before)
  const { actions } = (await definitions.read('grid/line'))!
  expect(Object.keys(actions!)).toContain('open')
  for (const action of Object.keys(actions!)) expect({ action, ...await asks(line, action) }).toMatchObject({ action, done: false, because: 'role' })
  const others: readonly (readonly [string, string, Named<Data>])[] = [[`${NORWAY}/generators/nve-hydro-222`, 'trip', {}], [`${NORWAY}/islands`, 'rearm stage', { island: 'none', stage: 'stage-1' }], [`${NORWAY}/alarms`, 'acknowledge', {}],
    [NORWAY, 'set', { parameters: { label: 'Another name' } }], [`${NORWAY}/studies`, 'take out', {}], ['/', 'set', { session: { speed: 2 } }]]
  for (const [component, action, sent] of others) expect({ component, ...await asks(component, action, sent) }).toMatchObject({ component, done: false, because: 'role' })
  expect((await session.look(ai, { from, component: line })).done).toBe(true)
  // Not what is to come, and not who leads.
  for (const component of ['/moments', '/moments/svartisen-rana-trip', '/guide', '/instructor']) expect({ component, ...await session.look(ai, { from, component }) }).toMatchObject({ component, done: false, because: 'role' })
  // The same line is opened by whoever may.
  expect(await act(line, 'open')).toMatchObject({ done: true })
}, 30_000)

test('units, loads, links and neighbours carry out what is requested, and refuse with a reason', async () => {
  const { at, act, pass } = await running('engineering-grid'), g = '/engineering', load = `${g}/loads/site-yara-porsgrunn`, unit = `${g}/generators/nve-hydro-222`
  expect(await act(unit, 'dispatch', { to: 900 })).toMatchObject({ done: true })
  expect(await act(unit, 'dispatch', { to: 9000 })).toMatchObject({ done: false, because: 'engine' })
  expect(await act(load, 'shed', { to: 20 })).toMatchObject({ done: false, because: 'engine' })
  expect(await act(load, 'shed', { to: 20, emergency: true })).toMatchObject({ done: true, now: { variables: { served: 20, limit: 20 } } })
  expect(await act(`${g}/links/nordlink`, 'order', { power: 1000 })).toMatchObject({ done: true })
  expect(await act(`${g}/neighbours/nordic-remainder`, 'order export', { to: 1000 })).toMatchObject({ done: true, now: { variables: { 'ordered export': 1000 } } })
  expect(await act(`${g}/islands`, 'restore stage', { island: 'none', stage: 'stage-1' })).toMatchObject({ done: false, why: expect.stringContaining('no island "none"') })
  await pass(180)
  const now = await at(unit); expect(now.output as number).toBeGreaterThan(850); expect(now.output as number).toBeLessThan(950)
  expect(await at(`${g}/links/nordlink`)).toMatchObject({ ordered: 1000, flow: 1250 })
  expect(await act(load, 'restore')).toMatchObject({ done: true })
  expect(await act(`${g}/studies`, 'leaves out')).toMatchObject({ done: true, tells: { flows: expect.anything() } })
}, 30_000)

test('an order that the law refuses leaves the grid as it was', async () => {
  const { at, act, pass } = await running('engineering-grid'), g = '/engineering', unit = `${g}/generators/nve-hydro-222`
  await pass(10)
  /** All the law holds, as it is when the session is kept. */
  const held = async (as: string): Promise<unknown> => {
    expect(await act('/', 'keep', { as: `agent/one/${as}`, means: 'For a test.' })).toMatchObject({ done: true })
    return (await definitions.read(`agent/one/${as}`))!.contains!.engineering!.variables!.carried
  }
  const before = await held('before'), shown = await at(unit), line = `${g}/lines/osm-ac345cb49df196e1`
  expect(before).toBeObject()
  for (const [component, action, sent] of [[unit, 'dispatch', { to: 9000 }], [unit, 'reset', {}], [`${g}/loads/site-yara-porsgrunn`, 'shed', { to: 20 }], [`${g}/lines/osm-ac345cb49df196e1`, 'close', {}], [`${g}/links/nordlink`, 'order', { power: 90_000 }]] as const)
    expect(await act(component, action, sent as Named<Data>)).toMatchObject({ done: false, because: 'engine' })
  // The law takes the order, and then the sums fail.
  const { advanceGrid } = solver, sums = spyOn(solver, 'advanceGrid').mockImplementation((grid, ...more) => {
    if ([...grid.branches].some(([id, { state }]) => id.endsWith('ac345cb49df196e1') && state !== 'closed')) throw new Error('the sums fail')
    advanceGrid(grid, ...more)
  })
  try { expect(await act(line, 'open')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('the sums fail') }) } finally { sums.mockRestore() }
  expect(await at(line)).toMatchObject({ is: 'closed' })
  expect(await at(unit)).toEqual(shown); expect(await held('after')).toEqual(before)
}, 30_000)

test('what the law works out is not set, its network does not change, and neither does what it was started on', async () => {
  const { act, look } = await running('engineering-grid'), line = '/engineering/lines/osm-ac345cb49df196e1'
  expect(await act(line, 'set', { variables: { flow: 3 } })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('worked out') })
  expect(await act(line, 'take out', {})).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('Open a line') })
  expect(await act('/engineering', 'set', { parameters: { start: 'norway.summer-night-low' } })).toMatchObject({ done: false, because: 'engine' })
  expect(await act('/engineering', 'set', { parameters: { label: 'Another name' } })).toMatchObject({ done: true })
  expect((await look('/')).faults).toBeUndefined()
}, 30_000)

test('kept in the middle of a fall of the frequency it goes on as it was', async () => {
  expect(await checkEngine({ definitions: sooner(definitions, 'nordic-frequency-event'), code: CODE, scenario: 'nordic-frequency-event', 'kept at': 21, further: 40,
    requests: [{ time: 5, component: `${NORWAY}/lines/osm-ac345cb49df196e1`, action: 'open' }] })).toEqual([])
}, 120_000)

/** A station that a test pretends, joined to the first of the grid's bays. */
const joined = async () => {
  const all = [{ form: 'definition/1', name: 'try/station', means: 'A station that gives a power.', engine: { code: 'station', moves: ['grid/bay'] }, contains: { bay: { of: 'grid/bay', connected: ['../grid/unit-1'] } } },
    { form: 'definition/1', name: 'try/joined', means: 'A station and the grid.', session: { speed: 0 }, contains: { desk: { of: 'people/desk' }, station: { of: 'try/station' }, grid: { of: 'grid/halden', parameters: { start: 'norway.summer-night-low', automation: 'frequency.nordic-2025' } } } }]
  return definitionsInMemory([...all, ...await Promise.all(definitions.names('').filter(name => /^(grid|tools|people)\//.test(name)).map(async name => { const { name: numbered, ...one } = (await definitions.read(name))!; return JSON.parse(JSON.stringify({ ...one, name: numbered }).replaceAll(/#\d+"/g, '"')) }))])
}
test('a station joined to a bay gives its power to the grid, and finds there whether the grid has power', async () => {
  let gives = 900
  const station: EngineCode = () => ({ compute: (_to, read) => ({ variables: Object.fromEntries(read.moves.map(name => [name, { joined: true, power: gives }])) }) })
  const { act, at, pass, look } = await start((await joined()) as never, 'try/joined', { ...CODE, station })
  await act('/', 'set', { session: { speed: 1 } })
  await pass(10)
  expect((await look('/')).faults).toBeUndefined()
  expect(await at('/grid/unit-1')).toMatchObject({ powered: true, joined: true, power: 900 }); expect((await at('/grid/unit-1')).voltage as number).toBeGreaterThan(400)
  expect(await at('/grid/unit-2')).toMatchObject({ powered: true, joined: false, power: 0 })
  gives = 0
  await pass(20)
  expect((await at('/grid/balance')).frequency as number).toBeLessThan(49.95)
  for (const line of ['hasle-1', 'hasle-2', 'hasle-3', 'tegneby-1', 'tegneby-2', 'tegneby-3']) expect(await act(`/grid/lines/curated-halden-pwr-${line}`, 'open')).toMatchObject({ done: true })
  expect(await at('/grid/unit-1')).toMatchObject({ powered: false, power: 0 })
}, 60_000)

// At 1 the grid still waits for what the stations say; at 8 it is in the middle of losing one. Right after, and before its next step, too.
test.each([[8, 0], [8, 1], [8, 6], [1, 4]])('with a station, kept at %i and going on, it is equal after %i seconds', async (at, further) => {
  const station: EngineCode = () => ({ compute: (to, read) => ({ variables: Object.fromEntries(read.moves.map(name => [name, { joined: true, power: to < 6 ? 900 : 300 }])) }) })
  const faults = await checkEngine({ definitions: await joined() as never, code: { ...CODE, station }, scenario: 'try/joined', 'kept at': at, further })
  // A log names the lines of its own session.
  expect(faults.filter(fault => !fault.startsWith('/grid/log.whole from is '))).toEqual([])
}, 60_000)

test('a session that rested with an earlier version of this engine says so when it is woken, and one of this version goes on with its alarms', async () => {
  // The earlier version: its lines had not got the variable, and the engine did not tell it. What a session is of stays as it was.
  const LATER = 'nominal', by = 'person one', FROM = 'nordic-frequency-event', all = [...definitions.names('')], people = await Promise.all(all.map(async name => ({ ...(await definitions.read(name))!, name: name.split('#')[0]! })))
  const named = (name: string): Definition => people.find(one => one.name === name)!, line = named('grid/line'), { [LATER]: _, ...variables } = line.variables!, { map: _map, ...visuals } = line.visuals!, earlier: Definition = { ...line, variables, visuals }
  // Another earlier one: what the studies do now was requested of the grid itself, and there were no studies in it.
  const norway = named('grid/norway'), { studies: _studies, ...contains } = norway.contains!, noStudies: Definition = { ...norway, actions: named('grid/studies').actions!, contains }
  const before: EngineCode = async read => {
    const engine = await CODE.grid!(read)
    return isRefusal(engine) ? engine : { ...engine, compute: async (to, now) => JSON.parse(JSON.stringify(await engine.compute(to, now), function (this: Named<Data>, name, x) { return name === LATER && 'rating' in this ? undefined : x })) }
  }
  const woken = async (was?: Definition, code = CODE) => {
    const held = definitionsInMemory(people.map(one => (one.name === was?.name ? was : one))), first = await startSession({ definitions: held, code, name: 'rests', by, scenario: FROM })
    if (first.session === undefined) throw new Error(JSON.stringify(first.answer))
    await first.session.request(by, { component: '/instructor', action: 'take' })
    await first.session.request(by, { from: '/instructor', component: '/', action: 'set', with: { session: { speed: 1 } } })
    expect(await first.session.request(by, { from: '/instructor', component: `${NORWAY}/generators/nve-hydro-222`, action: 'trip' })).toMatchObject({ done: true })
    await first.session.pass(1); await first.session.rest()
    if (was) await held.write(named(was.name))
    const { answer, session } = await startSession({ definitions: held, code: CODE, name: 'rests', by, scenario: 'session/rests' })
    if (session === undefined) throw new Error(JSON.stringify(answer))
    await session.pass(1)
    const seen = await session.look(by, { from: '/instructor', component: `${NORWAY}/alarms` }) as { seen?: { contains?: Named<Data> } }
    return { faults: (answer as { faults?: readonly Data[] }).faults ?? [], alarms: Object.keys(seen.seen?.contains ?? {}) }
  }
  const same = await woken()
  expect(same.faults).toEqual([]); expect(same.alarms).toContain('nve-hydro-222-tripped')
  for (const [was, code] of [[earlier, { ...CODE, grid: before }], [noStudies, CODE]] as const) expect((await woken(was, code)).faults).toEqual([{ component: NORWAY, why: expect.stringMatching(/^this engine stands since .*: This session was kept by an earlier version of the grid engine and cannot go on: start the scenario anew$/) }])
}, 60_000)

test('in a worker of its own, as the session server runs it, it carries out orders, and another session is looked at meanwhile', async () => {
  const inWorker = { ...CODE, grid: codeInWorker(new URL('../engine.ts', import.meta.url).href, 60) }
  const { session, at, act, pass } = await start(definitions, 'engineering-grid', inWorker), line = '/engineering/lines/osm-ac345cb49df196e1'
  await act('/', 'set', { session: { speed: 1 } })
  expect(await act('/engineering/studies', 'screen outages', { outages: [line] })).toMatchObject({ done: true, tells: { screened: 1 } })
  const other = await start(definitions, 'engineering-grid', inWorker)
  let looks = 0, under = true
  const orders = Promise.all(['open', 'close', 'open'].map(action => act(line, action))).finally(() => { under = false })
  while (under) { await other.look('/desk'); await Bun.sleep(1); looks++ }
  expect(await orders).toMatchObject([{ done: true }, { done: true }, { done: true }])
  // In the program itself the orders hold up everything: one look is answered, or none.
  expect(looks).toBeGreaterThan(3)
  await pass(4)
  expect(await at(line)).toMatchObject({ is: 'open', flow: 0 })
  await other.session.request('person one', { component: '/', action: 'end' })
  await session.request('person one', { component: '/', action: 'end' })
}, 30_000)
