import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import { guideDefinitionSchema } from '../src/core/guides/model.ts'
import { lfrControls, lfrEvents, lfrProjectionSchema, lfrStatusLabel, startingProjection, toLookAt, unitNowHeading, type LfrEventId } from '../src/engines/lead-plant/laws/model.ts'
import { lfrCapabilities } from '../src/plugins/lfr-1/capabilities.ts'
import { controlOrders, eventOrders, tripReset } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { shownAs } from '../src/engines/lead-plant/laws/screen.ts'
import { factsNow, firstThing, leadState, type Fact } from '../src/engines/lead-plant/laws/list.ts'
import { alarmsAtTrip, coldestLead, coldPlaces, steamGeneratorsNow, unitAlerts } from '../src/engines/lead-plant/laws/projection.ts'
import { compileLfr } from '../src/engines/lead-plant/laws/definition.ts'
import { evaluateCondition, type Condition, type PlantInstance, type VariablePath } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { leadStates, leadStateList } from '../src/engines/lead-plant/laws/plant/after-trip.ts'
import { lfrProcedures, lfrProcedureSourceId, procedureToOpen } from '../src/engines/lead-plant/laws/procedures.ts'
import { procedureSources } from '../src/procedure-sources.ts'
import { answerLfrQuery } from '../src/plugins/lfr-1/queries.ts'
import { createLfrUnit } from '../src/engines/lead-plant/laws/sim/unit.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { shareForLoad } from '../src/engines/lead-plant/laws/sim/physics/contract.ts'
import { discoverScenes } from '../src/scenes/definitions.ts'
import { units } from '../src/engines/lead-plant/laws/plant/graph.ts'
import { operate } from './fixtures/lfr-1-operate.ts'
import { wronglySaid } from './fixtures/lfr-1-said.ts'
import { onceAndTicking, playInWorld, runScene } from './fixtures/lfr-1-scene.ts'

// The plant's files lie in two folders until the removal day: its laws with the engine that computes them, the old page with the plugin.
const pluginDirectories = [join(import.meta.dir, '../src/engines/lead-plant/laws'), join(import.meta.dir, '../src/plugins/lfr-1')]

