// The frozen plant behind the engine's face, in sessions in memory with the real plant.
import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import { checkDefinition, checkEngine, type Data, type Definition, type EngineCode, type Named } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { commandsForProcessPlantAction, processPlantActionCatalog } from '../../../plugins/process-plant/actions.ts'
import { compileProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { createProcessPlantRuntimeInstances } from '../../../plugins/process-plant/sim/runtime-instance-factory.ts'
import { unitFaults } from '../../../scenarios/tools/units.ts'
import { definitions as parts, FOLDER, written } from '../tools/write-parts.ts'
import { calledIn } from '../../../views/scenario/shown.ts'
import { calledNow, visualOf } from '../../../views/visuals.ts'
import standing from '../standing-times.json'
import { FAULTS_THAT_STAY, ordersOf } from '../words.ts'
import { alone, code, joined, mast, people, start, store } from './definitions.ts'

const { definitions, clear } = await store(alone, joined, mast)
afterAll(clear)

test('the definitions of the parts are those the tool writes from the plant, each with a meaning and units of the table', async () => {
  for (const one of parts) expect(await Bun.file(join(FOLDER, `${one.name}.json`)).text()).toBe(written(one))
  const own = [...people.values()].filter(one => one.name.startsWith('plant/')), { units } = read([COMMON]).words
  expect(own).toHaveLength(parts.length + 7)
  // All of them are of the one that the engine of a unit moves; one with a controller is of the one without.
  expect(own.filter(one => one.name.startsWith('plant/part/') && !['plant/part', one.name.replace(' with controller', '')].includes(one.of!))).toEqual([])
  for (const base of ['plant/part', 'plant/read-out']) expect(own.find(one => one.name === 'plant/unit')!.engine!.moves).toContain(base)
  expect(own.flatMap(one => [...checkDefinition(one).faults ?? [], ...unitFaults(units, one)])).toEqual([])
})

test('what trips the reactor or the turbine by one press asks first, and so does a fault that nothing takes back', () => {
  const asks = (one: Definition): string[] => Object.entries(one.actions ?? {}).filter(([, { loses }]) => loses !== undefined).map(([action]) => `${one.name}: ${action}`)
  expect(parts.flatMap(asks).sort()).toEqual([
    'plant/faults: motor-driven-afw-pump-a-fails-to-start', 'plant/faults: motor-driven-afw-pump-b-fails-to-start', 'plant/faults: pressurizer-relief-open',
    'plant/faults: steam-generator-b-feedwater-runback', 'plant/faults: steam-generator-tube-leak-a',
    'plant/manual-reactor-trip: press', 'plant/manual-safety-injection: press', 'plant/manual-turbine-trip: press', 'plant/reactor-trip-breaker: open', 'plant/reactor-trip-breaker: trip',
  ])
  // Every button of the control room is one of these: a new one is given its words before it is there.
  const plant = parts.find(one => one.name === 'plant/pwr')!, of = (name: string) => plant.contains![name]!.of
  expect(Object.values(plant.contains!).filter(use => use?.of === 'plant/part/manual-actuation')).toEqual([])
  expect(['manual-reactor-trip', 'reactor-trip-breaker-a', 'reactor-trip-breaker-b', 'diesel-breaker-a'].map(of)).toEqual(['plant/manual-reactor-trip', 'plant/reactor-trip-breaker', 'plant/reactor-trip-breaker', 'plant/part/electrical-breaker'])
  // The page says what the button does, and an AI requests it by its name.
  const button = parts.find(one => one.name === of('manual-reactor-trip')), held = { name: '/unit/plant/manual-reactor-trip', contains: [], parameters: { label: 'Manual Reactor Trip' } }
  expect([calledIn(held, button), calledNow(visualOf(button, 'text'), held, 'press')]).toEqual(['Manual Reactor Trip', 'Trip the reactor'])
  // What a fault writes into the plant that no order can undo stands among those that ask, or another fault takes it back.
  const { graph } = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' })), orders = new Set(graph.components.flatMap(part => [...ordersOf(part).values()].map(({ local }) => `${part.id}.${local}`)))
  const stays = processPlantActionCatalog().filter(({ id }) => commandsForProcessPlantAction({ actionId: id, graph, parameters: {} }).some(({ path }) => !orders.has(String(path)))).map(({ id }) => id)
  expect(stays.filter(id => FAULTS_THAT_STAY[id] === undefined).sort()).toEqual(['loss-offsite-power', 'restore-offsite-power'])
  expect(Object.keys(FAULTS_THAT_STAY).filter(id => !stays.includes(id))).toEqual([])
})

test('engineering-thermal starts and runs; a pump is stopped by a request, and a look tells what follows', async () => {
  const { answer, look, act, pass, at } = await start(definitions, 'engineering-thermal'), unit = '/engineering-thermal', pump = `${unit}/plant/rcp-a`
  expect(answer).toMatchObject({ done: true }); expect(answer).not.toHaveProperty('faults')
  expect(await at(`${unit}/reactor`)).toMatchObject({ power: 3400, tripped: false, 'average-temperature': 578.823 })
  expect(await act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  await pass(10)
  expect(await look('/')).not.toHaveProperty('faults')
  const before = await at(pump)
  expect(before).toMatchObject({ 'ordered-running': true, running: true }); expect(before.flow as number).toBeGreaterThan(4_000)
  expect((await look(pump)).seen['may be requested']).toEqual(['start', 'stop', 'set speed'])

  expect(await act(pump, 'stop', undefined, true)).toMatchObject({ done: true })
  expect(await at(pump)).toEqual(before)
  expect(await act(pump, 'stop')).toMatchObject({ done: true, now: { variables: { 'ordered-running': false } }, was: { variables: { 'ordered-running': true } } })
  // It is ordered at once; what follows from it comes as time passes.
  expect(await at(pump)).toMatchObject({ 'ordered-running': false, running: true, flow: before.flow! })
  await pass(60)
  const after = await at(pump)
  expect(after).toMatchObject({ 'ordered-running': false, running: false }); expect(after.flow as number).toBeLessThan(1_000)
  expect(await at(`${unit}/reactor`)).toMatchObject({ tripped: true, 'tripped-by': expect.stringContaining('RCP breaker open') })
  expect(await at(`${unit}/steam`)).toMatchObject({ 'turbine-tripped': true, 'turbine-tripped-by': expect.stringContaining('P-4'), 'electrical-power': 0 })
}, 30_000)

test('the plant computes the same numbers as when it is driven by itself, a second at a time, whatever the step of the session', async () => {
  const { act, pass, at } = await start(definitions)
  await pass(10); await act('/unit/plant/rcp-b', 'stop'); await pass(20)
  const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' }))
  const { runtime, protection } = createProcessPlantRuntimeInstances({ compiledPlants: [plant], runtimeState: null }).get('unit')!
  for (let i = 0; i < 30; i++) {
    if (i === 10) runtime.writeCommand({ type: 'setVariable', path: 'rcpB.running' as never, value: false })
    runtime.tick(1_000); protection!.evaluate({ runtime, elapsedMs: runtime.elapsedMs(), sceneId: 'unit' as never, sourceRuntimeId: 'unit' })
  }
  const value = (path: string): number => +(runtime.readVariable(path as never) as number).toPrecision(6)
  expect(await at('/unit/plant/core')).toMatchObject({ power: value('core.powerMw'), reactivity: value('core.reactivityPcm') })
  expect(await at('/unit/plant/rcp-b')).toMatchObject({ flow: value('rcpB.flowKgPerS') })
  expect(await at('/unit/plant/sg-a')).toMatchObject({ level: value('sgA.levelPercent'), pressure: value('sgA.pressureMPa') })
}, 30_000)

test('what goes through a pipe, whether a cable is live, how the safety functions stand and the operating mode are read of the plant', async () => {
  const { act, look, pass, at } = await start(definitions), plant = '/unit/plant'
  await pass(5)
  const hot = (await at(`${plant}/rcs-hot-leg-a`)).temperature as number
  expect(hot).toBeGreaterThan((await at(`${plant}/rcs-cold-leg-a`)).temperature as number); expect(hot).toBeGreaterThan(590)
  expect(await at(`${plant}/inverter-a-to-controls-load-a`)).toEqual({ energized: true })
  expect(await at(`${plant}/logic`)).toEqual({ 'operating-mode': 'Power operation', 'safety-injection-actuated': false })
  expect(await at(`${plant}/safety-function-subcriticality`)).toMatchObject({ status: 'not-monitored', meaning: expect.stringContaining('at power the reactor is critical by design'), procedure: null })
  expect(await at(`${plant}/safety-function-heat-sink`)).toMatchObject({ status: 'green' })
  // A leak that was put in is not told, only what follows from it.
  await act('/unit/faults', 'leak', { pipe: 'rcp-a-to-core', area: 0.5 }); await pass(60)
  expect(Object.keys(await at(`${plant}/rcp-a-to-core`)).sort()).toEqual(['flow', 'pressure', 'pressure-drop', 'temperature'])
  expect(await at(`${plant}/logic`)).toMatchObject({ 'operating-mode': expect.not.stringContaining('Power'), 'safety-injection-actuated': true })
  expect((await at(`${plant}/safety-injection-header-to-cold-leg-b`)).flow as number).toBeGreaterThan(0)
  expect(await at(`${plant}/safety-function-subcriticality`)).toMatchObject({ status: expect.not.stringContaining('not-monitored'), why: expect.any(String) })
  expect(await look('/')).not.toHaveProperty('faults')
}, 30_000)

test('what the plant does not allow is refused in its own words, and orders that wait are judged together', async () => {
  const { act, pass, at } = await start(definitions), valve = '/unit/plant/feedwater-control-valve-a'
  await act('/', 'set', { session: { speed: 0 } })
  expect(await act(valve, 'set position', { to: 0.4 })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('select MAN') })
  expect(await act(valve, 'set position', { to: 4 })).toMatchObject({ done: false, because: 'data' })
  expect(await act(valve, 'set manual')).toMatchObject({ done: true })
  expect(await act(valve, 'set position', { to: 0.4, over: 40 })).toMatchObject({ done: true, told: expect.stringContaining('within 40 seconds') })
  const { position: ordered } = await at(valve)
  expect(await at(valve)).toMatchObject({ 'controller-automatic': false, 'slow-orders': { position: { from: ordered, to: 0.4, 'so-far': 0, 'there-at': 40 } } })
  await act('/', 'set', { session: { speed: 1 } })
  const { position: first } = await at(valve)
  await pass(20)
  const half = (await at(valve)).position as number
  expect(half).toBeLessThan(first as number); expect(half).toBeGreaterThan(0.4)
  const going = (await at(valve))['slow-orders'] as { position: { 'so-far': number } }
  expect(going).toMatchObject({ position: { to: 0.4, 'there-at': 40 } }); expect(going.position['so-far']).toBeCloseTo(0.5, 1)
  await pass(20)
  expect(await at(valve)).toMatchObject({ position: 0.4, 'slow-orders': null })
}, 30_000)

test('after a trip each alarm that it brings in as a rule says that it follows from it, also when it stands for longer than five minutes', async () => {
  const { act, pass, look } = await start(definitions), trip = '/unit/protection/reactor-manual-trip'
  const told = async (stands: boolean): Promise<Named<Data>> => {
    const lists = await Promise.all(['/unit/protection', '/unit/alarms'].map(async list => [list, (await look(list) as { seen: { contains?: Named<{ variables?: Named<Data> }> } }).seen.contains ?? {}] as const))
    return Object.fromEntries(lists.flatMap(([list, contains]) => Object.entries(contains).filter(([, one]) => one.variables?.standing === stands && Number(one.variables.times) > 0).map(([name, one]) => [`${list}/${name}`, one.variables!['follows from'] ?? null])))
  }
  await pass(5); expect(Object.values(await told(true)).filter(cause => cause !== null)).toEqual([])
  expect(await act('/unit/plant/manual-reactor-trip', 'press')).toMatchObject({ done: true })
  await pass(60)
  const soon = await told(true), follow = Object.values(soon).filter(cause => cause !== null)
  expect(soon[trip]).toBeNull(); expect(follow.length).toBeGreaterThan(2); expect(new Set(follow)).toEqual(new Set([trip]))
  await pass(300)
  const later = await told(true), gone = Object.values(await told(false))
  // What came with the trip stays with it, whether it still stands or has gone.
  expect(later[trip]).toBeNull(); expect(Object.values(later)).toContain(trip); expect(gone).toContain(trip)
}, 60_000)

test('one that is expected after a trip and stands longer than in an ordinary one is news again, and says after which it was expected', async () => {
  // Those with a measured time are the plant's own that it expects after a trip, and no others.
  const rules = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' })).automation.rules.filter(rule => rule.effects.some(effect => effect.type !== 'writeSignal' && effect.annunciator?.expectedAfter !== undefined)).map(rule => String(rule.id))
  expect(Object.keys(standing.stood).filter(name => !rules.includes(name))).toEqual([])
  const { act, pass, at } = await start(definitions), trip = '/unit/protection/reactor-manual-trip', open = '/unit/alarms/sg-a-atmospheric-relief-valve-open', most = standing.stood['sg-a-atmospheric-relief-valve-open']
  const how = async (name: string): Promise<readonly Data[]> => { const is = await at(name); return [is.standing!, is['follows from'] ?? null, is['expected after'] ?? null] }
  await pass(5); await act('/unit/plant/manual-reactor-trip', 'press'); await pass(90)
  expect(await how(open)).toEqual([false, trip, null])
  // Its valve is held open: as long as in an ordinary trip it stays with the trip, and then it stands by itself.
  expect(await act('/unit/plant/steam-generator-relief-valve-a', 'set target', { to: 5 })).toMatchObject({ done: true })
  await pass(20); expect(await how(open)).toEqual([true, trip, null])
  await pass(Number(most)); expect(await how(open)).toEqual([true, null, trip])
  expect(await how('/unit/alarms/sg-a-feedwater-low')).toEqual([true, trip, null])
}, 60_000)

test('a trip holds its parts until it is reset, a look tells why it tripped, and a refused or tried order leaves nothing behind', async () => {
  const { act, pass, at } = await start(definitions), trip = '/unit/protection/reactor-manual-trip', breakers = ['a', 'b'].map(one => `/unit/plant/reactor-trip-breaker-${one}`)
  const held = async (as: string) => { await act('/', 'keep', { as: `session/try-1/${as}`, means: 'What the plant holds.' }); return (await definitions.read(`session/try-1/${as}`))!.contains }
  await pass(5)
  expect(await act('/unit/plant/manual-safety-injection', 'press')).toMatchObject({ done: true })
  await pass(5)
  expect(await at('/unit/reactor')).toMatchObject({ tripped: true, 'tripped-by': expect.stringContaining('Reactor trip on safety injection, manual actuation') })
  expect(await at('/unit/safety')).toMatchObject({ 'safety-injection': true, 'started-by': expect.stringContaining('manual') })
  const injection = '/unit/protection/safety-injection-manual', before = await held('before')
  expect(await at(injection)).toMatchObject({ standing: true, 'came first': true, acknowledged: false, since: 6, 'can be reset': false, 'not reset because': expect.stringContaining('60 s after it acted') })
  expect(await act(injection, 'reset')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('60 s after it acted') })
  expect(await act(breakers[0]!, 'close')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('refused until it is reset') })
  expect(await act(trip, 'reset')).toMatchObject({ done: false, because: 'engine' })
  expect(await act(injection, 'acknowledge', undefined, true)).toMatchObject({ done: true, now: { variables: { acknowledged: true } } })
  expect(await held('after')).toEqual(before!)

  await pass(60)
  expect(await act('/', 'set', { session: { speed: 0 } })).toMatchObject({ done: true })
  expect(await act(injection, 'reset')).toMatchObject({ done: true, now: { variables: { standing: false, 'gone at': 70 } } })
  // The reset counts for the orders after it, also while the time stands.
  for (const breaker of breakers) expect(await act(breaker, 'close')).toMatchObject({ done: true })
  await act('/', 'set', { session: { speed: 1 } }); await pass(3)
  // The water in the steam generators is low by now: the reactor trips once more, and the reason is the new one.
  expect(await at('/unit/reactor')).toMatchObject({ tripped: true, 'tripped-by': expect.stringContaining('low-low level') })
  expect(await at(injection)).toMatchObject({ standing: false, 'gone at': 70, why: expect.stringContaining('safety injection') })
  // What the trip started runs on until somebody orders it otherwise.
  expect(await at('/unit/safety')).toMatchObject({ 'safety-injection': true })
}, 30_000)

