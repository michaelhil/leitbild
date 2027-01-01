// The model, statement by statement: 1 to 40, component, scenario and engine. The number of a statement begins the title of its test.
import { expect, test } from 'bun:test'
import { type Computed, type Data, type Done, type EngineCode, type Read, type Refusal, checkDefinition, checkEngine, definitionsInMemory, useOver } from '../src/index.ts'
import { BUS, ONE, PUMP, UNIT, atDesk, begin, code, definition, done, from, handOf, refused, scenario, town } from './town.ts'

const means = 'm', pos = (x: number, y: number, turn = 0): object => ({ pos: [x, y, 0], turn })

test('1, 16: a scenario is made of components, each with a name, of a definition, and says only what differs, however far in', async () => {
  const { seen } = await atDesk('site/two',
    [scenario('site/two', { a: { of: 'site/plant', at: pos(1, 2),
    contains: { unit: { contains: { 'rcp-a': { parameters: { capacity: 60 }, variables: { flow: 5 } } } } } }, b: { of: 'site/plant' } })])
  expect(await seen('/a')).toMatchObject({ of: 'site/plant#1', at: pos(1, 2) })
  expect(await seen('/a/unit/rcp-a')).toMatchObject({ of: 'pwr/pump#1', parameters: { capacity: 60 }, variables: { flow: 5, running: true } })
  expect(await seen('/b/unit/rcp-a')).toMatchObject({ parameters: { capacity: 40 }, variables: { flow: 0 } })
})
test('2: properties are fixed; parameters are set; variables change while a session runs', async () => {
  const fixed = [definition('a/part', means, { properties: { weight: { is: 3, means } }, parameters: { size: { is: 1, means } },
    variables: { heat: { is: 0, means } } }), scenario('a/one', { p: { of: 'a/part' } })]
  const { tryTo, to, seen } = await atDesk('a/one', fixed)
  refused(await tryTo('set', '/p', { parameters: { weight: 4 } }), 'data', '"weight" is not known')
  refused(await tryTo('set', '/p', { properties: { weight: 4 } }), 'message', '"properties" is not known')
  await to('set', '/p', { parameters: { size: 2 }, variables: { heat: 9 } })
  expect(await seen('/p')).toMatchObject({ parameters: { size: 2 }, variables: { heat: 9 } })
})
test('3: a definition is data with a name, and no code', () => {
  expect(checkDefinition(definition('a/b', means, { parameters: { x: { is: () => 1, means } } })).faults).toBeDefined()
})
test('4: a definition that lacks a meaning does not start', () => {
  for (const wrong of [{ form: 'definition/1', name: 'a/b' }, definition('a/b', means, { variables: { x: { is: 1 } } }),
    definition('a/b', means, { actions: { go: {} } })]) expect(JSON.stringify(checkDefinition(wrong).faults)).toContain('is needed')
})
test('5, 6: data is checked wherever it enters: in a definition, in a scenario, in a request, and of a variable', async () => {
  expect(checkDefinition(definition('a/b', means, { parameters: { x: { is: 9, limits: [0, 5], means } } })).faults).toBeDefined()
  const wrong = await begin('a/one', [scenario('a/one', { amb: { of: 'road/ambulance', parameters: { speed: 80 }, variables: { going: 'yes' } } })])
  expect(refused(wrong.answer, 'data', 'does not start').faults).toMatchObject([{ component: '/amb',
    why: expect.stringContaining('at most 50') }, { component: '/amb', why: expect.stringContaining('not true or false') }])
  const { tryTo } = await atDesk()
  for (const [action, component, sent] of [['set', '/amb', { variables: { along: 'far' } }],
    ['take in', '/', { name: 'x', of: 'road/ambulance', parameters: { speed: -1 } }], ['drive', PUMP, { turns: 'fast' }]] as const)
    refused(await tryTo(action, component, sent), 'data', '')
  // null is "not set" for a variable, and an engine's own words for it
  expect(await tryTo('set', '/amb', { variables: { along: null } })).toMatchObject({ done: true, was: { variables: { along: 0 } } })
})
test('7: a definition that is of another has its variables and actions, and an engine that moves the one moves the other', async () => {
  const { seen } = await atDesk('a/one',
    [definition('road/fast ambulance', means, { of: 'road/ambulance', parameters: { speed: { is: 9, means } } }),
    scenario('a/one', { street: { of: 'road/street' }, amb: { of: 'road/fast ambulance' } })])
  expect(await seen('/amb')).toMatchObject({ 'moved by': '/street', parameters: { speed: 9 }, variables: { along: 0 },
    'may be requested': ['start', 'stop', 'start later', 'look at'] })
})
test('8, 74: a definition written again gets the next number; what was kept says numbers, and starts as it was kept', async () => {
  const { to, port } = await atDesk()
  await to('keep', '/', { as: 'agent/one/town', means })
  await port.write({ ...(await port.read('road/ambulance'))!, name: 'road/ambulance', means: 'Another one.' })
  expect(JSON.stringify(await port.read('agent/one/town'))).toContain('site/town#1')
  const again = await atDesk('agent/one/town', [], { definitions: port, name: 'try-2' })
  expect((await again.seen('/amb')).of).toBe('road/ambulance#1')
  await again.to('take in', '/', { name: 'new', of: 'road/ambulance' })
  expect((await again.seen('/new')).of).toBe('road/ambulance#2')
})
test('9: definitions are filed by their names, and the first part says whose they are', async () => {
  const { port, to } = await atDesk()
  await to('keep', '/amb', { as: 'session/try-1/my ambulance', means })
  expect(await port.names('road')).toEqual(['road/ambulance#1', 'road/cab#1', 'road/crew ambulance#1', 'road/street#1', 'road/town#1'])
  expect(await port.names('session/try-1')).toEqual(['session/try-1/my ambulance#1'])
})
test('10: no request writes a definition for all', async () => {
  const { tryTo } = await atDesk()
  refused(await tryTo('keep', '/amb', { as: 'road/ambulance', means }), 'message', 'keep writes under')
})
test('11: a name in a parameter is read from the scenario of the component, and refused where nothing is there, or no such variable', async () => {
  const { tryTo, to, seen } = await atDesk('site/town', [scenario('a/one', { amb: { of: 'road/ambulance', parameters: { home: 'nowhere' } } })])
  await to('set', '/amb', { parameters: { home: 'plant/unit' } })
  expect((await seen('/amb')).parameters).toMatchObject({ home: 'plant/unit' })
  refused(await tryTo('set', '/amb', { parameters: { home: 'unit' } }), 'data', 'names /unit, and no component is there')
  await to('set', '/amb', { parameters: { home: '/plant/unit/rcp-a.flow' } })
  refused(await tryTo('set', '/amb', { parameters: { home: '/plant/unit/rcp-a.flows' } }), 'data', 'has no variable "flows"')
  const wrong = await begin('a/one', [scenario('a/one', { amb: { of: 'road/ambulance', parameters: { home: 'nowhere' } },
    b: { of: 'road/ambulance', parameters: { home: 'amb.colour' } } })])
  expect(refused(wrong.answer, 'data', '').faults).toMatchObject([{ component: '/amb',
    why: expect.stringContaining('no component is there') }, { component: '/b', why: expect.stringContaining('no variable "colour"') }])
})
/** A line takes in a lamp by its own law when it first computes; a pointer names what it points at, and is moved by an engine that reads it. */
const line: EngineCode = async read => { if (read.files.length > 0) await read.file('a'); return { compute: (_to, now) => now.component(`${now.engine}/lamp`) ? {} : { takesIn: { lamp: { of: 'a/lamp' } } } } }
const points: EngineCode = () => ({ compute: (_to, read) => ({ variables: { [read.engine]: { finds: read.moves.filter(name => read.component(read.component(name)!.parameters.to as string) !== undefined).length } } }) })
const lines = (...more: object[]): object[] => [definition('a/lamp', means, { variables: { lit: { is: false, means } } }), definition('a/line', means, { engine: { code: 'line', moves: ['a/lamp'] } }),
  definition('a/broken line', means, { of: 'a/line', engine: { code: 'line', moves: ['a/lamp'], files: [{ file: 'a', checksum: 'x' }] } }),
  definition('a/pointer', means, { parameters: { to: { sort: 'name', means } } }), definition('a/guide', means, { engine: { code: 'points', moves: ['a/pointer'] }, variables: { finds: { is: 0, means } } }), ...more]