test('only the two kit files import from the process-plant plugin or the laws of its engine, one for each side, and nothing imports from LD-01', async () => {
  const importing: string[] = []
  for (const pluginDirectory of pluginDirectories) for await (const file of new Bun.Glob('**/*.{ts,svelte}').scan(pluginDirectory)) {
    if (/['"][^'"\n]*(?:(?:process-plant|ld01)|\/plant\/laws)\//u.test(await readFile(join(pluginDirectory, file), 'utf8'))) importing.push(file)
  }
  expect(importing.map(file => file.replaceAll('\\', '/')).sort()).toEqual(['plant-kit.ts', 'ui/window-kit.ts'])
})

test('two stopped lead pumps trip the reactor, the first cause stays first, and an alarm can be acknowledged', async () => {
  const scene = await runScene()
  try {
    await scene.advance(5_000)
    expect(await scene.projection()).toMatchObject({ state: 'running', tripped: false, activeAlarms: 0 })
    for (const pump of [1, 2]) expect(await scene.send('world.lfr-1.control.write', { path: `LP${pump}.run`, value: false })).toMatchObject({ ok: true })
    await scene.advance(5_000)
    expect(await scene.projection()).toMatchObject({ tripped: true, firstCause: 'Lead pumps slow' })
    // Another cause comes after it and does not take its place.
    expect(await scene.send('world.lfr-1.control.write', { path: 'PROT.manualTrip' })).toMatchObject({ ok: true })
    await scene.advance(5_000)
    expect(await scene.projection()).toMatchObject({ tripped: true, firstCause: 'Lead pumps slow' })
    const { alerts } = await scene.unit()
    expect(alerts.filter(alert => alert.kind === 'trip').map(alert => alert.message).sort()).toEqual(['Lead pumps slow', 'Manual reactor trip'])
    expect(await scene.send('world.lfr-1.alarms.acknowledge', { lifecycleId: alerts[0]!.id })).toMatchObject({ ok: true })
    expect((await scene.unit()).alerts.find(alert => alert.id === alerts[0]!.id)).toMatchObject({ acknowledged: true })
    expect(await scene.send('world.lfr-1.control.write', { path: 'LP1.run' })).toMatchObject({ ok: false, reason: expect.stringContaining('"Run"') })
  } finally {
    await scene.close()
  }
})

test('every control is one an operator may write, on a part the picture draws, within the limits its signal declares', () => {
  const { graph } = compileLfr('unit')
  for (const control of lfrControls) {
    const variable = graph.variables.find(({ path }) => String(path) === control.path)!.descriptor
    expect([control.path, variable.writable]).toEqual([control.path, true])
    if (control.form === 'number') expect({ path: control.path, min: control.min, max: control.max }).toEqual({ path: control.path, ...variable.limits!.hardRange! } as never)
    else expect(variable.unit).toBe('boolean')
    if (control.form === 'number' && control.automatic !== undefined) expect(lfrControls.find(({ path }) => path === control.automatic)?.form).toBe('switch')
    if (control.form === 'number') for (const { path } of control.setBy ?? []) expect([path, graph.variables.find(variable => String(variable.path) === path)?.descriptor.unit]).toEqual([path, 'boolean'])
  }
  // What a standing trip has written nobody may change before its reset, so it writes nothing that a person works.
  const { automation } = compileLfr('unit')
  expect(automation.rules.filter(({ effects }) => effects.some(({ type }) => type === 'trip.enter')).flatMap(({ effects }) => effects.flatMap(effect => effect.type === 'writeSignal' && 'path' in effect.signal && lfrControls.some(({ path }) => path === String((effect.signal as { path: string }).path)) ? [effect.id] : []))).toEqual([])
  // What only the protection, a controller or an event writes is no control.
  const controlled = new Set([...lfrControls.map(({ path }) => path), 'CORE.tripOrder', 'TG.tripOrder', 'TOP.steamLost', 'COND.seaWaterLost', 'COND.makeUpPumpFails', 'CORE.slagLoosens', 'CORE.outletASilent', 'CORE.outletBSilent', 'CORE.inletSilent', 'COLD.bottomSilent', 'COLD.vesselLeaks', 'DMP.fallenShut', 'DMP.openedByHeat', 'DMP.openedBySprings', 'DMP.setByPerson', 'TG.loadSetByTrip', 'TG.loadSetByPerson', 'VESSEL.heatersLost', 'GRID.lost', 'DGA.fails', 'DGB.fails', ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap(unit => ['feedValveSticks', 'staysOpen', 'safetyValveSticks', 'steamValveSticks', 'tubeLeaks', 'tubeBroken', 'tubeBreak'].map(name => `SG${unit}.${name}`)), 'VESSEL.argonLost', 'VESSEL.argonValveSticks', 'VESSEL.moistureDrifts', 'OX.airLeak', 'OX.sensorDrifts', 'CORE.outletAReadsLow', 'CORE.outletBReadsHigh', 'CORE.inletReadsLow', 'COLD.bottomReadsHigh', ...[1, 2, 3, 4, 5, 6, 7, 8].map(unit => `LP${unit}.seizes`), 'SP.aFails', 'SP.bFails', 'CP.oneFails', 'CP.twoFails'])
  // A rule that sets a number a person may set leaves word that it did, or the number's card would say that a person set it.
  expect(automation.rules.flatMap(({ id, effects }) => {
    const written = effects.flatMap(effect => effect.type === 'writeSignal' && 'path' in effect.signal ? [String(effect.signal.path)] : [])
    return lfrControls.flatMap(control => control.form === 'number' && written.includes(control.path) && !(control.setBy ?? []).some(({ path }) => written.includes(path)) ? [id] : [])
  })).toEqual([])
  expect(graph.variables.filter(({ path, descriptor }) => descriptor.writable && !controlled.has(String(path))).map(({ path }) => String(path))).toEqual([])
  const drawn = new Set(graph.components.map(({ id }) => String(id)))
  expect(lfrControls.flatMap(({ at }) => at).filter(id => !drawn.has(id))).toEqual([])
})

test('an alarm that is over says so and colours no limit any more', async () => {
  const scene = await runScene()
  const stopped = async () => (await scene.unit()).alerts.find(alert => /^(Over: )?Lead pump 1 stopped$/.test(alert.message))
  try {
    await scene.send('world.lfr-1.control.write', { path: 'LP1.run', value: false })
    await scene.advance(10_000)
    expect(await stopped()).toMatchObject({ observable: expect.stringContaining('#LP1.driven'), subject: { element: 'LP1' } })
    await scene.send('world.lfr-1.control.write', { path: 'LP1.run', value: true })
    await scene.advance(10_000)
    const over = await stopped()
    expect(over).toMatchObject({ message: 'Over: Lead pump 1 stopped', returned: true, acknowledged: false, subject: { element: 'LP1' } })
    expect(over).not.toHaveProperty('threshold'); expect(over).not.toHaveProperty('observable')
  } finally {
    await scene.close()
  }
})

test('a number is taken within its limits and by hand only, and by hand starts from where the plant stands', async () => {
  const scene = await runScene()
  const write = async (path: string, value?: unknown) => await scene.send('world.lfr-1.control.write', { path, ...(value === undefined ? {} : { value }) })
  try {
    expect(await write('TG.loadDemand', 40)).toMatchObject({ ok: true })
    // What is asked for shows before the next step, so also while the scene is paused.
    expect((await scene.projection()).orders['TG.loadDemand']).toBe(40)
    // Full load is the most that can be asked for.
    expect(await write('TG.loadDemand', 57.9)).toMatchObject({ ok: false, reason: 'Load asked for is between 5 and 57.8 MW' })
    // Too little is refused with the reason and the way out, and what was asked before stays.
    for (const tooLow of [0, 4.9]) expect(await write('TG.loadDemand', tooLow)).toMatchObject({ ok: false, reason: 'The least load is 5 MW, or no water would cool the reactor: to stop the unit, go to 5 MW, then trip the reactor by hand' })
    expect((await scene.projection()).orders['TG.loadDemand']).toBe(40)
    expect(await write('TG.loadDemand', true)).toMatchObject({ ok: false, reason: 'Load asked for takes a number' })
    expect(await write('LP3.speedDemand', 80)).toMatchObject({ ok: false, reason: 'Speed of all lead pumps is automatic. Put it by hand first' })
    // The load goes by 5 % a minute.
    await scene.advance(420_000)
    await write('LP3.run', false)
    await scene.advance(30_000)
    expect(await write('CORE.flowAutomatic', false)).toMatchObject({ ok: true })
    // The seven that run, slowed for the lower load and making up for the eighth, are asked for the speed they have; the stopped one keeps what it was asked for.
    const speeds = 100 * shareForLoad(40) * 8 / 7
    expect((await scene.projection()).orders).toMatchObject({ 'CORE.flowAutomatic': false, 'LP1.speedDemand': expect.closeTo(speeds, 0), 'LP3.speedDemand': 100 })
    expect(await write('LP1.speedDemand', 80)).toMatchObject({ ok: true })
    await scene.advance(60_000)
    const speed = (await scene.save()).units[0]!.physics.primary.lead.speeds[0]!
    expect(speed).toBeCloseTo(0.8, 1)
    expect(await write('DGA.start')).toMatchObject({ ok: true })
    expect(await write('DGA.start', true)).toMatchObject({ ok: false, reason: 'Start diesel A is a pushbutton and takes no value' })
    expect(await write('CORE.tripOrder', false)).toMatchObject({ ok: false })
  } finally {
    await scene.close()
  }
})

test('by hand takes over the rods, the feedwater and the pumps where they stand', () => {
  const now: Record<string, number | boolean> = { 'CORE.rodsAutomatic': true, 'CORE.rodPosition': 43.5, 'FP.feedAutomatic': true, 'FP.flow': 38.75, 'CORE.flowAutomatic': true }
  for (let pump = 1; pump <= 8; pump++) Object.assign(now, { [`LP${pump}.run`]: pump !== 2, [`LP${pump}.speed`]: 360 })
  const by = (path: string) => Object.fromEntries(controlOrders(read => now[read]!, path, false).map(({ path, value }) => [path, value]))
  expect(by('CORE.rodsAutomatic')).toEqual({ 'CORE.rodsAutomatic': false, 'CORE.rodDemand': 43.5 })
  expect(by('FP.feedAutomatic')).toEqual({ 'FP.feedAutomatic': false, 'FP.feedDemand': 50 })
  const pumps = by('CORE.flowAutomatic')
  expect(Object.keys(pumps)).toHaveLength(9)
  expect(pumps).toMatchObject({ 'CORE.flowDemand': 80, 'LP1.speedDemand': 80, 'LP8.speedDemand': 80 })
  // One number then sets them all, the stopped one too.
  const all = Object.fromEntries(controlOrders(read => ({ ...now, 'CORE.flowAutomatic': false })[read]!, 'CORE.flowDemand', 100).map(({ path, value }) => [path, value]))
  expect(all).toEqual({ 'CORE.flowDemand': 100, ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(pump => [`LP${pump}.speedDemand`, 100])) })
})

test('a stopped lead pump is not started into lead that is nearly frozen; one that runs, or stops, is left alone', () => {
  const now: Record<string, number | boolean> = { 'LP2.run': false, 'SG2.leadOutletTemperature': 349, 'LP3.run': true, 'SG3.leadOutletTemperature': 340 }
  const press = (path: string, value: boolean) => controlOrders(read => now[read]!, path, value).map(order => [String(order.path), order.value])
  expect(() => press('LP2.run', true)).toThrow('Lead pump 2 is not started into lead below 350 °C. The lead behind its steam generator is at 349 °C')
  now['SG2.leadOutletTemperature'] = 351
  expect(press('LP2.run', true)).toEqual([['LP2.run', true]])
  expect(press('LP3.run', true)).toEqual([['LP3.run', true]])
  expect(press('LP3.run', false)).toEqual([['LP3.run', false]])
})

test('a trip is reset only once no cause stands and both banks are in', async () => {
  const scene = await runScene()
  const reset = async () => await scene.send('world.lfr-1.trip.reset', {})
  try {
    expect(await reset()).toMatchObject({ ok: false, reason: 'No trip stands' })
    for (const pump of [1, 2]) await scene.send('world.lfr-1.control.write', { path: `LP${pump}.run`, value: false })
    await scene.advance(20_000)
    expect(await reset()).toMatchObject({ ok: false, reason: '"Lead pumps slow" still stands' })
    expect((await scene.projection()).reset).toEqual({ refused: '"Lead pumps slow" still stands' })
    for (const pump of [1, 2]) await scene.send('world.lfr-1.control.write', { path: `LP${pump}.run`, value: true })
    await scene.advance(60_000)
    expect((await scene.projection()).reset).toEqual({})
    expect(await reset()).toMatchObject({ ok: true })
    await scene.advance(5_000)
    const after = await scene.projection()
    expect(after.tripped).toBe(false)
    expect([after.firstCause, after.reset]).toEqual([undefined, undefined])
    // Reset, but its rods are in: it does not say that it runs, and how the lead stands is still said.
    expect([after.shutDown, lfrStatusLabel(after), after.facts?.at(-1)?.good]).toEqual([true, 'Shut down', true])
    const orders = new Map((await scene.save()).units[0]!.orders.map(({ path, value }) => [String(path), value]))
    expect([orders.get('CORE.tripOrder'), orders.get('TG.tripOrder')]).toEqual([false, false])
    // The rods stay in, and the next trip has its own first cause.
    expect((await scene.save()).units[0]!.physics.primary.rods).toMatchObject({ shutDown: true, gravity: { inM: valueOf('rodStrokeM') }, spring: { inM: valueOf('rodStrokeM') } })
    await scene.send('world.lfr-1.control.write', { path: 'PROT.manualTrip' })
    await scene.advance(1_000)
    expect(await scene.projection()).toMatchObject({ tripped: true, firstCause: 'Manual reactor trip' })
  } finally {
    await scene.close()
  }
})

test('while a bank of shutdown rods is not in, the reset is refused and names it', () => {
  const unit = createLfrUnit({ plant: compileLfr('unit'), sceneId: 'run:banks' as SceneId }), { runtime } = unit.instance
  const now = () => '2026-06-01T08:00:00.000Z' as IsoTimestamp
  runtime.writeCommand({ type: 'setVariable', path: 'PROT.manualTrip' as VariablePath, value: true })
  unit.advance(300, now)
  expect(runtime.readVariable('RODS.heavyRodsIn' as VariablePath)).toBe(false)
  expect(tripReset(unit.instance)).toMatchObject({ refused: 'The gravity bank of the shutdown rods is not in' })
  unit.advance(20_000, now)
  expect(tripReset(unit.instance)?.refused).toBeUndefined()
})

test('each event is one press: a turbine trip, one lead pump, all lead pumps, the heating steam', async () => {
  const scene = await runScene()
  const cause = async (event: LfrEventId) => await scene.send('world.lfr-1.event.cause', { event })
  const orders = async () => new Map((await scene.save()).units[0]!.orders.map(({ path, value }) => [String(path), value]))
  const running = async () => { const now = await orders(); return [1, 2, 3, 4, 5, 6, 7, 8].filter(pump => now.get(`LP${pump}.run`) === true) }
  try {
    expect(await cause('lead-pump-stops')).toMatchObject({ ok: true })
    await scene.advance(5_000)
    expect(await running()).toEqual([2, 3, 4, 5, 6, 7, 8])
    expect((await scene.projection()).tripped).toBe(false)
    // Its alarm stands on the pair the picture draws.
    expect((await scene.unit()).alerts).toMatchObject([{ message: 'Lead pump 1 stopped', subject: { element: 'LP1' } }])
    await cause('top-heater-steam-lost')
    await scene.advance(1_000)
    expect((await orders()).get('TOP.steamLost')).toBe(true)
    await cause('top-heater-steam-back')
    await scene.advance(1_000)
    expect((await orders()).get('TOP.steamLost')).toBe(false)
    await cause('all-lead-pumps-stop')
    await scene.advance(10_000)
    expect(await running()).toEqual([])
    expect(await scene.projection()).toMatchObject({ tripped: true, firstCause: 'Lead pumps slow' })
    expect(await cause('lead-pump-stops')).toMatchObject({ ok: false, reason: 'All lead pumps are stopped already' })
    expect(await cause('turbine-trip')).toMatchObject({ ok: true })
    await scene.advance(1_000)
    expect((await orders()).get('TG.tripOrder')).toBe(true)
    // An AI agent works the controls like a person, causes no event, and does not ask which were caused.
    expect(lfrCapabilities.filter(capability => capability.audience === 'persons').map(({ id }) => id)).toEqual(['world.lfr-1.event.cause', 'world.lfr-1.events.log'])
  } finally {
    await scene.close()
  }
})

test('the coldest lead is named by its place in the words of its alarm', () => {
  const { plant } = createLfrUnit({ plant: compileLfr('unit'), sceneId: 'run:cold' as SceneId }).instance
  // The bottom's thermometer can fall silent: its alarm asks for that first, and for the temperature last.
  const goesBy = (condition: Condition): string => 'conditions' in condition ? goesBy(condition.conditions.at(-1)!) : String((condition as { signal: { path: string } }).signal.path)
  const alarms = new Map(plant.automation.rules.filter(rule => rule.id.startsWith('alarm-cold-') && !['alarm-cold-legs', 'alarm-cold-soon'].includes(rule.id)).map(rule => [goesBy(rule.condition), rule.label]))
  expect(new Map(coldPlaces.map(({ path, name }) => [path, `Lead cold ${name.replace('steam generator', 'SG')}`]))).toEqual(alarms as Map<string, string>)
  expect(coldestLead(path => path === 'SG3.leadOutletTemperature' ? 371 : 420)).toBe('371 °C behind steam generator 3')
  expect(coldestLead(() => 420)).toBe('420 °C')
  // Cold lead that has left a steam generator and is not in the pool yet: none of the places reads it, and the figure is still the coldest there is.
  expect(coldestLead(path => path === 'COLD.coldestLead' ? 368.3 : path === 'SG1.leadOutletTemperature' ? 407.1 : 428)).toBe('368 °C between a steam generator and the pool')
})

const now = '2026-06-01T08:00:00.000Z' as IsoTimestamp
test('a pump runs while its motor is on; stopped by itself, its lead turns round and the unit says why its output is low', () => {
  const unit = createLfrUnit({ plant: compileLfr('unit'), sceneId: 'run:pumps' as SceneId })
  const read = (path: string) => unit.instance.runtime.readVariable(path as VariablePath)
  const run = (seconds: number) => unit.advance(seconds * 1_000, () => now)
  const said = () => unitAlerts('unit', unit.instance, now).filter(alert => alert.returned !== true).map(alert => alert.message)
  run(60)
  expect([read('LP1.driven'), read('TG.shortOfLead'), said()]).toEqual([true, false, []])
  unit.instance.runtime.writeCommand({ type: 'setVariable', path: 'LP1.run' as VariablePath, value: false })
  run(180)
  expect([read('LP1.driven'), read('LP2.driven')]).toEqual([false, true])
  expect(Number(read('LP1.flow'))).toBeLessThan(0)
  expect(said()).toContain('Too little lead flow')
  // Less load asked for: the lead that flows is enough, and the unit says no more.
  unit.instance.runtime.writeCommand({ type: 'setVariable', path: 'TG.loadDemand' as VariablePath, value: 40 })
  run(400)
  expect(said()).not.toContain('Too little lead flow')
})

test('after a trip the unit names its mode, judges its safety functions, leads with the coldest lead and says how it stands', () => {
  const unit = createLfrUnit({ plant: compileLfr('unit'), sceneId: 'run:after' as SceneId })
  const functions = unit.instance.plant.automation.safetyFunctions.map(({ id }) => `csf.${id}`)
  const read = (refs: ReadonlyArray<string>, lead?: number) => answerLfrQuery({
    request: { capabilityId: 'world.lfr-1.observation.read', input: { refs: refs.map(path => `unit#${path}`), ...(lead === undefined ? {} : { lead: { objectId: 'unit', count: lead } }) } },
    units: new Map([['unit', unit]]), objects: new Map(), simulationTime: now, recording: null,
  } as Parameters<typeof answerLfrQuery>[0]) as { observations: ReadonlyArray<{ ref: string; value: unknown; quality: string }>; lead?: ReadonlyArray<string> }
  const values = (paths: ReadonlyArray<string>) => read(paths).observations.map(({ value }) => value)
  expect(values(['mode', ...functions])).toEqual(['power', 'not-monitored', 'green', 'green', 'green', 'green'])
  expect(read([], 1).lead).toEqual(['unit#CORE.thermalPower'])
  unit.instance.runtime.writeCommand({ type: 'setVariable', path: 'PROT.manualTrip' as VariablePath, value: true })
  unit.advance(4_000, () => now)
  expect(values(['mode', ...functions])).toEqual(['settles', 'green', 'green', 'green', 'green', 'green'])
  expect(read([], 2).lead).toEqual(['unit#COLD.coldestLead', 'unit#COLD.changePerHour'])
  // Nine lines: rods, buses, pumps, steam generators, lead, hours, fuel, dampers with heaters, and the trip, which stands.
  expect(unit.list()!.map(({ good }) => good)).toEqual([true, true, true, true, true, true, true, true, false])
  expect(unit.procedure()).toEqual({ id: 'LFR01-TRIP', title: 'After a reactor trip' })
})

test('every procedure that the unit names has a page that its display can open', async () => {
  // "Steam in the gas?" was named, written and tested, and yet its button opened nothing: its page was not in the list of those offered.
  const named = new Set<string>()
  for (const folder of pluginDirectories) for await (const file of new Bun.Glob('**/*.{ts,svelte}').scan(folder)) for (const [id] of (await readFile(join(folder, file), 'utf8')).matchAll(/LFR01-[A-Z]+/gu)) named.add(id)
  const pages = procedureSources.find(({ sourceId }) => sourceId === lfrProcedureSourceId)!.documentPaths!
  const offered = pages.map(page => `LFR01-${page.split('/').at(-1)!.replace('.md', '').replaceAll('-', '').toUpperCase()}`)
  expect([...named].sort()).toEqual(['LFR01-GAS', 'LFR01-INLET', 'LFR01-NOPOWER', 'LFR01-OUTLET', 'LFR01-PUMPS', 'LFR01-START', 'LFR01-TRIP'])
  expect([...named].filter(id => !offered.includes(id))).toEqual([])
})

/** The same unit, read with other numbers in some places. */
const readAs = (unit: ReturnType<typeof createLfrUnit>, asked: Readonly<Record<string, number | boolean>>) => {
  const { runtime } = unit.instance
  return { ...unit.instance, runtime: {
    ...runtime, readVariable: (path: VariablePath) => asked[path] ?? runtime.readVariable(path),
    readVariableSnapshot: (path: VariablePath) => ({ ...runtime.readVariableSnapshot(path), ...(asked[path] === undefined ? {} : { value: asked[path] }) }),
  } } as typeof unit.instance
}
type Tree = { readonly status: string; readonly meaning: string } | { readonly condition: Condition; readonly yes: Tree; readonly no: Tree }
const judged = ({ plant, runtime }: PlantInstance, name: string) => {
  const judge = (tree: Tree): { readonly status: string; readonly meaning: string } => 'status' in tree ? tree : judge(evaluateCondition({ system: plant, runtime, condition: tree.condition }).matches ? tree.yes : tree.no)
  return judge(plant.automation.safetyFunctions.find(one => one.id === name)!.tree as Tree)
}
const tripped = (scene: string) => {
  const unit = createLfrUnit({ plant: compileLfr('unit'), sceneId: `run:${scene}` as SceneId })
  unit.instance.runtime.writeCommand({ type: 'setVariable', path: 'PROT.manualTrip' as VariablePath, value: true })
  unit.advance(20_000, () => now)
  return unit
}

// One place judges the lead after a trip (plant/after-trip.ts). Whatever a person looks at must say the same of it, for every mix of readings:
// a stuck valve can freeze one leg while the pool gets too hot.
test('the button goes on with a procedure that has not ended when it leads to the one that fits, and with no other', () => {
  expect(procedureToOpen('LFR01-START', ['LFR01-TRIP'])).toBe('LFR01-TRIP'); expect(procedureToOpen('LFR01-TRIP', ['LFR01-PUMPS'])).toBe('LFR01-PUMPS')
  expect(procedureToOpen('LFR01-START', ['LFR01-TRIP', 'LFR01-START'])).toBe('LFR01-START'); expect(procedureToOpen('LFR01-START', [])).toBe('LFR01-START')
  // Begun at power, or in a start that ended in a trip: the trip goes first. And nobody waits for a page while the power is gone.
  for (const running of ['LFR01-GAS', 'LFR01-INLET', 'LFR01-OUTLET', 'LFR01-START']) expect(procedureToOpen('LFR01-TRIP', [running])).toBe('LFR01-TRIP')
  expect(procedureToOpen('LFR01-NOPOWER', ['LFR01-TRIP'])).toBe('LFR01-NOPOWER')
})

test('after a trip, for all mixes of readings, every sentence is so, the list and the safety functions agree, and a bad state has its alarm', () => {
  const unit = tripped('states'), seenStates = new Set<string>(), wrong: string[] = []
  for (const coldest of [345, 370, 397]) for (const tube of [330, 390]) for (const pool of [385, 398, 440, 490]) for (const change of [-50, -20, 0, 13, 40]) for (const feed of [0, 8]) for (const buses of [true, false]) {
    // The coldest lead is the coldest of the pool and of what leaves the steam generators.
    const asked = { 'FWH.flow': feed, 'COLD.coldestLead': Math.min(coldest, pool), 'COLD.hottestLead': pool, 'COLD.hoursToCold': coldest < 380 ? 0 : 99, 'COLD.hoursToHot': pool > 480 ? 0 : 99, 'SGA.coldestTubeTemperature': tube, 'SG1.coldestTubeTemperature': tube, 'SG1.leadOutletTemperature': coldest, 'COLD.temperature': pool, 'COLD.changePerHour': change,
      'BUSA.energized': buses, 'BUSB.energized': buses, ...(buses ? {} : { 'VESSEL.heaterPower': 0, ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(pump => [`LP${pump}.driven`, false])) }) }
    const seen = readAs(unit, asked), holds = (condition: Condition) => evaluateCondition({ system: seen.plant, runtime: seen.runtime, condition }).matches
    const state = leadState(seen)!, lead = factsNow(seen, state, false, 72)[4]!, say = (what: string) => wrong.push(`${what}: ${JSON.stringify([coldest, tube, pool, change, feed, buses])}`)
    seenStates.add(state.id)
    for (const one of wronglySaid(seen, 'reasons')) say(one)
    if (state.good !== (judged(seen, 'heat-removal').status === 'green' && judged(seen, 'lead-liquid').status === 'green')) say(`list ${state.id}, heat ${judged(seen, 'heat-removal').status}, liquid ${judged(seen, 'lead-liquid').status}`)
    // Two dangers at once: the list names both.
    if (lead.good !== state.good || !lead.text.startsWith(state.meaning) || lead.text.includes(leadStates.tooHot.meaning) !== (pool > valueOf('hotStandbyAlarmC'))) say('the list does not carry the state')
    const ringing = ['alarm-lead-action', 'alarm-heating-up', 'alarm-cooldown'].filter(id => holds(seen.plant.automation.rules.find(rule => rule.id === id)!.condition))
    // Two dangers may ring at once; a good state rings for neither.
    if (['freezing', 'too-hot', 'too-fast'].includes(state.id) ? ringing.length === 0 : state.good && ringing.length > 0) say(`${state.id} with ${ringing.join(' and ') || 'no alarm'}`)
  }
  expect([...new Set(wrong)].slice(0, 12)).toEqual([])
  expect([...seenStates].sort()).toEqual(leadStateList.map(({ id }) => id).sort())
})

