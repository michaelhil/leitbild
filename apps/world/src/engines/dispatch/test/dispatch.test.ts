import { checkData, type Spec } from '@leitbild/scenario'
import { expect, test } from 'bun:test'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import { dispatchOver } from '../engine.ts'
import { MOST_CALLS, MOST_UNITS } from '../setup.ts'
import { code, LOADS, people, scenario, start } from './tried.ts'

const TRUCK = { of: 'supply-run/payload-truck', at: { lon: 11.38, lat: 59.13 }, parameters: { label: 'Truck', payload: 800 } }
const CALLS = { of: 'dispatch/calls', contains: { kitchen: { of: 'supply-run/supply', at: { lon: 11.39, lat: 59.13 }, parameters: { label: 'Kitchen' } } } }

test('a unit is sent to a call, drives there, works there, and the call is closed', async () => {
  const { session, act, look, at } = await start(scenario({ truck: TRUCK, calls: CALLS }))
  expect((await look('/')).faults).toBeUndefined()
  expect(await at('/truck')).toMatchObject({ does: 'available', "goes at": 0 })
  expect(await at('/calls/kitchen')).toMatchObject({ does: 'waits', 'came in': 0 })
  expect(await act('/calls/kitchen', 'suggest')).toMatchObject({ done: true, tells: { units: [{ name: '/truck' }], covered: 1, needed: 1 } })
  expect(await act('/calls/kitchen', 'send', { units: ['/truck'] })).toMatchObject({ done: true })
  // Its order can be taken back until it is there.
  expect(await at('/truck')).toMatchObject({ 'can be taken back': true })
  await session.pass(60)
  const under = await at('/truck')
  expect(under).toMatchObject({ call: '/calls/kitchen', 'can be taken back': false })
  const seen = new Set<string>()
  for (let time = 60; time < 900; time += 10) { await session.pass(10); seen.add(`${(await at('/truck')).does}/${(await at('/calls/kitchen')).does}`) }
  expect([...seen]).toContain('on-task/units there')
  const closed = await at('/calls/kitchen')
  expect(closed).toMatchObject({ does: 'closed', 'came in': 0 })
  expect(closed['reached at']).toBeGreaterThan(0)
  expect(closed['reached at'] as number).toBeLessThan(closed['closed at'] as number)
})

test('a unit that works at a call is sent to another at once, by the call and by the unit; the one it left waits again', async () => {
  const school = { of: 'supply-run/supply', at: { lon: 11.4, lat: 59.14 }, parameters: { label: 'School' } }
  for (const by of ['call', 'unit'] as const) {
    const { session, act, at } = await start(scenario({ truck: TRUCK, calls: { ...CALLS, contains: { ...CALLS.contains, school } } }))
    await act('/calls/kitchen', 'send', { units: ['/truck'] })
    for (let time = 0; time < 900 && (await at('/truck')).does !== 'on-task'; time += 5) await session.pass(5)
    expect(await at('/truck')).toMatchObject({ does: 'on-task', call: '/calls/kitchen' })
    // It says which call it drops: another than the one it is at is refused, and nothing is changed.
    expect(await act('/calls/school', 'send', { units: ['/truck'], when: 'now', drops: '/calls/school' })).toMatchObject({ done: false })
    expect(await at('/truck')).toMatchObject({ does: 'on-task', call: '/calls/kitchen' })
    const how = { when: 'now', drops: '/calls/kitchen' }
    expect(await (by === 'call' ? act('/calls/school', 'send', { units: ['/truck'], ...how }) : act('/truck', 'order', { to: ['/calls/school'], ...how }))).toMatchObject({ done: true })
    expect(await at('/truck')).toMatchObject({ call: '/calls/school' }); expect(await at('/calls/kitchen')).toMatchObject({ does: 'waits' })
    for (let time = 0; time < 900 && (await at('/truck')).does !== 'on-task'; time += 5) await session.pass(5)
    expect(await at('/truck')).toMatchObject({ does: 'on-task', call: '/calls/school' })
  }
})

