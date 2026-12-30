import { expect, test } from 'bun:test'
import { repairs } from '../src/engines/lead-plant/laws/plant/repairs.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrControls, lfrEvents } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { startingOrders } from '../src/engines/lead-plant/laws/sim/physics/plant.ts'
import { unitSaveSchema } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { at, operate, plant } from './fixtures/lfr-1-operate.ts'

// People sent out from the desk (plant/repairs.ts): what can be ordered, when it is taken, and that it ends as the instructor's
// way back does. The faults themselves stand in lfr-1-faults.test.ts.

const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }


type Unit = ReturnType<typeof operate>
const repair = (id: typeof repairs[number]['id']) => repairs.find(one => one.id === id)!
/** A save as a file keeps it, and the unit that goes on from it. */
const kept = (unit: Unit): Unit => operate(unitSaveSchema.parse(JSON.parse(JSON.stringify(unit.save()))))
/** Sends the people, and holds them to their time: wrong until the last second, right after it. */
const mends = (unit: Unit, id: typeof repairs[number]['id'], look: (unit: Unit) => void = () => {}): Unit => {
  const { order, left, minutes, faults } = repair(id), wrong = faults.filter(path => unit.is(path))
  expect(wrong.length, id).toBeGreaterThan(0)
  unit.order(order, true)
  // Pressed twice before the plant takes it in, and again while they work: one team goes.
  expect(() => unit.order(order, true), id).toThrow(`People are at it already, about ${valueOf(minutes)} min left`)
  unit.run(1)
  expect(unit.read(left), id).toBe(valueOf(minutes))
  unit.run(60 * valueOf(minutes) / 2)
  expect(() => unit.order(order, true), id).toThrow(`People are at it already, about ${Math.ceil(valueOf(minutes) / 2)} min left`)
  // Kept and taken up again in the middle of the work, it ends at the same second.
  const on = kept(unit)
  on.run(60 * valueOf(minutes) / 2 - 2)
  expect(on.read(left), id).toBe(1)
  for (const path of wrong) expect(on.is(path), path).toBe(true)
  look(on)
  on.run(2)
  expect(on.read(left), id).toBe(0)
  for (const path of faults) expect(on.is(path), path).toBe(false)
  return on
}

test('every piece of work that can be ordered is a pushbutton of the part that has the fault, takes the time the values give, and ends as the instructor\'s way back does', () => {
  expect(repairs.map(({ order }) => order).sort()).toEqual(lfrControls.filter(control => control.form === 'press' && !control.trips && !/^(?:DG[AB]|GCB)\./u.test(control.path)).map(({ path }) => path).sort())
  for (const { id, order, left, minutes, faults, back } of repairs) {
    const part = order.slice(0, order.indexOf('.')), control = lfrControls.find(({ path }) => path === order)!
    expect(control.at, id).toContain(part); expect(left.startsWith(`${part}.minutesTo`), id).toBe(true); expect(control, id).toMatchObject({ left })
    expect(startingOrders[order], id).toBe(false)
    expect(valueOf(minutes), id).toBeGreaterThan(0)
    // What the people set right is what the event sets right, no more and no less; the bottles have no fault and no event.
    expect(back === undefined ? [] : eventOrders(() => false, back, ''), id).toEqual(faults.map(path => ({ path, value: false })) as never)
    expect(lfrEvents.filter(event => 'back' in event && event.back === back).length > 0, id).toBe(back !== undefined)
  }
  // The fourth is the steam valve that does not shut, 30 minutes (steamValveFreedMin).
  expect([30, 15, 20, 30, 60, 20, 45, 60, 60, 30, 20, 20, 20]).toEqual(repairs.map(({ minutes }) => valueOf(minutes)))
})