test('of the fuel the list and the safety function say the same, and once a part got too little lead the list keeps slow pumps in sight', () => {
  const unit = tripped('fuel'), lead = leadState(unit.instance)!
  for (const spread of [5, 30]) for (const cladding of [450, 610]) for (const outlet of [450, 595]) for (const driven of [0, 4, 7]) for (const speed of [90, 450]) for (const standing of [true, false]) for (const slagBefore of [true, false]) {
    const asked: Record<string, number | boolean> = { 'CORE.outletSpread': spread, 'CORE.claddingTemperature': cladding, 'CORE.outletTemperature': outlet, 'CORE.tripOrder': standing }
    // All are ordered to run; without its bus, or with its own fault, a pump's motor is off all the same.
    for (let pump = 1; pump <= 8; pump++) Object.assign(asked, { [`LP${pump}.run`]: true, [`LP${pump}.driven`]: pump <= driven, [`LP${pump}.speed`]: pump <= driven ? speed : 0 })
    const seen = readAs(unit, asked), facts = factsNow(seen, lead, slagBefore, 72), pumps = facts[2]!, fuel = facts[6]!, green = judged(seen, 'fuel-cooling').status === 'green'
    expect({ asked, fuel: fuel.good }).toEqual({ asked, fuel: green && spread === 5 && (!slagBefore || driven > 0 && speed === 450) })
    expect(facts.at(-1)).toEqual(standing ? { text: 'The trip stands.', good: false } : { text: 'The trip is reset, and the shutdown rods stay in until they are drawn out.', good: true })
    expect(pumps).toEqual({ text: driven === 0 ? 'No lead pump runs.' : driven === 7 ? 'Lead pump 8 stands.' : 'Lead pumps 5, 6, 7 and 8 stand.', good: false })
    expect({ asked, wrong: wronglySaid(seen).filter(one => one.startsWith('list') || one.startsWith('function')) }).toEqual({ asked, wrong: [] })
  }
})

