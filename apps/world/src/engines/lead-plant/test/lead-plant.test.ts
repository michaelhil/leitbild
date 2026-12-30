// The lead-cooled plant behind the engine's face, in sessions in memory with the real plant. What the plant itself computes is held by
// the tests of its own law (apps/world/tests/lfr-1-*); here stands what the engine adds: names, orders, alarms, keeping.
import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import { checkEngine, type Definition, type Use } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { compileLfr } from '../laws/definition.ts'
import { lfrControls } from '../laws/model.ts'
import { thirdDayFile } from '../laws/sim/starts.ts'
import { codeInWorker, forOneSession } from '../../../session-server/in-worker.ts'
import { offOf } from '../../../views/at-a-glance.ts'
import { alarmRules } from '../alarms.ts'
import { STARTS } from '../engine.ts'
import { definitions as parts, faultsOf, FOLDER, LOOK_FIRST, written } from '../tools/write-parts.ts'
import { actionOf, localOf, wordsOf } from '../words.ts'
import { alone, code, files, start, store, thirdDay } from './definitions.ts'

const { definitions, clear } = await store(alone, thirdDay)
afterAll(clear)
const unit = '/unit', plant = `${unit}/plant`
const running = async (...given: Parameters<typeof start> extends [unknown, ...infer Rest] ? Rest : never) => {
  const one = await start(definitions, ...given)
  expect(await one.act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  return one
}

test('the definitions are those the tool writes from the plant, each with a meaning and units of the table; a temperature is in kelvin and a difference is not', async () => {
  for (const one of parts) expect(await Bun.file(join(FOLDER, `${one.name}.json`)).text()).toBe(written(one))
  expect(faultsOf(parts)).toEqual([])
  const compiled = compileLfr('unit'), at = compiled.ownCalculation!.operatingPointValues, words = wordsOf(compiled.graph)
  const degrees = compiled.graph.components.flatMap(part => part.variables.filter(said => said.unit === 'degC').map(said => ({ path: String(said.path), unit: words.get(part.kind)!.get(localOf(said.path))!.unit, at: Number(at.get(said.path)) })))
  // At full power nothing in the plant is colder than the sea, and no two readings of one place are ten degrees apart.
  expect(degrees.filter(({ unit, at }) => (unit === 'K' ? at < 10 : Math.abs(at) > 10)).map(({ path }) => path)).toEqual([])
  expect([degrees.length, degrees.filter(({ unit }) => unit === 'dK').length]).toEqual([71, 9])
  // The state a unit can begin in is the plant's own, byte for byte, until the plant's code moves here.
  expect(Buffer.compare(await Bun.file(join(import.meta.dir, '../..', STARTS['third-day']!)).bytes(), await Bun.file(thirdDayFile).bytes())).toBe(0)
})

const definitionNamed = (name: string): Definition => parts.find(one => one.name === name)!
const inPlant = (): { readonly [name: string]: Use } => definitionNamed('lead-plant/plant').contains as { readonly [name: string]: Use }

test('every alarm and trip is about a part of the plant: the one its rule judges, or the one the table says to look at first', () => {
  const all = Object.values({ ...definitionNamed('lead-plant/alarms').contains, ...definitionNamed('lead-plant/protection').contains }) as readonly Use[], there = inPlant()
  expect(all.length).toBe(alarmRules(compileLfr('unit')).length); expect(all.length).toBe(193)
  expect(all.filter(({ parameters }) => !(String(parameters!.about).replace('../plant/', '') in there)).map(({ parameters }) => parameters!.alarm)).toEqual([])
  // Those whose rule judges several parts, each with the one to look at first.
  const about = new Map(all.map(({ parameters }) => [String(parameters!.alarm), parameters!.about]))
  expect(Object.keys(LOOK_FIRST).length).toBe(13)
  for (const [rule, { part }] of Object.entries(LOOK_FIRST)) expect({ rule, about: about.get(rule) }).toEqual({ rule, about: `../plant/${part.toLowerCase()}` })
})

test('each part names the parts it feeds and those that feed it: the two are each other\'s mirror, and as many as the plant\'s own lines', async () => {
  const there = inPlant(), pairs = (under: 'feeds' | 'fed by') => Object.entries(there).flatMap(([name, { parameters }]) => ((parameters![under] ?? []) as readonly string[]).map(other => ({ name, other })))
  const feeds = pairs('feeds'), fedBy = pairs('fed by'), { graph } = compileLfr('unit')
  expect([...feeds, ...fedBy].filter(({ other }) => !(other in there))).toEqual([])
  expect(fedBy.map(({ name, other }) => `${other} > ${name}`).sort()).toEqual(feeds.map(({ name, other }) => `${name} > ${other}`).sort())
  expect(new Set(feeds.map(({ name, other }) => `${name} > ${other}`))).toEqual(new Set(graph.links.map(link => [link.fromComponentIndex, link.toComponentIndex].map(index => String(graph.components[index]!.id).toLowerCase()).join(' > '))))
  // A role follows the lead from part to part, round the plant, by what a look tells it.
  const { look } = await running(), next = async (part: string) => (await look(`${plant}/${part}`)).seen.parameters!.feeds as readonly string[]
  expect(await next('core')).toEqual(['hot']); expect(await next('hot')).toContain('sga'); expect(await next('sga')).toContain('lp1')
  expect(await next('lp1')).toEqual(['cold']); expect(await next('cold')).toContain('core'); expect(await next('sg1')).toEqual([])
})

test('a part that is off says so: a steam generator once it is isolated, and not when that is only ordered; the pumps and the turbine without power', async () => {
  const { act, look, pass } = await running()
  const off = async (part: string): Promise<string | undefined> => {
    const { seen } = await look(`${plant}/${part}`)
    return offOf(seen as unknown as Held, definitionNamed(inPlant()[part]!.of!))
  }
  const now = async (...names: readonly string[]) => Object.fromEntries(await Promise.all(names.map(async name => [name, await off(name)] as const)))
  await pass(2)
  expect(await now('sg1', 'sg2', 'tg', 'core', 'cp', 'fp', 'sp', 'dga')).toEqual({ sg1: undefined, sg2: undefined, tg: undefined, core: undefined, cp: undefined, fp: undefined, sp: undefined, dga: 'Not running' })
  expect(await act(`${plant}/sg1`, 'set isolate', { to: 'Isolated' })).toMatchObject({ done: true })
  expect(await off('sg1')).toBeUndefined()
  await pass(30)
  expect(await now('sg1', 'sg2')).toEqual({ sg1: 'Isolated', sg2: undefined })
  expect(await act('/events', 'grid-lost')).toMatchObject({ done: true })
  await pass(60)
  expect(await off('dga')).toBeUndefined()
  expect(await act('/events', 'all-power-lost')).toMatchObject({ done: true })
  await pass(60)
  expect(await now('tg', 'core', 'cp', 'fp', 'sp', 'dga')).toEqual({ tg: 'Tripped', core: 'Shut down', cp: 'Stopped', fp: 'Stopped', sp: 'Stopped', dga: 'Not running' })
}, 30_000)

test('a unit begins at full power and runs; every control of the plant is an action of its part', async () => {
  const { answer, look, pass, variables } = await running()
  expect(answer).toMatchObject({ done: true }); expect(answer).not.toHaveProperty('faults')
  expect(await variables(`${plant}/core`)).toMatchObject({ 'thermal-power': 140, 'outlet-temperature': 823.15, 'inlet-temperature': 693.15, 'outlets-differ': 0, 'rods-automatic': true })
  expect(await variables(unit)).toMatchObject({ state: 'Running', tripped: false, 'tripped by': null, procedure: null, facts: null, 'steam generators': 'All eight steam generators are in service.' })
  await pass(60)
  expect(await look('/')).not.toHaveProperty('faults')
  expect(await variables(`${plant}/core`)).toMatchObject({ 'thermal-power': 140, 'outlet-temperature': 823.15 })
  expect(await variables(`${unit}/alarms`)).toMatchObject({ standing: 0, 'not acknowledged': 0 })
  const offered = new Map<string, readonly string[]>()
  for (const control of lfrControls) {
    const part = `${plant}/${control.path.slice(0, control.path.indexOf('.')).toLowerCase()}`
    if (!offered.has(part)) offered.set(part, (await look(part)).seen['may be requested']!)
    expect(offered.get(part), control.path).toContain(actionOf(control))
  }
  expect([lfrControls.length, [...offered.values()].flat().length]).toEqual([64, 64])
}, 30_000)

test('an order shows at once and acts when time passes; one that is only tried leaves nothing; a refusal is the plant\'s own sentence', async () => {
  const { act, pass, variables } = await running(), pump = `${plant}/lp1`, core = `${plant}/core`
  await pass(2)
  const before = await variables(pump)
  expect(before).toMatchObject({ run: true, driven: true })
  expect(await act(pump, 'set run', { to: 'Stop' }, true)).toMatchObject({ done: true })
  expect(await variables(pump)).toEqual(before)
  expect(await act(pump, 'set run', { to: 'Stop' })).toMatchObject({ done: true, now: { variables: { run: false } }, was: { variables: { run: true } } })
  expect(await variables(pump)).toMatchObject({ run: false, driven: true })
  await pass(2)
  expect(await variables(pump)).toMatchObject({ run: false, driven: false })

  expect(await act(core, 'set rod demand', { to: 40 })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('Regulating rods is automatic. Put it by hand first.') })
  expect(await act(`${plant}/tg`, 'set load demand', { to: 2 })).toMatchObject({ done: false, why: expect.stringContaining('The least load is 5 MW, or no water would cool the reactor') })
  expect(await act(pump, 'set run', { to: 'Off' })).toMatchObject({ done: false, because: 'data' })
  // By hand starts from where the plant stands, and an order is judged with those before it, while the time stands.
  expect(await act(core, 'set rods automatic', { to: 'By hand' })).toMatchObject({ done: true, now: { variables: { 'rods-automatic': false } } })
  expect((await variables(core))['rod-demand'] as number).toBeCloseTo((await variables(core))['rod-position'] as number, 1)
  expect(await act(core, 'set rod demand', { to: 55 })).toMatchObject({ done: true, now: { variables: { 'rod-demand': 55 } } })
  await pass(1)
  expect(await variables(core)).toMatchObject({ 'rods-automatic': false, 'rod-demand': 55 })
}, 30_000)