test('after its trip is reset and its breakers are closed the reactor is not tripped any more', async () => {
  const { act, pass, at } = await start(definitions)
  await pass(5); await act('/unit/plant/manual-reactor-trip', 'press'); await pass(3)
  expect(await at('/unit/reactor')).toMatchObject({ tripped: true, 'tripped-by': expect.stringContaining('pushbutton') })
  expect(await act('/unit/protection/reactor-manual-trip', 'reset')).toMatchObject({ done: true })
  // The reactor is still tripped, and still says why.
  expect(await at('/unit/reactor')).toMatchObject({ tripped: true, 'tripped-by': expect.stringContaining('pushbutton') })
  for (const one of ['a', 'b']) expect(await act(`/unit/plant/reactor-trip-breaker-${one}`, 'close')).toMatchObject({ done: true })
  await pass(3)
  expect(await at('/unit/reactor')).toMatchObject({ tripped: false, 'tripped-by': null })
}, 30_000)

test('alarms come, are counted, acknowledged, put away and brought back', async () => {
  const { act, pass, at } = await start(definitions), alarm = '/unit/alarms/rcp-a-trip'
  expect(await at('/unit/alarms')).toEqual({ standing: 0, 'not acknowledged': 0, worst: '', first: null })
  expect(await act(alarm, 'acknowledge')).toMatchObject({ done: false, because: 'engine' })
  await act('/unit/plant/rcp-a', 'stop'); await pass(20)
  expect(await at(alarm)).toMatchObject({ standing: true, acknowledged: false, times: 1, why: expect.any(String) })
  const { standing } = await at('/unit/alarms')
  expect(await act(alarm, 'reset')).toMatchObject({ done: false, why: expect.stringContaining('needs no reset') })
  expect(await act(alarm, 'acknowledge')).toMatchObject({ done: true, now: { variables: { acknowledged: true, 'acknowledged from': '/desk' } } })
  expect(await act(alarm, 'shelve', { seconds: 30 })).toMatchObject({ done: true, now: { variables: { 'shelved until': 50 } } })
  expect(await act('/unit/alarms', 'acknowledge all')).toMatchObject({ done: true })
  expect(await at('/unit/alarms')).toMatchObject({ standing: standing!, 'not acknowledged': 0, worst: expect.any(String), first: expect.any(String) })
  await pass(5)
  expect(await at(alarm)).toMatchObject({ standing: true, acknowledged: true, 'acknowledged from': '/desk', 'shelved until': 50 })
  expect(await act(alarm, 'unshelve')).toMatchObject({ done: true, now: { variables: { 'shelved until': null } } })
}, 30_000)

