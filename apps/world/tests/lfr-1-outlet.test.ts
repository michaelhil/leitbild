import { expect, test } from 'bun:test'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// One of the two thermometers at the core outlet goes wrong, and the regulating rods follow one of them. The numbers and
// limits below were written down before the first run, on 25 December 2026. The law, reckoned by hand: the rods
// hold at 550 °C the mean of what their thermometer shows and of a sum from reactor heat, lead flow and core inlet, which
// stays right. So the lead really leaves at 550 °C less half of the error.

type Unit = ReturnType<typeof operate>
/** What the assemblies' own thermometers say: the hottest, less what it is above the mean. No fault here touches them. */
const reallyC = (unit: Unit): number => unit.read('CORE.hottestOutlet') - unit.read('CORE.outletSpread')
const within = (value: number, expected: number, tolerance: number): void => { expect(value).toBeGreaterThanOrEqual(expected - tolerance); expect(value).toBeLessThanOrEqual(expected + tolerance) }
const title = 'Core outlet: A and B differ'

test('thermometer A reads low and the rods follow it: the lead gets hotter by half of the error, and only the alarm for the two says so', () => {
  const unit = operate()
  unit.order('CORE.outletAReadsLow', true)
  let alarmS = 0
  for (const [minutes, errorC] of [[10, 10], [20, 20], [40, 30]] as const) {
    while (unit.instance.runtime.elapsedMs() < minutes * 60_000) { unit.run(1); if (alarmS === 0 && unit.alarms().includes(title)) alarmS = unit.instance.runtime.elapsedMs() / 1_000 }
    within(unit.read('CORE.outletB') - unit.read('CORE.outletA'), errorC, 0.1)
    within(reallyC(unit), 550 + errorC / 2, 1); within(unit.read('CORE.outletB'), reallyC(unit), 1e-6); expect(unit.read('CORE.outletTemperature')).toBe(unit.read('CORE.outletB'))
    expect(unit.alarms()).toEqual([title])
  }
  within(alarmS / 60, 5.5, 0.2)
  // The rods set to follow B: the lead is back within a quarter of an hour, and A is still wrong.
  unit.order('CORE.rodsFollowB', true); unit.run(900)
  within(reallyC(unit), 550, 2); within(unit.read('CORE.outletA'), 520, 2); expect(unit.alarms()).toEqual([title])
  unit.order('CORE.outletAReadsLow', false); unit.run(60)
  expect(unit.alarms()).toEqual([]); expect(unit.read('CORE.outletA')).toBe(unit.read('CORE.outletB'))
}, 120_000)

test('thermometer B reads high and the rods follow A: nothing in the plant moves but the reading; rods set to follow B make the lead too cold', () => {
  const unit = operate(), sound = operate()
  unit.order('CORE.outletBReadsHigh', true)
  let alarmS = 0
  for (let second = 1; second <= 2_400; second++) { unit.run(1); sound.run(1); if (alarmS === 0 && unit.alarms().includes(title)) alarmS = second }
  within(alarmS / 60, 5.5, 0.2)
  const { outletOffC, ...primary } = unit.save().physics.primary, { outletOffC: none, ...soundPrimary } = sound.save().physics.primary
  within(outletOffC[1], 30, 1e-6); expect(outletOffC[0]).toBe(0); expect(none).toEqual([0, 0])
  expect(primary).toEqual(soundPrimary); expect(unit.save().physics.steam).toEqual(sound.save().physics.steam)
  within(unit.read('CORE.outletTemperature'), 580, 1); expect(unit.alarms()).toEqual([title])
  // The wrong choice costs something.
  unit.order('CORE.rodsFollowB', true); unit.run(2_400)
  within(reallyC(unit), 535, 1)
}, 120_000)

