// Longer stretches of use, as the try-outs of the model ran them: a room built from nothing and taken into a plant, power that is
// lost, a vehicle handed over, a request that needs a yes, a scenario kept and changed many times.
import { expect, test } from 'bun:test'
import { type Done, type EngineCode, type Read, type RealTime, definitionsInMemory } from '../src/index.ts'
import { ADA, BUS, ONE, PUMP, TWO, UNIT, atDesk, begin, code, definition, done, from, handOf, refused, scenario, town } from './town.ts'

const means = 'm', switched = { 'is on': 'running', on: 'start', off: 'stop' }

test('a control room is built from nothing by an AI, kept, changed by a person, and kept as a second one', async () => {
  const empty = definition('room/empty room', 'A room with nothing in it.', { contains: { designer: { of: 'room/designer' } } }),
    port = definitionsInMemory([...town, empty])
  const { session } = await begin('room/empty room', [], { definitions: port, by: { agent: ADA, for: 'one' } }),
    ada = handOf(session, { agent: ADA, for: 'one' }, '/designer')
  done(await session.request(ADA, { component: '/designer', action: 'take' }))
  const panel = { name: 'panel', of: 'road/town', contains: { 'flow a': { of: 'room/indicator', parameters: { label: 'RCP A' } },
    'pump a': { of: 'room/switch' }, 'pump b': { of: 'room/switch' } } }
  // Two faults in one request: both are told, and nothing is taken in.
  expect(refused(await ada.tryTo('take in', '/', { ...panel,
    contains: { x: { of: 'room/gauge' }, y: { of: 'room/switch', parameters: { colour: 'red' } } } }), 'name', '').faults).toHaveLength(2)
  await ada.to('take in', '/', panel)
  await ada.to('set', '/', { contains: { a: { of: 'room/room', at: { pos: [2, 3, 0] } }, b: { of: 'room/room', at: { pos: [5, 3, 0] } } } })
  await ada.to('set', '/a', { at: { pos: [3, 4, 0] } })
  expect((await ada.seen('/a/gauge')).where).toEqual({ pos: [3, 4, 0], turn: 0 })
  await ada.to('keep', '/', { as: 'agent/one/control room a', means: 'Two chairs and a panel.' })
  const second = await begin('agent/one/control room a', [], { definitions: port, name: 'try-2' }), one = handOf(second.session, ONE, '/designer')
  done(await second.session.request(ONE, { component: '/designer', action: 'take' }))
  done(await second.session.request(TWO, { component: '/b/operator', action: 'take' }))
  refused(await one.tryTo('take out', '/b'), 'role', 'is taken')
  done(await second.session.request(TWO, { component: '/b/operator', action: 'leave' }))
  await one.to('take out', '/b')
  await one.to('keep', '/', { as: 'agent/one/control room b', means: 'One chair and a panel.' })
  expect(Object.keys((await port.read('agent/one/control room a'))!.contains!).sort()).toEqual(['a', 'b', 'panel'])
  expect(await port.read('agent/one/control room b')).toMatchObject({ of: 'agent/one/control room a#1', contains: { b: null } })
})