test('the argon supply is lost: the desk sends people, who mend it in half an hour; with nothing to mend, and while they are at it, the unit refuses in its own sentence', async () => {
  const { act, pass, variables } = await running(), vessel = `${plant}/vessel`, lost = `${unit}/alarms/alarm-argon-lost`
  await pass(2)
  expect(await act(vessel, 'press mend argon supply')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('Argon flows to the vessel: the supply is not lost, and there is nothing to mend.') })
  expect(await act(`${plant}/ox`, 'press mend seal')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('Nitrogen in the gas is not above 300 ppm: nothing says that a seal leaks.') })
  expect(await act('/events', 'argon-lost')).toMatchObject({ done: true })
  await pass(10)
  expect(await variables(lost)).toMatchObject({ standing: true, why: expect.stringContaining('Have the supply mended, on the card Heating and gas. It takes about 30 minutes.') })
  expect(await variables(vessel)).toMatchObject({ 'minutes-to-argon-supply': 0 })
  // One that is only tried sends nobody.
  expect(await act(vessel, 'press mend argon supply', undefined, true)).toMatchObject({ done: true })
  expect(await act(vessel, 'press mend argon supply')).toMatchObject({ done: true })
  expect(await act(vessel, 'press mend argon supply')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('People are at it already, about 30 min left.') })
  expect(await act('/', 'set', { session: { speed: 60 } })).toMatchObject({ done: true })
  await pass(20)
  expect(await variables(vessel)).toMatchObject({ 'minutes-to-argon-supply': 10 })
  expect(await variables(lost)).toMatchObject({ standing: true })
  await pass(11)
  expect(await variables(vessel)).toMatchObject({ 'minutes-to-argon-supply': 0 })
  expect(await variables(lost)).toMatchObject({ standing: false })
  expect(await act(vessel, 'press mend argon supply')).toMatchObject({ done: false, because: 'engine' })
}, 60_000)

