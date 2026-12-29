import { expect, test } from 'bun:test'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { gasMpa, startGas, stepGas, tankPa, type CoverGas, type GasTask } from '../src/engines/lead-plant/laws/sim/physics/cover-gas.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// The gas over the lead where its calculation once ended or told nothing: gas pulled under the air outside, hydrogen that stayed
// for weeks, and a relief tank that boils. Every number was reckoned by hand before the first run, with the gas of full power:
// 31 m³ at 1.05 bar and 500 °C, 506 mol, and 0.124 mol/s through the cleaning line.

type Unit = ReturnType<typeof operate>
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
const cause = (unit: Unit, event: 'vessel-leaks' | 'argon-lost' | 'argon-back'): void => { for (const { path, value } of eventOrders(path => unit.is(path), event, 'x')) unit.order(path, value) }
const feedByHand = (unit: Unit, percent: number): void => { unit.order('FP.feedAutomatic', false); unit.run(1); unit.order('FP.feedDemand', percent) }
const gasOf = (unit: Unit): CoverGas => unit.save().physics.primary.gas
/** The air outside, and where the seals of the lid lift, Pa. */
const outside = 101_300, lifts = outside - 1_000 * valueOf('lidLiftsKpa')
const low = 'Gas pressure low', airTold = 'Air gets into the gas'

// --- Gas under the air outside

test('the vessel leaks and the argon supply is lost at full power, and nobody acts: air is drawn in at the lid, the gas stays some kPa under the air outside, and the calculation goes on', () => {
  const unit = operate()
  unit.run(60); cause(unit, 'vessel-leaks'); cause(unit, 'argon-lost')
  let second = 0, lowest = Infinity, liftS = 0, toldS = 0, tripS = 0, atTenMinutes = 0
  // An hour and a half: before, the calculation ended after 21 minutes, with the gas at 0.80 bar.
  unit.run(5_400, () => {
    second++
    const pa = unit.read('VESSEL.coverGasPressure')
    lowest = Math.min(lowest, pa)
    if (liftS === 0 && pa < lifts) liftS = second
    if (toldS === 0 && unit.alarms().includes(airTold)) toldS = second
    if (tripS === 0 && unit.is('CORE.tripOrder')) tripS = second
    if (second === 600) atTenMinutes = pa
  })
  // The lead leaves 0.52 m³ of room a minute. From 1.05 bar down to the 0.993 at which the seals lift the gas needs 5.7 % more room, 1.78 m³: 3.4 minutes.
  within(liftS / 60, 3.4, 0.5)
  // From then on air is drawn in. 300 ppm of nitrogen are 0.15 mol, there within seconds; the meter lags half a minute, and the alarm waits 5 s.
  // Before the seals lift they leak inward as little as outward, 0.0004 mol/s at most: that would need eight minutes for it.
  expect(toldS).toBeGreaterThan(liftS); expect(toldS - liftS).toBeLessThan(120)
  // 0.52 m³ a minute of gas at 1 bar and 500 °C are 0.137 mol/s. Only the nitrogen of the air stays, 78 %, so 0.175 mol/s of air are drawn in, and
  // the lid lets in 4 mol/s for each bar: 0.044 bar under the 0.993, 94.9 kPa. After ten minutes the leak runs at nine tenths: 95.3 kPa.
  within(atTenMinutes / 1_000, 95.3, 0.6)
  // The level trips the reactor after 23 minutes, as with argon. Then gas and lead cool, which takes up to 0.05 mol/s more for a while,
  // 0.065 mol/s of air: 1.6 kPa lower, with the leak at seven tenths by then: 99.3 - 3.1 - 1.6 = 94.6 kPa. Nowhere more than 8 kPa under the air outside.
  within(tripS / 60, 23, 3); expect(unit.firstCause()).toBe('Lead level too low')
  within(lowest / 1_000, 94.6, 1); expect(lowest).toBeGreaterThan(outside - 8_000)
  // In the end 178 t of lead stand outside the wall and leave 17 m³: 48.3 m³ of gas at 0.993 bar, and at some 420 °C with the lead near 430, hold 832 mol.
  // 506 were argon: 326 mol of nitrogen, 39 % of the gas, from 418 mol of air, 12.1 kg. A quarter of that by weight is oxygen, and all of it went into the lead.
  within(gasOf(unit).airKg, 12.1, 1.5); within(unit.read('VESSEL.nitrogen') / 1e4, 39, 4)
  // The lead still cools, by about half a degree a minute as after any trip: 0.07 % of the gas a minute and a little room, 0.012 mol/s, 0.015 mol/s of air.
  // So the gas ends 0.4 kPa under the point where the seals lift.
  within(unit.read('VESSEL.coverGasPressure') / 1_000, 98.9, 0.4)
  // What a person sees of it: the pressure and its alarm under the leak's, nitrogen, and what 2.8 kg of oxygen do to 1,330 t of lead that want 13 g.
  for (const title of [low, 'Argon supply lost', airTold, 'Too much oxygen in the lead', 'Slag in the lead']) expect(unit.alarms()).toContain(title)
  expect(unit.read('OX.oxygen')).toBeGreaterThan(50)

  // The argon is back: 10 g/s are 0.25 mol/s, and to the air outside 2.4 % of 832 mol are missing, 20 mol: 80 s. Over it no more air comes.
  cause(unit, 'argon-back'); unit.run(120)
  expect(unit.read('VESSEL.coverGasPressure')).toBeGreaterThan(outside)
  const drawn = gasOf(unit).airKg
  // The supply shuts at 1.03 bar: half shut at 1.015, it brings the 6 mol to 1.02 bar within a minute, and the alarm of low gas pressure goes.
  unit.run(480)
  expect(unit.read('VESSEL.coverGasPressure')).toBeGreaterThan(102_000); expect(unit.alarms()).not.toContain(low); expect(gasOf(unit).airKg).toBe(drawn)
}, 120_000)