const pointer = (to: string): object => ({ of: 'a/pointer', parameters: { to } }), guide = { guide: { of: 'a/guide' } }
test('11, 35: a name may lead to what an engine takes in as it begins: names are looked at once a start or a change was computed', async () => {
  const given = { code: { ...code, line, points } }, all = lines(scenario('a/one', { ...guide, first: pointer('line/lamp'), line: { of: 'a/line' } }),
    scenario('a/bad', { ...guide, first: pointer('line/lamp'), second: pointer('line/none'), third: pointer('line/lamp.colour'), line: { of: 'a/line' } }))
  const { to, tryTo, seen, session, answer, port } = await atDesk('a/one', all, given)
  expect((answer as Done).faults).toBeUndefined()
  // Each reads what was before (34): the guide finds it from its next computing on.
  expect((await seen('/guide')).variables).toEqual({ finds: 0 })
  await session.pass(1)
  expect((await seen('/guide')).variables).toEqual({ finds: 1 })
  // So it is where both are taken in at once, and where "/" is set anew.
  await to('take in', '/', { name: 'yard', of: 'road/town', contains: { line: { of: 'a/line' }, first: pointer('line/lamp') } })
  await to('set', '/first', { parameters: { to: 'yard/line/lamp.lit' } })
  expect(refused(await tryTo('take in', '/', { name: 'court', of: 'road/town', contains: { line: { of: 'a/line' }, first: pointer('line/none') } }), 'data', 'names /court/line/none, and no component is there').faults).toHaveLength(1)
  expect(Object.keys((await seen('/')).contains!)).not.toContain('court')
  await to('set', '/', { of: 'a/one' })
  expect(refused(await tryTo('set', '/', { of: 'a/bad' }), 'data', 'names /line/none').faults).toHaveLength(2)
  expect((await seen('/first')).parameters).toEqual({ to: 'line/lamp' })
  // What was kept has the lamp in it: started anew, its names lead there.
  await to('keep', '/', { as: 'agent/one/kept', means })
  expect((await begin('agent/one/kept', [], { ...given, name: 'try-2', definitions: port })).answer).toMatchObject({ done: true })
  let ended = 0
  const ends: EngineCode = async read => ({ ...await line(read) as object, compute: (to, now) => ({ takesIn: to === 0 && !now.component('/line/lamp') ? { lamp: { of: 'a/lamp' } } : {} }), end: () => { ended += 1 } })
  const bad = await begin('a/bad', all, { code: { ...code, line: ends, points } })
  expect(refused(bad.answer, 'data', 'The scenario a/bad does not start').faults?.map(one => one.component)).toEqual(['/second', '/third'])
  expect([bad.session === undefined, ended]).toEqual([true, 1])
})
test('11, 37: a name that leads into an engine that stands is told as a fault, and refuses nothing', async () => {
  const all = lines(scenario('a/one', { ...guide, first: pointer('line/lamp'), line: { of: 'a/broken line' } }), scenario('a/two', { ...guide, first: pointer('none/lamp'), line: { of: 'a/broken line' } }))
  const given = { code: { ...code, line, points } }, { answer, to } = await atDesk('a/one', all, given), told = { component: '/first', why: 'its parameter "to" names /line/lamp, and no component is there' }
  expect((answer as Done).faults).toEqual([told, { component: '/line', why: expect.stringContaining('no way was given to read its file') }])
  expect((await to('take in', '/', { name: 'second', ...pointer('line/lamp') })).faults).toEqual([{ ...told, component: '/second' }])
  refused((await begin('a/two', all, given)).answer, 'data', 'names /none/lamp')
})
test('34, 40: the check of an engine tells one that does not leave a name for its next computing', async () => {
  const strict: EngineCode = () => ({ compute: (_to, read): Computed | Refusal => (read.component(read.component('/first')!.parameters.to as string) === undefined ? { done: false, why: 'nothing is there' } : {}) })
  const tried = { definitions: definitionsInMemory([...town, ...lines(scenario('a/one', { ...guide, first: pointer('line/lamp'), line: { of: 'a/line', contains: { lamp: { of: 'a/lamp' } } } }))] as never), scenario: 'a/one', 'kept at': 2, further: 2 }
  expect(await checkEngine({ ...tried, code: { ...code, line, points } })).toEqual([])
  expect((await checkEngine({ ...tried, code: { ...code, line, points: strict } }))[0]).toBe('/guide does not leave a name for its next computing: when it first computes, /line/lamp may not be there yet. nothing is there')
})
test('12: where a component is put is counted from what is around it, and where an engine has moved it to is the variable "at"', async () => {
  const { to, seen, session } = await atDesk('a/one',
    [scenario('a/one', { town: { of: 'road/town', at: pos(100, 0, 90), contains: { amb: { of: 'road/ambulance', at: pos(5, 0) } } },
    street: { of: 'road/street' }, there: { of: 'road/ambulance', variables: { at: pos(7, 7) } } })])
  expect((await seen('/town/amb')).where as Data).toEqual(pos(100, 5, 90) as never)
  expect((await seen('/there')).where as Data).toEqual(pos(7, 7) as never)
  await to('start', '/town/amb')
  await session.pass(2)
  expect(await seen('/town/amb')).toMatchObject({ at: pos(5, 0), variables: { at: pos(4, 0) }, where: pos(100, 4, 90) })
  const earth = await atDesk('a/two',
    [scenario('a/two', { site: { of: 'road/town', at: { lon: 10, lat: 60 },
    contains: { yard: { of: 'road/town', at: { pos: [0, 111.41229, 0] } } } } })])
  expect((await earth.seen('/site/yard')).where).toMatchObject({ lon: 10, lat: 60.001 })
  expect(checkDefinition(definition('a/b', means, { variables: { at: { sort: 'data', means } } })).faults).toBeDefined()
  // What a session kept of a component that an engine had moved says it, and says it as a variable only.
  const kept = (list: string): unknown => checkDefinition(definition('session/try-1/taken out 1', means, { of: 'road/ambulance#1', kept: true, [list]: { at: { sort: 'data', means, is: pos(4, 0) } } })).faults
  expect(kept('variables')).toBeUndefined()
  expect(kept('parameters')).toBeDefined()
})
test('13: connected with, said at either of the two, holds for both, and is given whole', async () => {
  const { to, seen, tryTo } = await atDesk('a/one',
    [scenario('a/one', { a: { of: 'road/town' }, b: { of: 'road/town', connected: ['a'] }, c: { of: 'road/town' } })])
  expect([(await seen('/a')).connected, (await seen('/b')).connected]).toEqual([['b'], ['a']])
  const answer = await to('set', '/a', { connected: ['c'] })
  expect(answer.was).toEqual({ connected: ['b'] })
  expect([(await seen('/a')).connected, (await seen('/b')).connected, (await seen('/c')).connected]).toEqual([['c'], undefined, ['a']])
  await to('set', '/a', answer.was as object)
  expect((await seen('/b')).connected).toEqual(['a'])
  expect((await tryTo('set', '/a', { connected: ['z'] }) as { faults?: unknown }).faults).toMatchObject([{ why: expect.stringContaining('connected with z') }])
})
test('14: linked, a component shows the variables of the other as its own and passes its actions on, by the names the link gives', async () => {
  const { to, seen, tryTo, session } = await atDesk()
  await session.pass(2)
  await to('set', '/room/gauge', { link: { to: '../plant/unit/rcp-a', as: { shows: 'flow' } } })
  await to('set', '/room/pump switch', { link: { to: '../plant/unit/rcp-a', as: { 'is on': 'running', on: 'start', off: 'stop' } } })
  expect((await seen('/room/gauge')).variables).toEqual({ shows: 20 })
  const off = await to('off', '/room/pump switch')
  expect(off).toMatchObject({ told: 'Passed on as stop. Now: is on false. It was true.', now: { variables: { 'is on': false } } })
  expect((await seen(PUMP)).variables).toMatchObject({ running: false })
  expect((await seen('/room/pump switch')).variables).toEqual({ 'is on': false })
  refused(await tryTo('set', '/room/gauge', { variables: { shows: 1 } }), 'data', 'shown through a link')
  refused(await tryTo('set', '/room/gauge', { link: { to: '../plant/unit/rcp-a', as: { shows: 'running' } } }), 'data', 'of another sort')
  refused(await tryTo('set', '/room/gauge', { link: { to: '../plant/unit/rcp-a' } }), 'data', 'its link passes nothing')
  for (const [component, why] of [['/street', 'an engine is not linked'], ['/instructor', 'a role is not linked'],
    [PUMP, 'which moves it']] as const) refused(await tryTo('set', component, { link: { to: '/amb' } }), 'data', why)
  await to('set', '/room/gauge', { link: null })
  expect((await seen('/room/gauge')).variables).toEqual({})
})
test('15: a scenario is a component that contains components, and nothing is taken into any other', async () => {
  refused(await (await atDesk()).tryTo('take in', '/amb', { name: 'x', of: 'road/ambulance' }), 'data', '/amb is no scenario')
})
test('17: a name the definition has not is a component more, and null says that a component is not there', async () => {
  const { seen, tryTo } = await atDesk('a/one',
    [scenario('a/one', { plant: { of: 'site/plant', contains: { unit: { contains: { bus: null, 'rcp-b': { of: 'pwr/pump' } } } } } })])
  expect(Object.keys((await seen('/plant/unit')).contains!)).toEqual(['rcp-a', 'rcp-b'])
  refused(await tryTo('set', BUS, { variables: { powered: false } }), 'name', 'There is no component')
  refused((await begin('a/two', [scenario('a/two', { plant: { of: 'site/plant', contains: { x: {} } } })])).answer, 'data', 'says no "of"')
  expect(useOver({ of: 'a/b', parameters: { x: 1 } }, { parameters: { y: 2 } })).toEqual({ of: 'a/b', parameters: { x: 1, y: 2 } })
})
test('18: what is looked at can be sent back: one form', async () => {
  const { seen, to } = await atDesk(), { of, at, parameters, variables } = await seen('/amb')
  await to('take in', '/', { name: 'copy', of, at, parameters, variables })
  expect(await seen('/copy')).toMatchObject({ of, at, parameters, variables } as object)
})
test('19: a component that contains may say which definitions it takes', async () => {
  refused(await (await atDesk()).tryTo('take in', UNIT, { name: 'x', of: 'road/ambulance' }), 'data', '/plant/unit takes only pwr/pump, pwr/bus')
})
test('20: a scenario that contains itself, a definition that is of itself and links in a circle are refused, written and started', async () => {
  const link = (to: string): object => ({ of: 'room/indicator', link: { to } })
  refused((await begin('a/one', [scenario('a/one', { x: { of: 'a/two' } }), scenario('a/two', { x: { of: 'a/one' } })])).answer, 'data',
    'contains itself')
  refused((await begin('a/one', [definition('a/one', means, { of: 'a/two' }), definition('a/two', means, { of: 'a/one' })])).answer, 'name',
    'is of itself')
  refused((await begin('a/one', [scenario('a/one', { a: link('b'), b: link('a') })])).answer, 'data', 'in a circle')
  const { tryTo } = await atDesk('a/one', [scenario('a/one', { a: link('b'), b: { of: 'room/indicator' } })])
  refused(await tryTo('set', '/b', { link: { to: 'a' } }), 'data', 'in a circle')
})
test('21, 22: the code an engine names moves components: it computes their variables and carries out their actions', async () => {
  const { to, variables, session } = await atDesk()
  await to('start', '/amb')
  await session.pass(3)
  expect(await variables('/amb')).toMatchObject({ going: true, along: 6 })
})
test('23: no request changes the code of an engine', async () => {
  const { tryTo } = await atDesk()
  refused(await tryTo('set', '/street', { engine: { code: 'pwr' } }), 'message', 'no use changes "code"')
})
test('24: a component is moved by the engine it is in, then by one beside it, then by one further out', async () => {
  const contains = { street: { of: 'road/street', contains: { a: { of: 'road/ambulance' } } }, amb: { of: 'road/ambulance' },
    near: { of: 'road/town', contains: { street: { of: 'road/street' }, amb: { of: 'road/ambulance' } } },
    far: { of: 'road/town', contains: { in: { of: 'road/town', contains: { amb: { of: 'road/ambulance' } } } } } }
  const { seen, to } = await atDesk('a/one', [scenario('a/one', contains)])
  for (const [name, engine] of [['/street/a', '/street'], ['/amb', '/street'], ['/near/amb', '/near/street'],
    ['/far/in/amb', '/street']] as const) expect((await seen(name))['moved by']).toBe(engine)
  expect((await to('take in', '/far', { name: 'street', of: 'road/street' })).told).toContain('Moved now by /far/street: /far/in/amb')
})
test('25: two engines are never equally near to a component both move', async () => {
  const { tryTo, seen } = await atDesk()
  refused(await tryTo('take in', '/', { name: 'second', of: 'road/street' }), 'data', 'two engines are equally near')
  expect(Object.keys((await seen('/')).contains!)).not.toContain('second')
})
test('26: an engine, a role and a linked component are moved by no engine', async () => {
  const { seen, to } = await atDesk()
  for (const name of ['/street', '/instructor']) expect((await seen(name))['moved by']).toBeUndefined()
  await to('take in', '/', { name: 'model', of: 'road/ambulance', link: { to: 'amb' } })
  expect((await seen('/model'))['moved by']).toBeUndefined()
})

