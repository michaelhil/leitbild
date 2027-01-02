import { expect, test } from 'bun:test'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// The turbine comes back after a trip: what a person presses, and what the plant answers. The reckonings were written before the runs:
//   up to speed at 3,000 / (10 x 60) = 5 turns a minute each second, with 2 % of its valves' way: 0.02 / 0.85 x 63.5 = 1.5 kg/s of steam;
//   its breaker closes in the step in which it reaches 3,000 turns a minute, and not before;
//   then its valves open by 5 % of their full-load opening a minute, which is 0.05 x 63.5 = 3.2 kg/s more each minute;
//   at half load the turbine's share is 38 kg/s of feedwater less 10 kg/s for the top heater, 28 kg/s: (28 - 1.5) / 3.2 = 8.3 minutes;
//   only then the plant leaves half load, by 5 % of full load a minute: 10 minutes more to full load.

type Unit = ReturnType<typeof operate>
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
const fullSpeed = valueOf('turbineSpeedRpm'), turbineSteam = valueOf('steamFlowKgPerS') - valueOf('topHeaterSteamKgPerS')
const perMinute = valueOf('turbineLoadingPercentPerMin') / 100 * turbineSteam
/** Runs on until something is so, and gives the seconds that took; fails after `most`. */
const until = (unit: Unit, so: () => boolean, most: number, look: () => void = () => {}): number => {
  for (let second = 0; second < most; second++) { if (so()) return second; unit.run(1, look) }
  expect(so(), `not so after ${most} s`).toBe(true)
  return most
}

test('the numbers of the turbine stand in the values: ten minutes to its speed, and 5 % of its steam more each minute', () => {
  expect([valueOf('turbineRunUpMin'), valueOf('turbineLoadingPercentPerMin'), fullSpeed]).toEqual([10, 5, 3_000]); within(perMinute, 3.2, 0.03)
})

test('tripped by hand at full power and reset ten minutes later, the turbine runs up with steam, goes on the grid at its speed and takes up load by 5 % a minute; then the plant comes back', () => {
  const unit = operate(); unit.run(5)
  unit.order('TG.trip', true); unit.run(1)
  // At once: no steam to the turbine, no power, the breaker open. The reactor stays on.
  expect([unit.is('TG.tripped'), unit.is('GCB.closed'), unit.read('TG.electricPower'), unit.read('TCV.flow')]).toEqual([true, false, 0, 0]); expect(unit.is('TG-GCB.energized')).toBe(false)
  unit.run(599)
  // The top heater has more steam than at full load, and with no bleed steam in the heaters before it all its drain goes to the deaerator.
  expect(unit.read('TOP.steamFlow')).toBeGreaterThan(15); expect([unit.read('TOP.drainToHeaters'), unit.read('TOP-HPH.flowKgPerS')]).toEqual([0, 0])
  expect([unit.is('CORE.tripOrder'), unit.alarms()]).toEqual([false, ['Turbine tripped']]); within(unit.read('CORE.thermalPower'), 70, 5)
  // It has coasted down, and turns on its own: between a quarter and a third of its speed.
  const coasted = unit.read('TG.speed'); expect(coasted).toBeGreaterThan(700); expect(coasted).toBeLessThan(1_000)
  expect(unit.resetRefused()).toBeUndefined(); unit.reset(); unit.run(1)
  expect([unit.is('TG.tripped'), unit.alarms()]).toEqual([false, []])
  // Up: 5 turns a minute each second, 300 in a minute, on 1.5 kg/s of steam, and no power while its breaker is open.
  const from = unit.read('TG.speed'); unit.run(60)
  within(unit.read('TG.speed') - from, 300, 1); within(unit.read('TCV.flow'), 1.5, 0.1); expect([unit.is('GCB.closed'), unit.is('TG.onLine'), unit.read('TG.electricPower')]).toEqual([false, false, 0])
  let early = 0
  const up = until(unit, () => unit.read('TG.speed') >= fullSpeed, 600, () => { if (unit.is('GCB.closed') && unit.read('TG.speed') < fullSpeed) early++ })
  within(up, (fullSpeed - from - 300) / 5, 2); expect(early).toBe(0)
  // On the grid in that step, with what 1.5 kg/s give: between 0.5 and 2 MW. It takes up load from there.
  expect([unit.is('GCB.closed'), unit.is('TG.onLine'), unit.is('TG.loading')]).toEqual([true, true, true]); expect(unit.read('TG.electricPower')).toBeGreaterThan(0.5); expect(unit.read('TG.electricPower')).toBeLessThan(2)
  expect(unit.is('TG-GCB.energized')).toBe(true)
  const first = unit.read('TCV.flow'); unit.run(120)
  within(unit.read('TCV.flow') - first, 2 * perMinute, 0.3); within(unit.read('CORE.thermalPower'), 70, 5); expect(unit.read('BYP.flow')).toBeGreaterThan(10)
  // 8.3 minutes after the breaker closed the turbine has all the steam of half load, the bypass is shut, and the plant leaves half load.
  let hottest = 0, coldestFeed = 999
  const look = (): void => { hottest = Math.max(hottest, unit.read('CORE.outletTemperature')); coldestFeed = Math.min(coldestFeed, unit.read('TOP.outletTemperature')) }
  const loaded = 120 + until(unit, () => !unit.is('TG.loading'), 600, look)
  within(loaded / 60, 8.3, 0.7); within(unit.read('TCV.flow'), 28, 1.5); expect(unit.read('BYP.flow')).toBeLessThan(0.5)
  const half = unit.read('TG.electricPower'); expect(half).toBeGreaterThan(24); expect(half).toBeLessThan(30)
  // 5 % of full load a minute from there: half of the way after five minutes, all of it after ten, and three more to settle.
  unit.run(300, look); within(unit.read('CORE.thermalPower'), 70 + 0.25 * 140, 8)
  unit.run(480, look); within(unit.read('TG.electricPower'), 57.5, 1.5)
  expect([unit.is('CORE.tripOrder'), unit.is('TG.tripped'), unit.alarms()]).toEqual([false, false, []]); expect(hottest).toBeLessThan(580); expect(coldestFeed).toBeGreaterThan(335)
  // At full load the whole drain goes to the heaters again.
  within(unit.read('TOP-HPH.flowKgPerS'), 13.8, 0.5); expect(unit.read('TOP-HPH.flowKgPerS')).toBe(unit.read('TOP.steamFlow'))
}, 120_000)

