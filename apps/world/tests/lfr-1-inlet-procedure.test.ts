import { expect, test } from 'bun:test'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// The procedure for the two thermometers in the lead before the core, worked by its rules alone, and what a trip makes of a wrong
// one. Where the plant settles with a wrong one, with the reckoning by hand, stands in lfr-1-inlet.test.ts.

type Unit = ReturnType<typeof operate>
const within = (value: number, expected: number, tolerance: number): void => { expect(value).toBeGreaterThanOrEqual(expected - tolerance); expect(value).toBeLessThanOrEqual(expected + tolerance) }
const reallyOut = (unit: Unit): number => unit.read('CORE.outletByAssemblies')
const low = 'CORE.inletReadsLow', high = 'COLD.bottomReadsHigh', fromBottom = 'CORE.inletFromBottom'
const megawatts = { full: 57.8, half: 28.9, third: 17.3 }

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