test('what an alarm asks for stands on the screen: at power every one, with its part; shut down, the list alone speaks for the lead', async () => {
  const scene = await runScene()
  const titles = async () => (await scene.projection()).asks.map(({ title }) => title)
  try {
    expect(await titles()).toEqual([])
    await scene.send('world.lfr-1.control.write', { path: 'LP3.run', value: false })
    await scene.advance(5_000)
    const { asks, activeAlarms } = await scene.projection()
    expect(asks).toContainEqual({ title: 'Lead pump 3 stopped', text: expect.stringContaining('start it again, on its card.'), at: shownAs('LP3'), urgent: false })
    expect(asks).toHaveLength(activeAlarms)
    await scene.send('world.lfr-1.control.write', { path: 'PROT.manualTrip' })
    await scene.advance(5_000)
    expect(await titles()).not.toContain('Lead pump 3 stopped')
    expect(await titles()).toContain('Turbine tripped')
    expect((await scene.projection()).facts![2]).toEqual({ text: 'Lead pump 3 stands.', good: false })
    // One stands because its steam generator's tube is broken: that is as it has to be, and the list says so.
    await scene.send('world.lfr-1.control.write', { path: 'LP3.run', value: true })
    await scene.send('world.lfr-1.event.cause', { event: 'tube-breaks' })
    await scene.advance(30_000)
    expect((await scene.projection()).facts![2]).toEqual({ text: 'All other lead pumps run. Lead pump 1 stands beside a broken tube.', good: true })
    // Such a unit cannot be reset, and the list says why; and the alarm for the tube comes before the ordinary checks.
    expect((await scene.projection()).facts!.at(-1)).toEqual({ text: 'The unit stays shut down: a tube of steam generator 1 is broken.', good: true })
    expect((await scene.projection()).asks[0]).toMatchObject({ title: 'SG 1 tube broken', urgent: true })
    // What is said cannot be done is refused, with its reason; and the switches read as the plant stands.
    expect((await scene.projection()).orders).toMatchObject({ 'LP1.run': false, 'SG1.isolate': true })
    const because = { ok: false, reason: expect.stringContaining('a tube of steam generator 1 is broken') }
    expect(await scene.send('world.lfr-1.control.write', { path: 'LP1.run', value: true })).toMatchObject(because)
    expect(await scene.send('world.lfr-1.control.write', { path: 'SG1.isolate', value: false })).toMatchObject(because)
    await scene.advance(120_000)
    expect((await scene.projection()).reset!.refused).toBe('A tube of steam generator 1 is broken, and the unit stays shut down')
    expect(await scene.send('world.lfr-1.trip.reset', {})).toMatchObject({ ok: false })
  } finally { await scene.close() }
}, 120_000)

