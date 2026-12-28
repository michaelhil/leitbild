import { expect, test } from 'bun:test'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// Two thermometers stand in the lead before the core: at the core inlet, and at the bottom of the cold pool. Feedwater and
// regulating rods go by one of them. The numbers and limits below were written down before the first run,
// on 25 December 2026, and reckoned by hand:
// - the rods hold at 550 °C the mean of the outlet's thermometer, which is right, and of a sum that begins at the inlet in use;
//   so the lead leaves at 550 °C less half of that one's error;
// - the feedwater brings the inlet in use towards 420 °C and ends at one of its limits: nine tenths of its share, or as
//   large a share as the lead has. The true inlet lies below the outlet by the 130 °C of a sound plant, times what the
//   feedwater's share of the lead's share has become of the sound plant's, times what a kilogram of it takes up.
// The first reckoning left out two things and missed four of the numbers, by 0.7 % of the output and by 2 to 6 °C at the inlet:
// - in the sound plant the feedwater has 1.000, 0.974 and 0.966 of the lead's share at 100, 50 and 30 % load, not 1 throughout;
//   the lead has 1.02 times the load's share at 30 %, and the load's own at the two others;
// - from lead 15 °C hotter or colder a kilogram takes up 2.5 % more or less (steam 15 °C hotter, 2.9 kJ/kg K, of 1 800 kJ/kg).
// Reckoned with them, from the sound plant's figures and those limits alone, without a run that has a fault:
//   too low, in use, 100 %: 130 x 0.900 x 1.025 = 120, inlet 445; heat 139.6 x 0.900 x 1.025 = 128.8 MW, at 41.2 % 53.1 MW
//                     50 %: 130 x 0.900 / 0.974 x 1.025 = 123, inlet 442
//                     30 %: 130 x 0.900 / 1.02 / 0.966 x 1.025 = 122, inlet 443
//   too high, chosen,  50 %: 130 x 1 / 0.974 x 0.975 = 130, inlet 405

type Unit = ReturnType<typeof operate>
const within = (value: number, expected: number, tolerance: number): void => { expect(value).toBeGreaterThanOrEqual(expected - tolerance); expect(value).toBeLessThanOrEqual(expected + tolerance) }
const reallyOut = (unit: Unit): number => unit.read('CORE.outletByAssemblies')
const reallyIn = (unit: Unit): number => unit.save().physics.primary.lead.bottomC
const low = 'CORE.inletReadsLow', high = 'COLD.bottomReadsHigh', fromBottom = 'CORE.inletFromBottom'
const megawatts = { full: 57.8, half: 28.9, third: 17.3 }

/** At a load for an hour, then a fault that has ended its drift for an hour. */
const settledWith = (loadMw: number, fault: string, bottomChosen: boolean): Unit => {
  const unit = operate()
  unit.order('TG.loadDemand', loadMw); unit.order(fromBottom, bottomChosen); if (loadMw < 50) unit.run(3_600)
  unit.order(fault, true); unit.run(1_800 + 3_600)
  return unit
}

test.each([
  ['the core inlet reads too low and is in use, at full load', megawatts.full, low, false, { outC: 565, inC: 445, mw: 53.1 }],
  ['the same at half load', megawatts.half, low, false, { outC: 565, inC: 442, mw: 28.9 }],
  ['the same at 30 %', megawatts.third, low, false, { outC: 565, inC: 443, mw: 17.3 }],
  ['the bottom of the pool reads too high and was chosen, at full load', megawatts.full, high, true, { outC: 535, inC: 408, mw: 56 }],
  ['the same at half load', megawatts.half, high, true, { outC: 535, inC: 405, mw: 28.5 }],
  ['the core inlet reads too low and the bottom of the pool is in use, at full load', megawatts.full, low, true, { outC: 550, inC: 420, mw: 57.8 }],
] as const)('%s: the plant settles where the reckoning by hand says', (_, loadMw, fault, bottomChosen, expected) => {
  const unit = settledWith(loadMw, fault, bottomChosen)
  within(reallyOut(unit), expected.outC, 2); within(reallyIn(unit), expected.inC, 2); within(unit.read('TG.electricPower'), expected.mw, 0.02 * expected.mw)
  // By itself it reaches no limit.
  expect(unit.firstCause()).toBeUndefined()
  within(unit.read('COLD.bottomTemperature') - unit.read('CORE.inletTemperature'), 30, 1e-6)
}, 300_000)

