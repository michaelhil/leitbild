// The traffic in a session in memory: what comes and goes, what a person or an AI sees and requests, and what goes on after a keep.
import { expect, test } from 'bun:test'
import { checkEngine, type Data, type Message, type Named, type Use } from '@leitbild/scenario'
import halden from '../../../scenarios/halden-emergency.json' with { type: 'json' }
import ports from '../../../scenarios/ports-emergency.json' with { type: 'json' }
import { pointOf } from '../roads.ts'
import { AREA, code, definitions, files, metres, scenario, start, TAXI, VAN, whole } from './definitions.ts'

test('cars come and go as components, and a look at the traffic tells how many there are', async () => {
  const { answer, session, inside, variables, look, faults } = await start()
  expect(answer).toMatchObject({ done: true }); expect(answer).not.toHaveProperty('faults')
  expect((await inside()).sort()).toEqual(['taxi', 'van'])
  await session.pass(1)
  const first = (await inside()).filter(name => name.startsWith('car-'))
  expect(first.length).toBeGreaterThan(5)
  expect(await look(`/traffic/${first[0]}`)).toMatchObject({ of: 'traffic/car#1', 'moved by': '/traffic', variables: { speed: expect.any(Number), heading: expect.any(Number) } })
  const seen = new Set(first)
  for (let k = 0; k < 20; k++) { await session.pass(15); for (const name of await inside()) seen.add(name) }
  const last = (await inside()).filter(name => name.startsWith('car-'))
  expect(first.some(name => !last.includes(name))).toBe(true)
  expect(last.some(name => !first.includes(name))).toBe(true)
  expect(await variables('/traffic')).toEqual({ cars: last.length })
  expect(await faults()).toBeUndefined()
}, 60_000)

test('a trip leaves at its time, stands where it is told to, arrives, and is taken out', async () => {
  const { session, inside, variables } = await start(definitions(scenario({ taxi: TAXI })))
  await session.pass(4)
  const waits = await variables('/traffic/taxi')
  expect(waits).toEqual({ does: 'waits', 'next place': 0 })
  const did: string[] = []
  for (let k = 0; k < 400 && (await inside()).includes('taxi'); k++) {
    await session.pass(1)
    const { does, 'next place': next, 'goes on at': on } = await variables('/traffic/taxi')
    if (does === undefined) break
    if (does === 'stands') expect(on).toBeGreaterThan(0)
    const now = `${does} ${next}`
    if (did.at(-1) !== now) did.push(now)
  }
  expect(did).toEqual(['waits 0', 'drives 0', 'stands 0', 'drives 1', 'stands 1'])
  expect(await inside()).not.toContain('taxi')
}, 60_000)

test('an agent takes a vehicle and steers it by a request held open; it leaves, and the vehicle comes back to its lane and drives on', async () => {
  const { session, act, variables, faults } = await start(definitions(scenario({ van: VAN })))
  await session.pass(8)
  expect(await variables('/traffic/van')).toMatchObject({ does: 'drives' })
  expect(await act('/traffic/van', 'steer', { go: 1 })).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('/traffic/van/cab') })
  const cab = '/traffic/van/cab', ada = (action: string, component = '/traffic/van', more: object = {}) => session.request('ai ada', { component, action, from: cab, ...more })
  expect(await session.request('ai ada', { component: cab, action: 'take' })).toMatchObject({ done: true })
  await session.pass(1)
  // Taken and not yet steered: nobody drives it into the wall in the meantime.
  expect(['drives', 'stands']).toContain((await variables('/traffic/van')).does as string)
  const steer = (sent: Named<Data>) => ada('steer', '/traffic/van', { with: sent, once: 'wheel', open: true })
  expect(await steer({ go: -1 })).toMatchObject({ done: true, now: { variables: { does: 'steered', 'ordered wheel': 0, 'ordered go': -1 } } })
  await session.pass(3)
  // Nothing ordered: it rolls out and stands, and is still steered from its cab.
  await steer({ go: 0 }); await session.pass(20)
  expect(await variables('/traffic/van')).toMatchObject({ does: 'steered', speed: 0 })
  // The brake stops it and never backs it up, however long it is pressed. It goes a metre or two only: by itself it comes back to a lane that is near.
  await steer({ go: 1 }); await session.pass(1); await steer({ go: 0, brake: 1 }); await session.pass(10)
  const braked = await variables('/traffic/van'); expect(braked).toMatchObject({ does: 'steered', speed: 0, 'ordered brake': 1 }); expect(braked.lamps).not.toContain('reverse')
  await steer({ wheel: 0.3, go: 0.4, brake: 0 })
  const before = (await variables('/traffic/van')), headings = new Set([before.heading])
  for (let k = 0; k < 3; k++) { await session.pass(1); headings.add((await variables('/traffic/van')).heading) }
  expect(headings.size).toBeGreaterThan(2)
  expect(await variables('/traffic/van')).toMatchObject({ does: 'steered', 'ordered wheel': 0.3, 'ordered go': 0.4 })
  expect(await ada('steer', '/traffic/van', { with: { wheel: 2 } })).toMatchObject({ done: false, because: 'data' })
  expect(await ada('steer', '/traffic/van', { with: {} })).toMatchObject({ done: false, because: 'engine' })
  expect(await ada('leave', cab)).toMatchObject({ done: true })
  await session.pass(1)
  const left = await variables('/traffic/van')
  expect(left).not.toHaveProperty('ordered wheel'); expect(['drives', 'stands']).toContain(left.does as string)
  await session.pass(60)
  const after = await variables('/traffic/van')
  expect(metres(after.at, left.at)).toBeGreaterThan(30)
  expect(await faults()).toBeUndefined()
}, 60_000)