test('with nothing to read that asks for it nobody is sent, and the answer is the same whether or not an instructor has just let it go wrong', () => {
  const said: Readonly<Record<typeof repairs[number]['id'], RegExp>> = {
    argonSupply: /^Argon flows to the vessel: the supply is not lost, and there is nothing to mend$/u, argonBottles: /^The bottles still hold (?:99|100) % of their argon\. They are changed at 80 % or less$/u,
    moistureMeter: /^Moisture in the gas is not above 100 ppm: nothing says that the meter is off$/u, steamValve: /^No steam valve that was told to shut stands open: nothing says that one sticks$/u,
    seal: /^Nitrogen in the gas is not above 300 ppm: nothing says that a seal leaks$/u,
    oxygenSensor: /^The four oxygen sensors agree: nothing says that one is off$/u, seaIntake: /^No sea pump stands while its bus has power: nothing says that the intake is blocked$/u,
    seaPump: /^No sea pump stands while its bus has power: nothing says that a pump has failed$/u, condensatePump: /^No condensate pump that is wanted stands while its bus has power: nothing says that one has failed$/u,
    makeUpPump: /^The make-up pump does not stand while it is wanted: nothing says that it has failed$/u, makeUpTank: /^The tank of make-up water still holds (?:99|100) %\. It is filled at 80 % or less$/u,
    outletThermometer: /^Both thermometers at the core outlet give a reading, and they are no more than 5 °C apart: nothing says that one is wrong$/u,
    inletThermometer: /^The thermometers at the core inlet and at the bottom of the pool give a reading, and they are no more than 5 °C apart: nothing says that one is wrong$/u,
  }
  const unit = operate()
  unit.run(5)
  for (const { id, order } of repairs) expect(() => unit.order(order, true), id).toThrow(said[id])
  // What does not show yet: a seal that has leaked for seconds, a meter and a thermometer that have only begun to drift.
  for (const path of ['OX.airLeak', 'VESSEL.moistureDrifts', 'CORE.outletAReadsLow']) unit.order(path, true)
  unit.run(5)
  for (const id of ['seal', 'moistureMeter', 'outletThermometer'] as const) expect(() => unit.order(repair(id).order, true), id).toThrow(said[id])
  // And what an instructor has let go wrong this moment, before the plant has taken a step with it: no answer tells it.
  const fresh = operate()
  fresh.run(5)
  for (const { id, order, faults } of repairs) {
    for (const path of faults) fresh.order(path, true)
    expect(() => fresh.order(order, true), id).toThrow(said[id])
  }
  for (const { left } of repairs) expect(unit.read(left), left).toBe(0)
})

test('argon supply, seal, oxygen sensor and moisture meter go wrong at once: people sent to each mend it in its own time, and until then it stays as bad as it was', () => {
  let unit = operate()
  for (const path of ['VESSEL.argonLost', 'OX.airLeak', 'OX.sensorDrifts', 'VESSEL.moistureDrifts']) unit.order(path, true)
  // The nitrogen of a litre of air a minute is at its alarm after about five minutes; the meter is over its own after two.
  unit.run(420)
  expect(unit.alarms()).toEqual(expect.arrayContaining(['Argon supply lost', 'Air gets into the gas', 'Moisture in the gas']))
  expect(unit.is('OX.sensorsApart')).toBe(true)
  // The longest first, so that each ends alone.
  unit.order(repair('seal').order, true); unit.run(1)
  unit = mends(unit, 'oxygenSensor', on => expect(on.is('OX.sensorsApart')).toBe(true))
  expect(unit.is('OX.sensorsApart')).toBe(false)
  unit = mends(unit, 'moistureMeter', on => expect(on.read('VESSEL.moisture')).toBeGreaterThan(valueOf('moistureUrgentPpm')))
  unit.run(60)
  expect(unit.read('VESSEL.moisture')).toBeLessThan(valueOf('moistureAlarmPpm'))
  // The seal: 60 minutes from its order, of which 40 and a second are gone. Air went on getting in all the time.
  expect(unit.read('OX.minutesToSeal')).toBe(19); expect(unit.is('OX.airLeak')).toBe(true)
  const ppm = unit.read('VESSEL.nitrogen')
  unit.run(60 * 19 + 5)
  expect(unit.read('OX.minutesToSeal')).toBe(0); expect(unit.is('OX.airLeak')).toBe(false)
  expect(unit.read('VESSEL.nitrogen')).toBeGreaterThan(ppm + 600)
  // The argon supply last. An instructor who takes the fault back meanwhile ends the work at once.
  unit.order(repair('argonSupply').order, true); unit.run(125)
  expect(unit.read('VESSEL.minutesToArgonSupply')).toBe(28); expect(unit.alarms()).toContain('Argon supply lost')
  for (const { path, value } of eventOrders(path => unit.is(path), 'argon-back', '')) unit.order(path, value)
  unit.run(1)
  expect(unit.read('VESSEL.minutesToArgonSupply')).toBe(0); expect(unit.is('VESSEL.argonLost')).toBe(false)
  // Lost again, it is ordered again and takes the whole time.
  unit.order('VESSEL.argonLost', true); unit.run(10)
  unit = mends(unit, 'argonSupply', on => expect(on.alarms()).toContain('Argon supply lost'))
  unit.run(10)
  expect(unit.alarms()).not.toContain('Argon supply lost')
  expect(unit.firstCause()).toBeUndefined()
}, 120_000)