test('the last steam generator in service is isolated only when that is said to be meant, while the reactor is on; any other, and any after a trip, at once', async () => {
  const { act, pass, variables } = await running(), sg = (unit: number) => `${plant}/sg${unit}`
  await pass(2)
  // Seven of eight go like the first: nothing is asked. All in one moment, so that the plant has not answered yet when the last is asked for.
  for (let unit = 1; unit <= 7; unit++) expect(await act(sg(unit), 'set isolate', { to: 'Isolated' }), `steam generator ${unit}`).toMatchObject({ done: true })
  const refused = await act(sg(8), 'set isolate', { to: 'Isolated' })
  expect(refused).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('Steam generator 8 is the last one in service. With it isolated no feedwater flows'), instead: expect.stringContaining('"sure": true') })
  expect((await variables(sg(8))).isolate).toBe(false)
  // Said not to be meant is as not said; one put back in service makes the eighth an ordinary one again.
  expect(await act(sg(8), 'set isolate', { to: 'Isolated', sure: false })).toMatchObject({ done: false, because: 'engine' })
  expect(await act(sg(1), 'set isolate', { to: 'In service' })).toMatchObject({ done: true })
  expect(await act(sg(8), 'set isolate', { to: 'Isolated' }, true)).toMatchObject({ done: true })
  expect(await act(sg(1), 'set isolate', { to: 'Isolated' })).toMatchObject({ done: true })
  // Meant, it is taken, and the plant does what the sentence said: no feedwater, and the reactor trips.
  expect(await act(sg(8), 'set isolate', { to: 'Isolated', sure: true })).toMatchObject({ done: true, now: { variables: { isolate: true } } })
  await pass(30)
  expect(await variables('/unit')).toMatchObject({ tripped: true, 'tripped by': 'Feedwater lost' })
  // After the trip the reactor is shut down: nothing is asked a second time. Back in service and isolated again goes at once.
  expect(await act(sg(8), 'set isolate', { to: 'In service' })).toMatchObject({ done: true })
  expect(await act(sg(8), 'set isolate', { to: 'Isolated' })).toMatchObject({ done: true })
}, 60_000)