test('while both are right the switch between them moves nothing', () => {
  const inlet = operate(), bottom = operate()
  bottom.order(fromBottom, true)
  for (const unit of [inlet, bottom]) { unit.run(60); unit.order('LP3.run', false); unit.run(300) }
  expect(bottom.save().physics).toEqual(inlet.save().physics)
}, 60_000)

test('the bottom of the pool reads too high and nothing goes by it: no other reading moves', () => {
  const unit = operate(), sound = operate()
  unit.order(high, true); unit.run(2_400); sound.run(2_400)
  const { inletOffC, ...primary } = unit.save().physics.primary, { inletOffC: none, ...soundPrimary } = sound.save().physics.primary
  expect(inletOffC[0]).toBe(0); within(inletOffC[1], 30, 1e-6); expect(none).toEqual([0, 0])
  expect(primary).toEqual(soundPrimary); expect(unit.save().physics.steam).toEqual(sound.save().physics.steam)
  const moved = unit.instance.plant.graph.variables.map(({ path }) => String(path)).filter(path => unit.read(path) !== sound.read(path))
  expect(moved.sort()).toEqual(['COLD.bottomOffPool', 'COLD.bottomReadsHigh', 'COLD.bottomTemperature', 'CORE.inletsDiffer'])
}, 120_000)

// The feedwater holds the wrong one near 420 °C for as long as it has room. A tenth of it in some twenty minutes, at 0.002 for a
// degree over 100 seconds, is a reading 4 °C below 420: a perfect 420, as first reckoned, was wrong as well.
test('for the first twenty minutes the wrong reading stands within 5 °C of 420, and the right one climbs away from it', () => {
  const unit = operate()
  unit.order(low, true)
  for (let minute = 1; minute <= 20; minute++) { unit.run(60); within(unit.read('CORE.inletTemperature'), 420, 5) }
  expect(unit.read('COLD.bottomTemperature')).toBeGreaterThan(435)
}, 60_000)

const title = 'Core inlet and pool bottom differ', procedure = 'LFR01-INLET'
/** The procedure LFR01-INLET by its rules alone, with nothing read that a crew does not see. It begins when the unit names it. */
const worked = (unit: Unit, turbineTrippedS = Number.POSITIVE_INFINITY): { readonly wrong: 'core inlet' | 'bottom of the pool' | 'not clear'; readonly switched: boolean; readonly alarmMin: number } => {
  const from = unit.instance.runtime.elapsedMs()
  while (unit.procedure() !== procedure && unit.instance.runtime.elapsedMs() < from + 1_200_000) unit.run(1)
  const waited = unit.instance.runtime.elapsedMs() - from, alarmMin = waited / 60_000
  if (turbineTrippedS + waited / 1_000 < 600) unit.run(600 - turbineTrippedS - waited / 1_000)
  for (let look = 0; look < 4; look++) {
    const inlet = unit.read('CORE.inletOffPool') <= 4, bottom = unit.read('COLD.bottomOffPool') <= 4
    if (inlet !== bottom) {
      const switched = unit.is(fromBottom) !== bottom
      if (switched) unit.order(fromBottom, bottom)
      return { wrong: bottom ? 'core inlet' : 'bottom of the pool', switched, alarmMin }
    }
    unit.run(300)
  }
  return { wrong: 'not clear', switched: false, alarmMin }
}

// Written before the first run: each cause named rightly, the switch moved only where the wrong one is in use, the alarm 5.5
// minutes after the event, and the lead back at 550 °C within 3 °C after a quarter of an hour, there to stay.
test.each([['at full load', megawatts.full, false], ['at half load', megawatts.half, false], ['at 30 % load', megawatts.third, false], ['with a lead pump stopped', 45, true]] as const)('the procedure for the two thermometers before the core, worked by its rules alone, names the wrong one and brings the lead back to 550 °C, %s', (_, loadMw, pumpStops) => {
  for (const [fault, wrong] of [[low, 'core inlet'], [high, 'bottom of the pool']] as const) for (const bottomChosen of loadMw > 50 ? [false, true] : [wrong === 'bottom of the pool']) {
    const unit = operate(), where = `${fault}, ${bottomChosen ? 'bottom' : 'inlet'} in use`
    unit.order('TG.loadDemand', loadMw); if (pumpStops) unit.order('LP3.run', false)
    unit.order(fromBottom, bottomChosen); unit.run(loadMw > 50 ? 60 : 3_600); expect(unit.procedure(), where).toBeUndefined()
    unit.order(fault, true)
    const did = worked(unit)
    expect(did, where).toMatchObject({ wrong, switched: bottomChosen === (wrong === 'bottom of the pool') }); within(did.alarmMin, 5.5, 0.2)
    unit.run(900)
    // Left alone from here on, the wrong one drifts on to its 30 °C and moves nothing.
    for (let minute = 0; minute < 30; minute++) { within(reallyOut(unit), 550, 3); unit.run(60) }
    within(unit.read('CORE.inletsDiffer'), 30, 0.1); expect(unit.is('CORE.inletInUse')).toBe(wrong !== 'core inlet'); expect(unit.is('COLD.bottomInUse')).toBe(wrong === 'core inlet'); expect(unit.firstCause()).toBeUndefined()
    unit.order(fault, false); unit.run(60); expect(unit.procedure()).toBeUndefined(); expect(unit.alarms()).not.toContain(title)
  }
}, 600_000)