test('what would be sent is worked out when a call or a unit changes, and not while time goes on', async () => {
  let asked = 0
  const ways = createDirectRoutingAdapter(), counting = dispatchOver({ ...ways, table: request => { asked += 1; return ways.table(request) } })
  const { session, act, at } = await start(scenario({ truck: TRUCK, calls: CALLS }), '/desk', { ...code, dispatch: counting })
  const would = async () => (await at('/calls/kitchen'))['would send']
  expect(await would()).toMatchObject({ units: [{ name: '/truck' }], others: [], not: [] })
  await session.pass(5)
  const was = asked
  await session.pass(300)
  expect(asked).toBe(was)
  // What is only tried works nothing out; what is done does, before any time goes on.
  await session.request('person one', { from: '/desk', component: '/calls/kitchen', action: 'send', with: { units: ['/truck'] }, tried: true })
  expect([asked, await would()]).toMatchObject([was, { units: [{ name: '/truck' }] }])
  expect(await act('/calls/kitchen', 'send', { units: ['/truck'] })).toMatchObject({ done: true })
  expect(await would()).toMatchObject({ units: [] })
  // A unit that can bring too little no longer serves, and it is told why.
  expect(await act('/truck', 'recall')).toMatchObject({ done: true })
  expect(await would()).toMatchObject({ units: [{ name: '/truck' }] })
  expect(await act('/truck', 'set', { parameters: { payload: 200 } })).toMatchObject({ done: true })
  await session.pass(1)
  expect(await would()).toMatchObject({ units: [], not: [{ name: '/truck' }] })
})

test('what is refused leaves everything as it was, and says what to do instead', async () => {
  const { act, look, session } = await start(scenario({ truck: TRUCK, calls: { ...CALLS, contains: { ...CALLS.contains, school: { of: 'supply-run/supply', at: { lon: 11.4, lat: 59.14 }, parameters: { label: 'School' } } } } }))
  await act('/calls/kitchen', 'send', { units: ['/truck'] })
  await session.pass(30)
  const now = async () => JSON.stringify([await look('/truck'), await look('/calls/school')].map(({ seen }) => seen)), was = await now()
  const refused = [
    await act('/calls/school', 'send', { units: ['/truck'] }), await act('/calls/school', 'send', { units: ['/truck'], when: 'now', drops: '/calls/school' }), await act('/truck', 'order', {}),
    await act('/truck', 'order', { to: ['/dispatch'] }), await act('/truck', 'steer', { go: 1 }), await act('/calls/school', 'set kind', { kind: 'flood' }), await act('/truck', 'engage', { contact: 1 }),
    await act('/calls/school', 'set', { parameters: { priority: 'P9' } }), await act('/truck', 'set', { parameters: { 'speed-factor': 9 } }),
  ]
  // A field that was left empty is named, and never told as "undefined".
  for (const [component, action, name] of [['/truck', 'remove stop', 'stop'], ['/truck', 'may fire', 'when'], ['/truck', 'engage', 'contact'], ['/calls/school', 'send', 'units'], ['/calls/school', 'ask', 'question'], ['/calls/school', 'set kind', 'kind']] as const)
    expect(await act(component, action, {})).toMatchObject({ done: false, why: expect.stringContaining(`"${action}" says no "${name}".`), instead: expect.stringContaining('.') })
  for (const answer of refused) expect(answer).toMatchObject({ done: false, why: expect.any(String), instead: expect.any(String) })
  // What is only tried is answered and not done.
  expect(await session.request('person one', { from: '/desk', component: '/truck', action: 'recall', tried: true })).toMatchObject({ done: true })
  expect(await now()).toBe(was)
  expect(await act('/calls/school', 'send', { units: ['/truck'], when: 'after' })).toMatchObject({ done: true })
  expect((await look('/truck')).seen?.variables?.plan).toMatchObject({ list: [{ to: 'Kitchen', call: '/calls/kitchen', 'under way': true }, { to: 'School', 'under way': false }] })
  expect((await look('/truck')).seen?.variables).toMatchObject({ 'can be taken back': true })
  expect(await act('/truck', 'undo')).toMatchObject({ done: true })
  expect((await look('/truck')).seen?.variables).toMatchObject({ plan: { list: [{ to: 'Kitchen' }] }, 'can be taken back': false })
  expect(await act('/truck', 'undo')).toMatchObject({ done: false })
})