test('a trip by hand: the unit says what tripped it and which procedure fits; all trips are reset together, once the plant allows it', async () => {
  const { act, pass, variables } = await running(), protection = `${unit}/protection`
  await pass(2)
  expect(await act(`${plant}/prot`, 'press manual trip')).toMatchObject({ done: true })
  await pass(1)
  expect(await variables(unit)).toMatchObject({ state: 'Tripped', tripped: true, 'tripped by': 'Manual reactor trip', 'shut down': true, procedure: 'LFR01-TRIP After a reactor trip', first: 'A bank of shutdown rods is not in.' })
  expect(await variables(`${protection}/trip-manual`)).toMatchObject({ standing: true, acknowledged: false, 'came first': true, since: 2.1, times: 1, why: 'A person has tripped the reactor. The shutdown rods go in.' })
  expect(await variables(protection)).toMatchObject({ 'can be reset': false, 'not reset because': 'The gravity bank of the shutdown rods is not in.' })
  expect(await act(protection, 'reset')).toMatchObject({ done: false, why: expect.stringContaining('The gravity bank of the shutdown rods is not in.') })
  await pass(20)
  expect(await variables(protection)).toMatchObject({ 'can be reset': true, 'not reset because': null })
  expect(await act(protection, 'reset')).toMatchObject({ done: true, now: { variables: { standing: 0, 'can be reset': false } } })
  expect(await act(protection, 'reset')).toMatchObject({ done: false, why: expect.stringContaining('No trip stands.') })
  await pass(1)
  expect(await variables(unit)).toMatchObject({ state: 'Shut down', tripped: false, 'tripped by': null, 'shut down': true })
  expect((await variables(unit)).facts).toMatchObject({ list: expect.arrayContaining([{ text: 'Both banks of shutdown rods are in.', good: true }]) })
  expect(await variables(`${plant}/core`)).toMatchObject({ 'trip-order': false, 'rods-in': true })
}, 30_000)

