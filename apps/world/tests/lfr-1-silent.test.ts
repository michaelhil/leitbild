import { expect, test } from 'bun:test'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { thermometersNow } from '../src/engines/lead-plant/laws/projection.ts'
import { answerLfrQuery } from '../src/plugins/lfr-1/queries.ts'
import { silentPaths } from '../src/engines/lead-plant/laws/sim/physics/thermometers.ts'
import type { IsoTimestamp } from '../src/core/model/index.ts'
import { parseProcedureTagValue } from '../src/features/procedures/plugin-observations.ts'
import { compileLfr } from '../src/engines/lead-plant/laws/definition.ts'
import { evaluateCondition, type Condition, type PlantInstance, type VariablePath } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { operate } from './fixtures/lfr-1-operate.ts'
import { runScene } from './fixtures/lfr-1-scene.ts'

// Thermometers that give no reading: two at the core outlet and two in the lead before the core. The numbers and limits
// below were written down before the first run, on 25 December 2026.

type Unit = ReturnType<typeof operate>
const [outletA, outletB, inlet, bottom] = silentPaths
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
const noReading = (unit: Unit): ReadonlyArray<string> => unit.lines().filter(line => line.includes('no reading')).map(line => line.replace(/ \(\+.*$/u, ''))
const read = (unit: Unit, ...paths: ReadonlyArray<string>) => (answerLfrQuery({
  request: { capabilityId: 'world.lfr-1.signals.read', input: { plantId: 'unit', signals: paths.map(path => ({ path })) } }, units: new Map([['unit', { meters: unit.instance, instance: unit.instance, halt: () => undefined }]]), objects: new Map(), simulationTime: '2026-01-01T00:00:00.000Z' as IsoTimestamp, recording: null,
} as unknown as Parameters<typeof answerLfrQuery>[0]) as { signals: ReadonlyArray<{ value: unknown; quality: string; reason?: string }> }).signals

/** The same as the procedure window reads it, in the unit its tag names. */
const readInProcedure = (unit: Unit, ...tags: ReadonlyArray<readonly [tagId: string, unit: string]>) => (answerLfrQuery({
  request: { capabilityId: 'world.lfr-1.procedure.signals', input: { plantId: 'unit', signals: tags.map(([tagId, requestedUnit]) => ({ tagId, requestedUnit })) } }, units: new Map([['unit', { meters: unit.instance, instance: unit.instance, halt: () => undefined }]]), objects: new Map(), simulationTime: '2026-01-01T00:00:00.000Z' as IsoTimestamp, recording: null,
} as unknown as Parameters<typeof answerLfrQuery>[0]) as { signals: ReadonlyArray<{ variable: { value: unknown }; valueView: { value: unknown }; quality: { status: string; reason?: string } }> }).signals

// 80 % of the load with the rods where they stand: 21 pcm, at 1.49 pcm for each degree of all the core, are 14 °C. By so much the lead comes back hotter or colder, and leaves so.
// Colder lead cannot make all of the steam: 55.4 MW at 535 and 409 °C, read before the first run (wiki, procedures/inlet-limits.md, "What goes by them"). The first run was asked for 57.8 here, by mistake.
test.each([[57.8, 46.2, 564, 434, 46.2], [46.2, 57.8, 536, 406, 55.4]])('the core inlet gives no reading and the load goes from %p to %p MW: rods stand still, feedwater follows, and the lead stays between its limits', (from, to, outletC, inletC, makesMw) => {
  const unit = operate(); if (from < 57) unit.order('TG.loadDemand', from); unit.run(from < 57 ? 3_600 : 60)
  unit.order(inlet, true); unit.run(5); expect(unit.is('CORE.rodsOnHold')).toBe(true)
  const rods = unit.read('CORE.rodPosition')
  unit.order('TG.loadDemand', to)
  let cladding = 0
  unit.run(3_600, () => { cladding = Math.max(cladding, unit.read('CORE.claddingTemperature')) })
  within(unit.read('CORE.rodPosition'), rods, 1e-9); within(unit.read('TG.electricPower'), makesMw, 1.5)
  within(unit.read('CORE.outletByAssemblies'), outletC, 6); within(unit.read('COLD.bottomTemperature'), inletC, 6)
  expect(cladding).toBeLessThan(600); expect(unit.firstCause()).toBeUndefined(); expect(unit.alarms()).toEqual(['Core inlet: no reading'])
  // It reads again: ten seconds later the rods go on from where they stand, and bring the lead back without a jump.
  unit.order(inlet, false); unit.run(8); expect(unit.is('CORE.rodsOnHold')).toBe(true); unit.run(4); expect(unit.is('CORE.rodsOnHold')).toBe(false)
  let power = unit.read('CORE.neutronPower'), jump = 0
  unit.run(3_600, () => { const now = unit.read('CORE.neutronPower'); jump = Math.max(jump, Math.abs(now - power)); power = now })
  expect(jump).toBeLessThan(0.5); within(unit.read('CORE.outletByAssemblies'), 550, 3); expect(unit.alarms()).toEqual([])
}, 120_000)

test('both thermometers at the core outlet are gone while a lead pump is lost: the reactor trips after a minute, by a cause of its own, and no limit is passed before', () => {
  const unit = operate(); unit.run(60); unit.order(outletA, true); unit.run(30)
  expect(noReading(unit)).toEqual(['Core outlet A: no reading'])
  unit.order(outletB, true); unit.order('LP3.run', false)
  let second = 0, cladding = 0, outlet = 0
  while (!unit.is('CORE.tripOrder') && second < 120) { unit.run(1); second++; cladding = Math.max(cladding, unit.read('CORE.claddingTemperature')); outlet = Math.max(outlet, unit.read('CORE.outletByAssemblies')); if (second === 5) expect(noReading(unit)).toEqual(['Core outlet: no reading']) }
  within(second, 60.5, 1); expect(unit.firstCause()).toBe('Core outlet not measured')
  within(outlet, 565, 10); expect(cladding).toBeLessThan(600)
  // After it the reset is not held up by thermometers that nothing needs then.
  unit.run(120); expect(unit.resetRefused()).toBeUndefined()
}, 60_000)

test('both are gone and one reads again within the minute: no trip, and the rods go on ten seconds after the one they follow is back', () => {
  const unit = operate(); unit.run(60); unit.order(outletA, true); unit.order(outletB, true); unit.run(50)
  unit.order(outletB, false); unit.run(300); expect(unit.firstCause()).toBeUndefined(); expect(noReading(unit)).toEqual(['Core outlet A: no reading']); expect(unit.is('CORE.rodsOnHold')).toBe(true)
  unit.order(outletA, false); unit.run(12); expect(unit.is('CORE.rodsOnHold')).toBe(false)
  unit.run(600, () => within(unit.read('CORE.outletByAssemblies'), 550, 3)); expect(unit.alarms()).toEqual([])
}, 60_000)

test('with one gone the other still brings the trip, at the same limit', () => {
  const unit = operate(); unit.run(60); unit.order(outletA, true); unit.run(5)
  unit.order('CORE.rodsAutomatic', false); unit.order('CORE.flowAutomatic', false); unit.order('CORE.flowDemand', 70)
  let before = 0
  for (let second = 0; second < 600 && !unit.is('CORE.tripOrder'); second++) { before = unit.read('CORE.outletByAssemblies'); unit.run(1) }
  expect(unit.firstCause()).toBe('Core outlet lead too hot'); within(before, 591, 3)
}, 60_000)

test('below a tenth of the power and after a trip nothing trips for want of a reading, and the alarm stands', () => {
  const unit = operate(); unit.run(5); unit.order('PROT.manualTrip', true); unit.run(60)
  unit.order(outletA, true); unit.order(outletB, true); unit.run(300)
  expect(unit.firstCause()).toBe('Manual reactor trip'); expect(unit.tripCount()).toBe(operateTripped().tripCount()); expect(unit.alarms()).toContain('Core outlet: no reading')
}, 60_000)
const operateTripped = (): Unit => { const unit = operate(); unit.run(5); unit.order('PROT.manualTrip', true); unit.run(360); return unit }

test('nobody gets a number that is none: not an agent, not a person beside the switches, and no difference calls the other one wrong', () => {
  const unit = operate(); unit.run(60); unit.order(outletA, true); unit.order(bottom, true); unit.run(60)
  for (const one of read(unit, 'CORE.outletA', 'CORE.outletAOff', 'CORE.outletsDiffer', 'COLD.bottomTemperature', 'COLD.bottomOffPool', 'CORE.inletsDiffer')) expect(one).toMatchObject({ value: null, quality: 'unavailable', reason: expect.stringMatching(/^measures nothing unless .* gives? a reading$/u) })
  for (const one of read(unit, 'CORE.outletB', 'CORE.outletBOff', 'CORE.outletTemperature', 'CORE.inletTemperature')) expect(one).toMatchObject({ value: expect.any(Number), quality: 'good' })
  // The page that is read in this fault: a dash, never the last number.
  const [gone, alsoGone, there] = readInProcedure(unit, ['CORE.outletA', 'degC'], ['COLD.bottomOffPool', 'degC'], ['CORE.outletB', 'degC'])
  for (const one of [gone!, alsoGone!]) expect(one).toMatchObject({ variable: { value: null }, valueView: { value: null }, quality: { status: 'unavailable', reason: expect.stringContaining('a reading') } })
  expect(there).toMatchObject({ variable: { value: expect.any(Number) }, valueView: { value: expect.any(Number) }, quality: { status: 'good' } })
  expect(unit.alarms()).toEqual(['Core outlet A: no reading', 'Pool bottom: no reading'])
  const { outlets, inlets } = thermometersNow(unit.instance)
  expect(outlets).toMatch(/^Core outlet: A no reading, in use; B 55\d °C, not in use\. By the assemblies 55\d °C\. The regulating rods stand still: they have no reading to go by\.$/u)
  expect(inlets).toMatch(/^Core inlet 4\d\d °C, in use; bottom of the pool no reading, not in use\. Cold pool 4\d\d °C\.$/u)
  // By a person's choice the rods follow the other one, and nothing holds them any more.
  unit.order('CORE.rodsFollowB', true); unit.run(2); expect(unit.is('CORE.rodsOnHold')).toBe(false); expect(thermometersNow(unit.instance).outlets).toContain('A no reading, not in use; B')
  unit.order(outletB, true); unit.run(2); expect(read(unit, 'CORE.outletTemperature')[0]).toMatchObject({ value: null, quality: 'unavailable' })
}, 60_000)

test('two thermometers can be silent at once, but not one beside another that reads wrong; one event puts both at the outlet right', () => {
  const state: Record<string, boolean> = {}, at = (path: string) => state[path] ?? false
  const cause = (event: Parameters<typeof eventOrders>[1]): void => { for (const { path, value } of eventOrders(at, event, 'a session')) state[String(path)] = value as boolean }
  cause('outlet-a-silent'); cause('outlet-b-silent'); expect([state[outletA], state[outletB]]).toEqual([true, true])
  expect(() => cause('core-inlet-low')).toThrow('A thermometer gives no reading'); cause('outlet-b-back'); expect([state[outletA], state[outletB]]).toEqual([true, false])
  cause('outlet-thermometer-changed'); expect(state[outletA]).toBe(false)
  cause('outlet-a-low'); expect(() => cause('pool-bottom-silent')).toThrow('Another thermometer is wrong'); cause('outlet-a-silent'); expect(state[outletA]).toBe(true)
})

test('no alarm, no light and no trip goes by the last number of a thermometer that is silent', () => {
  const { automation, graph } = compileLfr('unit'), goesBy = (one: unknown, path: string): boolean => JSON.stringify(one).includes(`"${path}"`)
  const watched = graph.components.filter(({ id }) => ['CORE', 'COLD'].includes(String(id))).flatMap(({ semantics }) => semantics.meaningfulWhile.filter(({ flag }) => flag.includes('.measuredAt')).flatMap(({ flag, variables }) => variables.map(path => ({ path, flag }))))
  expect(watched.length).toBeGreaterThan(8)
  const unasked = [...automation.rules, ...automation.safetyFunctions].flatMap(one => watched.filter(({ path, flag }) => goesBy(one, path) && !goesBy(one, flag)).map(({ path }) => `${one.id} by ${path}`))
  // The trip acts only above its limit, and "Core outlet not measured" stands in for it. If both fall silent while the last number is above that limit, the reset is refused until one reads again: rare, and on the safe side. Two readings are 0 apart while one of them is silent.
  expect(unasked).toEqual(['trip-outlet by CORE.outletTemperature', 'alarm-outlets-differ by CORE.outletsDiffer', 'alarm-inlets-differ by CORE.inletsDiffer'])
  const unit = operate(); unit.run(60); expect(light(unit)).toBe('green'); unit.order(outletA, true); unit.order(outletB, true); unit.run(2); expect(light(unit)).toBe('yellow')
}, 60_000)
type Tree = { readonly status: string } | { readonly condition: Condition; readonly yes: Tree; readonly no: Tree }
/** The colour of "Fuel cooled" now. */
const light = ({ instance: { plant, runtime } }: Unit): string => {
  const judge = (tree: Tree): string => 'status' in tree ? tree.status : judge(evaluateCondition({ system: plant, runtime, condition: tree.condition }).matches ? tree.yes : tree.no)
  return judge(plant.automation.safetyFunctions.find(({ id }) => id === 'fuel-cooling')!.tree as Tree)
}

// Every place that gives a reading to a person, an agent or the record, and what must come of it when the thermometer behind it is silent.
// The numbers it last showed are in none of them, with the unit running and stopped.
const hangOn = {
  'outlet-a': ['CORE.outletA', 'CORE.outletAOff', 'CORE.outletsDiffer'], 'outlet-b': ['CORE.outletB', 'CORE.outletBOff', 'CORE.outletsDiffer'],
  'core-inlet': ['CORE.inletTemperature', 'CORE.inletOffPool', 'CORE.inletsDiffer'], 'pool-bottom': ['COLD.bottomTemperature', 'COLD.bottomOffPool', 'CORE.inletsDiffer'],
} as const
const onBothOutlets = ['CORE.outletTemperature', 'CORE.outletChangePerHour'], allTwelve = [...new Set([...Object.values(hangOn).flat(), ...onBothOutlets])]
/** Every number in an answer, but for the limits, which stand whether the thermometer gives a reading or not. */
const numbersIn = (part: unknown): ReadonlyArray<number> => typeof part === 'number' ? [part] : part === null || typeof part !== 'object' ? [] : Object.entries(part).flatMap(([key, inner]) => key === 'limits' || key === 'signal' ? [] : numbersIn(inner))

test.each([[['outlet-a']], [['outlet-b']], [['core-inlet']], [['pool-bottom']], [['outlet-a', 'outlet-b']]] as ReadonlyArray<[ReadonlyArray<keyof typeof hangOn>]>)('%p silent for ten minutes: no place and no record has a number that hangs on it, running or stopped, and every other reading is there', async thermometers => {
  const scene = await runScene()
  try {
    const none = new Set<string>([...thermometers.flatMap(one => hangOn[one]), ...(thermometers.length === 2 ? onBothOutlets : [])])
    expect(allTwelve.length).toBe(12)
    const descriptors = compileLfr('unit').graph.variables, unitOf = (path: string): string => descriptors.find(variable => String(variable.path) === path)!.descriptor.unit
    const ask = async (invoke: (capabilityId: string, input: Record<string, unknown>) => Promise<any>, stands: boolean): Promise<void> => {
      const read = (await invoke('world.lfr-1.signals.read', { signals: allTwelve.map(path => ({ path })) })).signals as ReadonlyArray<{ path: string; quality: string; reason?: string }>
      const inProcedure = (await invoke('world.lfr-1.procedure.signals', { signals: allTwelve.map(path => ({ tagId: path, requestedUnit: unitOf(path) })) })).signals as ReadonlyArray<{ signal: { tagId: string }; quality: { status: string; reason?: string } }>
      const { observations } = await invoke('world.lfr-1.observation.read', { refs: allTwelve.map(path => `${scene.plantId}#${path}`) }) as { observations: ReadonlyArray<{ ref: string; quality: string }> }
      expect([read.length, inProcedure.length, observations.length]).toEqual([12, 12, 12])
      for (const [place, rows] of [['signals', read.map(row => [row.path, row, row.quality] as const)], ['procedure', inProcedure.map(row => [row.signal.tagId, row, row.quality.status] as const)], ['observation', observations.map(row => [row.ref.split('#')[1]!, row, row.quality] as const)]] as const)
        for (const [path, row, quality] of rows) {
          const where = `${place} ${path} ${stands ? 'stopped' : 'running'}`
          if (none.has(path)) { expect(numbersIn(row), where).toEqual([]); expect(quality, where).toBe(place === 'observation' ? 'not-applicable' : 'unavailable') }
          else { expect(numbersIn(row).length, where).toBeGreaterThan(0); expect(quality, where).toBe(!stands ? 'good' : place === 'observation' ? 'uncertain' : 'stale') }
        }
      // What a person reads in the procedure's window: the plant's own reason.
      for (const path of allTwelve) {
        const parse = async () => parseProcedureTagValue({ id: path, units: unitOf(path) } as never, await invoke('world.lfr-1.procedure.signals', { signals: [{ tagId: path, requestedUnit: unitOf(path) }] }))
        if (none.has(path)) await expect(parse(), path).rejects.toThrow(/^measures nothing unless .* gives? a reading$/u); else expect(typeof (await parse()).value, path).toBe('number')
      }
    }
    const samplesFrom = (at: string, paths: (path: string) => boolean) => scene.samples.filter(sample => sample.at > at && paths(sample.path))
    await scene.advance(60_000); for (const one of thermometers) await scene.send('world.lfr-1.event.cause', { event: `${one}-silent` })
    const silentAt = scene.now(), before = scene.samples.length
    expect(samplesFrom('', path => none.has(path)).length).toBeGreaterThan(0)
    await scene.advance(600_000)
    expect(scene.samples.length).toBeGreaterThan(before); expect(samplesFrom(silentAt, path => none.has(path)).slice(0, 3)).toEqual([])
    for (const path of allTwelve.filter(path => !none.has(path))) expect(samplesFrom(silentAt, one => one === path).length, path).toBeGreaterThan(5)
    await ask(scene.ask, false)
    // The same unit with its calculation stopped, and the first one once its thermometers read again: both share one clock.
    await scene.save(); scene.spoil(state => { state.units[0].halt = { at: scene.now(), elapsedMs: 660_000, why: 'a test stopped it' } })
    const stands = await scene.connect(), backAt = scene.now()
    let stoppedAt = ''
    try {
      for (const one of thermometers) await scene.send('world.lfr-1.event.cause', { event: `${one}-back` })
      await scene.advance(2_000); for (const path of none) expect(samplesFrom(backAt, one => one === path).length, path).toBeGreaterThan(0)
      stoppedAt = scene.now(); await scene.advance(120_000, stands)
      await ask(async (capabilityId, input) => await stands.invokeQuery({ capabilityId, input: capabilityId.includes('.observation.') ? input : { plantId: scene.plantId, ...input } } as never), true)
    } finally { await stands.close() }
    // It hands over what it still has when it is closed.
    expect(samplesFrom(stoppedAt, path => none.has(path)).slice(0, 3)).toEqual([]); expect(samplesFrom(stoppedAt, path => path === 'COLD.temperature').length).toBeGreaterThan(0)
  } finally { await scene.close() }
}, 60_000)

test('beside the dash of each of the twelve stands "no reading"', async () => {
  const scene = await runScene()
  try {
    const { declarations: [declared] } = await scene.ask('world.lfr-1.observation.declarations', { objectIds: [scene.plantId] }) as { declarations: ReadonlyArray<{ observables: ReadonlyArray<{ ref: string; invalidWhile?: string }> }> }
    expect(allTwelve.map(path => [path, declared!.observables.find(({ ref }) => ref === `${scene.plantId}#${path}`)?.invalidWhile])).toEqual(allTwelve.map(path => [path, 'no reading']))
  } finally { await scene.close() }
})