test('each stop of a plan says when the unit will be there, and it is there then; a plan that is only tried says the same in words', async () => {
  const two = { ...CALLS, contains: { ...CALLS.contains, school: { of: 'supply-run/supply', at: { lon: 11.4, lat: 59.14 }, parameters: { label: 'School' } } } }, to = ['/calls/kitchen', '/calls/school']
  let asked = 0
  const ways = createDirectRoutingAdapter(), counting = dispatchOver({ ...ways, table: request => { asked += 1; return ways.table(request) } })
  const { act, at, session } = await start(scenario({ truck: TRUCK, calls: two }), '/desk', { ...code, dispatch: counting })
  const stops = async () => ((await at('/truck')).plan as { readonly list: readonly { readonly to: string; readonly 'arrives at'?: number }[] }).list
  const tries = (component: string, action: string, sent: Record<string, unknown>) => session.request('person one', { from: '/desk', component, action, with: sent as never, tried: true })
  expect(await tries('/truck', 'order', { to })).toMatchObject({ done: true, told: expect.stringMatching(/^Truck would be at Kitchen in \d+ (s|min), then at School in \d+ (s|min)\./) })
  expect(await stops()).toEqual([])
  expect(await act('/truck', 'order', { to })).toMatchObject({ done: true })
  const [first, second] = await stops(), was = asked
  expect(second!['arrives at']).toBeGreaterThan(first!['arrives at']!)
  // What drops the call it is at now says that too, and one that would be refused says why.
  expect(await tries('/calls/school', 'send', { units: ['/truck'], when: 'now', drops: '/calls/kitchen' })).toMatchObject({ done: true, told: expect.stringMatching(/^Truck would be at School in .*Truck would leave Kitchen\./) })
  expect(await tries('/calls/school', 'send', { units: ['/truck'] })).toMatchObject({ done: false })
  const before = asked
  await session.pass(60)
  // While the plan is the same no way is asked for again, and the time stays what it was.
  expect(asked).toBe(before)
  expect(Math.abs((await stops())[1]!['arrives at']! - second!['arrives at']!)).toBeLessThanOrEqual(1)
  expect(was).toBeGreaterThan(0)
  for (let time = 60; time < 1_800 && typeof (await at('/calls/school'))['reached at'] !== 'number'; time += 5) await session.pass(5)
  expect(Math.abs((await at('/calls/school'))['reached at'] as number - second!['arrives at']!)).toBeLessThanOrEqual(3)
})

test('a site is closed for arrivals and opened again by request, and that holds until what "accepting" says of it is set', async () => {
  const clinic = (label: string, lon: number) => ({ of: 'dispatch/clinic', at: { lon, lat: 59.13 }, parameters: { label } })
  const { session, act, at } = await start(scenario({ near: clinic('Near', 11.4), far: clinic('Far', 11.5), depot: { of: 'dispatch/depot', at: { lon: 11.3, lat: 59.13 } } }, { loads: LOADS }))
  const takesIn = async (name = '/near') => (await at(name))['takes in']
  expect([await takesIn(), await takesIn('/depot') ?? null]).toEqual([true, null])
  expect(await act('/near', 'close for arrivals')).toMatchObject({ done: true, now: { variables: { 'takes in': false } } })
  // What is only tried changes nothing.
  expect(await session.request('person one', { from: '/desk', component: '/near', action: 'open for arrivals', tried: true })).toMatchObject({ done: true })
  await session.pass(10)
  // Something else of it is set: it stays closed. And told what it is told already, it stays so.
  expect(await act('/near', 'set', { parameters: { label: 'Near clinic' } })).toMatchObject({ done: true })
  await session.pass(10)
  expect([await takesIn(), await takesIn('/far')]).toEqual([false, true])
  expect(await act('/near', 'close for arrivals')).toMatchObject({ done: true })
  expect(await act('/near', 'open for arrivals')).toMatchObject({ done: true })
  await session.pass(10)
  expect(await takesIn()).toBe(true)
  for (const accepting of [false, true]) { expect(await act('/near', 'set', { parameters: { accepting } })).toMatchObject({ done: true }); await session.pass(1); expect(await takesIn()).toBe(accepting) }
  expect(await act('/depot', 'close for arrivals')).toMatchObject({ done: false })
})

type Where = { readonly lon: number; readonly lat: number; readonly turn: number }

