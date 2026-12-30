import { expect, test } from 'bun:test'
import { type Data, type Definition, definitionOver, type Named, type Seen } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { isGoalOf, senderOf, sentBy, sentInWords, waysTo } from '../../../views/scenario/pointing.ts'
import { nameOn } from '../../../views/scenario/fan.ts'
import { linesIn, onMap, onwardIn } from '../../../views/scenario/shown.ts'
import { sideOf, stateOf } from '../../../views/scenario/states.ts'
import { followed, visualOf } from '../../../views/visuals.ts'
import { REPORTED_STAGES } from '../../../plugins/fire/report.ts'
import { followsOf, marksIn, signs } from '../drawings/marks.ts'
import { deliveryOf, inDistance, sitesIn } from '../deliver.ts'
import { bestFirst, offerInWords, offersFrom } from '../offers.ts'
import { outcomeInWords, outcomesOf } from '../outcomes.ts'
import { besideTheClock, callsIn, carriesOf, comeAfter, contactInWords, contactsIn, countsOf, doesOf, goesAtOnce, groupsIn, inClock, isBusy, isFree, isNew, type Call, saidByDispatch, unitsIn, waitOf } from '../seen.ts'
import { people, scenario, start } from './tried.ts'

/** A definition over those it is of, as the client gives it to a view. */
const whole = (name: string): Definition => { const own = people.get(name.replace(/#.*/, '')) as Definition; return own.of === undefined ? own : definitionOver(whole(own.of), own) }

test('the panels find calls and units in what a desk sees, the most urgent call first, in the words of the scenario', async () => {
  const { session, act, look } = await start('halden-emergency', '/instructor')
  await act('/exercise/calls/tistedal-fall', 'send', { units: ['/exercise/ambulance/amb-4'] })
  await session.pass(400)
  const all = new Map<string, Held>(), definitions = new Map<string, Definition>()
  const collect = async (name: string): Promise<void> => {
    const { contains = {}, ...own } = (await look(name)).seen as unknown as Seen, inner = Object.keys(contains).map(one => (name === '/' ? `/${one}` : `${name}/${one}`))
    all.set(name, { ...own, name, contains: inner })
    if (own.of !== undefined) definitions.set(own.of, whole(own.of))
    for (const one of inner) await collect(one)
  }
  await collect('/')
  const given = { all, definitions }, said = saidByDispatch(given), calls = callsIn(given, said), units = unitsIn(given)
  expect(calls.length).toBeGreaterThan(3)
  expect(calls.map(({ rank }) => rank)).toEqual(calls.map(({ rank }) => rank).sort())
  expect(units.filter(({ moves }) => moves)).toHaveLength(10)
  expect(units.filter(({ moves }) => !moves).map(({ name }) => name)).toEqual(['/exercise/halden-clinic', '/exercise/remmen-triage'])
  // Under the headings of the scenario and in its order; a role that sees the units and not their groups has them by what they bring.
  const moving = units.filter(({ moves }) => moves), listed = (seen: typeof given) => groupsIn(seen, moving).map(({ label, units: those }) => [label, those.map(({ label: its }) => its)])
  const cars = [['A1', 'A2', 'A3', 'A4'], ['H1'], ['Patrol 1', 'Patrol 2', 'Patrol 3'], ['Engine 1', 'Engine 2']]
  expect(listed(given)).toEqual([['Ambulances', cars[0]!], ['Air ambulance', cars[1]!], ['Patrol cars', cars[2]!], ['Fire engines', cars[3]!]])
  expect(listed({ all: new Map([...all].filter(([, { of }]) => !of?.startsWith('dispatch/group'))), definitions })).toEqual([['Patient care', [...cars[0]!, ...cars[1]!]], ['Policing', cars[2]!], ['Fire suppression', cars[3]!]])
  const sent = units.find(({ label }) => label === 'A4')!, free = units.find(({ label }) => label === 'Patrol 1')!
  expect(doesOf(free, said)).toBe('free')
  expect(isBusy(free)).toBe(false)
  expect(doesOf(sent, said)).not.toBe('free')
})
test('only what says a place becomes a mark', () => {
  expect(marksIn({ list: [{ lon: 1, lat: 2, label: 'a' }, { label: 'nowhere' }] })).toEqual([{ lon: 1, lat: 2, label: 'a' }])
  expect(marksIn(undefined)).toEqual([])
})

test('a unit is sent by pointing on the map at a call, a site or a place, and what is sent is done; a site is sent nowhere', async () => {
  const { act, look } = await start('halden-emergency', '/instructor'), AMB = '/exercise/ambulance/amb-4', CALL = '/exercise/calls/tistedal-fall'
  const held = async (name: string): Promise<Held> => { const { contains: _, ...own } = (await look(name)).seen as unknown as Seen; return { ...own, name, contains: [] } }
  const senderIn = async (name: string) => { const its = await held(name); return senderOf(its, whole(its.of!), () => true) }
  const isGoal = async (name: string) => { const its = await held(name); return isGoalOf((await senderIn(AMB))!, its, whole(its.of!)) }
  expect(await Promise.all([CALL, '/exercise/halden-clinic', '/exercise/remmen-triage', '/exercise/ambulance/amb-1'].map(isGoal))).toEqual([true, true, true, false])
  expect(await senderIn('/exercise/halden-clinic')).toBeUndefined()
  const [free, ...more] = waysTo((await senderIn(AMB))!, { name: CALL })
  expect([free!.sent, more]).toEqual([{ to: [CALL] }, []])
  expect(await act(AMB, 'order', free!.sent)).toMatchObject({ done: true })
  // Now it is busy: behind what it does, or now, and the call it drops is named.
  const at = { lon: 11.39, lat: 59.13 }, [after, now, ...others] = waysTo((await senderIn(AMB))!, { at })
  expect([after!.sent, now!.sent, others]).toEqual([{ stops: { list: [at] }, when: 'after' }, { stops: { list: [at] }, when: 'now', drops: CALL }, []])
  expect(await act(AMB, 'order', after!.sent)).toMatchObject({ done: true })
  const answer = await act(AMB, 'order', now!.sent)
  expect(answer).toMatchObject({ done: true })
  expect(sentInWords(sentBy(now!, (await senderIn(AMB))!, answer, 'A4', 'this place')!, 0)).toMatch(/^A4 goes to this place, there in \d+ (s|min)$/)
  expect(sentInWords(sentBy(after!, (await senderIn(AMB))!, answer, 'A4', 'this place')!, 0)).toBe('A4 goes to this place after what it does now')
  expect((await held(AMB)).variables?.call).toBeNull()
  // Taken back, it goes to the call again that it had dropped.
  const { back } = (await senderIn(AMB))!
  expect(await act(AMB, back!.action, {})).toMatchObject({ done: true })
  expect((await held(AMB)).variables?.call).toBe(CALL)
  expect((await senderIn(AMB))!.back).toBeUndefined()
})

test('the mark of a unit and of a call has a sign for all it can do, and a site has none; no two that mean something else look alike', () => {
  type States = { readonly [is: string]: { readonly says: string; readonly sign: string; readonly colour: string } }
  const statesOf = (name: string): States | undefined => whole(name).visuals!.map!.states as unknown as States | undefined
  for (const name of ['dispatch/ambulance', 'dispatch/tank', 'dispatch/call']) expect(Object.entries(statesOf(name)!).filter(([, state]) => !('if' in state)).map(([is]) => is).sort()).toEqual([...whole(name).variables!.does!['one of'] as string[]].sort())
  for (const name of ['clinic', 'hospital', 'depot', 'objective', 'observation-post', 'triage-post']) expect(statesOf(`dispatch/${name}`)).toBeUndefined()
  const looks = new Map<string, string>()
  for (const { says, sign, colour } of [...Object.values(statesOf('dispatch/unit')!), ...Object.values(statesOf('dispatch/call')!)]) {
    expect(looks.get(`${sign} ${colour}`) ?? says).toBe(says)
    looks.set(`${sign} ${colour}`, says)
  }
})

test('what the engine suggests for a call is sent as it is told, and the units that serve stand first with their time', async () => {
  const { act, at } = await start('halden-emergency', '/instructor'), CALL = '/exercise/calls/tistedal-fall', offers = offersFrom((await at(CALL))['would send']), [first] = offers.suggested, name = (one: string) => ({ name: one })
  expect(offers.suggested).toHaveLength(1)
  expect(typeof offers.of.get(first!)?.seconds).toBe('number')
  const others = [...offers.of].filter(([one, { serves }]) => serves && one !== first).map(([one]) => one)
  expect(others.length).toBeGreaterThan(0)
  expect(bestFirst([name('/unknown'), ...others.map(name), name(first!)], offers).at(-1)).toEqual({ name: '/unknown' })
  expect(await act(CALL, 'send', { units: offers.suggested })).toMatchObject({ done: true })
  expect(await at(first!)).toMatchObject({ call: CALL })
  // At once, and with no time gone: nothing more is to be sent, and the action tells the same as the variable.
  expect(offersFrom((await at(CALL))['would send']).suggested).toEqual([])
  expect(await act(CALL, 'suggest')).toMatchObject({ done: true, told: offersFrom((await at(CALL))['would send']).says })
})
test('where the desk finds out for itself what a call needs, the units proposed for its kind are sent as they are told', async () => {
  const { session, act, look, at } = await start('fire-desk', '/instructor')
  await session.pass(300)
  const { contains = {} } = (await look('/exercise/calls')).seen as unknown as Seen, CALL = `/exercise/calls/${Object.keys(contains)[0]!}`
  expect(await act(CALL, 'suggest')).toMatchObject({ done: false })
  // Before it has a kind nothing is told that would say what it needs.
  expect((await at(CALL))['would send'] ?? null).toBeNull()
  expect(await act(CALL, 'set kind', { kind: 'car-fire' })).toMatchObject({ done: true })
  const { suggested } = offersFrom((await at(CALL))['would send'])
  expect(suggested).toHaveLength(1)
  expect(await act(CALL, 'send', { units: suggested })).toMatchObject({ done: true })
})
test('of two that serve the nearer stands first, one that does not serve last with the reason, and nothing told is nothing offered', () => {
  const offers = offersFrom({ says: 'Send B.', units: [{ name: '/b', seconds: 200 }], others: [{ name: '/c', seconds: 90 }, { name: '/d', why: 'no road leads there' }], not: [{ name: '/a', why: 'payload 300, needs 500' }] })
  expect(bestFirst(['/a', '/x', '/d', '/b', '/c'].map(name => ({ name })), offers).map(({ name }) => name)).toEqual(['/c', '/b', '/d', '/x', '/a'])
  expect([offers.of.get('/a'), offers.of.get('/d')]).toEqual([{ serves: false, why: 'payload 300, needs 500' }, { serves: true, why: 'no road leads there' }])
  expect(offersFrom(undefined)).toEqual({ says: '', suggested: [], of: new Map() })
  const unit = (is: Named<Data>) => ({ name: '/u', label: 'U', moves: true, brings: '', is })
  expect([goesAtOnce(unit({ does: 'returning', call: null, load: {} })), goesAtOnce(unit({ call: '/c' })), goesAtOnce(unit({ load: { acute: 1 } })), goesAtOnce(unit({ does: 'destroyed' }))]).toEqual([true, false, false, false])
})

test('a call says which units come to it behind what they do now, and not the one that is on its way to it', () => {
  const unit = (label: string, is: Named<Data>) => ({ name: `/${label}`, label, moves: true, brings: '', is }), list = [{ call: '/a' }, { call: '/b', 'arrives at': 400 }]
  expect(comeAfter('/b', [unit('Truck 1', { call: '/a', plan: { list } }), unit('Truck 2', { call: '/b', plan: { list } }), unit('Truck 3', { call: '/a', plan: { list: [{ call: '/b' }] } }), unit('Truck 4', { call: null, plan: null })], 160)).toBe('Truck 1, there in 4 min; Truck 3')
  expect(comeAfter('/c', [unit('Truck 1', { call: '/a', plan: { list } })], 160)).toBe('')
})

test('"now" is refused from more urgent work, on the way and once the unit is there, in the words of the engine, and nothing changes; else it is done, as "after" is', async () => {
  // The unit tells what it does, and not what would be refused: "now" may be offered, and the answer says why not.
  const call = (of: string, label: string, lon: number) => ({ of: `supply-run/${of}`, at: { lon, lat: 59.13 }, parameters: { label } })
  const { session, act, look } = await start(scenario({
    truck: { of: 'supply-run/payload-truck', at: { lon: 11.38, lat: 59.13 }, parameters: { label: 'Truck', payload: 1500 }, connected: ['channel'] },
    calls: { of: 'dispatch/calls', contains: { urgent: call('bulk', 'Tank', 11.4), routine: call('supply', 'Kitchen', 11.36), other: call('bulk', 'Pump', 11.42) } } }))
  const ways = async (onto: string) => { const { contains: _, ...own } = (await look('/truck')).seen as unknown as Seen; return waysTo(senderOf({ ...own, name: '/truck', contains: [] }, whole('supply-run/payload-truck'), () => true)!, { name: onto }) }
  const refused = async (onto: string, why: RegExp): Promise<void> => {
    const was = JSON.stringify((await look('/truck')).seen), [, now] = await ways(onto), answer = await act('/truck', 'order', now!.sent)
    if (answer.done) throw new Error(`it was done: ${answer.told}`)
    expect(answer.why).toMatch(why)
    expect(JSON.stringify((await look('/truck')).seen)).toBe(was)
  }
  expect(await act('/truck', 'order', { to: ['/calls/urgent'] })).toMatchObject({ done: true })
  await refused('/calls/routine', /more urgent/)
  for (let time = 0; time < 600 && (await look('/truck')).seen?.variables?.does !== 'on-task'; time += 10) await session.pass(10)
  expect((await look('/truck')).seen?.variables?.does).toBe('on-task')
  await refused('/calls/routine', /Truck works at Tank \(.+\), and that is more urgent than Kitchen/)
  const [after, now] = await ways('/calls/other')
  expect(await session.request('person one', { from: '/desk', component: '/truck', action: 'order', with: after!.sent as Named<Data>, tried: true })).toMatchObject({ done: true })
  expect(await act('/truck', 'order', now!.sent)).toMatchObject({ done: true })
})

test('a call says how long it waits until the first unit is there, and by how much that is over what its priority allows', async () => {
  const call = (is: Named<Data>, target?: number): Call => ({ name: '/c', label: 'C', rank: 0, priority: 'P1', ownTarget: false, is: { 'came in': 100, ...is }, ...(target === undefined ? {} : { target }) })
  const says = (is: Named<Data>, time: number, target?: number) => { const { says, late } = waitOf(call(is, target), time); return [says, late] }
  expect(says({}, 352)).toEqual(['waits 4:12', false])
  expect(says({ 'reached at': null, 'closed at': null }, 352, 480)).toEqual(['waits 4:12, overdue in 3:48', false])
  expect(says({}, 642, 480)).toEqual(['waits 9:02, overdue by 1:02', true])
  expect(says({ 'reached at': 400 }, 9000, 480)).toEqual(['first unit there after 5:00', false])
  expect(says({ 'reached at': 700, 'closed at': 900 }, 9000, 480)).toEqual(['first unit there after 10:00, late by 2:00', true])
  expect(says({ 'closed at': 200 }, 9000, 480)).toEqual(['closed after 1:40 with no unit there', false])
  // What the clock says is not said beside it once more.
  const beside = (is: Named<Data>) => { const one = call(is, 480); return besideTheClock(one, waitOf(one, 352).says) }
  expect([beside({ does: 'waits' }), beside({ does: 'units on the way' }), beside({ does: 'units there', 'reached at': 300 }), beside({ does: 'closed', 'closed at': 300 }), beside({ does: 'closed', 'reached at': 200, 'closed at': 300 })]).toEqual(['', 'units on the way', 'units there', '', 'closed'])
  expect([inClock(59.9), inClock(3852)]).toEqual(['0:59', '1:04:12'])
  // The targets are those of the scenario.
  const { look } = await start('halden-emergency', '/instructor'), own = (await look('/exercise/dispatch')).seen as unknown as Seen
  expect(saidByDispatch({ all: new Map([['/d', { ...own, name: '/d', contains: [] } as unknown as Held]]) } as never).priorities.map(({ responseTargetS }) => responseTargetS)).toEqual([480, 720, undefined])
})

test('a unit is told where to bring its load: behind its call, at another site in place of that, and elsewhere at once with the load on it', async () => {
  const { session, act, look, at } = await start('halden-emergency', '/instructor'), AMB = '/exercise/ambulance/amb-4', CALL = '/exercise/calls/tistedal-fall', CLINIC = '/exercise/halden-clinic', POST = '/exercise/remmen-triage'
  const now = async () => {
    const all = new Map<string, Held>(), definitions = new Map<string, Definition>()
    for (const name of [AMB, CALL, CLINIC, POST]) { const { contains: _, ...own } = (await look(name)).seen as unknown as Seen; all.set(name, { ...own, name, contains: [] }); definitions.set(own.of!, whole(own.of!)) }
    const given = { all, definitions }, units = unitsIn(given), sites = sitesIn(units)
    return { sites, delivery: deliveryOf(given, units.find(({ name }) => name === AMB)!, sites) }
  }
  const bring = async (to: string): Promise<void> => { for (const { action, sent } of (await now()).delivery!.sites.find(({ name }) => name === to)!.requests) expect(await act(AMB, action, sent)).toMatchObject({ done: true }) }
  const first = await now()
  expect([first.delivery, first.sites.map(({ open, comes, there }) => [open, comes.length, there.length])]).toEqual([undefined, [[true, 0, 0], [true, 0, 0]]])
  expect(await act(CALL, 'send', { units: [AMB] })).toMatchObject({ done: true })
  const sent = (await now()).delivery!, far = sent.sites.map(({ metres }) => metres!)
  expect([sent.to, sent.sites.map(({ name }) => name).sort(), far]).toEqual([undefined, [CLINIC, POST], [...far].sort((a, b) => a - b)])
  await bring(CLINIC)
  expect((await now()).delivery!.to).toBe('Halden emergency clinic — exercise')
  await bring(POST)
  expect((await at(AMB)).plan).toMatchObject({ list: [{ does: 'serve' }, { does: 'deliver', to: 'Remmen triage post — exercise' }] })
  for (let time = 0; time < 2_000 && (await at(AMB)).does !== 'transporting'; time += 10) await session.pass(10)
  expect(await at(AMB)).toMatchObject({ does: 'transporting', site: POST })
  await bring(CLINIC)
  expect(await at(AMB)).toMatchObject({ does: 'transporting', site: CLINIC, 'goes to': { lon: expect.any(Number), lat: expect.any(Number) } })
  expect((await now()).sites.find(({ name }) => name === CLINIC)!.comes.map(({ label }) => label)).toEqual(['A4'])
  // Closed for arrivals, the clinic sends it elsewhere, and is offered no more.
  expect(await act(CLINIC, 'close for arrivals')).toMatchObject({ done: true })
  expect(await at(AMB)).toMatchObject({ site: POST })
  expect((await now()).delivery!.sites.map(({ name }) => name)).toEqual([POST])
  expect([inDistance(846), inDistance(3_249)]).toEqual(['850 m', '3.2 km'])
})

test('a call with a target of its own is measured by that, and one without by that of its priority', async () => {
  const { session, look } = await start('halden-emergency', '/instructor'), all = new Map<string, Held>(), definitions = new Map<string, Definition>()
  await session.pass(1_100)
  const { contains = {} } = (await look('/exercise/calls')).seen as unknown as Seen
  for (const name of ['/exercise/dispatch', ...Object.keys(contains).map(one => `/exercise/calls/${one}`)]) { const { contains: _, ...own } = (await look(name)).seen as unknown as Seen; all.set(name, { ...own, name, contains: [] }); definitions.set(own.of!, whole(own.of!)) }
  const calls = callsIn({ all, definitions }, saidByDispatch({ all, definitions })), car = calls.find(({ label }) => label.startsWith('C-9'))!, other = calls.find(({ priority, name }) => priority === 'P2' && name !== car.name)!
  expect([car.priority, car.ownTarget, car.target, other.ownTarget, other.target]).toEqual(['P2', true, 240, false, 720])
  const after = (call: Call, seconds: number): string => { const { 'reached at': _r, 'closed at': _c, ...is } = call.is; return waitOf({ ...call, is }, Number(is['came in']) + seconds).says }
  expect([after(car, 0), after(car, 300), after(other, 300)]).toEqual(['waits 0:00, overdue in 4:00', 'waits 5:00, overdue by 1:00', 'waits 5:00, overdue in 7:00'])
})

test('one line counts the open calls by how far they are, the longest wait, the free units and the sites that take in', () => {
  const said = saidByDispatch({ all: new Map() } as never), call = (does: string, priority: string, came: number, more: Named<Data> = {}): Call => ({ name: `/${came}`, label: '', rank: 0, priority, ownTarget: false, is: { does, 'came in': came, ...more } })
  const unit = (moves: boolean, is: Named<Data>) => ({ name: '/u', label: '', moves, brings: '', is })
  const calls = [call('waits', 'P1', 100), call('waits', 'P1', 200), call('waits', 'P2', 300), call('units on the way', 'P1', 60), call('units there', 'P1', 10, { 'reached at': 50 }), call('closed', 'P1', 0, { 'closed at': 90 })]
  const units = [unit(true, { does: 'available' }), unit(true, { does: 'en-route', call: '/100' }), unit(false, { accepts: ['acute'], 'takes in': true }), unit(false, { accepts: ['acute'], 'takes in': false }), unit(false, {})]
  expect(countsOf(calls, units, said, 400)).toBe('3 waiting (P1 2, P2 1) · 1 with units on the way · 1 with units there · longest wait 5:40 · 1 of 2 units free · 1 of 2 sites take in')
  expect(countsOf([], [], said, 400)).toBe('No calls waiting')
})

test('a unit is counted free where its row and the sign on the map say so: one sent to a mere place is not, and it can still be sent to a call at once', async () => {
  const { act, look } = await start('halden-emergency', '/instructor'), AMB = '/exercise/ambulance/amb-4'
  const now = async () => {
    const { contains: _, ...own } = (await look(AMB)).seen as unknown as Seen, given = { all: new Map([[AMB, { ...own, name: AMB, contains: [] } as Held]]), definitions: new Map([[own.of!, whole(own.of!)]]) }
    const said = saidByDispatch(given), units = unitsIn(given), visual = visualOf(whole(own.of!), 'map')!, sign = stateOf({ visual, follows: followed(visual, given.all.get(AMB)!) })!
    return [isFree(units[0]!), doesOf(units[0]!, said) === 'free', sign.says === 'Unit is free', countsOf([], units, said, 0), goesAtOnce(units[0]!)]
  }
  expect(await now()).toEqual([true, true, true, 'No calls waiting · 1 of 1 units free', true])
  expect(await act(AMB, 'order', { stops: { list: [{ lon: 11.39, lat: 59.13 }] } })).toMatchObject({ done: true })
  expect(await now()).toEqual([false, false, false, 'No calls waiting · 0 of 1 units free', true])
  expect(await act(AMB, 'halt')).toMatchObject({ done: true })
  expect((await now()).slice(0, 3)).toEqual([false, false, false])
  const mark = whole('dispatch/ambulance').visuals!.map!, says = (is: Named<Data>) => stateOf({ visual: mark, follows: followed(mark, { name: '/u', contains: [], variables: is }) })?.says
  expect([says({ does: 'available', stopped: true }), says({ does: 'available', stopped: true, 'by hand': true }), says({ does: 'available', stopped: false, 'by hand': false })]).toEqual(['Unit was told to stand', 'Unit is driven by its crew', 'Unit is free'])
  const unit = (is: Named<Data>) => ({ name: '/u', label: 'U', moves: true, brings: '', is })
  expect([isFree(unit({ does: 'returning' })), isFree(unit({ does: 'available', stopped: true })), isFree(unit({ does: 'available', 'by hand': true })), isFree(unit({}))]).toEqual([false, false, false, true])
})

test('a call is new until it was opened here or somebody was sent to it', () => {
  const call = (does: string): Call => ({ name: '/c', label: 'C', rank: 0, priority: 'P1', ownTarget: false, is: { does } }), no = () => false, yes = (name: string) => name === '/c'
  expect([isNew(call('waits'), no), isNew(call('waits'), yes), isNew(call('units on the way'), no), isNew(call('closed'), no)]).toEqual([true, false, false, false])
})

test('the list says of a unit how soon it is there, or why it does not come into question, as the engine told it', async () => {
  const { at } = await start('supply-run', '/instructor')
  const { suggested, of } = offersFrom((await at('/exercise/calls/sports-hall-tank'))['would send']), light = offerInWords(of.get('/exercise/truck-1'), 'Truck 1')
  expect(suggested).toEqual(['/exercise/truck-4'])
  expect(offerInWords(of.get('/exercise/truck-4'), 'Truck 4')).toMatch(/^, there in \d+ (s|min)$/)
  expect(light).toMatch(/^, does not come into question: payload .*300.*1,?000/)
  expect(light).not.toContain('Truck 1')
  expect([offerInWords(undefined, 'A'), offerInWords({ serves: true, why: 'No road leads there' }, 'A')]).toEqual(['', ', No road leads there'])
})

test('of a unit that was told to stand the desk reads a plain sentence, with no code of the law in it', async () => {
  const { act, at, session } = await start('supply-run', '/instructor'), TANK = '/exercise/calls/sports-hall-tank'
  expect(await act('/exercise/truck-4', 'halt')).toMatchObject({ done: true })
  await session.pass(5)
  const { of } = offersFrom((await at(TANK))['would send']), offer = of.get('/exercise/truck-4')
  expect(offer?.why).toBe('Truck 4 is stopped')
  expect(offerInWords(offer, 'Truck 4')).toBe(', is stopped')
  for (const { why } of of.values()) expect(why ?? '').not.toMatch(/^[a-z]+_[a-z_]+:/)
})

test('a unit says what it can bring, as its definition names it, and what is on board', async () => {
  const seenIn = async (scenario: string, names: readonly string[]) => {
    const { look } = await start(scenario, '/instructor'), all = new Map<string, Held>(), definitions = new Map<string, Definition>()
    for (const name of names) {
      const { contains: _, ...own } = (await look(name)).seen as unknown as Seen
      all.set(name, { ...own, name, contains: [] })
      definitions.set(own.of!, whole(own.of!))
    }
    const given = { all, definitions }, said = saidByDispatch(given)
    return unitsIn(given).map(unit => [unit.label, carriesOf(unit, said)])
  }
  expect(await seenIn('supply-run', ['/exercise/truck-1', '/exercise/truck-4'])).toEqual([['Truck 1', 'payload 300 kg'], ['Truck 4', 'payload 1500 kg']])
  expect((await seenIn('halden-emergency', ['/exercise/ambulance/amb-4']))[0]![1]).toMatch(/^carries up to \d+$/)
  const said = saidByDispatch({ all: new Map([['/d', { name: '/d', contains: [], parameters: { priorities: { list: [] }, loads: { acute: { label: 'Acute' } } } }]]) } as never)
  expect(carriesOf({ name: '/u', label: 'U', moves: true, brings: '', is: { load: { acute: 1 }, 'carry-capacity': 2 } }, said)).toBe('1 acute on board, carries up to 2')
})
test('how it went is counted for each priority: in time, late, still waiting, and closed with nobody there', async () => {
  const call = (name: string, rank: number, target: number | undefined, is: Named<Data>): Call => ({ name, label: name, rank, priority: `P${rank + 1}`, ownTarget: false, ...(target === undefined ? {} : { target }), is })
  const calls = [call('/e', 1, undefined, { 'came in': 0, 'reached at': 900 }), call('/a', 0, 480, { 'came in': 60, 'reached at': 300 }), call('/b', 0, 480, { 'came in': 0, 'reached at': 600 }), call('/c', 0, 480, { 'came in': 100 }), call('/d', 0, 480, { 'came in': 900 }), call('/f', 0, 240, { 'came in': 0, 'closed at': 50 })]
  const { each, all } = outcomesOf(calls, 1_000)
  expect(each).toEqual([{ priority: 'P1', calls: 5, inTime: 1, late: 1, waits: 2, overdue: 1, missed: 1, timed: true, average: 420, longest: 600 }, { priority: 'P2', calls: 1, inTime: 1, late: 0, waits: 0, overdue: 0, missed: 0, timed: false, average: 900, longest: 900 }])
  expect([all.calls, all.inTime + all.late + all.waits + all.missed]).toEqual([6, 6])
  expect(each.map(outcomeInWords)).toEqual(['5 calls: 1 reached in time, 1 late, 2 still wait (1 overdue), 1 closed with no unit there; first unit there after 7:00 on average, 10:00 at most', '1 call: 1 reached; first unit there after 15:00'])
  expect(outcomeInWords(outcomesOf([], 0).all)).toBe('0 calls: 0 reached')
})
test('on the map a unit says after its name in how long it is there, and where it goes on to is a line from there', async () => {
  const { session, act, look } = await start('halden-emergency', '/instructor'), AMB = '/exercise/ambulance/amb-4', CALL = '/exercise/calls/tistedal-fall', CLINIC = '/exercise/halden-clinic'
  const drawn = async (time: number) => { const { contains: _, ...own } = (await look(AMB)).seen as unknown as Seen; return onMap(new Map([[AMB, { ...own, name: AMB, contains: [] } as Held]]), new Map([[own.of!, whole(own.of!)]]), time)[0]! }
  expect(nameOn(await drawn(0))).toBe('A4'); expect((await drawn(0)).follows.onward === undefined || linesIn(onwardIn((await drawn(0)).follows.onward))[0]!.length === 0).toBe(true)
  expect(await act(AMB, 'order', { to: [CALL, CLINIC], stops: { list: [{ lon: 11.39, lat: 59.13 }] } })).toMatchObject({ done: true })
  await session.pass(5)
  const now = await drawn(5), [way] = linesIn(now.follows.line), [onward] = linesIn(onwardIn(now.follows.onward))
  expect(nameOn(now)).toMatch(/^A4 · \d+ (s|min)$/)
  // It begins where the way under way ends: the call, then the site, then the mere place.
  expect(onward).toHaveLength(3); expect(onward!.at(-1)!.at).toEqual({ lon: 11.39, lat: 59.13 })
  expect([Math.abs(onward![0]!.at.lon - way!.at(-1)!.at.lon) < 1e-4, Math.abs(onward![0]!.at.lat - way!.at(-1)!.at.lat) < 1e-4]).toEqual([true, true])
  // The same data while it is the same in words, so that nothing is drawn again for it.
  const { arrives } = now.follows, held = { name: AMB, of: 'one', contains: [], variables: { at: { lon: 11, lat: 59 }, 'arrives at': arrives! } } as unknown as Held, at = (time: number) => onMap(new Map([[AMB, held]]), new Map([['one', whole('dispatch/unit')]]), time)[0]!
  const far = Number(arrives) - 600
  expect(at(far)).toBe(at(far + 1)); expect([at(far).arrivesIn, at(far + 300).arrivesIn, at(far + 580).arrivesIn, at(far + 700).arrivesIn]).toEqual(['10 min', '5 min', '20 s', '0 s'])
  expect(onwardIn(now.follows.onward)).toBe(onwardIn(now.follows.onward)); expect(onwardIn({ points: [] })).toBeUndefined()
})
test('the flame of a fire has a sign for each stage, and that of a report for each stage a unit can report', () => {
  const visualOfMap = (name: string) => whole(name).visuals!.map!, fire = visualOfMap('fire/fire'), reports = visualOfMap('fire/reports')
  for (const stage of whole('fire/fire').variables!.stage!['one of'] as string[]) expect(stateOf({ visual: fire, follows: followed(fire, { name: '/f', contains: [], variables: { stage } }) })).toBeDefined()
  const list = REPORTED_STAGES.map(stage => ({ lon: 11, lat: 59, label: stage, symbol: 'flame', stage })), [first] = marksIn({ list })
  expect(followsOf(first!, reports)).toEqual({ label: 'growing', symbol: 'flame', state: 'growing' })
  for (const one of marksIn({ list })) expect(stateOf({ visual: reports, follows: followsOf(one, reports) })).toBeDefined()
  const shown = (marks: Data) => [{ name: '/r', visual: reports, follows: { marks }, at: undefined, means: '' }]
  expect(signs(shown({ list })).length).toBe(REPORTED_STAGES.length); expect(signs(shown({ list: list.slice(0, 1) })).map(({ says }) => says)).toEqual(['Fire grows']); expect(signs(shown({ list: [] }))).toEqual([])
  // One without states has none.
  const plain = visualOfMap('halden-emergency/road-weather')
  expect([stateOf({ visual: plain, follows: followsOf(first!, plain) }), signs([{ name: '/s', visual: plain, follows: { marks: { list } }, at: undefined, means: '' }])]).toEqual([undefined, []])
  // A component that is nowhere itself is on the map once it tells marks, and without them it is not.
  const held = (more: object): Held => ({ name: '/r', of: 'fire/reports', contains: [], ...more }), known = new Map([['fire/reports', whole('fire/reports')]])
  expect(onMap(new Map([['/r', held({ variables: { reports: { list } } })]]), known, 0)).toMatchObject([{ name: '/r', at: undefined }])
  expect(onMap(new Map([['/r', held({})]]), known, 0)).toEqual([])
})
test('a contact is on the map and in the list with its side in words and in the colour of that side, and with neither before that is known', () => {
  const visual = whole('dispatch/contacts').visuals!.map!, RED = { side: 'Red', colour: '#dc2626' }
  const list: readonly Data[] = [{ number: 1, label: 'Contact 1', is: 'contact', lon: 11, lat: 59, 'seen at': 0, 'aimed at': false }, { number: 2, label: 'Contact 2 · Red', is: 'identified', what: 'red tank', symbol: 'shield', side: 'Red', 'side colour': RED.colour, lon: 11, lat: 59, 'seen at': 595, 'aimed at': true }]
  const contacts: Held = { name: '/blue/contacts', of: 'dispatch/contacts', contains: [], variables: { contacts: { list } } }, all = new Map([[contacts.name, contacts]])
  const [shown] = onMap(all, new Map([['dispatch/contacts', whole('dispatch/contacts')]]), 600)
  expect(shown).toMatchObject({ name: '/blue/contacts', at: undefined, follows: { marks: { list } } })
  expect(marksIn({ list }).map(one => sideOf({ follows: followsOf(one, visual) }))).toEqual([undefined, RED])
  expect(signs([shown!]).map(({ says }) => says)).toEqual(['Contact: not known what it is, or of which side', 'Contact is identified', 'Side: Red'])
  expect(Object.keys(visual.states as object).sort()).toEqual(['contact', 'destroyed', 'identified'])
  // An engine without sides tells none, and the ring needs both the word and the colour.
  expect(([{}, { side: 'Red' }, { 'side colour': '#dc2626' }] as readonly Named<Data>[]).map(follows => sideOf({ follows }))).toEqual([undefined, undefined, undefined])
  const said = saidByDispatch({ all, definitions: new Map() })
  expect([contactsIn({ all }), contactsIn({ all }, '/blue/ems/amb-1'), contactsIn({ all }, '/red/armour/tank'), contactsIn({ all: new Map() })].map(one => one?.length)).toEqual([2, 2, undefined, undefined])
  expect(contactsIn({ all })!.map(one => contactInWords(one, said, 600))).toEqual(['not known what it is, last seen 10 min ago', 'red tank, identified, seen now, aimed at'])
})