/** A session with one engine of this code beside an ambulance, which it moves. */
const withCode = async (own: EngineCode, more: object = {}): Promise<Awaited<ReturnType<typeof atDesk>>> => atDesk('a/one', [
  definition('a/engine', means, { engine: { code: 'own', moves: ['road/ambulance'] },
    variables: { a: { is: 0, means }, b: { sort: 'data', means } } }), scenario('a/one',
    { engine: { of: 'a/engine' }, amb: { of: 'road/ambulance' }, plant: { of: 'site/plant' }, ...more }),
], { code: { ...code, own } })
const computes = (does: (to: number, read: Read) => Computed): EngineCode => () => ({ compute: does, carryOut: () => ({ done: true }) })

test('27: an engine computes its own variables and those of what it moves, and no others', async () => {
  const { seen } = await withCode(computes(() => ({ variables: { [PUMP]: { flow: 1 } } })))
  expect((await seen('/engine')).engine?.stands?.why).toBe(`it gave variables of ${PUMP}, which it does not move`)
})
test('28: an engine takes components in and out of itself, and only components it moves', async () => {
  const { to, seen, tryTo } = await atDesk()
  await to('bring', '/street', { as: 'extra' })
  expect(await seen('/street/extra')).toMatchObject({ parameters: { speed: 3 }, 'moved by': '/street' })
  await to('send out', '/street', { as: 'extra' })
  refused(await tryTo('start', '/street/extra'), 'name', 'There is no component')
  refused(await tryTo('send out', '/street', { as: 'extra' }), 'engine', 'which it does not move')
  const wrong = await withCode(computes(() => ({ takesIn: { p: { of: 'pwr/pump' } } })))
  expect((await wrong.seen('/engine')).engine?.stands?.why).toContain('which it does not move')
})
test('29, 30: an engine reads what is in the scenario it is in and what is connected, and only what was requested since it last computed',
  async () => {
  const read: unknown[] = []
  const own: EngineCode = () => ({ compute: (_to,
    r) => { read.push([r.component('/far/x') !== undefined, r.component('/in/amb')?.of, r.component('/far')?.of,
    r.requested.map(one => [one.action, one.from])]); return {} } })
  const { to, session } = await atDesk('a/one', [definition('a/engine', means, { engine: { code: 'own', moves: ['road/ambulance'] } }),
    scenario('a/one', { in: { of: 'road/town', contains: { engine: { of: 'a/engine' },
      amb: { of: 'road/ambulance', connected: ['/far'] } } }, far: { of: 'road/town', contains: { x: { of: 'road/town' } } } })], { code: { own } })
  await to('set', '/in/amb', { parameters: { speed: 4 } })
  read.length = 0
  await session.pass(2)
  expect(read).toEqual([[false, 'road/ambulance#1', 'road/town#1', [['set', from]]], [false, 'road/ambulance#1', 'road/town#1', []]])
})
test('31: an engine takes a role only in the scenario it is in', async () => {
  const own = computes((_to, read) =>
    ({ requests: read.roles.length > 0 ? [] : [{ component: '/in/desk', action: 'take' }, { component: '/desk', action: 'take' }] }))
  const { look } = await atDesk('a/two', [
    definition('a/desk', means, { role: { for: ['engine'], sees: ['.'] } }), definition('a/engine', means, { engine: { code: 'own', moves: [] } }),
    scenario('a/two', { engine: { of: 'a/engine' }, desk: { of: 'a/desk' }, in: { of: 'road/town', contains: { desk: { of: 'a/desk' } } } }),
  ], { code: { own } })
  expect((await look('/')).written?.map(line => [line.component, line.answer?.done]).slice(0, 2)).toEqual([['/in/desk', false], ['/desk', true]])
})
test('32: an engine need not be done at once', async () => {
  const { variables, session } = await withCode(() =>
    ({ compute: async (to, read) => { await Bun.sleep(1); return { variables: { [read.engine]: { a: to } } } } }))
  await session.pass(3)
  expect(await variables('/engine')).toMatchObject({ a: 3 })
})
test('33, 37: the time runs as fast as the engines can and says how fast; one that is not done within the stated seconds stands', async () => {
  let real = 0
  const slow: EngineCode = () => ({ compute: () => { real += 0.5; return {} } })
  const port = { now: () => real, after: (seconds: number, does: () => void) => { if (seconds === 0) setImmediate(does); return () => {} }, 'an engine has': 1, 'an engine has to begin': 1 }
  const { to, look, session } = await atDesk('a/one', [definition('a/engine', means, { engine: { code: 'slow', moves: [] } }),
    scenario('a/one', { engine: { of: 'a/engine' } })], { code: { slow }, 'real time': port })
  await to('set', '/', { session: { speed: 10 } })
  await session.pass(2)
  const seen = await look('/')
  expect([seen.time! < 20, (seen.seen as { session: { 'runs at': number; speed: number } }).session]).toMatchObject([true, { speed: 10 }])
  expect((seen.seen as { session: { 'runs at': number } }).session['runs at']).toBeLessThan(5)
  const never: EngineCode = () => ({ compute: to => (to > 0 ? new Promise(() => {}) : {}) })
  const stuck = await atDesk('a/one', [definition('a/engine', means, { engine: { code: 'never', moves: [] } }),
    scenario('a/one', { engine: { of: 'a/engine' }, plant: { of: 'site/plant' } })],
    { code: { ...code, never }, 'real time': { now: () => 0, after: (_s, does) => { const id = setTimeout(does, 5); return () =>
      clearTimeout(id) }, 'an engine has': 1, 'an engine has to begin': 1 } })
  await stuck.session.pass(2)
  expect((await stuck.seen('/engine')).engine?.stands).toEqual({ time: 0, why: 'it was not done within 1 seconds, the most it has here for one step' })
  expect((await stuck.variables(PUMP)).flow).toBe(20)
})
test('34: every engine reads the variables as they were before, so the order of engines changes nothing', async () => {
  const follows = (other: string): EngineCode => () =>
    ({ compute: (to, read) => (to > read.computedTo
    ? { variables: { [read.engine]: { a: (read.component(other)!.variables.a as number) + 1 } } } : {}) })
  const engine = (name: string): object => definition(`a/${name}`, means, { engine: { code: name, moves: [] }, variables: { a: { is: 0, means } } })
  for (const names of [['x', 'y'], ['y', 'x']]) {
    const { session, variables } = await atDesk('a/one', [engine('x'), engine('y'),
      scenario('a/one', Object.fromEntries(names.map(name => [name, { of: `a/${name}` }])))], { code: { x: follows('/y'), y: follows('/x') } })
    await session.pass(3)
    expect([await variables('/x'), await variables('/y')]).toEqual([{ a: 3 }, { a: 3 }])
  }
})
test('35: with no time passed an engine computes only when its components were changed; before keep, one that has not read all requests',
  async () => {
  const computed: string[] = []
  const own: EngineCode = () => ({ compute: (to, read) => { computed.push(`${to}:${read.requested.map(one => one.action).join(',')}`); return {} } })
  const { to, look } = await withCode(own)
  await look('/')
  await to('stop', PUMP)
  expect(computed).toEqual(['0:'])
  await to('set', '/amb', { parameters: { speed: 4 } })
  await to('keep', '/', { as: 'session/try-1/a', means })
  await to('keep', '/', { as: 'session/try-1/b', means })
  expect(computed).toEqual(['0:', '0:take,stop', '0:set', '0:keep'])
})
test('36, 103: an engine may refuse a change it cannot go on with, and then nothing is changed', async () => {
  const { tryTo, seen } = await atDesk()
  expect(refused(await tryTo('set', '/amb', { at: pos(1, 1), parameters: { speed: 7 } }), 'engine',
    'nothing drives at 7 here').instead).toBe('Send another speed.')
  expect(await seen('/amb')).toMatchObject({ at: pos(5, 5, 90), parameters: { speed: 2 } })
  const fails = await withCode(() => ({ compute: (_to,
    read) => { if (read.component('/amb')!.parameters.speed === 9) throw new Error('division by zero'); return {} } }))
  refused(await fails.tryTo('set', '/amb', { parameters: { speed: 9 } }), 'engine', 'its code failed: division by zero')
})
test('38: an engine that stands is named by a look at "/", and is taken out or begun anew', async () => {
  const { look, tryTo, to, session } = await atDesk('site/town', [],
    { code: { pwr: code.pwr!, street: () =>
    ({ compute: (to, read) => { if (read.computedTo === 0 && to > 0) throw new Error('no road'); return {} } }) } })
  await session.pass(1)
  expect((await look('/')).faults).toEqual([{ component: '/street', why: 'this engine stands since 00:00:00: its code failed: no road' }])
  expect(refused(await tryTo('start', '/amb'), 'engine', 'stands since 00:00:00').instead).toContain('set its "of" to begin that part anew')
  await to('set', '/amb', { parameters: { speed: 3 } })
  await to('set', '/street', { of: 'road/street' })
  expect((await look('/')).faults).toBeUndefined()
})
test('37, 38, 78: where an engine will not begin from what was kept, every role is told that the session does not go on, and nothing it would refuse is offered', async () => {
  const seesNot = definition('a/desk', means, { role: { for: ['person'], sees: ['plant'] } }), more = [seesNot, scenario('site/one', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, plant: { of: 'site/plant' }, desk: { of: 'a/desk' }, instructor: { of: 'site/instructor' } })]
  const { session, port, seen } = await atDesk('site/one', more); done(await session.request(ONE, { component: '/desk', action: 'take' }))
  await session.pass(2)
  expect([(await seen('/')).session?.['goes on'], (await seen('/amb'))['may be requested']]).toEqual([undefined, expect.arrayContaining(['start'])])
  await session.rest()
  const later = { definitions: port, code: { ...code, street: () => ({ done: false as const, why: 'it was kept by another' }) } }
  // Woken, and woken once more after it rested so.
  for (let i = 0; i < 2; i += 1) {
    const again = await begin('session/try-1', [], later), one = handOf(again.session), blind = handOf(again.session, ONE, '/desk')
    expect(done(again.answer).seen).toMatchObject({ session: { 'goes on': false } })
    expect([(await one.seen('/')).session?.['goes on'], (await blind.seen('/')).session?.['goes on'], (await blind.look('/')).faults]).toEqual([false, false, undefined])
    expect((await one.seen('/amb'))['may be requested']).toEqual([])
    expect((await one.seen(PUMP))['may be requested']).toContain('stop')
    refused(await one.tryTo('start', '/amb'), 'engine', 'it was kept by another')
    await again.session.rest()
  }
  // One that fails while the time runs stands, and that is not the same: the rest of what it was asked is told as before.
  const fails = await atDesk('site/town', [], { code: { ...code, street: () => ({ compute: (to, read) => { if (read.computedTo === 0 && to > 0) throw new Error('no road'); return {} } }) } })
  await fails.session.pass(1)
  expect([(await fails.look('/')).faults?.length, (await fails.seen('/')).session?.['goes on']]).toEqual([1, undefined])
})
test('39, 40: started from what was kept an engine goes on as it was, and the standard check says where it does not', async () => {
  const more = [scenario('site/driving', { street: { of: 'road/street' }, amb: { of: 'road/ambulance' }, plant: { of: 'site/plant' } })]
  const tried = { scenario: 'site/driving', 'kept at': 5, further: 7, requests: [{ time: 1, component: '/amb', action: 'start' },
    { time: 3, component: PUMP, action: 'stop' }] }
  expect(await checkEngine({ definitions: definitionsInMemory([...town, ...more]), code, ...tried, tolerance: 1e-9 })).toEqual([])
  // It holds something it says to nobody: started from what was kept, it does not go on as it was.
  const holds = (says: boolean): EngineCode =>
    read => { let far = (read.component('/engine')!.variables.b as { far: number } | undefined)?.far ?? 0;
    return { compute: (to, r) => { far += to - r.computedTo; return { variables: { '/engine': { a: far } } } },
    ...(says ? { carries: () => ({ '/engine': { b: { far } } }) } : {}) } }
  const one = [definition('a/engine', means, { engine: { code: 'own', moves: [] },
    variables: { a: { is: 0, means }, b: { sort: 'data', means } } }), scenario('a/one', { engine: { of: 'a/engine' } })]
  expect(await checkEngine({ definitions: definitionsInMemory([...town, ...one]), code: { own: holds(false) }, scenario: 'a/one',
    'kept at': 5, further: 4 })).toEqual(['/engine.a is 9, and started from what was kept 4'])
  const good = (await checkEngine({ definitions: definitionsInMemory([...town, ...one]), code: { own: holds(true) }, scenario: 'a/one',
    'kept at': 5, further: 4 })).filter(fault => !fault.startsWith('/engine.b'))
  expect(good).toEqual([])
})
test('40: one that goes on a step late passes a mark within a tolerance in time, and only within it; a full name goes before the name alone', async () => {
  // Started from what was kept it is `late` seconds behind.
  const runs = (late: number): EngineCode => read => { const behind = read.computedTo > 0 ? late : 0
    return { compute: to => { const t = Math.round((to - behind) * 10) / 10, open = t >= 8
      return { variables: { '/loop': { flow: t, open, word: open ? 'open' : 'shut', since: open ? 8 : null, all: { open, flow: [t, open] } }, '/tank': { flow: t } } } } } }
  const variables = { flow: { is: 0, means }, open: { is: false, means }, word: { is: 'shut', means }, since: { sort: 'number', means }, all: { sort: 'data', means } }
  const all = [definition('a/loop', means, { engine: { code: 'own', moves: ['a/tank'] }, variables }), definition('a/tank', means, { variables: { flow: { is: 0, means } } }),
    scenario('a/one', { loop: { of: 'a/loop' }, tank: { of: 'a/tank' } })]
  const check = async (further: number, more: object, late = 0.1): Promise<string[]> => (await checkEngine({ definitions: definitionsInMemory([...town, ...all]), code: { own: runs(late) },
    scenario: 'a/one', step: 0.1, 'kept at': 5, further, ...more })).map(fault => fault.split(' ')[0]!).sort()
  const marked = ['/loop.all', '/loop.open', '/loop.since', '/loop.word'], off = { tolerance: 0.11 }
  // At 8.0, the mark, one is over it and the other not; at 8.1 both are.
  expect(await check(3, off)).toEqual(marked)
  expect(await check(3.1, off)).toEqual([])
  expect(await check(3, { ...off, 'tolerance in time': 0.1 })).toEqual([])
  // The other way round: the one that was started again is ahead, and what it has comes later in the one that went on.
  expect(await check(2.9, off, -0.1)).toEqual(marked)
  expect(await check(2.9, { ...off, 'tolerance in time': 0.1 }, -0.1)).toEqual([])
  // Two steps late is too late by one.
  expect(await check(3.1, { tolerance: 0.21, 'tolerance in time': 0.1 }, 0.2)).toEqual(marked)
  expect(await check(3.1, { tolerance: 0.21, 'tolerance in time': 0.2 }, 0.2)).toEqual([])
  // By name.
  expect(await check(3, { ...off, 'tolerance in time': { open: 0.1, '/loop.word': 0.1, '/tank.since': 0.1 } })).toEqual(['/loop.all', '/loop.since'])
  expect(await check(4, { tolerance: { all: 1, flow: 0.11 } })).toEqual([])
  expect(await check(4, { tolerance: { all: 1, '/loop.flow': 0.11 } })).toEqual(['/tank.flow'])
  expect(await check(4, { tolerance: { all: 1, flow: 0.11, 'tank.flow': 0 } })).toEqual(['/tank.flow'])
  // One that is exact passes with no tolerance, as ever.
  expect(await check(3, {}, 0)).toEqual([])
})
test('40: a number that jumps at a mark may do so within a tolerance in time, and one that is off at every step is off all the same', async () => {
  // Till the mark at 8 the power is near 100 and then near 3, and it is never still; `off`: how far it is from what it would be.
  const runs = (late: number, off: number): EngineCode => read => { const again = read.computedTo > 0
    return { compute: to => { const t = Math.round((to - (again ? late : 0)) * 10) / 10, power = (t >= 8 ? 3 : 100) + (t % 0.4) / 100 + (again ? off : 0)
      return { variables: { '/loop': { power, list: [power, 1], open: t >= 8 } } } } } }
  const all = [definition('a/loop', means, { engine: { code: 'own', moves: [] }, variables: { power: { is: 0, means }, list: { sort: ['number'], means }, open: { is: false, means } } }),
    scenario('a/one', { loop: { of: 'a/loop' } })]
  const check = async (further: number, late: number, off: number, more: object): Promise<string[]> => (await checkEngine({ definitions: definitionsInMemory([...town, ...all]),
    code: { own: runs(late, off) }, scenario: 'a/one', step: 0.1, 'kept at': 5, further, tolerance: 0.01, ...more })).map(fault => fault.split(' ')[0]!).sort()
  const time = { 'tolerance in time': 0.1 }, both = ['/loop.list', '/loop.power']
  expect(await check(3, 0.1, 0, {})).toEqual(['/loop.list', '/loop.open', '/loop.power'])
  expect(await check(3, 0.1, 0, time)).toEqual([])
  expect(await check(2.9, -0.1, 0, time)).toEqual([])
  expect(await check(3.1, 0.2, 0, time)).toEqual(['/loop.list', '/loop.open', '/loop.power'])
  // Off by more than its tolerance: far from the mark, at it, and where it is late there too.
  for (const further of [1, 3, 5]) expect(await check(further, 0, 0.05, time)).toEqual(both)
  expect(await check(3, 0.1, 0.05, time)).toEqual(both)
  expect(await check(3, 0.1, 0.005, time)).toEqual([])
  // The time is said for one variable, and holds for no other.
  expect(await check(3, 0.1, 0, { 'tolerance in time': { power: 0.1, open: 0.1 } })).toEqual(['/loop.list'])
})
test('27: what an engine gives is written as a file holds it: nothing undefined, no -0, no number that is not finite, and only what differs', async () => {
  const gives = async (a: unknown, b: unknown): Promise<Awaited<ReturnType<typeof withCode>>> =>
    withCode(computes(() => ({ variables: { '/engine': { a, b } as never } })))
  const plain = await gives(-0, { x: undefined, y: -0, z: [1, -0] }), now = await plain.variables('/engine')
  expect([Object.is(now.a, 0), Object.keys(now.b as object), Object.is((now.b as { y: number }).y, 0),
    Object.is((now.b as { z: number[] }).z[1], 0)]).toEqual([true, ['y', 'z'], true, true])
  expect(await (await gives(undefined, null)).variables('/engine')).toEqual({ a: 0, b: null })
  for (const wrong of [NaN, Infinity, -Infinity])
    expect((await (await gives(wrong, null)).seen('/engine')).engine?.stands?.why).toContain('is not a number')
  expect((await (await gives(1, { x: [NaN] })).seen('/engine')).engine?.stands?.why).toContain('is not data with names')
  // The same again is no change: nothing is told to an open look but the time.
  const told: unknown[] = [], same = await withCode(computes(to => ({ variables: { '/engine': { a: 1, b: { y: [1, 2] } }, '/amb': { along: to } } })))
  await same.session.look(ONE, { from, component: '/engine', open: true }, answer => told.push(answer))
  await same.session.pass(1)
  expect(told).toMatchObject([{ seen: { name: '/engine', engine: { 'computed to': 1 } } }])
  expect(JSON.stringify(told)).not.toContain('variables')
})