// A procedure's live check takes no switch's own setting as proof: it stayed grey for this switch and for the trip until each had a reading of its own.
test('which thermometer the rods go by, and whether the trip stands, are readings a procedure can look at, and follow what is ordered', () => {
  const unit = operate(), descriptorOf = (path: string) => unit.instance.plant.graph.variables.find(variable => variable.path === path)!.descriptor
  const rods = (): ReadonlyArray<boolean> => { unit.run(1); return [unit.is('CORE.rodsOnA'), unit.is('CORE.rodsOnB')] }
  for (const reading of ['CORE.rodsOnA', 'CORE.rodsOnB', 'CORE.tripStands']) expect(descriptorOf(reading), reading).toMatchObject({ writable: false, unit: 'boolean' })
  for (const order of ['CORE.rodsFollowB', 'CORE.rodsAutomatic', 'CORE.tripOrder']) expect(descriptorOf(order).writable, order).toBe(true)
  expect(rods()).toEqual([true, false]); unit.order('CORE.rodsFollowB', true); expect(rods()).toEqual([false, true])
  // By hand they go by neither, wherever the switch between the two stands: once a step was ticked for rods that followed nothing.
  unit.order('CORE.rodsAutomatic', false); expect(rods()).toEqual([false, false]); unit.order('CORE.rodsFollowB', false); expect(rods()).toEqual([false, false])
  for (const to of [true, false]) { unit.order('CORE.tripOrder', to); unit.run(1); expect(unit.is('CORE.tripStands')).toBe(to) }
})

// What steps 1 to 3 of the procedure test. The first person who chose the wrong thermometer got green ticks to the end.
test('from the alarm on, how far each thermometer is from the assemblies tells the right one from the wrong one, and a choice changes nothing in it', () => {
  for (const [order, wrong, right] of [['CORE.outletAReadsLow', 'A', 'B'], ['CORE.outletBReadsHigh', 'B', 'A']] as const) for (const load of [57.8, 17.3]) {
    const unit = operate(), off = (name: 'A' | 'B'): number => unit.read(`CORE.outlet${name}Off`)
    unit.order('TG.loadDemand', load); unit.run(load > 50 ? 60 : 3_600); expect(Math.max(off('A'), off('B'))).toBeLessThanOrEqual(2)
    unit.order(order, true)
    while (!unit.alarms().includes(title) && unit.instance.runtime.elapsedMs() < 7_200_000) unit.run(1)
    expect(unit.alarms()).toContain(title)
    for (const onB of [wrong === 'B', right === 'B']) {
      unit.order('CORE.rodsFollowB', onB)
      for (let minute = 0; minute < 30; minute++) { unit.run(60); expect(off(right), `${order}, ${load} MW`).toBeLessThanOrEqual(2); expect(off(wrong), `${order}, ${load} MW`).toBeGreaterThan(2) }
    }
  }
}, 300_000)

/** The procedure LFR01-OUTLET by its rules alone, with nothing read that a crew does not see. It begins when the unit names it, and says which one is wrong, whether the switch was moved, and when. */
const outletProcedureWorked = (unit: Unit): { readonly wrong: 'A' | 'B' | 'neither'; readonly switched: boolean; readonly atMin: number } => {
  while (unit.procedure() !== 'LFR01-OUTLET' && unit.instance.runtime.elapsedMs() < 3_600_000) unit.run(1)
  const atMin = unit.instance.runtime.elapsedMs() / 60_000, same = (path: string): boolean => Math.abs(unit.read(path) - unit.read('CORE.outletByAssemblies')) <= 2
  const right = same('CORE.outletA') ? 'A' : same('CORE.outletB') ? 'B' : undefined
  if (right === undefined) return { wrong: 'neither', switched: false, atMin }
  const onB = right === 'B', switched = unit.is('CORE.rodsFollowB') !== onB
  if (switched) unit.order('CORE.rodsFollowB', onB)
  return { wrong: onB ? 'A' : 'B', switched, atMin }
}

