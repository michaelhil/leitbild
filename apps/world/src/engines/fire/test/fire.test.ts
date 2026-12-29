// The fires with real units at them. No engine imports another; this test starts a session with several, as a server does.
import { expect, test } from 'bun:test'
import { AT_ONCE } from '../engine.ts'
import { checkEngine, type Data, type Named, startSession } from '@leitbild/scenario'
import { ENGINES } from '../../../scenarios/test/engines.ts'
import { definitions, scenario, start } from '../../dispatch/test/tried.ts'

const CALL = '/exercise/calls/smoke-across-the-road', FIRE = '/exercise/fires/smoke-across-the-road'
type Report = { readonly list: readonly Named<Data>[] }

test('a fire of fire-desk grows, is reported by the first unit there, and goes out under water', async () => {
  const { session, take, act, look, at } = await start('fire-desk', '/instructor', ENGINES)
  expect(await take('/desk', 'person two')).toMatchObject({ done: true })
  const desk = (component: string, action: string, sent?: Named<Data>) => act(component, action, sent, '/desk', 'person two')
  await session.pass(250)
  const lit = await at(FIRE)
  expect(lit).toMatchObject({ stage: 'growing', 'water-flowing': 0 })
  // The desk finds out by asking. It sees no fire, no need of a call and no answer that was not given.
  expect(await look(FIRE, '/desk', 'person two')).toMatchObject({ done: false, because: 'role' })
  const call = JSON.stringify(await look(CALL, '/desk', 'person two'))
  for (const hidden of ['A wooden house', 'fire-suppression', 'Send two engines']) expect(call).not.toContain(hidden)
  expect(await desk(CALL, 'suggest')).toMatchObject({ done: false })
  expect(await desk(CALL, 'ask', { question: 'what-kind-of-building-is-it' })).toMatchObject({ done: true })
  // The advice of a call comes a while after the call.
  await session.pass(20)
  expect(await desk(CALL, 'set kind', { kind: 'building-fire' })).toMatchObject({ done: true })
  const { tells } = await desk(CALL, 'propose') as unknown as { tells: { units: { name: string }[] } }
  expect(tells.units).toHaveLength(3)
  expect(await desk(CALL, 'send', { units: tells.units.map(({ name }) => name) })).toMatchObject({ done: true })
  await session.pass(30)
  const now = await at(CALL, '/desk', 'person two')
  expect(now).toMatchObject({ 'told advice': 'Building fire. Send two engines and the tanker.', 'advice followed': true, kind: 'Building fire', does: 'units on the way' })
  expect(now.needs).toBeUndefined()
  expect(JSON.stringify(now.asked)).toContain('A wooden house')
  const reports = async (): Promise<Report> => (await at('/exercise/fires/reports', '/desk', 'person two')).reports as Report
  expect(await reports()).toEqual({ list: [] })
  let first: Named<Data> | undefined, flowed = false
  for (let time = 0; time < 5_400 && (await at(FIRE)).stage !== 'out'; time += 30) {
    await session.pass(30)
    first ??= (await reports()).list[0]
    flowed ||= ((await at(FIRE))['water-flowing'] as number) > 0
  }
  expect(first).toMatchObject({ call: CALL, by: expect.stringContaining('Engine'), smoke: expect.any(String), flames: expect.any(String) })
  expect(flowed).toBe(true)
  expect(await at(FIRE)).toMatchObject({ stage: 'out' })
  await session.pass(61)
  expect((await reports()).list[0]).toMatchObject({ stage: 'out' })
}, 20_000)