test('while a trip stands, the screen takes every order that the procedure after a trip or an alarm asks for', async () => {
  const scene = await runScene()
  const write = async (path: string, value?: number | boolean) => ({ path, value, ...(await scene.send('world.lfr-1.control.write', { path, ...(value === undefined ? {} : { value }) })) })
  try {
    await write('PROT.manualTrip')
    await scene.advance(20_000)
    expect((await scene.projection()).orders['CORE.flowAutomatic']).toBe(true)
    for (const [path, value] of [
      ['CORE.flowAutomatic', false], ['CORE.flowDemand', 100], ['FP.feedAutomatic', false], ['FP.feedDemand', 5], ['FP.feedAutomatic', true], ['DMP.positionDemand', 0], ['DMP.positionDemand', 100],
      ['VESSEL.heatersAutomatic', false], ['VESSEL.heaterDemand', 50], ['VESSEL.heatersAutomatic', true], ['OX.hydrogen', true], ['DGA.start', undefined], ['DGB.start', undefined], ['SG1.isolate', true], ['LP3.run', false], ['LP3.run', true],
    ] as const) expect(await write(path, value)).toMatchObject({ path, value, ok: true })
    await scene.advance(20_000)
    expect((await scene.projection())).toMatchObject({ tripped: true, orders: { 'CORE.flowAutomatic': false, 'CORE.flowDemand': 100 } })
    expect((await scene.save()).units[0]!.physics.primary.lead.speeds[1]!).toBeGreaterThan(0.9)
  } finally {
    await scene.close()
  }
})

test('after a reset the shut-down unit still warns of lead that cools too fast', async () => {
  const scene = await runScene()
  const write = async (path: string, value?: number | boolean) => expect(await scene.send('world.lfr-1.control.write', { path, ...(value === undefined ? {} : { value }) })).toMatchObject({ ok: true })
  const standing = async () => (await scene.unit()).alerts.filter(alert => alert.returned !== true).map(alert => alert.message)
  try {
    await write('PROT.manualTrip')
    await scene.advance(60_000)
    expect(await scene.send('world.lfr-1.trip.reset', {})).toMatchObject({ ok: true })
    await write('FP.feedAutomatic', false)
    await write('FP.feedDemand', 30)
    await scene.advance(300_000)
    expect(await scene.projection()).toMatchObject({ tripped: false, shutDown: true })
    expect(await standing()).toContain('Lead cools too fast')
  } finally {
    await scene.close()
  }
})

test.each([['lfr-01', 3], ['lfr-01-third-day', 4], ['lfr-01-steam-in-the-gas', 3], ['lfr-01-which-reading-is-right', 3], ['lfr-01-start-up-again', 7]] as const)('each step of the guide of %s that waits for a reading names it as the unit declares it, and a trip leads the display\'s top line', (id, steps) => {
  const { told } = discoverScenes(join(import.meta.dir, '../src/scenes/lfr-1')).find(scene => scene.arranged.id === id)!
  const unit = createLfrUnit({ plant: compileLfr('lfr-unit'), sceneId: 'run:guide' as SceneId })
  const [declaration] = (answerLfrQuery({
    request: { capabilityId: 'world.lfr-1.observation.declarations', input: { objectIds: ['lfr-unit'] } }, units: new Map([['lfr-unit', unit]]), objects: new Map(), simulationTime: now, recording: null,
  } as Parameters<typeof answerLfrQuery>[0]) as { declarations: ReadonlyArray<{ observables: ReadonlyArray<{ ref: string; quantity: string; unit: string }>; annunciation: { groups: ReadonlyArray<unknown> } }> }).declarations
  const waited = guideDefinitionSchema.parse({ startPaused: true, ...(told.guide as object) }).steps.flatMap(({ completion }) => completion.kind === 'condition' && completion.condition.kind === 'observation' ? [completion.condition] : [])
  expect(waited).toHaveLength(steps)
  for (const { ref, quantity, unit: measure } of waited) expect(declaration!.observables.find(observable => observable.ref === ref)).toMatchObject({ quantity, unit: measure })
  expect(declaration!.annunciation.groups).toEqual([{ id: 'reactor-trip', label: 'RX TRIP', ends: ['CORE'] }])
})

test('the operations log names each order that was taken, in the words of its button, and leaves out what the instructor let happen, which stands for itself; a reopened scene still has both', async () => {
  const scene = await runScene()
  try {
    await scene.send('world.lfr-1.control.write', { path: 'FP.feedAutomatic', value: false })
    await scene.advance(1_000)
    await scene.send('world.lfr-1.control.write', { path: 'FP.feedDemand', value: 90 })
    expect(await scene.send('world.lfr-1.control.write', { path: 'FP.feedDemand', value: 190 })).toMatchObject({ ok: false })
    await scene.send('world.lfr-1.event.cause', { event: 'turbine-trip' })
    await scene.reopen()
    const { operations } = await scene.ask('world.lfr-1.operations.log')
    expect(operations.map(({ by, equipment, action }: Record<string, string>) => [by, equipment, action])).toEqual([['person', 'Feedwater asked for', '90 %'], ['person', 'Feedwater', 'By hand']])
    const eventsLog = 'world.lfr-1.events.log'
    expect((await scene.ask(eventsLog)).events.map(({ label }: Record<string, string>) => label)).toEqual(['Turbine trip'])
    // Where a scene gives its people roles, whoever controls it may read that, and its crew may not.
    const unit = createLfrUnit({ plant: compileLfr('unit'), sceneId: 'run:roles' as SceneId }), as = (role: 'controller' | 'operator') => () => answerLfrQuery({
      request: { capabilityId: eventsLog, input: { plantId: 'unit' }, viewer: { roleIds: [role], class: role, sees: 'all' } }, units: new Map([['unit', unit]]), objects: new Map(), simulationTime: now, recording: null,
    } as Parameters<typeof answerLfrQuery>[0])
    expect(as('controller')()).toEqual({ plantId: 'unit', events: [] }); expect(as('operator')).toThrow('not for its crew')
  } finally {
    await scene.close()
  }
})

test('a procedure reads the unit by the paths of its signals, and never a unit that stands still as if it ran', async () => {
  const scene = await runScene()
  try {
    await scene.advance(1_000)
    const object = await scene.unit(), tags = [{ id: 'CORE.rodsIn', units: 'boolean' }, { id: 'COLD.coldestLead', units: 'degC' }, { id: 'SG8.coldestTubeTemperature' }]
    expect(lfrProcedures.scopeIdForObject(object)).toBe(scene.plantId)
    const asked = lfrProcedures.tagValidationQuery(scene.plantId, [...tags, { id: 'NO.SUCH' }, { id: 'FWH.flow', units: 'percent' }] as never)
    expect((await scene.ask(asked.capabilityId, asked.input as never)).tags.map(({ id, status }: Record<string, string>) => [id, status])).toEqual([
      ['CORE.rodsIn', 'resolved'], ['COLD.coldestLead', 'resolved'], ['SG8.coldestTubeTemperature', 'resolved'], ['NO.SUCH', 'missing'], ['FWH.flow', 'resolved-with-warnings'],
    ])
    const reads = lfrProcedures.signalReadQuery(scene.plantId, tags as never)
    const answer = await scene.ask(reads.capabilityId, reads.input as never)
    expect(answer.signals.map(({ signal, variable }: any) => [signal.tagId, typeof variable.value])).toEqual([['CORE.rodsIn', 'boolean'], ['COLD.coldestLead', 'number'], ['SG8.coldestTubeTemperature', 'number']])
    expect(answer.signals.map(({ quality }: any) => quality.status)).not.toContain('stale')
    expect(answer.evidence).toMatchObject({ evidenceKind: 'engineering-diagnostic' })
    await scene.save()
    scene.spoil(state => { state.units[0].halt = { at: '2026-01-01T00:00:01.000Z', elapsedMs: 1_000, why: 'a test stopped it' } })
    const stands = await scene.connect()
    const last = await stands.invokeQuery(reads as never) as any
    expect(last.signals.map(({ quality }: any) => quality.status)).toEqual(['stale', 'stale', 'stale'])
    await stands.close()
  } finally {
    await scene.close()
  }
})