test('a kept room is taken into a plant that runs, linked, kept with its links, and taken out again; the plant is operated from it', async () => {
  const { to, session, port, seen, variables, look } = await atDesk('site/region')
  await session.pass(2)
  await to('take in', '/plant', { name: 'room', of: 'room/room' })
  await to('set', '/plant/room', { contains: { gauge: { link: { to: '../unit/rcp-a', as: { shows: 'flow' } } },
    'pump switch': { link: { to: '../unit/rcp-a', as: switched } } } })
  done(await session.request(TWO, { component: '/plant/room/operator', action: 'take' }))
  const two = handOf(session, TWO, '/plant/room/operator')
  expect([(await two.seen('/plant/room/gauge')).link, await two.variables('/plant/room/gauge')]).toEqual([undefined, { shows: 20 }])
  await two.to('off', '/plant/room/pump switch')
  await session.pass(1)
  expect([await two.variables('/plant/room/gauge'), await variables(PUMP)]).toEqual([{ shows: 12 }, { running: false, flow: 12 }])
  refused(await two.tryTo('set', '/plant/room/gauge', { link: null }), 'role', 'may not change')
  await to('keep', '/plant/room', { as: 'agent/one/linked room', means })
  await to('keep', '/plant', { as: 'agent/one/plant with room', means })
  // Both press the same switch at once: the later one stands, and both are written down.
  await Promise.all([two.to('on', '/plant/room/pump switch'), to('off', '/plant/room/pump switch')])
  expect((await variables(PUMP)).running).toBe(false)
  expect((await look('/plant/room/pump switch')).written?.slice(-2).map(line =>
    [line.by, line.action, line.through])).toEqual([[TWO, 'on', PUMP], [ONE, 'off', PUMP]])
  done(await session.request(TWO, { component: '/plant/room/operator', action: 'leave' }))
  await to('take in', '/', { name: 'second', of: 'agent/one/plant with room', at: { pos: [900, 0, 0] } })
  expect(await seen('/second/room/gauge')).toMatchObject({ link: { to: '../unit/rcp-a' }, variables: { shows: 12 } })
  await to('start', '/second/unit/rcp-a')
  await session.pass(1)
  expect([(await variables('/second/room/gauge')).shows, (await variables('/plant/room/gauge')).shows]).toEqual([24, 0])
  await to('take out', '/second')
  // Its links lead out of it: where it is taken in decides whether anything is there.
  expect((await to('take in', '/', { name: 'loose', of: 'agent/one/linked room' })).faults).toHaveLength(2)
  expect(await port.names('agent/one')).toHaveLength(2)
})

test('power is lost at 20 s; a person and an AI at two chairs bring it back, with the time half as fast', async () => {
  // A plant whose pumps run only while its bus has power, a diesel that gives it, and a moment that opens the breaker.
  const plant: EngineCode = () => {
    const has = (read: Read, what: string): boolean => read.component(`/plant/${what}`)?.variables['is on'] === true
    return {
      compute: (_to, read) => {
        const power = has(read, 'breaker') || has(read, 'diesel')
        return { variables: { '/plant/bus': { 'is on': power }, ...(power ? {} : { '/plant/pump': { 'is on': false } }) } }
      },
      carryOut: (request, read) => (request.component === '/plant/pump' && request.action === 'on' && !has(read, 'bus')
        ? { done: false, why: 'the bus has no power, so the pump cannot start', instead: 'Start the diesel, or wait until the grid is back.' }
        : { done: true, variables: { [request.component]: { 'is on': request.action === 'on' } } }),
    }
  }
  const moment: EngineCode = () => ({ compute: (to, read) =>
    ({ requests: read.roles.length === 0 ? [{ component: '/hand', action: 'take' }] : to >= 20 && read.computedTo < 20
    ? [{ from: '/hand', component: '/plant/breaker', action: 'off' }] : [] }) })
  const part = (name: string, on: boolean): object => definition(`x/${name}`, means,
    { variables: { 'is on': { is: on, means } }, actions: { on: { means }, off: { means } } }), parts = ['breaker', 'bus', 'diesel', 'pump']
  const { session, to, look } = await atDesk('a/night', [...parts.map(name => part(name, name !== 'diesel')),
    definition('x/plant', means, { engine: { code: 'plant', moves: parts.map(name => `x/${name}`) },
    contains: Object.fromEntries(parts.map(name => [name, { of: `x/${name}` }])) }),
    definition('x/moment', means, { engine: { code: 'moment', moves: [] } }),
      definition('x/hand', means, { role: { for: ['engine'], sees: ['.'], requests: ['.'] } }),
    scenario('a/night', { plant: { of: 'x/plant' }, moment: { of: 'x/moment' }, hand: { of: 'x/hand' },
      a: { of: 'room/operator', role: { sees: ['plant'], requests: ['plant'] } },
      b: { of: 'room/operator', role: { sees: ['plant'], requests: ['plant'] } } })], { code: { plant, moment } })
  await to('set', '/', { session: { speed: 0.5 } })
  done(await session.request(TWO, { component: '/a', action: 'take' }))
  done(await session.request(ADA, { component: '/b', action: 'take' }))
  const two = handOf(session, TWO, '/a'), ada = handOf(session, ADA, '/b')
  await session.pass(29)
  await ada.look('/plant')
  await session.pass(15)
  expect([(await look('/')).time, await ada.variables('/plant/pump')]).toEqual([22, { 'is on': false }])
  expect(refused(await ada.tryTo('on', '/plant/pump'), 'engine', 'the bus has no power').instead).toContain('Start the diesel')
  await two.to('on', '/plant/diesel')
  await session.pass(2)
  await ada.to('on', '/plant/pump')
  expect(await ada.variables('/plant/pump')).toEqual({ 'is on': true })
  // The breaker's line came from a role the AI may not see.
  expect(JSON.stringify(await ada.look('/plant/breaker'))).not.toContain('hand')
})