test('a unit is steered by its crew only, goes as the levers are, and once they let go it goes on by itself and arrives', async () => {
  const { act, at, session, take } = await start(scenario({ truck: { ...TRUCK, parameters: { ...TRUCK.parameters, 'mobilize-time': 30 } }, calls: CALLS })), CREW = '/truck/crew'
  // Looked at from the crew's role, which is let go when nobody looks or requests from it for ten seconds.
  const now = async () => (await at('/truck', CREW)) as unknown as { at: Where; heading: number; 'goes at': number; lamps: string[] }
  expect(await act('/calls/kitchen', 'send', { units: ['/truck'] })).toMatchObject({ done: true })
  expect(await act('/truck', 'steer', { go: 1 }, '/desk')).toMatchObject({ done: false, why: expect.stringContaining('by its crew only'), instead: expect.stringContaining(CREW) })
  expect(await take(CREW)).toMatchObject({ done: true })
  expect(await act('/truck', 'steer', {}, CREW)).toMatchObject({ done: false })
  // It gets ready, and is turned to where it is to go: to the east.
  const from = await now(), KITCHEN = { to: 'Kitchen', lon: 11.39, lat: 59.13 }
  // Its crew is told where that is, for the mark in their picture, though they see nothing of the call.
  expect((await at('/truck', CREW))['goes to']).toEqual(KITCHEN)
  expect(await act('/truck', 'steer', { wheel: 0, go: 1 }, CREW)).toMatchObject({ done: true, told: expect.stringContaining('other traffic') })
  await session.pass(6)
  const ahead = await now(), metres = (ahead.at.lon - from.at.lon) * 57_260
  expect(await at('/truck')).toMatchObject({ 'by hand': true, stopped: true, call: '/calls/kitchen', heading: 90, lamps: ['head'], 'goes to': KITCHEN })
  // 2.25 m/s more each second: 13.5 m/s after 6 s, some 41 m on.
  expect(ahead['goes at']).toBeCloseTo(13.5, 1); expect(metres).toBeGreaterThan(38); expect(metres).toBeLessThan(45)
  // Only the wheel is sent: it still goes faster, and turns to the left, which is to the north.
  expect(await act('/truck', 'steer', { wheel: 1 }, CREW)).toMatchObject({ done: true })
  await session.pass(2)
  const turned = await now()
  expect(turned['goes at']).toBeGreaterThan(15); expect(turned.heading).toBeLessThan(85); expect(turned.heading).toBeGreaterThan(20); expect(turned.at.turn).toBe(-turned.heading); expect(turned.at.lat).toBeGreaterThan(ahead.at.lat)
  expect(await act('/truck', 'steer', { wheel: 0, go: -1 }, CREW)).toMatchObject({ done: true })
  await session.pass(1)
  expect((await now()).lamps).toEqual(['head', 'brake'])
  await session.pass(9)
  const backing = await now()
  expect(backing['goes at']).toBeLessThan(0); expect(backing.lamps).toEqual(['head', 'reverse'])
  // The brake holds it where it stands, and is no reverse; go is let go beside it.
  expect(await act('/truck', 'steer', { wheel: 0, go: -1, brake: 1 }, CREW)).toMatchObject({ done: true, told: expect.stringContaining('as you order') })
  // Held so, it is looked at meanwhile, so that the role stays taken.
  await session.pass(6); await now(); await session.pass(5)
  const braked = await now(); expect(braked).toMatchObject({ 'by hand': true, 'goes at': 0 }); expect(braked.lamps).toEqual(['head', 'brake'])
  // Their hands off: it stands, and soon goes on by itself, to where it was sent.
  expect(await act('/truck', 'steer', { wheel: 0, go: 0, brake: 0 }, CREW)).toMatchObject({ done: true })
  await session.pass(5)
  expect(await now()).toMatchObject({ 'by hand': true, 'goes at': 0 })
  await session.pass(7)
  // The crew is not told of a call it does not see.
  expect(await at('/truck')).toMatchObject({ 'by hand': false, stopped: false, call: '/calls/kitchen' })
  for (let time = 0; time < 200 && (await at('/truck')).does !== 'on-task'; time += 10) await session.pass(10)
  expect((await at('/calls/kitchen')).does).toBe('units there')
  expect((await at('/truck'))['goes to'] ?? null).toBeNull()
})