test('reset at once, the turbine is back at its speed within seconds, and still takes its load no faster', () => {
  const unit = operate(); unit.run(5)
  unit.order('TG.trip', true); unit.run(10)
  // In 10 s it loses about 100 turns a minute: 20 s up again.
  unit.reset(); const up = until(unit, () => unit.is('GCB.closed'), 60)
  expect(up).toBeGreaterThan(10); expect(up).toBeLessThan(30)
  unit.run(60); within(unit.read('TCV.flow'), 1.5 + perMinute, 0.4); expect(unit.read('TG.electricPower')).toBeLessThan(6)
}, 120_000)

test('without steam it does not run up: after a reactor trip and its reset the turbine coasts down and stays off the grid', () => {
  const unit = operate(); unit.run(5)
  unit.order('PROT.manualTrip', true); unit.run(120)
  expect(unit.resetRefused()).toBeUndefined(); unit.reset(); unit.run(1)
  expect(unit.is('TG.tripped')).toBe(false)
  let rose = 0, last = unit.read('TG.speed'), power = 0
  unit.run(1_200, () => { const now = unit.read('TG.speed'); if (now > last) rose++; last = now; power = Math.max(power, unit.read('TG.electricPower')) })
  expect([rose, power, unit.is('GCB.closed'), unit.is('TG.loading')]).toEqual([0, 0, false, false]); expect(unit.read('TCV.flow')).toBe(0); expect(last).toBeLessThan(600)
}, 120_000)

test('a trip in the middle of taking up load: the bypass has the steam again at once, and the next time begins from the bottom', () => {
  const unit = operate(); unit.run(5)
  unit.order('TG.trip', true); unit.run(60); unit.reset()
  until(unit, () => unit.is('GCB.closed'), 300); unit.run(180)
  expect(unit.is('TG.loading')).toBe(true); const taken = unit.read('TCV.flow'); within(taken, 1.5 + 3 * perMinute, 0.5)
  unit.order('TG.trip', true); unit.run(2)
  expect([unit.read('TCV.flow'), unit.is('TG.loading'), unit.is('GCB.closed')]).toEqual([0, false, false]); unit.run(58)
  expect(unit.is('CORE.tripOrder')).toBe(false); expect(unit.read('HDR.pressure')).toBeLessThan(valueOf('headerHighMpa'))
  unit.reset(); until(unit, () => unit.is('GCB.closed'), 300); unit.run(60)
  within(unit.read('TCV.flow'), 1.5 + perMinute, 0.4)
}, 120_000)

test('the same way back runs alike to the last bit twice, and from a save read again while the turbine takes up load', () => {
  const run = (unit: Unit, seconds: number): Unit => { unit.run(seconds); return unit }
  const begin = (): Unit => { const unit = operate(); unit.run(5); unit.order('TG.trip', true); unit.run(30); unit.reset(); return unit }
  const one = run(begin(), 600), other = run(begin(), 240)
  const { turbineMost } = other.save().physics.steam.valves; expect(turbineMost).toBeGreaterThan(0.02); expect(turbineMost).toBeLessThan(1)
  const again = run(operate(JSON.parse(JSON.stringify(other.save()))), 360)
  expect(again.save()).toEqual(one.save())
  expect(run(begin(), 600).save()).toEqual(one.save())
}, 120_000)