test('what an instructor lets go wrong is not to be found: no search shows it, no reading and no procedure gives it, and the leaking steam generator is not named', () => {
  const unit = createLfrUnit({ plant: compileLfr('lfr-unit'), sceneId: 'run:hidden' as SceneId }), controls = new Set(lfrControls.map(({ path }) => path))
  const ask = (capabilityId: string, input: object): unknown => answerLfrQuery({ request: { capabilityId, input }, units: new Map([['lfr-unit', unit]]), objects: new Map(), simulationTime: now, recording: null } as Parameters<typeof answerLfrQuery>[0])
  const wrong = [...lfrEvents.flatMap(({ id }) => eventOrders(path => path.endsWith('.run'), id, 'any').map(({ path }) => String(path))), ...[1, 2, 3, 4, 5, 6, 7, 8].map(one => `SG${one}.tubeLeaks`)].filter(path => !controls.has(path))
  expect(new Set(wrong).size).toBeGreaterThan(20)
  const { declarations: [declared] } = ask('world.lfr-1.observation.declarations', { objectIds: ['lfr-unit'] }) as { declarations: ReadonlyArray<{ observables: ReadonlyArray<{ ref: string }> }> }
  expect(declared!.observables.filter(({ ref }) => wrong.some(path => ref.includes(path)))).toEqual([]); expect(declared!.observables.some(({ ref }) => ref.includes('VESSEL.moisture'))).toBe(true)
  for (const path of new Set(wrong)) {
    expect(() => ask('world.lfr-1.signals.read', { plantId: 'lfr-unit', signals: [{ path }] }), path).toThrow('no person or AI agent reads it')
    let answer = ''
    try { answer = JSON.stringify(ask('world.lfr-1.procedure.signals', { plantId: 'lfr-unit', signals: [{ tagId: path }] })) } catch (error) { answer = `refused: ${String(error)}` }
    expect(answer, path).toContain('no person or AI agent')
  }
})

test('a unit saved and reopened in the middle of a run-down is, 60 s later, the unit that was never closed', async () => {
  const [unbroken, reopened] = [await runScene(), await runScene()]
  try {
    for (const scene of [unbroken, reopened]) {
      await scene.advance(2_350)
      // The order of the second pump still waits, and the trip's delay still runs, when the scene is closed.
      await scene.send('world.lfr-1.control.write', { path: 'LP3.run', value: false })
      await scene.advance(1_430)
      await scene.send('world.lfr-1.control.write', { path: 'LP6.run', value: false })
    }
    const before = await reopened.save()
    expect(before.units[0]).toMatchObject({ waiting: [{ path: 'LP6.run', value: false }], remainderMs: 80 })
    expect(before.units[0]!.physics.primary.lead.speeds[2]).toBeLessThan(0.8)
    await reopened.reopen()
    expect(await reopened.save()).toEqual(before)
    for (const scene of [unbroken, reopened]) await scene.advance(60_000)
    const [one, other] = [await unbroken.save(), await reopened.save()]
    expect(other).toEqual(one)
    expect(one.units[0]!.physics.primary.rods.gravity.inM).toBe(valueOf('rodStrokeM'))
    expect((await reopened.unit()).pluginData).toEqual((await unbroken.unit()).pluginData)
    expect((await reopened.unit()).alerts).toEqual((await unbroken.unit()).alerts)
  } finally {
    await unbroken.close()
    await reopened.close()
  }
})

test('the third day begins shut down with the lead held warm, its scene takes the power away and gives it back, and the log sheet has every hour since the trip', async () => {
  const scene = await runScene('lfr-01-third-day')
  try {
    expect(await scene.projection()).toMatchObject({ state: 'running', tripped: true, shutDown: true })
    expect(scene.cues.flatMap(({ at, actions }) => actions.map(action => 'capabilityId' in action ? [at.seconds, action.capabilityId, action.input] : [at.seconds, action]))).toEqual([
      [60, 'world.lfr-1.event.cause', { plantId: 'lfr-unit', event: 'all-power-lost' }],
      [172_860, 'world.lfr-1.event.cause', { plantId: 'lfr-unit', event: 'grid-back' }], [172_860, 'world.lfr-1.event.cause', { plantId: 'lfr-unit', event: 'diesels-back' }],
    ])
    expect((await scene.projection()).orders).toMatchObject({ 'DMP.positionDemand': 100, 'DMP.openedByHeat': false, 'DMP.openedBySprings': false, 'DMP.setByPerson': false })
    const { lines } = await scene.ask('world.lfr-1.log-sheet.read')
    expect(lines).toHaveLength(72)
    // The latest first; the first line is written in the step of the trip, when all lead is still as hot as at power.
    expect(lines[0].hoursAgo).toBeLessThan(1.01); expect(lines[71].hoursAgo).toBeGreaterThan(71.9); expect(lines[71].hottestC).toBeGreaterThan(410)
    expect(await scene.send('world.lfr-1.event.cause', { event: 'all-power-lost' })).toMatchObject({ ok: true })
    await scene.advance(10_000)
    const { signals } = await scene.ask('world.lfr-1.signals.read', { signals: [{ path: 'BUSA.energized' }, { path: 'BUSB.energized' }, { path: 'DGA.speed' }] })
    expect(signals.map(({ value }: { value: unknown }) => value)).toEqual([false, false, 0])
    // Reopened, it goes on from where it stood, and does not begin the third day again.
    const before = await scene.save()
    await scene.reopen()
    expect(await scene.save()).toEqual(before)
  } finally {
    await scene.close()
  }
})

test('the box "The unit now" says of all eight steam generators which are in service, since the picture draws them in pairs, and what an alarm has found', () => {
  const unit = operate(), now = (): string => steamGeneratorsNow(unit.instance)
  unit.run(5); expect(now()).toBe('All eight steam generators are in service.')
  // Its water is off after 2 s; its steam valve shuts from the fifteenth second on, in 2 s. Only then is it isolated.
  unit.order('SG6.isolate', true); unit.run(10); expect(now()).toBe('Steam generators in service: 1, 2, 3, 4, 5, 7 and 8. Being isolated: 6.'); expect(unit.is('SG6.isolated')).toBe(false)
  let second = 10; while (!unit.is('SG6.isolated') && second < 60) { unit.run(1); second++ }
  expect(Math.abs(second - 17)).toBeLessThanOrEqual(1); expect(now()).toBe('Steam generators in service: 1, 2, 3, 4, 5, 7 and 8. Isolated: 6.')
  unit.order('SG3.tubeBroken', true); unit.run(60); expect(now()).toBe('Steam generators in service: 1, 2, 4, 5, 7 and 8. Isolated: 3 (tube broken) and 6.')
  // By hand no water is asked for: all in service, and none of them has any.
  const dry = operate(); dry.order('PROT.manualTrip', true); dry.run(5); dry.order('FP.feedAutomatic', false); dry.run(2); dry.order('FP.feedDemand', 0); dry.run(120)
  expect(steamGeneratorsNow(dry.instance)).toBe('All eight steam generators are in service. No water flows to them now.')
  for (const one of units) dry.order(`SG${one}.isolate`, true)
  dry.run(30); expect(steamGeneratorsNow(dry.instance)).toBe('No steam generator is in service: all eight are isolated.')
  // Five hours after a trip the automatic feeds 0.47 kg/s, after twelve 0.28 (seen): that is water.
  const fed = (flow: number) => steamGeneratorsNow({ ...unit.instance, protection: operate().instance.protection, runtime: { ...unit.instance.runtime, readVariable: path => path === 'FWH.flow' ? flow : String(path).startsWith('SG') ? false : unit.instance.runtime.readVariable(path), readVariableSnapshot: path => path === 'FWH.flow' ? { ...unit.instance.runtime.readVariableSnapshot(path), value: flow } : unit.instance.runtime.readVariableSnapshot(path) } })
  expect(fed(0.28)).toBe('All eight steam generators are in service.'); expect(fed(0.1)).toBe('All eight steam generators are in service. No water flows to them now.')
}, 60_000)

test('the card of the reactor and the page beside it count the same list in the same words, and the change of the lead says by which time it goes', async () => {
  const scene = await runScene(), seen = new Set<string>()
  // The card asks for the status, the page is told of the object.
  const asked = async () => { const { plantId: _plant, status: _status, ...projection } = await scene.ask('world.lfr-1.status'); return lfrProjectionSchema.parse(projection) }
  try {
    const atPower = await scene.projection(); expect([unitNowHeading(atPower), toLookAt(atPower)]).toEqual(['The unit now', 0]); expect(atPower.lead).not.toContain('All lead, per hour')
    await scene.send('world.lfr-1.control.write', { path: 'PROT.manualTrip' })
    // The count changes six times in the first five minutes; at each second both have the same.
    for (let second = 0; second < 300; second++) { await scene.advance(1_000); const told = await scene.projection(), card = await asked(); expect(card).toEqual(told); seen.add(unitNowHeading(card)) }
    expect([...seen].sort()).toEqual(['The unit now: 1 to look at', 'The unit now: 2 to look at'])
    expect((await asked()).lead).toMatch(/That cools all of it by about \d+ °C an hour\. The reading "All lead, per hour" goes by the last five minutes, so the two can differ\. Lead freezes at 327 °C\.$/u)
  } finally { await scene.close() }
}, 60_000)