test('a unit that its crew steers to the call and stops there has arrived; one that only passes it, or stops short of it, has not', async () => {
  const from = { lon: 11.38, lat: 59.13 }, call = (metres: number) => ({ kitchen: { of: 'supply-run/supply', at: { ...from, lon: from.lon + metres / 57_260 }, parameters: { label: 'Kitchen' } } })
  const steered = async (metres: number) => {
    const { act, at, session, take } = await start(scenario({ truck: { ...TRUCK, at: from, parameters: { ...TRUCK.parameters, 'mobilize-time': 0 } }, calls: { ...CALLS, contains: call(metres) } })), CREW = '/truck/crew'
    expect(await act('/calls/kitchen', 'send', { units: ['/truck'] })).toMatchObject({ done: true })
    await take(CREW)
    expect(await act('/truck', 'steer', { wheel: 0, go: 1 }, CREW)).toMatchObject({ done: true })
    await session.pass(4)
    const moving = await at('/truck')
    // It brakes, and rolls out until it stands: held on, it would back.
    for (const [go, seconds] of [[-1, 1], [0, 7]] as const) { expect(await act('/truck', 'steer', { wheel: 0, go }, CREW)).toMatchObject({ done: true }); await session.pass(seconds) }
    return { moving, stands: await at('/truck'), call: await at('/calls/kitchen'), went: ((await at('/truck')) as unknown as { at: Where }).at.lon }
  }
  const far = await steered(2_000), rolled = (far.went - from.lon) * 57_260
  expect(far.stands).toMatchObject({ 'by hand': true }); expect(far.call.does).toBe('units on the way')
  // Whoever steers sees the place as a mark: within some metres of it is there.
  const short = await steered(rolled + 24)
  expect(short.stands).toMatchObject({ 'by hand': false, does: 'on-task' }); expect(short.call.does).toBe('units there')
  const shorter = await steered(rolled + 40)
  expect(shorter.stands).toMatchObject({ 'by hand': true }); expect(shorter.call.does).toBe('units on the way')
  const there = await steered(rolled + 4)
  expect(there.moving).toMatchObject({ 'by hand': true })
  expect(there.stands).toMatchObject({ 'by hand': false, stopped: false, does: 'on-task' }); expect(there.call.does).toBe('units there')
  // It stays where its crew put it.
  expect(there.went).toBeCloseTo(far.went, 6)
  // Four seconds on it was at this call, and went by.
  const passed = await steered(((far.moving as unknown as { at: Where }).at.lon - from.lon) * 57_260)
  expect(passed.stands).toMatchObject({ 'by hand': true }); expect(passed.call.does).toBe('units on the way')
})

test('a hand that is gone lets go of the levers, and a unit whose crew leaves goes on at once', async () => {
  const { act, at, session, take } = await start(scenario({ truck: TRUCK, calls: CALLS })), CREW = '/truck/crew', way = new AbortController()
  await act('/calls/kitchen', 'send', { units: ['/truck'] })
  await take(CREW)
  await session.pass(1)
  // Held open, until the way to the server is lost.
  expect(await session.send('person one', { do: 'request', session: session.name, from: CREW, component: '/truck', action: 'steer', with: { wheel: 0, go: 1 }, once: 'hand', open: true }, () => undefined, way.signal)).toMatchObject({ done: true })
  await session.pass(3)
  const fast = Number((await at('/truck'))['goes at'])
  expect(fast).toBeGreaterThan(5)
  way.abort()
  await session.pass(3)
  expect(Number((await at('/truck'))['goes at'])).toBeLessThan(fast)
  expect(await at('/truck')).toMatchObject({ 'by hand': true })
  await session.request('person one', { component: CREW, action: 'leave' })
  await session.pass(2)
  expect(await at('/truck')).toMatchObject({ 'by hand': false, stopped: false, call: '/calls/kitchen' })
})