test('a vehicle is handed over from its engine to a person and back, without a jump, also while it is taken elsewhere', async () => {
  const drives: EngineCode = () => ({
    compute: (to, read) => ({ variables: Object.fromEntries(read.moves.map(name => {
      const now = read.component(name)!, taken = read.component(`${name}/cab`)?.taken === true, speed = taken ? now.variables.speed as number : 2
      return [name, { speed, along: (now.variables.along as number) + speed * (to - read.computedTo), 'decided by': taken ? 'the cab'
        : 'its engine' }]
    })) }),
    carryOut: request => (request.from?.endsWith('/cab') ? { done: true,
      variables: { [request.component]: { speed: request.with.speed! } } }
      : { done: false, why: 'it is driven from its cab only', instead: 'Take the cab.' }),
  })
  const car = definition('x/car', means, { variables: { speed: { is: 0, means }, along: { is: 0, means }, 'decided by': { is: '', means } },
    actions: { drive: { means, with: { speed: { sort: 'number', limits: [0, 9], means } } } }, contains: { cab: { of: 'road/cab' } } })
  const { session, to, variables, tryTo } = await atDesk('a/one',
    [car, definition('x/roads', means, { engine: { code: 'drives', moves: ['x/car'] } }),
    scenario('a/one', { red: { of: 'x/roads' }, blue: { of: 'x/roads', contains: { car: { of: 'x/car' } } } })], { code: { drives } })
  await session.pass(3)
  expect(await variables('/blue/car')).toEqual({ speed: 2, along: 6, 'decided by': 'its engine' })
  done(await session.request(TWO, { component: '/blue/car/cab', action: 'take' }))
  refused(await session.request(ADA, { component: '/blue/car/cab', action: 'take' }), 'role', 'at most 1')
  await session.pass(1)
  expect(await variables('/blue/car')).toEqual({ speed: 2, along: 8, 'decided by': 'the cab' })
  refused(await tryTo('drive', '/blue/car', { speed: 9 }), 'engine', 'driven from its cab only')
  await handOf(session, TWO, '/blue/car/cab').to('drive', '/blue/car', { speed: 5 })
  await to('take in', '/red', { name: 'car', component: '/blue/car' })
  await session.pass(2)
  expect(await variables('/red/car')).toEqual({ speed: 5, along: 18, 'decided by': 'the cab' })
  await to('leave', '/red/car/cab', { who: TWO })
  await session.pass(1)
  expect(await variables('/red/car')).toEqual({ speed: 2, along: 20, 'decided by': 'its engine' })
})