test('no other way takes the gas far under the air outside: without argon, a trip and the fastest cooling by hand, alone and with a vessel that leaks', () => {
  // A trip with all feedwater cools gas and lead by up to 5 °C a minute. Of 773 K that is 0.65 % of the gas a minute; the lead shrinks by 0.076 m³ a minute, 0.25 % of the
  // gas's room: together 0.9 % of 506 mol a minute, 0.076 mol/s, 0.1 mol/s of air, 2.4 kPa under the 2 kPa at which the seals lift. So less than 5 kPa under the air outside,
  // and with the leak's 4.4 kPa at the same time less than 10.
  for (const [leaks, underPa] of [[false, 5_000], [true, 10_000]] as const) {
    const unit = operate()
    unit.run(60); cause(unit, 'argon-lost'); if (leaks) cause(unit, 'vessel-leaks')
    unit.order('PROT.manualTrip', true); unit.run(5); feedByHand(unit, 100)
    let lowest = Infinity
    unit.run(1_800, () => { lowest = Math.min(lowest, unit.read('VESSEL.coverGasPressure')) })
    expect(lowest, leaks ? 'with a leak' : 'tight').toBeLessThan(lifts); expect(lowest, leaks ? 'with a leak' : 'tight').toBeGreaterThan(outside - underPa)
    expect(unit.alarms()).toContain(low); expect(unit.alarms()).toContain(airTold)
  }
}, 120_000)

test('air drawn in at the lid runs alike to the last bit twice, and from a save read again on the way', () => {
  const run = (unit: Unit, seconds: number): Unit => { unit.run(seconds); return unit }
  const begin = (): Unit => { const unit = operate(); unit.run(30); cause(unit, 'vessel-leaks'); cause(unit, 'argon-lost'); return unit }
  const one = run(begin(), 600), other = run(begin(), 240)
  expect(gasOf(one).airKg).toBeGreaterThan(1)
  const again = run(operate(JSON.parse(JSON.stringify(other.save()))), 360)
  expect(again.save()).toEqual(one.save())
  expect(run(begin(), 600).save()).toEqual(one.save())
}, 120_000)

// --- Hydrogen, and the bed that burns it