test('a vehicle tells which of its lamps are lit: the brake lamps while it is braked and not while it rolls out, also to who looks only then', async () => {
  const { session, variables, inside } = await start(definitions(scenario({ van: VAN }))), cab = '/traffic/van/cab', van = () => variables('/traffic/van') as Promise<{ readonly lamps: readonly string[]; readonly speed: number }>
  await session.request('ai ada', { component: cab, action: 'take' })
  const steer = (sent: Named<Data>) => session.request('ai ada', { component: '/traffic/van', action: 'steer', from: cab, with: sent })
  await steer({ wheel: 0, go: 1 }); await session.pass(3); await steer({ wheel: 0.02, go: 1 }); await session.pass(3)
  expect((await van()).speed).toBeGreaterThan(5); expect((await van()).lamps).toEqual(['head'])
  // foot off, away from its lane, where the law lets it roll: slower, and no brake lamp. (On its lane the law brakes one that is ordered nothing.)
  const fast = (await van()).speed
  await steer({ wheel: 0.02, go: 0 }); await session.pass(1.5)
  const rolls = await van()
  expect(rolls.speed).toBeLessThan(fast); expect(rolls.speed).toBeGreaterThan(1); expect(rolls.lamps).toEqual(['head'])
  await steer({ wheel: 0, go: -0.6 }); await session.pass(0.5)
  expect((await van()).speed).toBeGreaterThan(0.5); expect((await van()).lamps).toContain('brake')
  // one who looks for the first time now, in the middle of it, is told the same
  expect(((await session.look('ai ada', { from: cab, component: '/traffic/van' })) as unknown as { seen: { variables: Named<Data> } }).seen.variables.lamps).toEqual([...(await van()).lamps])
  // it stands, and is ordered on backwards: the reversing lamps, whether or not it finds room behind it
  await session.pass(9)
  expect((await van()).speed).toBeLessThanOrEqual(0); expect((await van()).lamps).toContain('reverse')
  // the cars of the traffic tell theirs, and never blue ones
  const cars = await Promise.all((await inside()).filter(name => name.startsWith('car-')).map(name => variables(`/traffic/${name}`)))
  expect(cars.length).toBeGreaterThan(5)
  for (const { lamps } of cars) { expect(lamps).toContain('head'); expect(lamps).not.toContain('blue') }
}, 60_000)

test('a hand on the wheel that is gone leaves the vehicle ordered nothing, also while the time stands; what was ordered since holds', async () => {
  const { session, variables } = await start(definitions(scenario({ van: VAN }))), cab = '/traffic/van/cab'
  await session.request('ai ada', { component: cab, action: 'take' })
  const orders = async () => { const { 'ordered wheel': wheel, 'ordered go': go } = await variables('/traffic/van'); return [wheel, go] }
  /** Holds "steer" open, and gives what ends it: the way to the server that is lost. */
  const holds = async (once: string, sent: Named<Data>) => {
    const way = new AbortController()
    const answer = await session.send('ai ada', { do: 'request', session: session.name, from: cab, component: '/traffic/van', action: 'steer', with: sent, once, open: true } as Message, () => undefined, way.signal)
    expect(answer).toMatchObject({ done: true })
    return () => way.abort()
  }
  await session.pass(1)
  const first = await holds('one', { wheel: 0.3, go: 0.5 })
  await session.pass(2)
  expect(await orders()).toEqual([0.3, 0.5])
  // No time passes: what is kept has it at rest already.
  first(); await session.write()
  expect(await orders()).toEqual([0, 0])
  const second = await holds('two', { wheel: 0.1, go: 0.5 })
  await session.pass(1)
  await session.request('ai ada', { from: cab, component: '/traffic/van', action: 'steer', with: { wheel: -0.2, go: 0.1 } })
  second(); await session.pass(1)
  expect(await orders()).toEqual([-0.2, 0.1])
}, 60_000)