test('a request that needs a yes: an engine holds what an AI proposes, and requests it once a person said yes', async () => {
  const yes: EngineCode = () => ({
    compute: (_to, read) => {
      if (read.roles.length === 0) return { requests: [{ component: '/hand', action: 'take' }] }
      return { variables: { '/key': { wants: read.component('/office/box')!.variables.waits ?? null } } }
    },
    carryOut: (request, read) => {
      if (request.action === 'propose') return { done: true, told: 'It waits for a yes.',
        variables: { '/office/box': { waits: { of: request.with.of!, action: request.with.action! } } } }
      const waits = read.component('/key')!.variables.wants as { of: string; action: string }
      return { done: true, requests: [{ from: '/hand', component: waits.of, action: waits.action }] }
    },
  })
  const more = [definition('x/yes', means, { engine: { code: 'yes', moves: ['x/box', 'x/key'] } }),
    definition('x/hand', means, { role: { for: ['engine'], sees: ['.'], requests: ['plant'] } }),
    definition('x/box', means, { variables: { waits: { sort: 'data', means } },
      actions: { propose: { means, with: { of: { sort: 'name', means }, action: { sort: 'text', means } } } } }),
    definition('x/key', means, { variables: { wants: { sort: 'data', means } }, actions: { yes: { means } } }),
    scenario('a/one', { plant: { of: 'site/plant' }, yes: { of: 'x/yes' }, hand: { of: 'x/hand' }, key: { of: 'x/key' },
      office: { of: 'road/town', contains: { box: { of: 'x/box' } } }, desk: { of: 'room/operator',
      role: { for: ['ai'], sees: ['.'], requests: ['office'] } } })]
  const { session, to, variables, look } = await atDesk('a/one', more, { code: { ...code, yes } })
  done(await session.request(ADA, { component: '/desk', action: 'take' }))
  const ada = handOf(session, ADA, '/desk')
  refused(await ada.tryTo('stop', PUMP), 'role', 'may not request stop')
  expect((await ada.to('propose', '/office/box', { of: PUMP, action: 'stop' })).told).toBe('It waits for a yes.')
  await session.pass(1)
  expect([(await variables(PUMP)).running, await variables('/key')]).toEqual([true, { wants: { of: PUMP, action: 'stop' } }])
  refused(await ada.tryTo('yes', '/key'), 'role', 'may not request yes')
  await to('yes', '/key')
  await session.pass(1)
  expect((await variables(PUMP)).running).toBe(false)
  expect((await look(PUMP)).written?.map(line => line.by)).toEqual([ADA, 'engine /yes'])
})

test('an engine hears at once what came of what it requested as it carried a request out, also while the time stands, and it alone hears why it was refused', async () => {
  const computed: string[] = [], whys: unknown[] = [], told: Done[] = []
  const hears = (read: Read) => read.requested.filter(one => one.component === PUMP)
  const sends: EngineCode = () => ({
    compute: (to, read) => {
      computed.push(`${read.engine} ${to}`)
      const came = hears(read).at(-1)
      return came === undefined ? {} : { variables: { [read.engine]: { came: came.done ? 'done' : came.why ?? 'it was not told why' } } }
    },
    carryOut: ({ with: { turns } }, read) => ({ done: true, variables: { [read.engine]: { came: 'under way' } }, requests: [
      ...(read.roles.length === 0 ? [{ component: '/hand', action: 'take' }] : []), { from: '/hand', component: PUMP, action: 'drive', with: { turns: turns! } }] }),
  })
  const listens: EngineCode = () => ({ compute: (to, read) => { computed.push(`${read.engine} ${to}`); whys.push(...hears(read).map(one => [one.done, one.why])); return {} } })
  const { session, to, look, variables } = await atDesk('a/one', [
    definition('x/sends', means, { engine: { code: 'sends', moves: [] }, variables: { came: { is: '', means } }, actions: { send: { means, with: { turns: { sort: 'number', means } } } } }),
    definition('x/listens', means, { engine: { code: 'listens', moves: [] } }), definition('x/hand', means, { role: { for: ['engine'], sees: ['.'], requests: ['plant'] } }),
    scenario('a/one', { plant: { of: 'site/plant' }, sends: { of: 'x/sends' }, listens: { of: 'x/listens' }, hand: { of: 'x/hand' } }, { session: { speed: 0 } })],
  { code: { ...code, sends, listens } })
  const came = async (): Promise<unknown> => (await variables('/sends')).came
  done(await session.look(ONE, { from, component: '/sends', open: true }, answer => void told.push(answer as Done)))
  // Tried, it requests nothing and hears nothing.
  computed.length = 0
  await to('send', '/sends', { turns: 100 }, { tried: true })
  expect([await came(), computed, (await look(PUMP)).written]).toEqual(['', [], []])
  await to('send', '/sends', { turns: 100 })
  expect([await came(), computed]).toEqual(['done', ['/sends 0']])
  expect(told.at(-1)).toMatchObject({ time: 0, seen: { variables: { came: 'done' } } })
  // By the engine that carries it out; by the role; and because nothing is there any more.
  await to('send', '/sends', { turns: 1300 })
  expect(await came()).toContain('at most 1200 times')
  await to('set', '/hand', { role: { requests: [] } })
  await to('send', '/sends', { turns: 100 })
  expect(await came()).toContain('may not request drive')
  await to('take out', '/plant')
  await to('send', '/sends', { turns: 100 })
  expect(await came()).toContain(`no component ${PUMP}`)
  expect(computed.filter(one => one !== '/sends 0')).toEqual([])
  // Whoever did not make the request reads that it was refused, and not why.
  await session.write()
  expect(whys).toEqual([[true, undefined], [false, undefined], [false, undefined], [false, undefined]])
})