const atFullPower: GasTask = { hotC: 550, coldC: 468, meanLeadC: valueOf('fullPowerMeanLeadC'), steamKgPerS: 0, argonLost: false, airLeak: false, blownKgPerS: 0, blownKw: 0, hydrogen: false, moistureDrifts: false }
/** Runs the gas alone, in the steps of the plant, until it is so or for as long as that; tells the hours. */
const runGas = (from: CoverGas, task: GasTask, atMostH: number, until: (gas: CoverGas) => boolean = () => false): { readonly gas: CoverGas; readonly hours: number } => {
  let gas = from, step = 0
  for (; step < atMostH * 36_000 && !until(gas); step++) gas = stepGas(gas, task, 0.1)
  return { gas, hours: step / 36_000 }
}

test('hydrogen sent through the lead is burnt out of the gas in hours: under 10 ppm nine hours after the longest run, where it took nine weeks', () => {
  // The lance brings 0.124 mol/s with 3 % of hydrogen, 0.00372 mol/s. The vent carries the same 0.124 mol/s off, and the bed burns the hydrogen of another 0.124:
  // it settles at 0.00372 / 0.249 = 1.5 %, 14,950 ppm, however long the run. Before, with the vent alone, at 3 %.
  const run = runGas(startGas(550, 468), { ...atFullPower, hydrogen: true }, 12).gas
  within(run.hydrogenPpm, 14_950, 750)
  // Switched off, the vent shuts at 1.07 bar, with 515 mol in the gas. They pass the bed at 0.124 mol/s: a factor e in 69 minutes. Down to 10 ppm, 5 over the usual 5,
  // it is ln(14,945 / 5) = 8.0 times that: 9.2 hours. Before: only the 0.00083 mol/s of the seals carried it off, a factor e in a week, and 62 days were measured.
  const after = runGas(run, atFullPower, 24, gas => gas.hydrogenPpm < 10)
  within(after.hours, 9.2, 0.5)
  // What the alarms and the procedure say: for so many hours hydrogen tells nothing of a tube.
  expect(valueOf('hydrogenSignBackH')).toBeGreaterThanOrEqual(after.hours); expect(valueOf('hydrogenSignBackH')).toBeLessThan(after.hours + 1.5)
  // And left alone it stands at its usual 5 ppm, with the bed as without.
  within(runGas(after.gas, atFullPower, 12).gas.hydrogenPpm, 5, 0.1); within(runGas(startGas(550, 468), atFullPower, 12).gas.hydrogenPpm, 5, 0.05)
})

test('hydrogen from a leaking tube still rises and stands while the leak lasts, and is gone some hours after it', () => {
  // A steady 10 mg/s of steam, 5.56e-4 mol/s: 99 parts stay steam, which the dryer holds at 20 + 5.5e-4 / 0.124 = 4,455 ppm, and one part becomes
  // hydrogen, which the bed holds at 5 + 5.56e-6 / 0.124 = 49.8 ppm. So hydrogen stands at 5 ppm and a hundredth of the moisture: over 10 ppm from 520 ppm of moisture on.
  const leak = { ...atFullPower, steamKgPerS: 10e-6 }, sixHours = runGas(startGas(550, 468), leak, 6).gas, twelve = runGas(sixHours, leak, 6).gas
  within(sixHours.moisturePpm, 4_455, 225); within(sixHours.hydrogenPpm, 49.8, 2.5)
  within(twelve.hydrogenPpm, sixHours.hydrogenPpm, 0.5); expect(twelve.hydrogenPpm).toBeGreaterThan(10)
  // The leak isolated: 44.8 ppm over the usual fall to 5 over it in ln(44.8 / 5) = 2.2 times 68 minutes, 2.5 hours. Then hydrogen can tell the next leak.
  within(runGas(twelve, atFullPower, 12, gas => gas.hydrogenPpm < 10).hours, 2.5, 0.3)
})