// Written before the first run: each cause named rightly, the switch moved only where the rods follow the wrong one, 5.5 minutes after the event, and the lead back at 550 °C within 3 °C after a quarter of an hour. At full load with the rods on either; at the two others only on the wrong one, where there is something to do. The higher of the two stays wrong until the thermometer is changed.
test.each([['at full load', 57.8, false], ['at 30 % load', 17.3, false], ['with a lead pump stopped', 45, true]] as const)('the procedure for the two thermometers, worked by its rules alone, names the wrong one and brings the lead back to 550 °C, %s', (_, loadMw, pumpStops) => {
  for (const [order, wrong] of [['CORE.outletAReadsLow', 'A'], ['CORE.outletBReadsHigh', 'B']] as const) for (const onB of loadMw > 50 ? [false, true] : [wrong === 'B']) {
    const unit = operate()
    unit.order('TG.loadDemand', loadMw); if (pumpStops) unit.order('LP3.run', false)
    unit.order('CORE.rodsFollowB', onB); unit.run(loadMw > 50 ? 60 : 3_600)
    expect(unit.procedure()).toBeUndefined()
    const from = unit.instance.runtime.elapsedMs() / 60_000
    unit.order(order, true)
    while (unit.procedure() === undefined && unit.instance.runtime.elapsedMs() / 60_000 < from + 20) unit.run(1)
    const worked = outletProcedureWorked(unit)
    expect(worked, `${order}, rods on ${onB ? 'B' : 'A'}`).toMatchObject({ wrong, switched: onB === (wrong === 'B') }); within(worked.atMin - from, 5.5, 0.3)
    unit.run(900); within(reallyC(unit), 550, 3); expect(unit.read('CORE.outletByAssemblies')).toBe(unit.read(wrong === 'A' ? 'CORE.outletB' : 'CORE.outletA'))
    // Left alone from here on, the wrong one drifts on to its 30 °C and moves nothing.
    unit.run(1_500); within(unit.read('CORE.outletsDiffer'), 30, 0.1); within(reallyC(unit), 550, 3); expect(unit.firstCause()).toBeUndefined()
    unit.order(order, false); unit.run(60); expect(unit.procedure()).toBeUndefined(); expect(unit.alarms()).not.toContain(title)
  }
}, 600_000)

test('with moisture in the gas as well, the procedure for the gas goes first: a leak leaves less time', () => {
  const unit = operate()
  unit.order('CORE.outletAReadsLow', true); unit.run(400); expect(unit.procedure()).toBe('LFR01-OUTLET')
  unit.order('SG2.tubeLeaks', true); unit.run(600); expect(unit.alarms()).toContain('Moisture in the gas'); expect(unit.procedure()).toBe('LFR01-GAS')
  // After a trip the procedures for a unit that is shut down, whatever the two thermometers show.
  unit.order('PROT.manualTrip', true); unit.run(60); expect(unit.alarms()).toContain(title); expect(unit.procedure()).toBe('LFR01-TRIP')
}, 120_000)

test('while both are right the switch between them moves nothing', () => {
  const onA = operate(), onB = operate()
  onB.order('CORE.rodsFollowB', true)
  for (const unit of [onA, onB]) { unit.run(60); unit.order('LP3.run', false); unit.run(300) }
  expect(onB.save().physics).toEqual(onA.save().physics)
}, 60_000)

test('protection goes by the higher of the two: one that reads low delays no trip, one that reads high brings it sooner', () => {
  const low = operate()
  low.order('CORE.outletAReadsLow', true); low.run(1_800)
  // Lead pumps by hand at 70 %: 130 °C of warming become over 180, and nothing holds the power back but the rods, by hand too.
  low.order('CORE.rodsAutomatic', false); low.order('CORE.flowAutomatic', false); low.order('CORE.flowDemand', 70)
  let before = 0
  for (let second = 0; second < 600 && !low.is('CORE.tripOrder'); second++) { before = reallyC(low); low.run(1) }
  expect(low.firstCause()).toBe('Core outlet lead too hot'); within(before, 591, 3); expect(low.read('CORE.outletA')).toBeLessThan(565)
  // A turbine trip lifts the outlet to about 574 °C for a moment. Shown 30 °C too high it passes 590, and the reactor trips as well.
  const high = operate(), sound = operate()
  high.order('CORE.outletBReadsHigh', true); high.run(1_800)
  for (const unit of [high, sound]) { unit.order('TG.trip', true); unit.run(600) }
  expect(sound.is('CORE.tripOrder')).toBe(false); expect(high.is('CORE.tripOrder')).toBe(true)
}, 120_000)

test('only one of the two is wrong at a time, and one event puts either right', () => {
  const state: Record<string, boolean> = {}, read = (path: string) => state[path] ?? false
  const cause = (event: Parameters<typeof eventOrders>[1]): void => { for (const { path, value } of eventOrders(read, event, 'a session')) state[String(path)] = value as boolean }
  cause('outlet-a-low'); expect(state['CORE.outletAReadsLow']).toBe(true)
  expect(() => cause('outlet-b-high')).toThrow('Another thermometer is wrong already')
  cause('outlet-thermometer-changed'); expect(state).toEqual({ 'CORE.outletAReadsLow': false, 'CORE.outletBReadsHigh': false, 'CORE.outletASilent': false, 'CORE.outletBSilent': false })
  cause('outlet-b-high'); expect(() => cause('outlet-a-low')).toThrow('Another thermometer is wrong already')
})
