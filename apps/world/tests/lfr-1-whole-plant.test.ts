import { expect, test } from 'bun:test'
import type { ActorId, IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import { compileLfr } from '../src/engines/lead-plant/laws/definition.ts'
import type { ProcessVariableValue, VariablePath } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { units } from '../src/engines/lead-plant/laws/plant/graph.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrRuntimeId } from '../src/engines/lead-plant/laws/sim/constants.ts'
import type { HeatBook } from '../src/engines/lead-plant/laws/sim/physics/contract.ts'
import { readPlant, startingOrders, stepBooked } from '../src/engines/lead-plant/laws/sim/physics/plant.ts'
import { startState } from '../src/engines/lead-plant/laws/sim/physics/state.ts'
import { unitSaveSchema, type UnitSave } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { createLfrUnit } from '../src/engines/lead-plant/laws/sim/unit.ts'
import { lfrControls } from '../src/engines/lead-plant/laws/model.ts'
import { validatePlantWrite } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { leadState } from '../src/engines/lead-plant/laws/list.ts'
import { controlOrders, resetTrip, tripReset } from '../src/engines/lead-plant/laws/sim/orders.ts'

// Both halves of the calculation with their rules, as a person meets them. The limits were set before either half was
// built.

const plant = compileLfr('LFR-01'), at = '2026-01-01T00:00:00.000Z' as IsoTimestamp
const operate = (saved?: UnitSave) => {
  const unit = createLfrUnit({ plant, sceneId: 'run:whole-plant' as SceneId, ...(saved === undefined ? {} : { saved }) })
  const { runtime, protection } = unit.instance
  const read = (path: string): number => Number(runtime.readVariable(path as VariablePath))
  return {
    read,
    is: (path: string): boolean => runtime.readVariable(path as VariablePath) === true,
    /** A person's order goes the way of a press on the screen, and one that is refused fails the test. An event's goes straight in. */
    order: (path: string, value: ProcessVariableValue): void => {
      const control = lfrControls.find(control => control.path === path)
      const orders = control === undefined ? [{ path: path as VariablePath, value }] : controlOrders(unit.asked, path, control.form === 'press' ? undefined : value)
      if (control !== undefined) for (const { path, value } of orders) {
        const verdict = validatePlantWrite({ system: plant, runtime, protection, payload: { plantId: 'unit', path, value }, origin: 'person' })
        if (!verdict.accepted) throw new Error(`${path} refused: ${verdict.reason}`)
      }
      for (const { path, value } of orders) runtime.writeCommand({ type: 'setVariable', path, value })
    },
    /** The reset as the screen gives it; one that is refused fails the test. */
    reset: (): void => { resetTrip(unit.instance, { sceneId: 'run:whole-plant' as SceneId, sourceRuntimeId: lfrRuntimeId, actorId: 'person:tester' as ActorId }) },
    /** Runs on, and looks at the unit once a second. A unit that ends says why. */
    run: (seconds: number, look: () => void = () => {}): void => {
      for (let second = 0; second < seconds; second++) {
        unit.advance(1_000, () => at)
        if (unit.halt() !== undefined) throw new Error(unit.halt()!.why)
        look()
      }
    },
    firstCause: () => protection.snapshot().trips.find(trip => trip.firstOut)?.title,
    alarms: () => protection.snapshot().alarms.filter(alarm => alarm.active).map(alarm => alarm.title),
    leadState: () => leadState(unit.instance)?.id,
    tripCount: () => protection.snapshot().trips.filter(trip => trip.active || trip.latched).length,
    /** The list after a trip, as the screen shows it. */
    list: () => unit.list()!,
    /** Why the trip cannot be reset now, if so. */
    resetRefused: () => tripReset(unit.instance)?.refused,
    save: (): UnitSave => unitSaveSchema.parse(structuredClone(unit.save())),
  }
}
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
const coldestLeg = (read: (path: string) => number): number => Math.min(...units.map(unit => read(`SG${unit}.leadOutletTemperature`)))

test('full power stands still for ten minutes, without an alarm', () => {
  const { read, run, alarms, firstCause } = operate()
  run(600, () => {
    // The reactor begins with 140.0 MW and comes to rest at 139.6: no more than that is left over, from the first second on.
    within(read('COLD.heatSum') / 1_000, 0, 0.42)
    within(read('CORE.thermalPower'), 140, 1.4)
    within(read('TG.electricPower'), 57.7, 0.577)
    within(read('CORE.inletTemperature'), 420, 3)
    within(read('CORE.outletTemperature'), 550, 3)
  })
  expect(firstCause()).toBeUndefined()
  expect(alarms()).toEqual([])
})

test('the load goes to 70 % and back by the controllers alone, without a trip, and the steam pressure holds', () => {
  const { read, order, run, firstCause } = operate(), full = read('TG.loadDemand')
  const holds = (): void => { expect(read('HDR.pressure')).toBeGreaterThan(16); expect(read('HDR.pressure')).toBeLessThan(17.2) }
  order('TG.loadDemand', 0.7 * full)
  run(1_200, holds)
  within(read('TG.electricPower'), 0.7 * full, 0.02 * full)
  order('TG.loadDemand', full)
  run(1_200, holds)
  within(read('TG.electricPower'), full, 0.03 * full)
  expect(firstCause()).toBeUndefined()
})

test('one stopped lead pump leaves the plant running with 88 % lead flow, its own lead running backwards and its own feed shut', () => {
  const { read, is, order, run, firstCause } = operate(), full = read('CORE.leadFlow')
  order('LP3.run', false)
  run(60)
  within(100 * read('CORE.leadFlow') / full, 88, 2)
  expect(read('LP3.flow')).toBeLessThan(0)
  expect(is('LP3.runsBackwards')).toBe(true)
  run(540)
  within(read('SG3.feedFlow'), 0, 0.1)
  expect(firstCause()).toBeUndefined()
})

test('an hour after a trip: the first cause is right, the feed has run back in 5 s, and no lead comes near freezing', () => {
  const { read, is, order, run, firstCause, leadState } = operate(), full = read('FP.flow'), states: Array<string | undefined> = []
  order('PROT.manualTrip', true)
  run(6, () => states.push(leadState()))
  expect(firstCause()).toBe('Manual reactor trip')
  expect(is('CORE.rodsIn')).toBe(true)
  expect(is('TG.tripped')).toBe(true)
  expect(read('FP.flow')).toBeLessThan(0.15 * full)
  // The lead that stands above the pump outlets keeps out of it, so the rest warms at least 1.3 times as much as if all were mixed (17.8 K).
  const inletC = read('CORE.inletTemperature')
  run(594, () => states.push(leadState()))
  expect(read('CORE.inletTemperature') - inletC).toBeGreaterThan(1.3 * 17.8)
  let coldest = Number.POSITIVE_INFINITY
  run(3_000, () => { states.push(leadState()); coldest = Math.min(coldest, coldestLeg(read), read('COLD.temperature'), read('COLD.bottomTemperature')) })
  expect(coldest).toBeGreaterThan(380)
  within(read('CORE.decayHeat') / 1_000, 2, 0.1)
  // Nothing to do for the lead in an ordinary trip, and the unit never says otherwise.
  // But for the seconds in which the feedwater stands still.
  expect(new Set(states.slice(30))).toEqual(new Set(['settles', 'steady', 'cools']))
  expect(states.filter(state => state === 'warms').length).toBeLessThan(10)
})

test('with nothing to cool it, the lead warms by about 24 K an hour one hour after a trip', () => {
  // The calculation itself: in the plant the dampers would open by themselves at 480 °C.
  const orders: Record<string, ProcessVariableValue> = { ...startingOrders, 'CORE.tripOrder': true, 'TG.tripOrder': true }
  let state = startState()
  const run = (seconds: number): void => { for (let step = 0; step < seconds * 10; step++) state = stepBooked(state, path => orders[path]!, 0.1).state }
  const poolC = () => Number(readPlant(state, path => orders[path]!)['COLD.temperature'])
  run(600)
  for (const unit of units) orders[`SG${unit}.isolate`] = true
  orders['DMP.positionDemand'] = 0
  run(2_700)
  const before = poolC()
  run(600)
  // Decay heat less the loss through the shut dampers, over 269 MJ/K: 24 K an hour (lead-side test; a second sum by another hand gave 23).
  within((poolC() - before) * 6, 24, 2)
})

test('without any protection a reactor whose eight steam generators are isolated goes down by its own warmth', () => {
  // The calculation itself: in the plant the reactor trips after seconds (lfr-1-no-heat).
  const orders: Record<string, ProcessVariableValue> = { ...startingOrders }
  for (const unit of units) orders[`SG${unit}.isolate`] = true
  let state = startState(), cladding = 0
  for (let second = 0; second < 1_800; second++) {
    for (let step = 0; step < 10; step++) state = stepBooked(state, path => orders[path]!, 0.1).state
    cladding = Math.max(cladding, Number(readPlant(state, path => orders[path]!)['CORE.claddingTemperature']))
  }
  expect(Number(readPlant(state, path => orders[path]!)['CORE.neutronPower'])).toBeLessThan(5); expect(cladding).toBeLessThan(600)
}, 60_000)

test('with the trip reset and nothing to cool it, the shut-down unit says within hours that its lead heats up', () => {
  const { read, is, order, reset, run, alarms, leadState } = operate(), wrong: string[] = []
  order('PROT.manualTrip', true)
  run(60)
  reset()
  for (const unit of units) order(`SG${unit}.isolate`, true)
  order('DMP.positionDemand', 0)
  for (let quarter = 0; quarter < 16 && leadState() !== 'too-hot'; quarter++) run(900, () => { if (leadState() === 'cools' && read('COLD.changePerHour') > -1) wrong.push('says it cools') })
  expect(alarms()).toContain('Lead too hot after the trip')
  expect([wrong, leadState()]).toEqual([[], 'too-hot'])
  // Forgotten dampers open by themselves.
  run(120)
  expect(read('DMP.position')).toBeGreaterThan(95)
  // Shut again by hand while the lead is still too hot, they open again.
  order('DMP.positionDemand', 0)
  run(180)
  expect(read('DMP.position')).toBeGreaterThan(95)
  expect([is('CORE.tripOrder'), is('CORE.shutDown')]).toEqual([false, true])
})

// Each event runs its course for half an hour. None freezes lead: the feedwater of a unit whose lead gets cold is shut by
// itself. Quick changes pull feedwater and steam apart in every unit, and none is taken for a broken tube.
const afterHalfAnHour = (paths: ReadonlyArray<string>, value: ProcessVariableValue) => {
  const unit = operate()
  for (const path of paths) unit.order(path, value)
  unit.run(1_800)
  expect(units.map(each => unit.read(`SG${each}.frozenShut`))).toEqual(units.map(() => 0))
  expect(units.filter(each => unit.is(`SG${each}.tubeBreak`))).toEqual([])
  return unit
}
// The conditions of these three were written down before the first run.
test('the turbine trips and the reactor stays on at half power; reset, the turbine takes the load back', () => {
  const { order, reset, run, read, is } = operate()
  order('TG.trip', true)
  let coldestFeedC = 999, hottestC = 0, mostPa = 0
  for (let second = 0; second < 1_800; second++) {
    run(1)
    coldestFeedC = Math.min(coldestFeedC, read('TOP.outletTemperature')); hottestC = Math.max(hottestC, read('CORE.outletTemperature')); mostPa = Math.max(mostPa, read('HDR.pressure'))
  }
  expect(is('CORE.tripOrder')).toBe(false)
  within(read('CORE.thermalPower'), 70, 5)
  within(read('CORE.outletTemperature'), 550, 5)
  expect(coldestFeedC).toBeGreaterThan(335)
  expect(hottestC).toBeLessThan(580)
  expect(mostPa).toBeLessThan(18.5)
  expect(read('COLD.coldestLead')).toBeGreaterThan(380)
  reset()
  // After half an hour the turbine has all but come to rest: just under 10 minutes up to 3,000 turns a minute, at 5 a second. Its breaker closes, and its valves open by 5 % of their
  // full-load opening a minute: 3.2 kg/s more each minute, from 1.5 kg/s to the 28 kg/s that half load leaves for it (38 kg/s of feedwater less 10 for the top heater), 8.4 minutes.
  // Only then rods, pumps and feedwater come back at 5 % of the load a minute, 10 minutes for the other half, and the output needs 3 more to settle: 31.5 minutes, 1,890 s.
  run(1_100)
  expect(is('GCB.closed')).toBe(true); expect(read('TG.electricPower')).toBeLessThan(35)
  run(900)
  within(read('TG.electricPower'), 57.7, 1.5)
  expect(is('CORE.tripOrder')).toBe(false)
})
// Further ways into the runback. In none may the reactor trip, and no lead may come near its alarms.
const runbacks: Record<string, (plant: ReturnType<typeof operate>) => void> = {
  'a lead pump stops 45 s after the turbine': ({ order, run }) => { order('TG.trip', true); run(45); order('LP1.run', false) },
  'the turbine trips again soon after it took its load back': ({ order, reset, run, read }) => {
    order('TG.trip', true)
    run(300)
    reset()
    // 5 minutes after its trip the turbine still turns at 1,400: up again in 320 s, 8.4 minutes of taking up load, and then 6 minutes of the way from half load to all of it.
    run(1_200)
    expect(read('TG.electricPower')).toBeGreaterThan(30); expect(read('TG.electricPower')).toBeLessThan(50)
    order('TG.trip', true)
  },
  'the turbine trips at 40 % load': ({ order, run, read }) => { order('TG.loadDemand', 23.1); run(1_200); within(read('TG.electricPower'), 23.1, 1); order('TG.trip', true) },
}
for (const [name, start] of Object.entries(runbacks)) test(`the reactor stays on: ${name}`, () => {
  const plant = operate(), { read, is, run } = plant
  let hottestC = 0, coldestTubeC = 999
  start(plant)
  run(5)
  expect(is('TG.tripped')).toBe(true)
  run(895, () => { hottestC = Math.max(hottestC, read('CORE.outletTemperature')); coldestTubeC = Math.min(coldestTubeC, ...units.map(unit => read(`SG${unit}.coldestTubeTemperature`))) })
  expect(is('CORE.tripOrder')).toBe(false)
  expect(hottestC).toBeLessThan(590)
  expect(coldestTubeC).toBeGreaterThan(valueOf('coldTubeAlarmC'))
  within(read('CORE.outletTemperature'), 550, 5)
}, 120_000)

test('at half load the top heater loses its steam: the turbine takes it, the heaters before it warm, and no lead freezes, but an alarm says the tubes are cold', () => {
  const { order, run, read, alarms } = operate()
  order('TG.loadDemand', 27)
  run(1_200)
  order('TOP.steamLost', true)
  let coldestC = 999
  run(900, () => { coldestC = Math.min(coldestC, ...units.map(unit => read(`SG${unit}.coldestTubeTemperature`))) })
  expect(coldestC).toBeGreaterThan(valueOf('leadFreezingC'))
  expect(alarms().some(title => title.endsWith('tubes cold'))).toBe(true)
}, 120_000)

test('half load with the lead pumps by hand at full speed gives the output asked for, with hotter lead coming back', () => {
  const { order, run, read } = operate()
  order('CORE.flowAutomatic', false)
  for (const unit of units) order(`LP${unit}.speedDemand`, 100)
  order('TG.loadDemand', 28.9)
  run(3_600)
  within(read('TG.electricPower'), 28.9, 1)
  // By hand: 38.7 % of the heat becomes power at this load. That share is read off this plant, so this checks the heat of the lead, not the turbine: 74.7 MW are needed, 7,377 kg/s warm by 69 °C with that, and 550 °C go out.
  within(read('CORE.inletTemperature'), 481, 3)
  // Steady: a bleed that takes more steam lowers its own pressure. Without that the output swung by 3.5 MW every five seconds here.
  let least = Infinity, most = 0
  run(40, () => { least = Math.min(least, read('TG.electricPower')); most = Math.max(most, read('TG.electricPower')) })
  expect(most - least).toBeLessThan(0.1)
}, 120_000)

test('without sea water the condenser takes no steam: the turbine trips, and the reactor with it', () => {
  const lost = afterHalfAnHour(['COND.seaWaterLost'], true)
  expect(lost.firstCause()).toBe('Condenser vacuum lost')
  expect(lost.is('TG.tripped')).toBe(true)
})
test('half an hour after all lead pumps stop, which trips the reactor: lead flows by its own warmth alone, and the core stays far from harm', () => {
  const still = afterHalfAnHour(units.map(unit => `LP${unit}.run`), false)
  expect(still.firstCause()).toBe('Lead pumps slow')
  expect(still.read('CORE.leadFlow')).toBeGreaterThan(200)
  expect(still.read('CORE.claddingTemperature')).toBeLessThan(600)
})
test('half an hour after the feedwater gets cold, which does not trip the reactor', () => {
  const cold = afterHalfAnHour(['TOP.steamLost'], true)
  expect(cold.firstCause()).toBeUndefined()
  expect(cold.alarms()).toEqual(expect.arrayContaining(['Feedwater getting cold', 'Feedwater colder than freezing lead']))
  expect(coldestLeg(cold.read)).toBeGreaterThan(380)
})

test('a feedwater valve sticks open and the reactor trips: lead freezes in that steam generator, an alarm says so before the pool looks cold, and isolating it saves the way', () => {
  // Its own protection would shut it off within half a minute; here that has failed as well.
  const freeze = (isolateAfterS: number) => {
    const unit = operate()
    unit.order('SG1.staysOpen', true)
    unit.order('SG1.feedValveSticks', true)
    unit.run(5)
    unit.order('PROT.manualTrip', true)
    let sticksAt = 0, frozenAt = 0, poolThen = 0, mostShut = 0
    for (let second = 1; second <= 1_800; second++) {
      if (second === isolateAfterS) unit.order('SG1.isolate', true)
      unit.run(1)
      const alarms = unit.alarms()
      if (sticksAt === 0 && alarms.includes('Feed valve 1 stuck')) sticksAt = second
      if (frozenAt === 0 && alarms.some(title => title.startsWith('SG 1 or 2: lead frozen'))) { frozenAt = second; poolThen = unit.read('COLD.temperature') }
      mostShut = Math.max(mostShut, unit.read('SG1.frozenShut'))
    }
    return { unit, sticksAt, frozenAt, poolThen, mostShut }
  }
  const left = freeze(Infinity)
  expect(left.sticksAt).toBeGreaterThan(0); expect(left.sticksAt).toBeLessThan(15)
  expect(left.frozenAt).toBeGreaterThan(left.sticksAt); expect(left.poolThen).toBeGreaterThan(380)
  expect(left.mostShut).toBeGreaterThan(90)
  expect(left.unit.read('LP1.flow')).toBeLessThan(0.5 * left.unit.read('LP2.flow'))
  // Isolated a minute after the trip, nothing freezes.
  const saved = freeze(60)
  expect(saved.mostShut).toBe(0)
}, 120_000)

test('a tube breaks at full power: gas pressure, trip, disc and tank in their order, the unit isolates itself, and its seven neighbours cool the plant', () => {
  // The calculation itself, a tenth of a second at a time, under the plant's own two orders.
  const orders: Record<string, ProcessVariableValue> = { ...startingOrders, 'SG1.tubeBroken': true }
  let state = startState(), before: HeatBook | undefined, worstKw = 0, leakedKg = 0, tripAt = 0, discAt = 0, peak = 0, brokenFor = 0
  const reads = () => readPlant(state, path => orders[path]!)
  for (let step = 1; step <= 1_200; step++) {
    const { state: next, books } = stepBooked(state, path => orders[path]!, 0.1)
    if (before !== undefined) worstKw = Math.max(worstKw, Math.abs((books.steam.storedKj - before.storedKj) * 10 - books.steam.inKw + books.steam.outKw))
    state = next; before = books.steam
    const now = reads(), bar = Number(now['VESSEL.coverGasPressure']) / 1e5
    leakedKg += state.steam.units[0]!.shown.leakKgPerS / 10; peak = Math.max(peak, bar)
    if (tripAt === 0 && bar > 1.3) { tripAt = step / 10; orders['CORE.tripOrder'] = true; orders['TG.tripOrder'] = true }
    if (discAt === 0 && now['RT.discOneBurst'] === true) discAt = step / 10
    brokenFor = Number(now['SG1.missingSteam']) > valueOf('steamFlowKgPerS') / 80 && bar > 1.15 ? brokenFor + 1 : 0
    if (brokenFor === 10) orders['SG1.tubeBreak'] = true
  }
  // Trip, disc, kilograms and kelvins were set on 23 December, before the first run. By hand, with 506 mol in 31 m³: 128 mol of steam a second are 0.265 bar a second, so 0.95 and 1.75 s.
  within(tripAt, 0.9, 0.3)
  within(discAt, 1.5, 0.5)
  expect(peak).toBeLessThan(1.65)
  // Until the collectors behind the tubes were calculated too, some 4 kg of steam were missing, and 30 kg and 3 K stood here.
  within(leakedKg, 36, 4)
  const after = reads()
  within(Number(after['RT.temperature']) - 25, 5, 1.5)
  expect(after['RT.discTwoBurst']).toBe(false)
  expect(worstKw).toBeLessThan(5)

  // The same with the plant's rules.
  const unit = operate()
  unit.order('SG1.tubeBroken', true)
  unit.run(1_800)
  expect(unit.firstCause()).toBe('Gas pressure high')
  expect(units.map(each => unit.is(`SG${each}.tubeBreak`))).toEqual(units.map(each => each === 1))
  expect(units.map(each => unit.is(`LP${each}.run`))).toEqual(units.map(each => each !== 1))
  expect(unit.is('LP1.driven')).toBe(false)
  expect(unit.alarms()).toEqual(expect.arrayContaining(['SG 1 tube broken', 'Bursting disc open']))
  expect(units.map(each => unit.read(`SG${each}.frozenShut`))).toEqual(units.map(() => 0))
  expect(coldestLeg(unit.read)).toBeGreaterThan(380)
  expect(unit.read('FP.flow')).toBeGreaterThan(1)
}, 60_000)

test('a tube leak that grows is seen in the moisture forty minutes before the trip, and isolating the right unit ends it', () => {
  const left = operate(), at: Record<string, number> = {}
  left.order('SG1.tubeLeaks', true)
  let second = 0
  while (second < 3_600 && at.disc === undefined) left.run(1, () => {
    second++
    if (left.read('VESSEL.moisture') >= 100) at.seen ??= second / 60
    if (left.is('CORE.tripOrder')) at.trip ??= second / 60
    if (left.is('RT.discOneBurst')) at.disc ??= second / 60
  })
  within(at.seen!, 8, 2)
  within(at.trip!, 48, 4)
  within(at.disc!, 50, 4)

  const found = operate()
  found.order('SG1.tubeLeaks', true)
  found.run(1_200)
  found.order('SG1.isolate', true)
  found.run(300)
  const then = found.read('VESSEL.moisture')
  found.run(1_800)
  expect(found.read('VESSEL.moisture')).toBeLessThan(then)
  expect(found.firstCause()).toBeUndefined()
  expect(found.read('SG1.pressure')).toBeLessThan(0.5)
  within(found.read('RT.temperature'), 26.4, 1)
}, 60_000)

test('slag slowly blocks the core: the mean outlet hides it, the hottest assembly gives the alarm and then the trip, and the fuel stays far from harm', () => {
  const { read, is, order, run, alarms, firstCause, resetRefused, save } = operate(), full = read('TG.electricPower'), name = 'One part of the core too hot'
  order('CORE.slagLoosens', true)
  let second = 0, alarmAt = 0, tripAt = 0, hottestC = 0, furthestK = 0, leastMw = full
  while (tripAt === 0 && second < 3_600) {
    run(10); second += 10
    if (is('CORE.tripOrder')) { tripAt = second / 60; continue }
    if (alarmAt === 0 && alarms().includes(name)) alarmAt = second / 60
    furthestK = Math.max(furthestK, Math.abs(read('CORE.outletTemperature') - 550)); leastMw = Math.min(leastMw, read('TG.electricPower')); hottestC = Math.max(hottestC, read('CORE.claddingTemperature'))
  }
  within(alarmAt, 24, 8)
  within(tripAt, 40, 10)
  expect(firstCause()).toBe('Part of the core gets too little lead')
  expect(furthestK).toBeLessThan(3)
  expect(leastMw).toBeGreaterThan(0.95 * full)
  expect(hottestC).toBeLessThan(700)
  // The slag goes on coming, and the pumps now run slowly.
  let laterC = 0
  run(600, () => { laterC = Math.max(laterC, read('CORE.claddingTemperature')) })
  const tenMinutesOn = save()
  run(3_900, () => { laterC = Math.max(laterC, read('CORE.claddingTemperature')) })
  expect(laterC).toBeLessThan(700)
  expect(read('CORE.outletSpread')).toBeGreaterThan(100)
  expect(resetRefused()).toBe('"Part of the core gets too little lead" still stands')
  // The way out is open however late it is: by hand the pumps obey though the trip stands, and then it can be reset.
  order('CORE.flowAutomatic', false)
  for (const unit of units) order(`LP${unit}.speedDemand`, 100)
  run(900)
  expect(read('CORE.outletSpread')).toBeLessThan(50)
  expect([is('CORE.tripOrder'), resetRefused()]).toEqual([true, undefined])

  // All pumps are lost ten minutes after the trip instead: the hot lead's own pull keeps the worst assembly whole.
  const lost = operate(tenMinutesOn)
  for (const unit of units) lost.order(`LP${unit}.run`, false)
  let lostC = 0
  lost.run(4_200, () => { lostC = Math.max(lostC, lost.read('CORE.claddingTemperature')) })
  expect(lostC).toBeLessThan(800)
}, 120_000)

test('tripped by hand at the alarm for slag, as that alarm says, the list keeps the core in sight until the pumps run fast, also after a reset', () => {
  const { read, order, reset, run, alarms, list } = operate(), fuel = () => list()[6]!
  order('CORE.slagLoosens', true)
  for (let minute = 0; minute < 40 && !alarms().includes('One part of the core too hot'); minute++) run(60)
  order('PROT.manualTrip', true)
  let quietly = 0
  const watch = () => { if (fuel().good) quietly++ }
  run(600, watch)
  expect(read('CORE.outletSpread')).toBeLessThan(valueOf('spreadAlarmK'))
  reset()
  run(300, watch)
  expect(list().at(-1)).toEqual({ text: 'The trip is reset, and the shutdown rods stay in until they are drawn out.', good: true })
  expect([quietly, fuel().text]).toEqual([0, 'Part of the core was more than 20 °C above the mean before, and no lead pump, or not every one, is at full speed.'])
  order('CORE.flowAutomatic', false)
  order('CORE.flowDemand', 100)
  run(120)
  expect(fuel()).toEqual({ text: 'No part of the core is more than 20 °C above the mean.', good: true })
}, 120_000)

test('a trip puts the lead pumps on automatic, which slows them; by hand they then obey', () => {
  const { read, is, order, reset, run, save, tripCount } = operate(), rpm = () => read('LP1.speed') / valueOf('leadPumpSpeedRpm')
  order('CORE.flowAutomatic', false)
  run(5)
  order('PROT.manualTrip', true)
  run(40)
  expect(is('CORE.flowAutomatic')).toBe(true)
  within(rpm(), 0.2, 0.01)
  order('CORE.flowAutomatic', false)
  for (const unit of units) order(`LP${unit}.speedDemand`, 60)
  run(20)
  within(rpm(), 0.6, 0.01)
  expect(is('CORE.tripOrder')).toBe(true)
  // They stay in the person's hand when the scene is closed and opened again, and through a reset; a new trip takes them back once more.
  const reopened = operate(save())
  reopened.run(5)
  expect(reopened.is('CORE.flowAutomatic')).toBe(false)
  reset()
  run(5)
  expect([is('CORE.tripOrder'), is('CORE.flowAutomatic')]).toEqual([false, false])
  order('PROT.manualTrip', true)
  run(1)
  expect([is('CORE.tripOrder'), is('CORE.flowAutomatic')]).toEqual([true, true])
  run(60)
  order('CORE.flowAutomatic', false)
  order('CORE.flowDemand', 60)
  run(20)
  // A second cause while the trip stands leaves them in the person's hand.
  const before = tripCount()
  for (const unit of [1, 2]) order(`LP${unit}.run`, false)
  run(20)
  expect(tripCount()).toBe(before + 1)
  expect(is('CORE.flowAutomatic')).toBe(false)
})

test('the heat of both halves is accounted for, at power and shut down', () => {
  const missingKw = (orders: (path: string) => ProcessVariableValue, from: ReturnType<typeof startState>, seconds: number) => {
    const missing = { primary: 0, steam: 0 }
    let state = from, before: { primary: HeatBook; steam: HeatBook } | undefined
    for (let step = 0; step < seconds * 10; step++) {
      const { state: next, books } = stepBooked(state, orders, 0.1)
      if (before !== undefined) for (const half of ['primary', 'steam'] as const) {
        missing[half] += books[half].storedKj - before[half].storedKj - (books[half].inKw - books[half].outKw) * 0.1
      }
      state = next
      before = books
    }
    return { state, primary: Math.abs(missing.primary) / seconds, steam: Math.abs(missing.steam) / seconds }
  }
  const atPower = missingKw(path => startingOrders[path]!, startState(), 300)
  expect(Math.max(atPower.primary, atPower.steam)).toBeLessThan(140)
  const tripped = (path: string): ProcessVariableValue => path === 'CORE.tripOrder' || path === 'TG.tripOrder' ? true : startingOrders[path]!
  const shutDown = missingKw(tripped, missingKw(tripped, atPower.state, 900).state, 900)
  expect(Math.max(shutDown.primary, shutDown.steam)).toBeLessThan(5)
})

test('a unit saved while a pump runs down, and again after the trip, runs on as if it had never been closed', () => {
  const unbroken = operate()
  let reopened = operate()
  const both = (act: (unit: ReturnType<typeof operate>) => void): void => { act(unbroken); act(reopened) }
  both(unit => { unit.order('LP3.run', false); unit.run(2) })
  reopened = operate(reopened.save())
  both(unit => { unit.run(60); unit.order('PROT.manualTrip', true); unit.run(4) })
  reopened = operate(reopened.save())
  both(unit => unit.run(300))
  expect(reopened.save()).toEqual(unbroken.save())
})

test('three, four or five steam generators isolated at once at full power: the unit runs back to what the others take, nothing trips, no alarm comes, and no limit is near', () => {
  // Reckoned by hand. Each unit left in service goes on taking its eighth of full power, for lead and water come to it as before: with three
  // isolated the reactor ends at 62.5 %, with four at 50 %, with five at 37.5 %. The rods hold the core outlet at 550 °C. Lead comes back from an
  // isolated unit as hot as it went in, 549 °C, and from the others at 420 °C: the cold pool ends at their mean, 468, 485 and 501 °C, under the
  // 520 °C at which the unit says that its steam generators take too little (poolHotAtPowerC; six isolated would end at 517 °C, seven pass it).
  // The turbine gets that share of the steam and gives a little less than that share of its 57.5 MW, for it works worse at part load: never less than 85 % of it.
  // The limits a swing must not touch are the unit's own: cladding 600 °C (alarm), core outlet 590 °C (trip), steam header 17.5 MPa (alarm),
  // lead 380 °C (alarm for cold lead), and the safety valves of the isolated units, which a unit isolated in its order (feed first, steam 15 s later) does not lift.
  for (const isolated of [[1, 2, 3], [1, 3, 5, 7], [1, 2, 3, 4, 5]]) {
    const { read, is, order, run, firstCause, alarms } = operate(), share = (8 - isolated.length) / 8, fullMw = read('TG.electricPower')
    run(30)
    for (const unit of isolated) order(`SG${unit}.isolate`, true)
    let hottest = 0, second = 0
    run(1_800, () => {
      second++
      hottest = Math.max(hottest, read('CORE.claddingTemperature'))
      expect([isolated, second, firstCause(), alarms()]).toEqual([isolated, second, undefined, []])
      expect(read('CORE.claddingTemperature')).toBeLessThan(valueOf('claddingAlarmC')); expect(read('CORE.outletTemperature')).toBeLessThan(valueOf('outletTripC'))
      expect(read('HDR.pressure')).toBeLessThan(valueOf('headerHighMpa')); expect(read('COLD.coldestLead')).toBeGreaterThan(valueOf('coldLeadAlarmC'))
      expect(read('COLD.temperature')).toBeLessThan(valueOf('poolHotAtPowerC'))
      expect(units.filter(unit => is(`SG${unit}.safetyValveOpen`))).toEqual([]); expect([is('TG.tripped'), is('TG.onLine')]).toEqual([false, true])
      // 17 seconds after the order they read "Isolated", and no other does.
      if (second >= 30) expect<number[]>(units.filter(unit => is(`SG${unit}.isolated`))).toEqual(isolated)
    })
    within(read('CORE.neutronPower'), 100 * share, 2); within(read('CORE.outletTemperature'), 550, 1)
    within(read('COLD.temperature'), (isolated.length * 549 + (8 - isolated.length) * 420) / 8, 3)
    expect(read('TG.electricPower')).toBeLessThanOrEqual(share * fullMw); expect(read('TG.electricPower')).toBeGreaterThan(0.85 * share * fullMw)
    // The cladding is hottest in the second minute, while the cold pool warms faster than the rods follow: more with every unit more, and far from its alarm.
    expect(hottest).toBeGreaterThan(575); expect(hottest).toBeLessThan(valueOf('claddingAlarmC') - 10)
  }
}, 120_000)