const at = { lon: 11.39, lat: 59.13 }, TRUCK = { of: 'fire-desk/staffed-fire-engine', at: { lon: 11.385, lat: 59.13 }, parameters: { label: 'E1' } }
const small = scenario({
  town: { of: 'dispatch/group', contains: { unit: TRUCK } }, calls: { of: 'dispatch/calls', contains: { bin: { of: 'fire-desk/bin-behind-the-shop-call', at, parameters: { priority: 'P1' } } } }, weather: { of: 'weather/weather', parameters: { 'wind-from': 200 } }, probe: { of: 'weather/probe', at },
  fires: { of: 'fire/fires', connected: ['probe'], contains: { bin: { of: 'fire/fire', at, parameters: { call: '../calls/bin', burns: 'room', 'burning-for': 60 } } } },
})
test('the wind of a connected weather probe carries the smoke; a call has one fire, and a fire a call', async () => {
  const { act, at: is, session } = await start(small, '/desk', ENGINES)
  await session.pass(5)
  expect(await is('/fires/bin')).toMatchObject({ stage: 'growing', 'smoke goes to': 20 })
  for (const call of ['/calls/bin', '/town/unit']) expect(await act('/fires', 'take in', { name: 'two', of: 'fire/fire', at, parameters: { call, burns: 'car' } } as never)).toMatchObject({ done: false, because: 'engine' })
  expect(await act('/fires/bin', 'set', { parameters: { burns: 'car' } })).toMatchObject({ done: false })
  await session.pass(5)
  expect(await is('/fires/bin')).toMatchObject({ stage: 'growing' })
})
test('kept while it burns and while it is fought, a fire goes on as it was', async () => {
  for (const time of [60.5, 260]) expect(await checkEngine({ definitions: definitions(small), code: ENGINES, scenario: 'tried', 'kept at': time, further: 200, requests: [{ time: 5, component: '/calls/bin', action: 'send', with: { units: ['/town/unit'] } }] })).toEqual([])
})
test('the incident leader sends to calls and to nothing else, and a crew speaks as its unit and sees no other', async () => {
  const { take, act, look, at, session } = await start('fire-desk', '/instructor', ENGINES)
  await session.pass(245)
  await take('/leader', 'person two')
  await take('/exercise/town/engine-1/crew', 'person three')
  const leader = (component: string, action: string, sent?: Named<Data>) => act(component, action, sent, '/leader', 'person two'), crew = '/exercise/town/engine-1/crew'
  expect(await leader('/exercise/town/engine-1', 'recall')).toMatchObject({ done: false, because: 'role' })
  expect(await leader(CALL, 'send', { units: ['/exercise/town/engine-1'] })).toMatchObject({ done: true })
  expect(await look(FIRE, '/leader', 'person two')).toMatchObject({ done: false })
  // Who ordered is told as a name to whoever may see that role, and to nobody else: the engine does not see it, and says no more than that.
  expect(await at('/exercise/town/engine-1')).toMatchObject({ 'ordered from': '/leader', 'last order': { by: 'from outside', what: 'send' } })
  const crewSees = await at('/exercise/town/engine-1', crew, 'person three')
  expect(crewSees['last order']).toMatchObject({ by: 'from outside' })
  expect(crewSees['ordered from']).toBeUndefined()
  expect(JSON.stringify(crewSees)).not.toContain('leader')
  expect(await act('/exercise/channel', 'say', { words: 'Engine 1 turns out.' }, crew, 'person three')).toMatchObject({ done: true, told: expect.stringContaining('Engine 1') })
  expect((await look('/exercise/town/engine-2', crew, 'person three')).done).toBe(false)
  expect((await look('/exercise/town/engine-1', crew, 'person three')).seen?.variables).toMatchObject({ plan: { list: [{ to: 'C-1 Tistedal: smoke from the house across the road' }] } })
})
test('fire-desk kept while two units are on their way to a fire goes on as it was', async () => {
  // A log taken in while it runs names its first whole line by a number of the session, and a session started without the lines counts anew: both are right.
  expect(await checkEngine({ definitions: definitions(), code: ENGINES, scenario: 'fire-desk', 'kept at': 700, further: 200, tolerance: { 'whole from': Infinity },
    requests: [{ time: 260, component: CALL, action: 'send', with: { units: ['/exercise/town/engine-1', '/exercise/town/engine-2'] } }] })).toEqual([])
}, 20_000)
test('a fire has burnt for a day at most when it is lit, whatever a definition of its own says, and goes on from what was kept a day ago at most', async () => {
  const lit = (fire: Named<Data>, kept?: Data, of = 'fire/fire') => scenario({ calls: { of: 'dispatch/calls', contains: { bin: { of: 'fire-desk/bin-behind-the-shop-call', at, parameters: { priority: 'P1' } } } },
    fires: { of: 'fire/fires', ...(kept === undefined ? {} : { variables: { kept } }), contains: { bin: { of, at, parameters: { call: '../calls/bin', burns: 'house', ...fire } } } } })
  for (const time of [-1, 86_401, 1e12]) await expect(start(lit({ 'burning-for': time }), '/desk', ENGINES)).rejects.toThrow('outside its limits: it is at least 0 and at most 86400 s')
  const { act, look } = await start(lit({ 'burning-for': 60 }), '/desk', ENGINES)
  expect(await act('/fires/bin', 'set', { parameters: { 'burning-for': 1e12 } })).toMatchObject({ done: false, because: 'data' })
  expect((await look('/')).faults).toBeUndefined()
  const longer = { form: 'definition/1', name: 'long-fire', means: 'A fire that says other limits.', of: 'fire/fire', parameters: { 'burning-for': { means: 'How long.', unit: 's', is: 1e12, limits: [0, 1e13] } } } as const
  const stands = async (said: ReturnType<typeof lit>): Promise<string> => {
    const { answer } = await startSession({ definitions: definitions(said, longer as never), code: ENGINES, name: 'one', by: 'person one', scenario: 'tried' })
    return JSON.stringify((answer as { readonly faults?: unknown }).faults ?? 'none')
  }
  expect(await stands(lit({}, undefined, 'long-fire'))).toContain('is from 0 to 86400 seconds, a day')
  expect(await stands(lit({ 'burning-for': 60 }, { atS: -86_401, fires: {} }))).toContain('what was kept of its fires is of more than a day ago')
  expect(await stands(lit({ 'burning-for': 60 }, { atS: 'long ago', fires: {} }))).toContain('more than a day ago')
  expect(await stands(lit({ 'burning-for': 60 }, { atS: 0, fires: {} }))).toBe('"none"')
})
test('many fires that have burnt for long are refused together, before any of them is worked out; once time has passed there is room for the next', async () => {
  const many = (count: number, burntFor: number, kept?: Data): ReturnType<typeof scenario> => { const names = Array.from({ length: count }, (_, i) => `n${i}`)
    const said = scenario({ calls: { of: 'dispatch/calls', contains: Object.fromEntries([...names, 'next'].map(name => [name, { of: 'fire-desk/bin-behind-the-shop-call', at, parameters: { priority: 'P1' } }])) },
      fires: { of: 'fire/fires', ...(kept === undefined ? {} : { variables: { kept } }), contains: Object.fromEntries(names.map(name => [name, { of: 'fire/fire', at, parameters: { call: `../calls/${name}`, burns: 'house', 'burning-for': burntFor } }])) } })
    // With no dispatch: one takes on fewer calls than there are fires here.
    return { ...said, contains: { ...said.contains, dispatch: null } } }
  const stands = async (said: ReturnType<typeof many>): Promise<string> => {
    const { answer } = await startSession({ definitions: definitions(said), code: ENGINES, name: 'one', by: 'person one', scenario: 'tried' })
    return JSON.stringify((answer as { readonly faults?: unknown }).faults ?? 'none')
  }
  const together = 'the fires that are lit at once have burnt for'
  // Had one been worked out first, it would be refused as burnt out.
  expect(await stands(many(40, 80_000))).toContain(`${together} 3200000 seconds together, and ${AT_ONCE} are the most`)
  // Nor does one that says a time below 0 make room for the others.
  const below = { form: 'definition/1', name: 'fire-below-0', means: 'A fire that says other limits.', of: 'fire/fire', parameters: { 'burning-for': { means: 'How long.', unit: 's', is: -1e9, limits: [-1e9, 0] } } } as const
  const mixed = many(40, 80_000), { answer } = await startSession({ definitions: definitions({ ...mixed, contains: { ...mixed.contains, fires: { of: 'fire/fires', contains: { ...mixed.contains!.fires!.contains, last: { of: 'fire-below-0', at, parameters: { call: '../calls/next', burns: 'house' } } } } } }, below as never), code: ENGINES, name: 'one', by: 'person one', scenario: 'tried' })
  expect(JSON.stringify(answer)).toContain('/fires/last: \\"burning-for\\" is from 0 to 86400 seconds')
  // Fires that go on from what was kept of them count for the seconds since then.
  const were = { atS: -80_000, fires: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`/fires/n${i}`, {}])) }
  expect(await stands(many(40, 0, were))).toContain(`${together} 3200000 seconds`)
  const { act, look, session } = await start(many(825, 3_600), '/desk', ENGINES)
  expect((await look('/')).faults).toBeUndefined()
  const next = (burntFor: number) => act('/fires', 'take in', { name: 'next', of: 'fire/fire', at, parameters: { call: '/calls/next', burns: 'house', 'burning-for': burntFor } })
  expect(await next(80_000)).toMatchObject({ done: false, why: expect.stringContaining(together) })
  await session.pass(1)
  expect(await next(80_000)).toMatchObject({ done: false, why: expect.stringContaining('has burnt out') })
  expect(await next(3_600)).toMatchObject({ done: true })
}, 20_000)