test('whoever has the cab and is gone is let go after ten seconds, and the vehicle drives by itself', async () => {
  const { session, variables, look } = await start(definitions(scenario({ van: VAN })))
  await session.pass(5)
  const cab = '/traffic/van/cab', two = (action: string, component: string, more: object = {}) => session.request('person two', { component, action, ...more })
  await two('take', cab)
  expect(await session.request('ai ada', { component: cab, action: 'take' })).toMatchObject({ done: false, because: 'role' })
  await two('steer', '/traffic/van', { from: cab, with: { go: 0.2 } })
  await session.pass(5)
  expect(await variables('/traffic/van')).toMatchObject({ does: 'steered' })
  await session.pass(6)
  await session.pass(1)
  expect((await variables('/traffic/van')).does).not.toBe('steered')
  expect((await look(cab))!.role!['taken by']).toEqual([])
}, 60_000)

test('what does not fit is refused, and what is only tried or refused changes nothing of how it goes on', async () => {
  const [asked, never] = [await start(), await start()]
  await asked.session.pass(20); await never.session.pass(20)
  const car = (await asked.inside()).find(name => name.startsWith('car-'))!, take = (sent: Named<Data>) => asked.act('/traffic', 'take in', sent)
  const refused = async (does: Promise<object>, why: string) => expect(await does).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining(why) })
  await refused(asked.act(`/traffic/${car}`, 'take out'), 'comes and goes with the traffic')
  await refused(take({ name: 'other', of: 'traffic/vehicle', at: { lon: 5, lat: 60 } }), 'no road within 500 metres')
  await refused(take({ name: 'other', of: 'traffic/vehicle' }), 'says no "lon" and "lat"')
  await refused(take({ name: 'other', of: 'traffic/car' }), 'cars this engine takes in itself')
  await refused(take({ name: 'car-900', of: 'traffic/vehicle', at: { lon: AREA.lon, lat: AREA.lat } }), 'cars this engine takes in itself')
  await refused(asked.act('/traffic', 'set', { parameters: { level: 'busy' } }), 'read when it starts')
  expect(await asked.session.request('person one', { from: '/desk', component: '/traffic', action: 'take in', with: { name: 'other', ...VAN } as never, tried: true })).toMatchObject({ done: true })
  await asked.session.pass(30); await never.session.pass(30)
  expect(await asked.look('/traffic')).toEqual((await never.look('/traffic'))!)
  // And what fits is on the road as soon as time passes.
  expect(await take({ name: 'other', ...VAN } as never)).toMatchObject({ done: true })
  await asked.session.pass(1)
  expect(await asked.variables('/traffic/other')).toMatchObject({ does: expect.stringMatching(/drives|stands/), at: { lon: expect.any(Number) } })
  expect(await asked.act('/traffic/other', 'take out')).toMatchObject({ done: true })
  await asked.session.pass(1)
  expect(await asked.faults()).toBeUndefined()
}, 60_000)

test('what cannot drive when the session starts says so, and everything else drives', async () => {
  const { session, variables, faults } = await start(definitions(scenario({ van: VAN, far: { ...VAN, at: { lon: 5, lat: 60 } }, lost: { ...TAXI, parameters: { ...TAXI.parameters, to: null } } })))
  await session.pass(2)
  expect(await faults()).toBeUndefined()
  expect(await variables('/traffic/far')).toEqual({ does: 'cannot drive', why: 'no open road within 500 m' })
  expect(await variables('/traffic/lost')).toMatchObject({ does: 'cannot drive', why: expect.stringContaining('"lon"') })
  expect((await variables('/traffic/van')).does).not.toBe('cannot drive')
}, 60_000)

test('a vehicle on a road tells which road of the edition it is on and how far along; one that is not on the road tells neither', async () => {
  const { session, variables } = await start()
  await session.pass(3)
  const van = await variables('/traffic/van')
  expect(van.on).toMatch(/^\d+:\d+$/)
  expect(van.along).toBeGreaterThanOrEqual(0)
  expect(Object.keys(await variables('/traffic/taxi'))).not.toContain('on')
}, 60_000)

test('an area the edition of the map has no roads in: the engine stands and says so', async () => {
  const { faults } = await start(definitions(scenario({}, { area: { lon: 5, lat: 60, radius: 500 } })))
  expect(await faults()).toEqual([expect.objectContaining({ component: '/traffic', why: expect.stringContaining('has no road within') })])
})