test('a thermometer at the core outlet and one before the core read wrong, each in a unit of its own: changed in twenty minutes, and both of the pair show what is there again', () => {
  for (const [fault, id, differ] of [['CORE.outletAReadsLow', 'outletThermometer', 'CORE.outletsDiffer'], ['CORE.inletReadsLow', 'inletThermometer', 'CORE.inletsDiffer']] as const) {
    const unit = operate()
    unit.order(fault, true)
    unit.run(60 * (valueOf('thermometersDifferC') + 1))
    const on = mends(unit, id, still => expect(still.read(differ), id).toBeGreaterThan(20))
    expect(on.read(differ), id).toBeLessThan(1)
    expect(on.firstCause(), id).toBeUndefined()
  }
  // One that gives no reading is changed the same way.
  const silent = operate()
  silent.order('CORE.outletBSilent', true); silent.run(5)
  expect(silent.is('CORE.measuredAtB')).toBe(false)
  silent.order(repair('outletThermometer').order, true); silent.run(60 * valueOf('thermometerChangedMin') + 2)
  expect(silent.is('CORE.outletBSilent')).toBe(false); expect(silent.is('CORE.measuredAtB')).toBe(true)
}, 120_000)

test('the sea water intake is blocked: the unit trips as before, the intake is cleared in 45 minutes, and the sea pumps run again', () => {
  const unit = operate()
  unit.order('COND.seaWaterLost', true); unit.run(5)
  const on = mends(unit, 'seaIntake', still => expect(still.alarms()).toEqual(expect.arrayContaining(['Sea pump A stopped', 'Sea pump B stopped'])))
  expect(on.firstCause()).toBe('Condenser vacuum lost')
  on.run(10)
  expect(on.is('SP.aStands')).toBe(false); expect(on.is('SP.bStands')).toBe(false); expect(on.read('SP.running')).toBe(2)
  // With both buses dead the pumps stand too, and nobody is sent to an intake that is clear.
  const dark = operate()
  for (const path of ['GRID.lost', 'DGA.fails', 'DGB.fails']) dark.order(path, true)
  dark.run(30)
  expect(dark.is('SP.aStands') && dark.is('SP.bStands')).toBe(true)
  expect(() => dark.order(repair('seaIntake').order, true)).toThrow(/^No sea pump stands while its bus has power/u)
}, 120_000)

test('argon bottles are changed at 80 % or less of the store, also when they are empty: after 15 minutes the store is full, and its alarm is over', () => {
  const withStore = (kg: number): Unit => {
    const save = structuredClone(operate().save()) as { physics: { primary: { gas: { storeKg: number } } } }
    save.physics.primary.gas.storeKg = kg
    return operate(unitSaveSchema.parse(save))
  }
  const most = withStore(valueOf('argonStoreKg') * valueOf('argonBottlesFullPercent') / 100 + 5)
  most.run(2)
  expect(() => most.order(repair('argonBottles').order, true)).toThrow('The bottles still hold 81 % of their argon. They are changed at 80 % or less')
  for (const kg of [90, 0]) {
    const unit = withStore(kg)
    unit.run(10)
    expect(unit.alarms(), `${kg} kg`).toContain('Little argon left')
    unit.order(repair('argonBottles').order, true)
    unit.run(60 * valueOf('argonBottlesChangedMin') - 2)
    expect(unit.read('VESSEL.minutesToBottles')).toBe(1); expect(unit.read('VESSEL.argonStore')).toBeLessThanOrEqual(kg)
    unit.run(10)
    expect(unit.read('VESSEL.minutesToBottles')).toBe(0); expect(unit.read('VESSEL.argonStore')).toBeGreaterThan(valueOf('argonStoreKg') - 1)
    expect(unit.alarms(), `${kg} kg`).not.toContain('Little argon left')
    expect(() => unit.order(repair('argonBottles').order, true)).toThrow(/^The bottles still hold (?:99|100) %/u)
  }
}, 120_000)

test('at full power for ten minutes nobody is out, and no order of this kind stands', () => {
  const unit = operate()
  unit.run(600, () => { for (const { order, left } of repairs) { expect(unit.read(left), left).toBe(0); expect(unit.is(order), order).toBe(false) } })
})