test('a steam generator put back in service says that it fills with steam, on its card, in the box and in the list, until its water comes', async () => {
  const one = 'Steam generator 3 fills with steam first. That takes 3 to 6 minutes, and no water flows to it until then.'
  const unit = operate(); unit.run(5); unit.order('SG3.isolate', true); unit.run(60); expect(steamGeneratorsNow(unit.instance)).toEndWith('Isolated: 3.')
  unit.order('SG3.isolate', false); unit.run(5); expect(steamGeneratorsNow(unit.instance)).toBe(`All eight steam generators are in service. ${one}`)
  // Reckoned before: 221 s from the full steam pressure. With the water the words go.
  let second = 5; while (unit.read('SG3.feedFlow') === 0 && second < 400) { expect(steamGeneratorsNow(unit.instance)).toEndWith(one); unit.run(1); second++ }
  expect(Math.abs(second - 221)).toBeLessThanOrEqual(10); expect(steamGeneratorsNow(unit.instance)).toBe('All eight steam generators are in service.')
  // After a trip the list says it, as nothing to look at. All eight at once: no water flows, and the one sentence says why.
  const all = operate(); all.order('PROT.manualTrip', true); all.run(5); for (const each of units) all.order(`SG${each}.isolate`, true)
  all.run(60); for (const each of units) all.order(`SG${each}.isolate`, false)
  all.run(5); const eight = 'All eight steam generators fill with steam first. That takes 3 to 6 minutes, and no water flows to them until then.'
  expect(all.list()[3]).toEqual({ text: `All steam generators are in service. ${eight}`, good: true }); expect(steamGeneratorsNow(all.instance)).toBe(`All eight steam generators are in service. ${eight}`)
  expect(wronglySaid(all.instance, undefined, all.list())).toEqual([])
  // The card is told by number.
  const scene = await runScene()
  try {
    await scene.send('world.lfr-1.control.write', { path: 'SG4.isolate', value: true }); await scene.advance(60_000); expect((await scene.projection()).filling).toBeUndefined()
    await scene.send('world.lfr-1.control.write', { path: 'SG4.isolate', value: false }); await scene.advance(10_000); expect((await scene.projection()).filling).toEqual([4])
  } finally { await scene.close() }
}, 60_000)

/** The card's list as the browser gets it: its Svelte file rendered to HTML. */
plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

test('in the card of the reactor what there is to look at stands open, with the reason for a safety function that is not fulfilled, and only what is as it should be is folded', async () => {
  const { default: CardFacts } = await import('../src/plugins/lfr-1/ui/CardFacts.svelte')
  const drawn = (facts: ReadonlyArray<Fact>) => {
    const html = render(CardFacts, { props: { projection: { ...startingProjection, facts: [...facts] }, facts: [...facts] } }).body.replaceAll(/<!--.*?-->/gu, ''), at = html.indexOf('<details')
    expect(at).toBeGreaterThanOrEqual(0)
    return { open: html.slice(0, at), folded: html.slice(at) }
  }
  // The tile HEAT OUT opens this card. After a trip with all eight isolated it is not green, because of the line about the lead.
  const unit = operate(); unit.order('PROT.manualTrip', true); unit.run(5); for (const one of units) unit.order(`SG${one}.isolate`, true)
  unit.run(600); expect(judged(unit.instance, 'heat-removal').status).not.toBe('green')
  const facts = unit.list(), { open, folded } = drawn(facts), left = facts.filter(({ good }) => !good).length
  expect(open).toContain('The lead has warmed over the last minutes, and no feedwater flows.'); expect(open).toContain(`>The unit now: ${left} to look at</p>`)
  for (const { text, good } of facts) { expect((good ? folded : open).includes(text), text).toBe(true); expect((good ? open : folded).includes(text), text).toBe(false) }
  expect(folded).toContain(`>As it should be: ${facts.length - left}</summary>`)
  // With nothing to look at the one heading stands on the fold.
  const calm = drawn(facts.map(fact => ({ ...fact, good: true }))); expect(calm.open.trim()).toBe(''); expect(calm.folded).toContain('>The unit now</summary>')
}, 60_000)

test('beside the first cause stand the alarms that stood when the trip came, the urgent first and three at most, and none that the trip brought', async () => {
  const quiet = operate(), named = (unit: typeof quiet) => alarmsAtTrip(unit.instance)
  quiet.run(5); expect(named(quiet)).toBeUndefined()
  quiet.order('PROT.manualTrip', true); quiet.run(60); expect([quiet.firstCause(), named(quiet), quiet.alarms()]).toEqual(['Manual reactor trip', 'No alarm stood when the trip came.', ['Turbine tripped']])
  quiet.reset(); quiet.run(5); expect(named(quiet)).toBeUndefined()
  // The safety valve's alarm is urgent and the pump's is not, so it goes first, though it came later. "Safety valve open" follows from it. The feedwater valve is found stuck only after the trip.
  const two = operate(), both = 'When the trip came, these alarms stood: "SG 5 safety valve stuck" and "Lead pump 3 stopped".'
  two.order('LP3.run', false); two.run(10); two.order('SG5.safetyValveSticks', true); two.run(20); expect(two.alarms()).toContain('Safety valve open')
  two.order('SG1.feedValveSticks', true); two.order('PROT.manualTrip', true); two.run(30)
  expect(named(two)).toBe(both); expect(two.alarms()).toContain('Feed valve 1 stuck')
  // It is about that moment, also when an alarm has gone since, and when it has come again.
  two.order('LP3.run', true); two.run(30); expect(two.alarms()).not.toContain('Lead pump 3 stopped'); expect(named(two)).toBe(both)
  two.order('LP3.run', false); two.run(10); expect(two.alarms()).toContain('Lead pump 3 stopped'); expect(named(two)).toBe(both)
  // The protection forgets the oldest of a thousand comings and goings: then nothing is made up.
  const { protection } = two.instance, kept = protection.snapshot(), tripMs = kept.trips.find(({ firstOut }) => firstOut)!.lastActiveElapsedMs!
  expect(alarmsAtTrip({ protection: { ...protection, snapshot: () => ({ ...kept, history: kept.history.filter(({ elapsedMs }) => elapsedMs > tripMs) }) } })).toBe('Which alarms stood when the trip came is no longer known.')
  // With the grid the buses go: what follows from an alarm is left out, here the pumps under their bus.
  const dark = operate(); dark.order('GRID.lost', true); dark.run(10)
  expect([dark.firstCause(), named(dark)]).toEqual(['Lead pumps slow', 'When the trip came, these alarms stood: "Grid lost", "Bus A without power", "Bus B without power" and 1 more.'])
  // Agents read it where they read the first cause.
  const scene = await runScene()
  try {
    await scene.send('world.lfr-1.control.write', { path: 'LP3.run', value: false }); await scene.advance(10_000); await scene.send('world.lfr-1.control.write', { path: 'PROT.manualTrip' }); await scene.advance(5_000)
    expect(await scene.ask('world.lfr-1.status')).toMatchObject({ firstCause: 'Manual reactor trip', stoodAtTrip: 'When the trip came, this alarm stood: "Lead pump 3 stopped".' })
  } finally { await scene.close() }
}, 60_000)