test('kept and gone back to many times, it is still one definition of the first; twelve gauges in a row show one number', async () => {
  const row = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`g${i}`,
    { of: 'room/indicator', link: { to: i === 0 ? 'plant/unit/rcp-a' : `g${i - 1}`, ...(i === 0 ? { as: { shows: 'flow' } } : {}) } }]))
  const { to, session, port, variables, tryTo } = await atDesk('a/one', [scenario('a/one', { plant: { of: 'site/plant' }, ...row })])
  for (let i = 0; i < 25; i += 1) { await session.pass(1); await to('keep', '/', { as: 'session/try-1/again', means, ...(i === 0 ? {} : { 'begun from': i }) });
  await to('set', '/', { of: 'session/try-1/again' }) }
  const kept = await port.read('session/try-1/again')
  expect([kept!.name, kept!.of, JSON.stringify(kept).length < 1500]).toEqual(['session/try-1/again#25', 'a/one#1', true])
  expect(await variables('/g11')).toEqual({ shows: 40 })
  refused(await tryTo('set', '/g0', { link: { to: 'g11' } }), 'data', 'in a circle')
  expect((await session.look(ONE, { from, component: '/' }) as Done).time).toBe(25)
})

test('the same scenario with its components in the opposite order has the same variables after 8 s', async () => {
  const all = { plant: { of: 'site/plant' }, street: { of: 'road/street' }, amb: { of: 'road/ambulance', variables: { going: true } },
    log: { of: 'tools/log', parameters: { of: ['amb.along', 'plant/unit/rcp-a.flow'] } } }
  const after = async (contains: object): Promise<unknown[]> => {
    const { session, variables, look } = await atDesk('a/one', [scenario('a/one', contains)])
    await session.pass(8)
    return [await variables('/amb'), await variables(PUMP), await variables(UNIT), await variables(BUS), (await look('/log')).written]
  }
  expect(await after(all)).toEqual(await after(Object.fromEntries(Object.entries(all).reverse())))
})