test('two stopped lead pumps trip the reactor, and the first cause stays first when a person trips it too', async () => {
  const { act, pass, variables, look } = await running(), protection = `${unit}/protection`
  await pass(2)
  for (const pump of ['lp1', 'lp2']) expect(await act(`${plant}/${pump}`, 'set run', { to: 'Stop' })).toMatchObject({ done: true })
  await pass(20)
  expect(await act(`${plant}/prot`, 'press manual trip')).toMatchObject({ done: true })
  await pass(2)
  const trips = (await look(protection)).seen.contains as { readonly [name: string]: { readonly variables: { readonly [name: string]: unknown } } }
  const standing = Object.entries(trips).filter(([, trip]) => trip.variables.standing === true).map(([name, trip]) => [name, trip.variables['came first']])
  expect(standing).toEqual([['trip-manual', false], ['trip-pumps', true]])
  expect(await variables(protection)).toMatchObject({ standing: 2, first: `${protection}/trip-pumps` })
  expect(await variables(unit)).toMatchObject({ state: 'Tripped', 'tripped by': 'Lead pumps slow' })
}, 30_000)

test('two minutes in two computings are the two minutes at the pace of the clock, bit for bit', async () => {
  const after = async (speed: number, seconds: number, name: string) => {
    const { act, pass, variables } = await start(definitions, alone.name, name)
    await act(`${plant}/tg`, 'set load demand', { to: 45 }); await act('/events', 'feed-valve-sticks')
    expect(await act('/', 'set', { session: { speed } })).toMatchObject({ done: true })
    await pass(seconds)
    return Promise.all([unit, `${plant}/core`, `${plant}/tg`, `${plant}/sga`, `${plant}/cold`, `${unit}/alarms`].map(variables))
  }
  expect(await after(60, 2, 'try-fast')).toEqual(await after(1, 120, 'try-slow'))
}, 30_000)

test('alarms: each says what it follows from; whoever acknowledges a cause has seen what follows from it; a silent thermometer reads as not set', async () => {
  const { act, pass, variables, look } = await running(), alarms = `${unit}/alarms`
  await pass(2)
  expect(await act('/events', 'all-power-lost')).toMatchObject({ done: true, told: 'It happens when time next passes.' })
  await pass(30)
  const all = (await look(alarms)).seen.contains as { readonly [name: string]: { readonly variables: { readonly [name: string]: unknown } } }
  const standing = Object.entries(all).filter(([, alarm]) => alarm.variables.standing === true)
  expect(standing.filter(([, alarm]) => alarm.variables['follows from'] === `${alarms}/alarm-bus-a`).map(([name]) => name)).toEqual(['alarm-pump-off-1', 'alarm-pump-off-3', 'alarm-pump-off-5', 'alarm-pump-off-7', 'alarm-sea-pump-a'])
  expect(all['alarm-bus-a']!.variables).toMatchObject({ standing: true, acknowledged: false, 'follows from': null, times: 1 })
  const asking = (await variables(alarms))['not acknowledged'] as number
  expect(await act(`${alarms}/alarm-bus-a`, 'acknowledge')).toMatchObject({ done: true, now: { variables: { acknowledged: true, 'acknowledged from': '/desk' } } })
  expect(await variables(`${alarms}/alarm-pump-off-1`)).toMatchObject({ standing: true, acknowledged: true, 'acknowledged from': '/desk' })
  expect(await variables(`${alarms}/alarm-pump-off-2`)).toMatchObject({ standing: true, acknowledged: false })
  expect((await variables(alarms))['not acknowledged']).toBe(asking - 6)
  expect(await act(`${alarms}/alarm-bus-a`, 'acknowledge')).toMatchObject({ done: false, why: expect.stringContaining('There is nothing to acknowledge') })
  await pass(1)
  expect(await variables(`${alarms}/alarm-pump-off-1`)).toMatchObject({ acknowledged: true, 'acknowledged from': '/desk' })
  expect(await act(alarms, 'acknowledge all')).toMatchObject({ done: true, now: { variables: { 'not acknowledged': 0 } } })
  expect(await act(alarms, 'acknowledge all')).toMatchObject({ done: false, why: expect.stringContaining('None of them asks for attention.') })

  expect(await act('/events', 'outlet-a-silent')).toMatchObject({ done: true })
  await pass(2)
  expect(await variables(`${plant}/core`)).toMatchObject({ 'outlet-a': null, 'outlet-a-off': null, 'measured-at-a': false })
  expect(typeof (await variables(`${plant}/core`))['outlet-b']).toBe('number')
  expect(await act('/events', 'outlet-a-back')).toMatchObject({ done: true })
  await pass(2)
  expect(typeof (await variables(`${plant}/core`))['outlet-a']).toBe('number')
  // What cannot happen now is refused to whoever let it happen, in the plant's sentence.
  expect(await act('/events', 'tube-leaks')).toMatchObject({ done: true })
  expect(await act('/events', 'tube-leaks')).toMatchObject({ done: false, why: expect.stringContaining('A tube leaks already.') })
}, 30_000)