test('one that flies is not offered the wheel, and one on which a scenario says that it flies is refused it', async () => {
  const from = { lon: 11.38, lat: 59.13 }, { act, look, take } = await start(scenario({ air: { of: 'dispatch/air-ambulance', at: from, parameters: { 'carry-classes': ['P1'] } }, truck: { ...TRUCK, parameters: { ...TRUCK.parameters, 'cruising height': 100 } }, hospital: { of: 'dispatch/hospital', at: from } }, { loads: Object.fromEntries(['P1', 'P2', 'P3'].map(id => [id, { label: id, code: id }])) }))
  for (const unit of ['/air', '/truck']) expect(await take(`${unit}/crew`)).toMatchObject({ done: true })
  const offered = async (unit: string) => ((await look(unit, `${unit}/crew`)).seen as { readonly 'may be requested'?: readonly string[] })['may be requested']
  expect(await offered('/air')).not.toContain('steer'); expect(await offered('/truck')).toContain('steer')
  // Nor has a page anything to drive it with: no lever works what it can do.
  const levers = (name: string): string[] => {
    const { of, actions = {} } = people.get(name)!
    return [...(of === undefined ? [] : levers(of)), ...Object.values(actions).flatMap(action => [action, ...Object.values(action.with ?? {})]).flatMap(({ lever }) => (lever === undefined ? [] : typeof lever === 'string' ? [lever] : Object.values(lever)))]
  }
  expect(levers('dispatch/fire-engine').toSorted()).toEqual(['brake', 'go', 'turn'])
  for (const name of ['dispatch/air-ambulance', 'dispatch/helicopter', 'dispatch/hospital']) expect([name, levers(name)]).toEqual([name, []])
  expect(await act('/air', 'steer', { go: 1 }, '/air/crew')).toMatchObject({ done: false })
  expect(await act('/truck', 'steer', { go: 1 }, '/truck/crew')).toMatchObject({ done: false, why: expect.stringContaining('not steered by hand') })
})

test('an ambulance tells its lamps: blue on its way out and not on its way back, head lamps until it is back; a unit without blue lights lights none', async () => {
  const from = { lon: 11.38, lat: 59.13 }, { act, at, look, session } = await start(scenario({ ambulance: { of: 'dispatch/ambulance', at: from, parameters: { 'mobilize-time': 5, provides: ['care'], 'on-scene-time': 60, 'carry-classes': ['P1'] } }, truck: TRUCK, hospital: { of: 'dispatch/hospital', at: from } }, { loads: Object.fromEntries(['P1', 'P2', 'P3'].map(id => [id, { label: id, code: id }])) }))
  await session.pass(1)
  expect((await look('/')).faults).toBeUndefined()
  expect((await at('/ambulance')).lamps).toEqual([])
  for (const unit of ['/ambulance', '/truck']) expect(await act(unit, 'order', { stops: { list: [{ lon: 11.39, lat: 59.13 }] } })).toMatchObject({ done: true })
  /** Each thing it does, with the lamps it tells then. */
  const seen = { '/ambulance': new Map<string, string>(), '/truck': new Map<string, string>() }
  const passes = async (seconds: number) => {
    for (let time = 0; time < seconds; time++) {
      await session.pass(1)
      for (const [unit, did] of Object.entries(seen)) { const { does, lamps } = await at(unit); did.set(String(does), (lamps as string[]).join(' ')) }
    }
  }
  await passes(120)
  expect(seen['/ambulance'].get('en-route')).toBe('head blue')
  expect((await at('/ambulance')).does).toBe('holding')
  expect((await at('/ambulance')).lamps).toEqual(['head'])
  expect(seen['/truck'].get('en-route')).toBe('head')
  expect(await act('/ambulance', 'recall')).toMatchObject({ done: true })
  await passes(120)
  expect(seen['/ambulance'].get('returning')).toBe('head')
  expect(await at('/ambulance')).toMatchObject({ does: 'available', lamps: [] })
  expect([...seen['/truck'].values()].join(' ')).not.toContain('blue')
  // a site has no lamps
  expect((await at('/hospital')).lamps).toBeUndefined()
})

test('ice and fog where a unit is slow it down', async () => {
  const drive = async (weather: Record<string, number>) => {
    const { act, at, session } = await start(scenario({ weather: { of: 'weather/weather', parameters: weather }, truck: { ...TRUCK, contains: { weather: { of: 'weather/probe' } } }, calls: CALLS }))
    await act('/calls/kitchen', 'send', { units: ['/truck'] })
    await session.pass(20)
    return at('/truck')
  }
  const clear = await drive({}), fog = await drive({ visibility: 150 })
  expect(clear['slowed by']).toBeUndefined()
  expect(fog['slowed by']).toEqual(expect.any(String))
  expect(fog['goes at'] as number).toBeLessThan(clear['goes at'] as number)
})