test('a unit has the power of the grid it is joined to, gives it its own, and is cut off by a fault of its own until it is ordered back', async () => {
  let powered = true
  const grid: EngineCode = () => ({ compute: (_to, read) => ({ variables: { [read.moves[0]!]: powered ? { powered, voltage: 415, frequency: 49.9 } : { powered, voltage: null, frequency: null } } }) })
  const { act, pass, at } = await start(definitions, joined.name, 'try-1', '/desk', { mast: grid }), supply = '/unit/plant/offsite-grid', bay = '/unit/bay'
  expect(await at(bay)).toMatchObject({ joined: true, power: expect.any(Number) })
  await pass(5)
  expect((await at(bay)).power as number).toBeGreaterThan(900)
  expect(await at(supply)).toMatchObject({ available: true, frequency: 49.9 }); expect((await at(supply)).voltage as number).toBeCloseTo(415 / 420, 4)
  powered = false; await pass(5)
  expect(await at(supply)).toMatchObject({ available: false, voltage: 0 }); expect(await at(bay)).toMatchObject({ joined: false, power: 0 })
  powered = true; await pass(5)
  expect(await at(bay)).toMatchObject({ joined: true })
  expect(await act('/unit/faults', 'loss-offsite-power')).toMatchObject({ done: true })
  await pass(5)
  expect(await at(supply)).toMatchObject({ available: false }); expect(await at(bay)).toMatchObject({ joined: false })
  expect(await act('/unit/faults', 'restore-offsite-power')).toMatchObject({ done: true })
  await pass(5)
  expect(await at(supply)).toMatchObject({ available: true })
}, 30_000)