test('an alarm that every ordinary trip brings follows from the trip: the turbine tripped after the reactor does, and the turbine tripped by itself is news', async () => {
  const alarm = `${unit}/alarms/alarm-turbine`, after = await running()
  await after.pass(2); expect(await after.act(`${plant}/prot`, 'press manual trip')).toMatchObject({ done: true }); await after.pass(3)
  expect(await after.variables(alarm)).toMatchObject({ standing: true, 'follows from': `${unit}/protection/trip-manual` })
  const alone = await running()
  await alone.pass(2); expect(await alone.act('/events', 'turbine-trip')).toMatchObject({ done: true }); await alone.pass(3)
  expect(await alone.variables(alarm)).toMatchObject({ standing: true, 'follows from': null })
  // A reactor trip that comes later is not what tripped the turbine.
  expect(await alone.act(`${plant}/prot`, 'press manual trip')).toMatchObject({ done: true }); await alone.pass(3)
  expect(await alone.variables(alarm)).toMatchObject({ standing: true, 'follows from': null })
}, 30_000)

test('the alarm of a broken tube tells whoever sees it that the unit is isolated only where its steam valve has shut', async () => {
  const alarm = `${unit}/alarms/alarm-tube-broken-1`
  for (const sticks of [false, true]) {
    const { act, pass, variables } = await running()
    if (sticks) expect(await act('/events', 'steam-valve-sticks')).toMatchObject({ done: true })
    expect(await act('/events', 'tube-breaks')).toMatchObject({ done: true })
    await pass(20)
    expect(await variables(alarm)).toMatchObject({ standing: true, why: expect.stringContaining(sticks ? 'Steam generator 1 is not isolated: its steam valve is stuck and does not shut.' : 'Steam generator 1 is isolated: its feedwater and its steam are shut, and lead pump 1 is stopped.') })
  }
}, 30_000)

test('kept in the middle of a transient and started from what was kept, every variable is equal further on', async () => {
  expect(await checkEngine({
    definitions, code, files, scenario: alone.name, 'kept at': 20.5, further: 30,
    requests: [
      { time: 1, component: `${plant}/tg`, action: 'set load demand', with: { to: 40 } },
      { time: 12, component: '/events', action: 'tube-leaks' },
      { time: 15, component: `${plant}/prot`, action: 'press manual trip' },
      { time: 20.5, component: `${plant}/lp3`, action: 'set run', with: { to: 'Stop' } },
      { time: 20.5, component: `${unit}/protection`, action: 'acknowledge all' },
    ],
  })).toEqual([])
}, 60_000)