test('the lamps of a unit and of what the traffic drives are of six names, and a seventh is refused by the definition', () => {
  const defined = [...people.values()].filter(({ name }) => ['dispatch/unit', 'traffic/car', 'traffic/trip', 'traffic/vehicle'].includes(name.split('#')[0]!))
  expect(defined).toHaveLength(4)
  for (const { variables } of defined) {
    const lamps = variables!.lamps as Spec
    expect(checkData(lamps, ['head', 'brake', 'reverse', 'left', 'right', 'blue']).faults).toBeUndefined()
    expect(checkData(lamps, ['head', 'horn']).faults?.map(({ why }) => why)).toEqual([expect.stringContaining('"horn" is none of "head"')])
  }
})

test('a unit that stands is turned as it was put, and once it went, as it went last', async () => {
  const { act, at, session } = await start(scenario({ truck: { ...TRUCK, at: { lon: 11.38, lat: 59.13, turn: 90 } }, other: { ...TRUCK, at: { lon: 11.381, lat: 59.13 } } }))
  expect(await at('/truck')).toMatchObject({ heading: 270, at: { lon: 11.38, lat: 59.13, turn: -270 } })
  expect(await at('/other')).toMatchObject({ heading: 0, at: { turn: 0 } })
  expect(await act('/truck', 'order', { stops: { list: [{ lon: 11.38, lat: 59.135 }, { lon: 11.39, lat: 59.135 }] } })).toMatchObject({ done: true })
  for (let time = 0; time < 300; time += 10) { await session.pass(10); const { heading, at: where } = await at('/truck'); expect((where as { turn: number }).turn + (heading as number)).toBe(0) }
  // It stands at its last stop, to the east of the first.
  const { does, heading } = await at('/truck')
  expect(does).toBe('holding')
  expect(Math.abs((heading as number) - 90)).toBeLessThan(0.1)
})

test('an air ambulance rises over the first stretch of its way, sinks over the last, and stands on the ground; sent elsewhere in the air it goes on from its height', async () => {
  const from = { lon: 11.38, lat: 59.13 }, { act, at, session } = await start(scenario({ air: { of: 'dispatch/air-ambulance', at: from, parameters: { 'carry-classes': ['P1'] } }, truck: TRUCK, hospital: { of: 'dispatch/hospital', at: from } }, { loads: Object.fromEntries(['P1', 'P2', 'P3'].map(id => [id, { label: id, code: id }])) }))
  const now = async () => (await at('/air')) as unknown as { does: string; at: { lon: number; lat: number; up: number } }
  const metres = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) => Math.hypot((a.lon - b.lon) * 111_320 * Math.cos(a.lat * Math.PI / 180), (a.lat - b.lat) * 110_540)
  expect((await now()).at.up).toBe(0)
  expect(((await at('/truck')).at as { up?: number }).up).toBeUndefined()
  // 5.5 km to the north, at 60 m/s after 3 s: about 95 s.
  const to = { lon: 11.38, lat: 59.18 }, ups: number[] = []
  expect(await act('/air', 'order', { stops: { list: [to] } })).toMatchObject({ done: true })
  for (let time = 0; time < 50; time++) {
    await session.pass(1)
    const { does, at: where } = await now()
    ups.push(where.up)
    if (does === 'en-route') expect(Math.abs(where.up - Math.min(150, metres(from, where) / 8))).toBeLessThan(2)
  }
  expect(ups.at(-1)).toBe(150)
  // Back to where it came from: no jump down to the ground, though its new way only begins.
  expect(await act('/air', 'order', { when: 'now', stops: { list: [from] } })).toMatchObject({ done: true })
  expect((await now()).at.up).toBe(150)
  let before = 150
  for (let time = 0; time < 120; time++) {
    await session.pass(1)
    const { does, at: where } = await now()
    expect(before - where.up).toBeLessThan(8)
    if (does === 'en-route') expect(where.up).toBeLessThanOrEqual(metres(from, where) / 8 + 2)
    before = where.up
  }
  expect(await now()).toMatchObject({ does: 'holding', at: { up: 0 } })
})
test('one request tells how things stand, one how it went, and one where a unit could go; none changes anything', async () => {
  const { session, act, look } = await start('halden-emergency', '/instructor'), DISPATCH = '/exercise/dispatch', CALL = '/exercise/calls/tistedal-fall', AMB = '/exercise/ambulance/amb-4', CLINIC = '/exercise/halden-clinic'
  const told = async (component: string, action: string): Promise<{ readonly told: string; readonly tells: any }> => { const answer = await act(component, action); if (!answer.done) throw new Error(JSON.stringify(answer)); return answer as never }
  const before = JSON.stringify((await look(CALL)).seen), options = await told(AMB, 'options')
  expect(options.tells).toMatchObject({ does: 'free', free: true, calls: [{ name: CALL, does: 'waits', serves: true }] }); expect(options.tells.calls[0]['there in']).toBeGreaterThan(0)
  expect(options.told).toContain('A4 ')
  expect(JSON.stringify((await look(CALL)).seen)).toBe(before)
  expect(await act(CALL, 'send', { units: [AMB] })).toMatchObject({ done: true })
  const now = await told(DISPATCH, 'situation'), [call] = now.tells.calls, unit = now.tells.units.find(({ name }: { name: string }) => name === AMB)
  expect(call).toMatchObject({ name: CALL, does: 'units on the way', 'on the way': [AMB], late: false }); expect(unit).toMatchObject({ free: false, call: CALL }); expect(unit['there in']).toBeGreaterThan(0)
  expect(now.tells.sites.map(({ name }: { name: string }) => name)).toContain(CLINIC); expect(now.told).toContain('1 with units on the way')
  expect((await told(AMB, 'options')).tells).toMatchObject({ free: false, call: CALL }); expect((await told(AMB, 'options')).tells.calls[0]).not.toHaveProperty('serves')
  await session.pass(400)
  const went = await told(DISPATCH, 'outcomes'), one = went.tells.calls.find(({ name }: { name: string }) => name === CALL)
  expect([one.late, one.seconds < one.target, went.tells.all.inTime]).toEqual([false, true, 1]); expect(went.told).toContain('1 reached in time')
  // A site goes nowhere.
  expect(await act(CLINIC, 'options')).toMatchObject({ done: false })
})
test('where the desk finds out for itself what a call needs, no summary says it', async () => {
  const { act, session } = await start('fire-desk', '/instructor')
  await session.pass(300)
  const answer = await act('/exercise/dispatch', 'situation') as unknown as { readonly done: boolean; readonly tells: { readonly calls: readonly object[] } }
  expect(answer.done).toBe(true); expect(answer.tells.calls.length).toBeGreaterThan(0)
  for (const call of answer.tells.calls) for (const word of ['needs', 'would send', 'requires', 'advice']) expect(call).not.toHaveProperty(word)
})