test('after a trip the list says which steam generators are isolated, and it is something to look at where no alarm that stands names a fault', () => {
  const unit = operate(), fact = () => unit.list()[3], inService = { text: 'All steam generators are in service.', good: true }
  unit.order('PROT.manualTrip', true); unit.run(60); expect(fact()).toEqual(inService)
  for (const one of [1, 2, 3, 4]) unit.order(`SG${one}.isolate`, true)
  unit.run(5); expect(fact()).toEqual({ text: 'Steam generators 1, 2, 3 and 4 are being isolated.', good: true })
  unit.run(30); expect(fact()).toEqual({ text: 'Steam generators 1, 2, 3 and 4 are isolated, and no alarm that stands names a fault in them.', good: false }); expect(wronglySaid(unit.instance, undefined, unit.list())).toEqual([])
  // Where an alarm has found a fault it stays isolated: by itself with a broken tube, by hand with a feedwater valve or a safety valve that sticks.
  const broken = operate(), stuck = operate()
  broken.order('SG3.tubeBroken', true); broken.order('PROT.manualTrip', true); broken.run(60); expect(broken.alarms()).toContain('SG 3 tube broken')
  expect(broken.list()[3]).toEqual({ text: 'Steam generator 3 is isolated because of a broken tube.', good: true }); expect(wronglySaid(broken.instance, undefined, broken.list())).toEqual([])
  stuck.order('SG1.feedValveSticks', true); stuck.order('SG5.safetyValveSticks', true); stuck.order('PROT.manualTrip', true); stuck.run(20)
  for (const one of [1, 5]) stuck.order(`SG${one}.isolate`, true)
  stuck.run(40); expect(stuck.alarms()).toEqual(expect.arrayContaining(['SG 1 off, valve stuck', 'SG 5 safety valve stuck']))
  const found = 'Steam generator 1 is isolated because of a stuck feedwater valve. Steam generator 5 is isolated because of a stuck safety valve.'
  expect(stuck.list()[3]).toEqual({ text: found, good: true }); expect(wronglySaid(stuck.instance, undefined, stuck.list())).toEqual([])
  stuck.order('SG6.isolate', true); stuck.run(30)
  expect(stuck.list()[3]).toEqual({ text: `Steam generator 6 is isolated, and no alarm that stands names a fault in it. ${found}`, good: false }); expect(wronglySaid(stuck.instance, undefined, stuck.list())).toEqual([])
  const all = operate(); all.order('PROT.manualTrip', true); all.run(5); for (const one of units) all.order(`SG${one}.isolate`, true)
  all.run(30); expect(all.list()[3]).toEqual({ text: 'All eight steam generators are isolated, and no alarm that stands names a fault in them.', good: false }); expect(wronglySaid(all.instance, undefined, all.list())).toEqual([])
}, 60_000)

test('in the exercise about steam in the gas the alarm comes twice, first from the meter and then from a tube, and nothing that is shown says which', async () => {
  const played = await playInWorld('lfr-01-steam-in-the-gas', 330)
  // The meter drifts from the third minute on, by 40 ppm a minute: the alarm two minutes later.
  expect(played).toMatchObject({ unit: { tripped: false, procedure: { id: 'LFR01-GAS' } }, events: ['complete'] }); expect(played.alerts).toEqual(['Moisture in the gas'])
  const changed = await playInWorld('lfr-01-steam-in-the-gas', 2_770)
  expect(changed).toMatchObject({ unit: { tripped: false }, events: ['complete', 'complete'] }); expect(changed.unit.procedure).toBeUndefined()
  // The tube leaks after an hour, the alarm comes seven minutes later.
  const again = await playInWorld('lfr-01-steam-in-the-gas', 4_080)
  expect(again).toMatchObject({ unit: { tripped: false, procedure: { id: 'LFR01-GAS' } }, events: ['complete', 'complete', 'complete'] })
  for (const { unit } of [played, again]) expect(JSON.stringify(unit)).not.toMatch(/tube-leaks|tubeLeaks|moisture-meter|moistureDrifts/u)
}, 120_000)

test('in the exercise about the two thermometers the alarm comes twice, first from B and then from A, and nothing that is shown says which', async () => {
  // From the third minute on, 1 °C a minute: the alarm five and a half minutes later, at 8.5 minutes. Again an hour after the start: at 65.5.
  const played = await playInWorld('lfr-01-which-reading-is-right', 530), changed = await playInWorld('lfr-01-which-reading-is-right', 2_770), again = await playInWorld('lfr-01-which-reading-is-right', 3_950)
  expect(played).toMatchObject({ unit: { tripped: false, procedure: { id: 'LFR01-OUTLET' } }, events: ['complete'] }); expect(played.alerts).toEqual(['Core outlet: A and B differ'])
  expect(changed).toMatchObject({ unit: { tripped: false }, events: ['complete', 'complete'] }); expect(changed.unit.procedure).toBeUndefined()
  expect(again).toMatchObject({ unit: { tripped: false, procedure: { id: 'LFR01-OUTLET' } }, events: ['complete', 'complete', 'complete'] })
  for (const { unit } of [played, again]) expect(JSON.stringify(unit)).not.toMatch(/outlet-a-low|outlet-b-high|outletAReadsLow|outletBReadsHigh|outletOffC/u)
}, 120_000)

test('World begins both scenes, and the event of the third day takes the power away', async () => {
  const power = await playInWorld('lfr-01', 5), third = await playInWorld('lfr-01-third-day', 75)
  expect(power).toMatchObject({ unit: { state: 'running', tripped: false }, alerts: [], events: [] })
  expect(third).toMatchObject({ unit: { state: 'running', tripped: true }, events: ['complete'] })
  expect(third.alerts.filter(alert => /^(?:Bus|Diesel)/u.test(alert)).length).toBe(4)
}, 60_000)

test('five minutes in one advance are the five minutes at normal pace, bit for bit', async () => {
  // The hour stands in lfr-1.long.ts.
  const { once, ticking, recorded } = await onceAndTicking(300)
  expect(ticking).toEqual(once)
  // World is told only some times a second of its own, but no second goes without its record.
  expect(recorded).toBe(300)
})

test('a save with an unknown field, or of another version of the plant, is refused', async () => {
  const scene = await runScene()
  try {
    await scene.save()
    scene.spoil(state => { state.units[0].physics.forgotten = 1 })
    await expect(scene.connect()).rejects.toThrow('forgotten')
    await expect(scene.connect()).rejects.toThrow('another version of LFR-01, so it cannot run on. Start a new session. (units.0.physics: ')
    // A save as the plant kept it before 27 December 2026, with the calculation's fingerprint alone: the same plain words.
    scene.spoil(state => { delete state.units[0].physics.forgotten; state.units[0].modelDigest = state.units[0].plantVersion; delete state.units[0].plantVersion })
    await expect(scene.connect()).rejects.toThrow('another version of LFR-01, so it cannot run on. Start a new session. (units.0.plantVersion: ')
    scene.spoil(state => { state.units[0].plantVersion = state.units[0].modelDigest; delete state.units[0].modelDigest; state.units[0].physics.forgotten = 1 })
    scene.spoil(state => { delete state.units[0].physics.forgotten; state.units[0].plantVersion = '0'.repeat(64) })
    await expect(scene.connect()).rejects.toThrow('another version of LFR-01')
  } finally {
    await scene.close()
  }
})

test('where one thing has room, it is what cannot wait: a fault\'s own order before the trip that merely stands, and nothing that is not so', async () => {
  const names = ['rods', 'power', 'pumps', 'steam generators', 'lead', 'hours', 'fuel', 'dampers', 'trip'], list = (...bad: string[]): ReadonlyArray<Fact> => names.map(text => ({ text, good: !bad.includes(text) }))
  const ask = (title: string, urgent: boolean, atOnce = false) => ({ title, text: `${title}!`, urgent, atOnce })
  const quiet = ask('quiet', false), urgent = ask('urgent', true), quick = ask('quick', true, true), said = (one: ReturnType<typeof ask>) => ({ title: one.title, text: one.text })
  for (const [facts, asks, first] of [
    [list('trip'), [], { text: 'trip' }], [list('trip'), [quiet], { text: 'trip' }], [list('trip'), [urgent], said(urgent)], [list('lead', 'trip'), [urgent], { text: 'lead' }], [list('lead', 'trip'), [urgent, quick], said(quick)],
    [list('rods', 'lead'), [quick], { text: 'rods' }], [list('pumps', 'trip'), [urgent], { text: 'pumps' }], [list(), [], undefined], [undefined, [], undefined], [undefined, [urgent, quiet], said(urgent)],
    // One that leaks a little stays isolated for days: it hides nothing that comes meanwhile, but goes before the trip.
    [list('steam generators', 'dampers', 'trip'), [quiet], { text: 'dampers' }], [list('steam generators', 'trip'), [urgent], said(urgent)], [list('steam generators', 'trip'), [quiet], { text: 'steam generators' }],
  ] as const) expect(firstThing(facts, asks)).toEqual(first)

  const scene = await runScene()
  try {
    await scene.send('world.lfr-1.event.cause', { event: 'feed-valve-sticks' })
    await scene.send('world.lfr-1.control.write', { path: 'PROT.manualTrip' })
    await scene.advance(12_000)
    // The lead is still warm, and freezes within half a minute.
    expect((await scene.projection()).first).toEqual({ title: 'Feed valve 1 stuck', text: expect.stringContaining('isolate steam generator 1') })
    await scene.advance(10_000)
    expect((await scene.projection()).asks.map(({ title }) => title)).not.toContain('Feed 1 held shut')
    await scene.send('world.lfr-1.control.write', { path: 'SG1.isolate', value: true })
    await scene.advance(5_000)
    expect((await scene.projection()).first?.title).not.toBe('Feed valve 1 stuck')
    await scene.send('world.lfr-1.event.cause', { event: 'all-lead-pumps-stop' })
    await scene.advance(5_000)
    expect((await scene.projection()).facts![2]).toEqual({ text: 'No lead pump runs.', good: false })
  } finally { await scene.close() }
})