test('from the kept third day two units run alike, one of them kept and started again on the way, while the power goes and a person sets the dampers', async () => {
  expect(await checkEngine({
    definitions, code, files, scenario: thirdDay.name, 'kept at': 30, further: 60,
    requests: [
      { time: 5, component: '/events', action: 'all-power-lost' },
      { time: 20, component: `${plant}/dmp`, action: 'set position demand', with: { to: 60 } },
      { time: 40, component: '/events', action: 'grid-back' },
    ],
  })).toEqual([])
}, 60_000)

test('what another edition of the plant left is refused, and the unit stands and says why', async () => {
  const one = await running()
  await one.pass(10)
  expect(await one.act('/', 'keep', { as: 'session/try-1/kept', means: 'Ten seconds on.' })).toMatchObject({ done: true })
  const kept = JSON.parse(JSON.stringify(await definitions.read('session/try-1/kept')))
  const own = kept.contains.unit.variables, begin = async (carried: unknown, name: string) => {
    const again = structuredClone(kept); again.name = `session/${name}/kept`
    again.contains.unit.variables = { ...own, carried }
    await definitions.write(again)
    return (await start(definitions, again.name, name)).look('/')
  }
  expect(await begin({ ...own.carried, plantVersion: '0'.repeat(64) }, 'try-2')).toMatchObject({ done: true, faults: [{ component: unit, why: expect.stringContaining('another edition of the lead-cooled plant, and is not converted: start the scenario anew') }] })
  expect(await begin(own.carried, 'try-3')).not.toHaveProperty('faults')
}, 30_000)

test('a unit begins on its third day from the plant\'s own kept state: shut down for 72 hours, the lead held warm, the hours to a limit reckoned', async () => {
  const { answer, look, act, pass, variables } = await start(definitions, thirdDay.name)
  expect(answer).not.toHaveProperty('faults')
  const whole = await variables(unit), sheet = (whole.sheet as { list: { time: number; coldestC: number }[] }).list
  expect(whole).toMatchObject({ state: 'Tripped', tripped: true, 'tripped by': 'Manual reactor trip', 'shut down': true, procedure: 'LFR01-TRIP After a reactor trip' })
  // A line for every hour since the trip; the plant's own time began three days before the session.
  expect([sheet.length, sheet[0]!.time, sheet.at(-1)!.time]).toEqual([72, -259199.8, -3599.8])
  expect(await variables(`${unit}/protection/trip-manual`)).toMatchObject({ standing: true, since: -259199.9 })
  expect(await variables(`${plant}/cold`)).toMatchObject({ temperature: 671.05, 'hours-to-cold': 99, 'hours-to-hot': 99, 'hours-reckoned': true })
  expect(await variables(`${plant}/dmp`)).toMatchObject({ position: 100, 'hours-to-springs': 99 })
  expect(await act('/', 'set', { session: { speed: 60 } })).toMatchObject({ done: true })
  await pass(10)
  expect(await look('/')).not.toHaveProperty('faults')
  // The next hour's line was begun.
  expect(((await variables(unit)).sheet as { list: unknown[] }).list).toHaveLength(73)
  expect((await variables(`${plant}/cold`)).temperature as number).toBeWithin(660, 680)
}, 30_000)

test('a unit in a worker is as it is with none', async () => {
  const path = new URL('../engine.ts', import.meta.url).href
  const run = async (name: string, more: Parameters<typeof start>[4]) => {
    const { act, pass, variables } = await running(alone.name, name, '/desk', more)
    await pass(2)
    await act(`${plant}/lp1`, 'set run', { to: 'Stop' }); await pass(4)
    const all = await Promise.all([unit, `${plant}/core`, `${plant}/lp1`, `${plant}/sg1`, `${unit}/alarms`].map(variables))
    await act('/', 'end')
    return all
  }
  expect(await run('try-1', forOneSession({ 'lead-plant': codeInWorker(path, 60) }))).toEqual(await run('try-2', {}))
}, 60_000)