test('what it tells is rounded: a place to the centimetre, a heading to a tenth, a speed to a hundredth; what it computes on is not', async () => {
  const from = definitions(scenario({ van: VAN })), { session, look } = await start(from), digits = (x: number): number => String(x).split('.')[1]?.length ?? 0
  await session.pass(20)
  const told = Object.entries((await look('/traffic'))!.contains!).flatMap(([name, inner]) => (inner?.variables?.at ? [{ name, ...inner.variables as unknown as { at: { lon: number; lat: number; turn: number }; heading: number; speed: number } }] : []))
  await session.write()
  const kept = (await from.read((await from.find(`session/${session.name}`))!))!.contains!.traffic!.variables!.drive as unknown as { readonly law: { readonly cars: readonly { readonly id: string; readonly x: number; readonly y: number; readonly h: number; readonly v: number }[] } }
  expect(told.length).toBeGreaterThan(5); expect(kept.law.cars.length).toBe(told.length)
  for (const { name, at, heading, speed } of told) {
    // Seven places of a degree are 11 mm to the north, and less to the east.
    expect([at.lon, at.lat].every(x => digits(x) <= 7) && [at.turn, heading].every(x => digits(x) <= 1) && digits(speed) <= 2).toBe(true)
    const car = kept.law.cars.find(({ id }) => id === (name === 'van' ? ':van' : name.replace('-', '')))!, [east, north] = pointOf(at)!
    expect(Math.hypot(east - car.x, north - car.y)).toBeLessThan(0.01); expect(Math.abs(speed - car.v)).toBeLessThan(0.0051)
  }
  // Of what drives, everything is held finer than it is told.
  const drives = kept.law.cars.filter(({ v }) => v > 1)
  expect(drives.length).toBeGreaterThan(3)
  for (const { x, y } of drives) expect(Math.max(digits(x), digits(y))).toBeGreaterThan(4)
  expect(drives.filter(({ v }) => digits(v) > 4).length).toBeGreaterThan(0)
}, 60_000)

test('kept and started from what was kept, every component and every variable equals a run never kept', async () => {
  // Kept while the taxi stands on its way.
  expect(await checkEngine({ definitions: definitions(), code, files, scenario: 'halden roads', 'kept at': 100, further: 60 })).toEqual([])
}, 60_000)

test('a session that rests with a steered vehicle in it goes on as it was', async () => {
  const [rests, never] = [await start(), await start()]
  for (const { session } of [rests, never]) {
    await session.pass(10)
    await session.request('person two', { component: '/traffic/van/cab', action: 'take' })
    await session.request('person two', { from: '/traffic/van/cab', component: '/traffic/van', action: 'steer', with: { wheel: 0.2, go: 0.3 } })
    await session.pass(3)
  }
  /** Whoever steers goes on looking, and is not let go. */
  const looks = ({ session }: typeof rests) => session.look('person two', { from: '/traffic/van/cab', component: '/traffic/van' })
  await rests.session.rest()
  expect(rests.session.is).toBe('resting')
  for (const one of [rests, never]) { await looks(one); await one.session.pass(4) }
  expect(await rests.variables('/traffic/van')).toMatchObject({ does: 'steered' })
  for (const seconds of [1, 5, 60]) {
    for (const one of [rests, never]) { await looks(one); await one.session.pass(seconds) }
    expect((await rests.look('/traffic'))!.contains).toEqual((await never.look('/traffic'))!.contains!)
  }
}, 60_000)

const sentBy = ({ contains, parameters }: { readonly contains: object; readonly parameters: object }) => start(definitions(scenario(contains as Named<Use>, parameters as Named<Data>)), undefined, whole)

test('the cars that halden-emergency sends leave, drive from place to place, arrive and are gone', async () => {
  const { session, inside, faults } = await sentBy(halden.contains.exercise.contains.roads)
  expect((await inside()).sort()).toEqual(['taxi', 'visitor'])
  await session.pass(700)
  expect((await inside()).filter(name => !name.startsWith('car-'))).toEqual([])
  expect(await faults()).toBeUndefined()
}, 60_000)

test('the fourteen cars that ports-emergency sends drive to the quay and queue there for the ferry', async () => {
  const { session, variables, faults } = await sentBy(ports.contains.exercise.contains.roads), names = Array.from({ length: 14 }, (_, k) => `/traffic/ferry-car-${k + 1}`)
  await session.pass(775)
  for (const name of names) expect(await variables(name)).toMatchObject({ does: 'waits' })
  await session.pass(425)
  const now = await Promise.all(names.map(variables))
  // The first stand at the place the scenario says; the others stand behind them, and wait for the road ahead to be free.
  expect(new Set(now.map(one => one.does))).toEqual(new Set(['stands', 'drives']))
  expect(now.map(one => [one.speed, one['next place']])).toEqual(names.map(() => [0, 0]))
  for (const one of now) expect(metres(one.at, { lon: 10.6535, lat: 59.4323 })).toBeLessThan(150)
  expect(await faults()).toBeUndefined()
}, 60_000)