test('a part cannot be taken out, nor the loops be changed, while the plant goes on; nothing is changed by the refusal', async () => {
  const { act, look, pass, at } = await start(definitions)
  await pass(5)
  const before = await at('/unit/plant/core')
  expect(await act('/unit/plant/rcp-a', 'take out')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('rcpA') })
  expect(await act('/unit/plant', 'set', { parameters: { loops: 3 } })).toMatchObject({ done: false, because: 'engine' })
  expect(await at('/unit/plant/core')).toEqual(before)
  await pass(5)
  expect(await look('/')).not.toHaveProperty('faults')
}, 30_000)

test('kept in the middle of a transient and started from what was kept, every variable is equal further on', async () => {
  expect(await checkEngine({
    definitions, code, scenario: alone.name, 'kept at': 20.5, further: 30,
    requests: [
      { time: 12, component: '/unit/faults', action: 'leak', with: { pipe: 'rcp-a-to-core', area: 0.5 } },
      { time: 1, component: '/unit/plant/turbine', action: 'set load', with: { to: 0.6, over: 60 } },
      { time: 20.5, component: '/unit/plant/rcp-c', action: 'stop' },
      { time: 20.5, component: '/unit/protection', action: 'acknowledge all' },
    ],
  })).toEqual([])
}, 60_000)