/** Two engines that request of each other. Each requests of the other whenever something is requested of it, and once more whenever it reads what came of that. */
const ofEachOther = (realTime?: RealTime, most?: number) => {
  const passes: EngineCode = () => {
    const pass = (read: Read) => [...(read.roles.length === 0 ? [{ component: `${read.engine}-hand`, action: 'take' }] : []), { from: `${read.engine}-hand`, component: read.engine === '/a' ? '/b' : '/a', action: 'pass' }]
    return { compute: (_to, read) => (read.requested.length > 0 ? { requests: pass(read) } : {}), carryOut: (_request, read) => ({ done: true, requests: pass(read) }) }
  }
  return atDesk('a/one', [
    definition('x/passes', means, { engine: { code: 'passes', moves: [] }, actions: { pass: { means } } }), definition('x/hand', means, { role: { for: ['engine'], sees: ['.'], requests: ['a', 'b'] } }),
    scenario('a/one', { plant: { of: 'site/plant' }, a: { of: 'x/passes' }, b: { of: 'x/passes' }, 'a-hand': { of: 'x/hand' }, 'b-hand': { of: 'x/hand' } }, { session: { speed: 0 } })],
  { code: { ...code, passes }, ...(realTime && { 'real time': realTime }), ...(most !== undefined && { 'engines request': most }) })
}
test('whoever runs the server says how often engines may request at a stretch, and what was not carried out is told', async () => {
  const { session, port, to } = await ofEachOther(undefined, 6)
  await to('pass', '/a')
  await session.write()
  const { contains } = (await port.read('session/try-1'))!, [why, more] = ['a', 'b'].flatMap(name => contains![name]!.engine?.stands?.why ?? [])
  expect(more).toBeUndefined(); expect(why).toMatch(/^engines request at most 6 times at a stretch here, and its request was one more(; \d+ that waited behind it (was|were) not carried out either)?$/)
})
test('engines that request of each other: one of them stands at a hundred, and the session goes on', async () => {
  const { session, port, to, tryTo } = await ofEachOther()
  await to('pass', '/a')
  await session.write()
  const { contains } = (await port.read('session/try-1'))!, stand = ['a', 'b'].flatMap(name => contains![name]!.engine?.stands?.why ?? [])
  expect(stand).toEqual([expect.stringMatching(/^engines request at most 100 times at a stretch here, and its request was one more/)])
  // Whoever is there is answered, and the time passes.
  done(await tryTo('start', PUMP))
  await to('set', '/', { session: { speed: 1 } })
  await session.pass(2)
  expect((await session.look(ONE, { from, component: '/' })).time).toBe(2)
})
test('many requests of engines are carried out in turns with whatever else the program does', async () => {
  // Real time goes on by a fiftieth of a second whenever it is read. What is to wait for no time at all is a pause; an engine that is waited for has long enough.
  let real = 0, pauses = 0
  const { to, look } = await ofEachOther({ now: () => (real += 0.02), after: (seconds, does) => { if (seconds === 0) pauses += 1, setImmediate(does); return () => undefined }, 'an engine has': 1e9, 'an engine has to begin': 1e9 })
  pauses = 0
  let turns = 0, other = setImmediate(function turn() { turns += 1, other = setImmediate(turn) })
  await to('pass', '/a')
  clearImmediate(other)
  expect(pauses).toBeGreaterThan(10)
  expect(turns).toBeGreaterThan(0)
  // All of them were carried out.
  expect((await look('/b')).written!.at(-1)!.n).toBeGreaterThan(90)
})
test('no engine starts the session it is in again, whether it stands at its beginning, its time runs or it only tries it; whoever leads does', async () => {
  // It requests it whenever it computes, and tells what came of it.
  const again: EngineCode = () => ({
    compute: (_to, read) => ({ requests: [...(read.roles.length === 0 ? [{ component: '/hand', action: 'take' }] : []),
      ...[false, true].map(tried => ({ from: '/hand', component: '/', action: 'set', with: { of: 'a/one' }, ...(tried && { tried }) }))] }),
  })
  const { session, to } = await atDesk('a/one', [
    definition('x/again', means, { engine: { code: 'again', moves: [] } }), definition('x/hand', means, { role: { for: ['engine'], sees: ['/'], changes: ['/'] } }),
    scenario('a/one', { plant: { of: 'site/plant' }, again: { of: 'x/again' }, hand: { of: 'x/hand' } }, { session: { speed: 0 } })], { code: { ...code, again } })
  const lines = async () => done(await session.look(ONE, { from, component: '/' })).written!.filter(line => line.by === 'engine /again' && line.action === 'set')
  const atStart = await lines()
  expect(atStart.length).toBeGreaterThan(0)
  await to('set', '/', { session: { speed: 1 } })
  await session.pass(3)
  const all = await lines()
  expect(all.length).toBeGreaterThan(atStart.length)
  for (const { answer } of all) expect(answer).toMatchObject({ done: false, because: 'engine', why: 'No engine starts the session it is in again.' })
  // The time went on, and a person starts it again.
  expect((await session.look(ONE, { from, component: '/' })).time).toBe(3)
  await to('set', '/', { of: 'a/one' })
  expect((await session.look(ONE, { from, component: '/' })).time).toBe(0)
})