test('one dispatch takes on so many calls and units and no more: one more is refused in words, and the session goes on', async () => {
  const at = { lon: 11.39, lat: 59.13 }, named = <T>(many: number, one: T) => Object.fromEntries(Array.from({ length: many }, (_, i) => [`n${i}`, one])), call = { of: 'supply-run/supply', at, parameters: { label: 'One of many' } }
  const stands = async (...given: Parameters<typeof scenario>): Promise<string> => JSON.stringify((await (await start(scenario(...given))).look('/')).faults ?? 'none')
  expect(await stands({ calls: { of: 'dispatch/calls', contains: named(MOST_CALLS + 1, call) } })).toContain(`there are ${MOST_CALLS + 1} calls, open and closed, and one dispatch takes on ${MOST_CALLS} at most`)
  expect(await stands({ fleet: { of: 'dispatch/group', parameters: { label: 'Fleet', category: 'Supply' }, contains: named(MOST_UNITS + 1, TRUCK) } })).toContain(`there are ${MOST_UNITS + 1} units and sites, and one dispatch takes on ${MOST_UNITS} at most`)
  const { session, act, look, at: is } = await start(scenario({ truck: TRUCK, calls: { of: 'dispatch/calls', contains: named(MOST_CALLS, call) } }))
  expect((await look('/')).faults).toBeUndefined()
  const next = () => act('/calls', 'take in', { name: 'next', ...call })
  expect(await next()).toMatchObject({ done: false, why: expect.stringContaining(`one dispatch takes on ${MOST_CALLS} at most`) })
  await session.pass(1)
  expect(await is('/calls/n0')).toMatchObject({ does: 'waits' })
  expect(await act('/calls/n1', 'take out')).toMatchObject({ done: true })
  expect(await next()).toMatchObject({ done: true })
}, 20_000)