test('what another edition of the plant left is refused, and the unit stands and says why', async () => {
  const one = await start(definitions)
  await one.pass(10)
  expect(await one.act('/', 'keep', { as: 'session/try-1/kept', means: 'Ten seconds on.' })).toMatchObject({ done: true })
  const kept = JSON.parse(JSON.stringify(await definitions.read('session/try-1/kept')))
  const own = kept.contains.unit.variables, begin = async (carried: unknown, name: string) => {
    const again = structuredClone(kept); again.name = `session/${name}/kept`
    again.contains.unit.variables = carried === undefined ? {} : { ...own, carried }
    await definitions.write(again)
    return (await start(definitions, again.name, name)).look('/')
  }
  const other = { ...own.carried, runtime: { ...own.carried.runtime, modelDigest: '0'.repeat(64) } }
  expect(await begin(other, 'try-2')).toMatchObject({ done: true, faults: [{ component: '/unit', why: expect.stringContaining('does not match') }] })
  expect(await begin(undefined, 'try-3')).toMatchObject({ faults: [{ component: '/unit', why: expect.stringContaining('not what the plant carries') }] })
  expect(await begin(own.carried, 'try-4')).not.toHaveProperty('faults')
}, 30_000)

test('halden-cold-leg-recirculation: its moment opens the leak, and the plant trips and injects', async () => {
  const { act, pass, at, look } = await start(definitions, 'halden-cold-leg-recirculation', 'try-1', '/instructor')
  await act('/', 'set', { session: { speed: 1 } })
  await pass(120)
  const unit = '/exercise/halden-2'
  expect(await at(`${unit}/reactor`)).toMatchObject({ tripped: true })
  expect((await at(`${unit}/safety`)).injected as number).toBeGreaterThan(0)
  expect(await look('/')).not.toHaveProperty('faults')
}, 60_000)