// The bottom of the pool follows the pool minutes later, and for that time the wrong one can be the nearer: so the ten minutes.
test('a turbine trip in the middle of it leads the procedure to no wrong choice', () => {
  for (const [fault, wrong] of [[low, 'core inlet'], [high, 'bottom of the pool']] as const) for (const tripAtS of [120, 330, 480]) {
    const unit = operate(); unit.order(fault, true); unit.run(tripAtS); unit.order('TG.trip', true)
    expect(worked(unit, 0).wrong, `${fault}, turbine trip after ${tripAtS} s`).toBe(wrong); expect(unit.firstCause()).toBeUndefined()
  }
}, 120_000)

test('with the wrong one in use for an hour, a turbine trip brings the outlet close to the reactor trip and the cladding past its alarm', () => {
  const unit = operate(); unit.order(low, true); unit.run(5_400); unit.order('TG.trip', true)
  let outletC = 0, claddingC = 0
  unit.run(1_800, () => { outletC = Math.max(outletC, reallyOut(unit)); claddingC = Math.max(claddingC, unit.read('CORE.claddingTemperature')) })
  // By hand: a sound plant's outlet rises by 24 °C to 574, and this one starts at 565.
  within(outletC, 589, 2); expect(claddingC).toBeGreaterThan(600)
}, 120_000)

test('by hand, feedwater and rods go by neither, and after a trip nothing does', () => {
  const unit = operate(), used = (): ReadonlyArray<boolean> => { unit.run(1); return [unit.is('CORE.inletInUse'), unit.is('COLD.bottomInUse')] }
  expect(used()).toEqual([true, false]); unit.order(fromBottom, true); expect(used()).toEqual([false, true])
  unit.order('CORE.rodsAutomatic', false); expect(used()).toEqual([false, true]); unit.order('FP.feedAutomatic', false); expect(used()).toEqual([false, false])
  const wrong = operate(), sound = operate()
  for (const one of [wrong, sound]) { one.order('PROT.manualTrip', true); one.run(60) }
  wrong.order(low, true)
  for (const one of [wrong, sound]) one.run(3_600)
  const { inletOffC: _off, ...lead } = wrong.save().physics.primary, { inletOffC: _none, ...soundLead } = sound.save().physics.primary
  expect(lead).toEqual(soundLead); expect(wrong.save().physics.steam).toEqual(sound.save().physics.steam); expect(wrong.procedure()).toBe('LFR01-TRIP')
}, 120_000)

test('only one thermometer is wrong at a time, only at power, and one event puts either right', () => {
  const state: Record<string, boolean> = {}, read = (path: string) => state[path] ?? false
  const cause = (event: Parameters<typeof eventOrders>[1]): void => { for (const { path, value } of eventOrders(read, event, 'a session')) state[String(path)] = value as boolean }
  cause('core-inlet-low'); expect(state).toEqual({ [low]: true })
  for (const other of ['pool-bottom-high', 'outlet-a-low', 'outlet-b-high'] as const) expect(() => cause(other), other).toThrow('Another thermometer is wrong already')
  cause('inlet-thermometer-changed'); expect(state).toEqual({ [low]: false, [high]: false, 'CORE.inletSilent': false, 'COLD.bottomSilent': false })
  cause('pool-bottom-high'); expect(() => cause('core-inlet-low')).toThrow('Another thermometer is wrong already'); cause('inlet-thermometer-changed')
  for (const stage of ['CORE.shutDown', 'CORE.starting']) {
    state[stage] = true
    for (const event of ['core-inlet-low', 'pool-bottom-high'] as const) expect(() => cause(event), stage).toThrow('The unit is not at power')
    state[stage] = false
  }
})