test('an hour of hydrogen through the lead on the whole plant: no alarm, 1.2 % of hydrogen in the gas, and less than half of it an hour later', () => {
  const unit = operate()
  unit.run(5); expect(unit.read('OX.hoursSinceHydrogen')).toBe(99)
  unit.order('OX.hydrogen', true); unit.run(3_600); expect(unit.read('OX.hoursSinceHydrogen')).toBe(0)
  // With the lance on, 528 mol at 1.094 bar are passed by 0.249 mol/s: a factor e in 35 minutes. After an hour 1 - exp(-60 / 35.3) = 0.82 of 14,950 ppm: 12,200.
  within(unit.read('VESSEL.hydrogen'), 12_200, 1_200); expect(unit.alarms()).toEqual([])
  unit.order('OX.hydrogen', false); unit.run(3_600)
  // An hour of the bed alone, a factor e in 69 minutes: exp(-60 / 69) = 0.42 of it is left, 5,100 ppm.
  within(unit.read('VESSEL.hydrogen'), 5_100, 500); expect(unit.alarms()).toEqual([])
  // The card counts the hours, so that nobody has to have been there: for ten of them hydrogen tells nothing of a tube.
  within(unit.read('OX.hoursSinceHydrogen'), 1, 0.01)
}, 120_000)

// --- A relief tank that boils

test('a tank that boils condenses no more: its steam blows off to the air through its vent and takes water with it, down to the ends of the pipes; the gas over the lead stands higher for it, and the calculation goes on', () => {
  // One whole tube that nobody isolates, 1.8 kg/s of steam, with the first disc open. The water takes 1,571 MJ from 25 to 100 °C, and a kilogram of steam of 500 °C
  // gives about 2,940 kJ on the way: 535 kg of it, in 5 minutes. Then the tank holds 5,535 kg at 100 °C: before, the calculation ended at 95 °C.
  const flood = { ...atFullPower, steamKgPerS: 1.8 }, open: CoverGas = { ...startGas(550, 468), discsBurst: [true, false] }
  const boiling = runGas(open, flood, 1, gas => gas.tank.waterC > valueOf('reliefTankBoilsC') - 0.001)
  within(boiling.hours * 60, 5, 0.6)
  // From here on the heat of the steam boils water away. A kilogram gives 760 kJ as it cools from 500 to 100 °C, and a kilogram of boiling water takes 2,272 kJ:
  // 0.33 kg for each kilogram of steam, 0.6 kg/s. After half an hour 1,085 kg are gone, and 4,450 kg are left.
  const half = runGas(boiling.gas, flood, 0.5).gas
  // Between two steps the room takes a millionth of a degree from it.
  within(half.tank.waterC, valueOf('reliefTankBoilsC'), 0.001); within(half.tank.waterKg, 4_450, 60)
  // 1.8 kg/s of steam of 100 °C through the tank's vent, 0.25 m wide with ten heads of loss, take 11 kPa. Now 2.4 kg/s leave, which takes (2.4 / 1.8)² as much:
  // 20 kPa over the air outside, 121 kPa in the tank.
  within(tankPa(half.tank) / 1_000, 121, 2.5)
  // The gas over the lead stands over that by the water over the pipe's end, 6 kPa with all 1,900 kg there and 4.3 kPa with the 1,350 kg that are left,
  // and by the pipe's own loss, 10 kPa for steam of 500 °C: 1.35 bar. Under the second disc at 1.71 bar, and far under the 2.5 bar that the lid holds.
  within(10 * gasMpa(half, atFullPower.meanLeadC), 1.35, 0.03); expect(half.discsBurst).toEqual([true, false])
  // The 2,435 kg that stood over the ends of the pipes are gone 67 minutes after the tank began to boil (reliefTankLowPercent). No more goes: the steam passes.
  const free = runGas(boiling.gas, flood, 2, gas => gas.tank.waterKg <= 1_000 * (valueOf('reliefWaterM3') - valueOf('reliefWaterOverPipesM3')))
  within(free.hours * 60, 67, 5)
  const { gas } = runGas(free.gas, flood, 2 - free.hours)
  within(gas.tank.waterKg, 3_100, 0.001); within(gas.tank.waterC, valueOf('reliefTankBoilsC'), 0.001)
  // Only the 1.8 kg/s that come leave now: 11 kPa over the air outside, 112.4 kPa in the tank, and no water over the pipe's end: 1.22 bar over the lead.
  within(tankPa(gas.tank) / 1_000, 112.4, 1.5)
  within(10 * gasMpa(gas, atFullPower.meanLeadC), 1.22, 0.03); expect(gas.discsBurst).toEqual([true, false]); expect(gas.lidKg).toBe(0)
  // The leak ends: nothing more blows off, the tank is back at the pressure of the room within a minute, and only the room cools its water.
  const ended = runGas(gas, atFullPower, 1).gas
  // No water stands over the pipe's end to hold the gas back, so it falls from 1.22 bar to the room's 1.013, not to 1.07: 31 m³ give off 100 mol, nearly all steam, 1.5 to 2.1 kg.
  // (Reckoned anew after the first run: the line before this one said 1.07 bar and 1.3 kg, which forgot that the water over the pipe is gone. That run gave 2.2 kg.)
  // After that the argon supply, open below 1.03 bar, blows on through the open disc and takes steam of the gas with it: 0.14 mol/s at most, 4 kg in the hour if
  // the gas stayed all steam. What comes once the water is under 100 °C stays in it.
  within(tankPa(ended.tank) / 1_000, 101.3, 0.5); expect(ended.tank.waterKg - gas.tank.waterKg).toBeGreaterThan(1.5); expect(ended.tank.waterKg - gas.tank.waterKg).toBeLessThan(6.1)
  // 0.2 kW for each degree over 25 °C, from 3,100 kg now: 4.0 °C in the first hour. Against that, each kilogram of steam that still came brought 3,040 kJ,
  // which warm 3,100 kg by 0.23 °C. (Reckoned anew after the first run, which gave 96.55 °C: the line before forgot that heat.)
  within(ended.tank.waterC, 96.0 + 0.23 * (ended.tank.waterKg - gas.tank.waterKg), 0.3)
})

test('a tube leak that nobody isolates: the tank passes the 95 °C at which the calculation ended, the plant isolates the unit by itself, and the run goes on', () => {
  // Nobody acts at all, and a person trips the reactor at the first alarm and does nothing more. The hole grows to a whole tube in some 70 minutes; from 0.97 kg/s on the
  // unit is named as soon as the gas stands over 1.15 bar, and one open disc with a tank that condenses brings that at 1.6 kg/s, a tank that boils sooner.
  for (const trips of [false, true]) {
    const unit = operate()
    unit.run(60); unit.order('SG5.tubeLeaks', true)
    let hottest = 0, tripped = false, toldBoiling = false
    unit.run(5_400, () => {
      if (trips && !tripped && unit.alarms().includes('Moisture in the gas')) { unit.order('PROT.manualTrip', true); tripped = true }
      hottest = Math.max(hottest, unit.read('RT.temperature'))
      toldBoiling ||= unit.alarms().includes('Relief tank boils')
    })
    const label = trips ? 'tripped by hand' : 'nobody acts'
    expect(hottest, label).toBeGreaterThan(95); expect(hottest, label).toBeLessThanOrEqual(valueOf('reliefTankBoilsC'))
    // Its alarm comes where the water stands within a degree of boiling, and nowhere else.
    expect(toldBoiling, label).toBe(hottest > valueOf('reliefTankBoilsC') - 1)
    expect(unit.firstCause(), label).toBe(trips ? 'Manual reactor trip' : 'Gas pressure high')
    // The plant has found the unit by itself, and with it isolated nothing more comes: the gas is back under its vent, one disc is open and the other whole.
    expect(unit.alarms(), label).toContain('SG 5 tube broken'); expect(unit.read('HOT-RT.flowKgPerS'), label).toBe(0)
    expect(unit.read('VESSEL.coverGasPressure'), label).toBeLessThan(108_000); expect([unit.is('RT.discOneBurst'), unit.is('RT.discTwoBurst')], label).toEqual([true, false])
    // The other seven cool the lead on.
    expect(unit.read('FP.flow'), label).toBeGreaterThan(0.5); expect(unit.read('COLD.changePerHour'), label).toBeLessThan(0)
  }
}, 120_000)
