import { expect, test } from 'bun:test'
import type { UnitSave } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { settled } from '../src/engines/lead-plant/laws/sim/physics/lead-circuit.ts'
import { operate } from './fixtures/lfr-1-operate.ts'
import { namedMoments, power, thirdDay, within, type Unit } from './fixtures/lfr-1-shut-down.ts'

// The hours to a limit after a trip, held against runs to that limit or against each other. What else a shut-down unit says is in lfr-1-after-trip.test.ts.

/** A run to the cold limit takes some four hours of the plant, and a slow machine two minutes for them. So it is two tests: the second goes on from the save of the first, and ends as one run does,
 *  to the last digit (seen on 30 December 2026: 4.109 h said and 4.300 h come, 3.645 h and 4.117 h, each whole and in halves). */
const inHalves = () => {
  const half = 120
  let kept: { readonly save: UnitSave; readonly said: number } | undefined
  return {
    first: (unit: Unit, said: number): void => { unit.run(60 * half); expect(unit.read('COLD.coldestLead')).toBeGreaterThan(380); kept = { save: unit.save(), said } },
    toTheLimit: (): void => {
      if (kept === undefined) throw new Error('The first half has not run: this test goes on from it.')
      const unit = operate(kept.save), { said } = kept
      let minutes = half
      while (unit.read('COLD.coldestLead') > 380 && minutes < 600) { unit.run(60); minutes++ }
      expect(Math.abs(said / (minutes / 60) - 1), `${said} h said, ${minutes / 60} came`).toBeLessThan(0.15)
    },
  }
}

// The lead pumps stop, and the lead takes an hour to settle into its new layers. The long runs saw when the limits came (lfr-1.long.ts): 21.9 hours after the loss of power with the
// dampers open, 15.7 with them shut. The hours were once reckoned from the layers of the moment: 30.4 were shown after one minute, 28.8 after ten.
test('the power goes with the dampers open, and the hours to the cold limit hold from the first minute on', () => {
  const unit = thirdDay()
  power(unit, true)
  within(namedMoments(unit, 'COLD.hoursToCold', [1, 3, 10, 20, 30, 60]), 21.9, 0.15)
}, 60_000)
const week = inHalves()
test('a week after the trip the power goes with the dampers open: what the first minute said, and two hours', () => {
  const unit = thirdDay({ decay: 0.65, battery: 0.001 })
  power(unit, true); unit.run(60)
  week.first(unit, unit.read('COLD.hoursToCold'))
}, 120_000)
test('a week after the trip the power goes with the dampers open, and the lead is too cold when the first minute said', () => { week.toTheLimit() }, 120_000)
test('the power goes with the dampers stuck shut, and the hours to the hot limit hold from the first minute on', () => {
  const unit = thirdDay()
  unit.order('DMP.fallenShut', true); unit.run(90); power(unit, true)
  within(namedMoments(unit, 'COLD.hoursToHot', [1, 3, 10, 20, 30, 60]), 15.7, 0.15)
}, 60_000)
test('the lead pumps start again after an hour, without feedwater and heaters, and the hours follow at once', () => {
  const unit = thirdDay()
  power(unit, true)
  for (const path of ['FP.feedAutomatic', 'VESSEL.heatersAutomatic']) unit.order(path, false)
  unit.run(2); unit.order('FP.feedDemand', 0); unit.order('VESSEL.heaterDemand', 0); unit.run(3_600)
  const before = unit.read('COLD.hoursToCold')
  power(unit, false); unit.run(90)
  expect([unit.read('LP1.driven'), unit.read('VESSEL.heaterPower'), unit.read('FP.flow')]).toEqual([1, 0, 0])
  // One hour is watched, as in the test above. Minute 100 stood here too, which made this the slowest test of the file: 44 s of its 60.
  const moments = namedMoments(unit, 'COLD.hoursToCold', [1, 10, 30, 60])
  // The coldest lead comes nearer to the mean by what it had fallen behind, 3 to 5 K, and the lead cools by 0.4 to 0.5 K an hour: 6 to 12 hours more.
  expect(moments[0]! - before).toBeGreaterThan(5); expect(moments[0]! - before).toBeLessThan(13)
  within(moments, moments.at(-1)!, 0.1)
}, 60_000)

const oneBus = inHalves()
test('one bus is back, four pumps run without feedwater and heaters: what the first minutes said, and two hours', () => {
  const unit = thirdDay({ byK: -8, decay: 0.65 })
  for (const path of ['FP.feedAutomatic', 'VESSEL.heatersAutomatic']) unit.order(path, false)
  unit.run(2); unit.order('FP.feedDemand', 0); unit.order('VESSEL.heaterDemand', 0); unit.order('GRID.lost', true); unit.order('DGB.fails', true); unit.run(120)
  expect([1, 2, 3, 4, 5, 6, 7, 8].filter(pump => unit.is(`LP${pump}.driven`))).toEqual([1, 3, 5, 7])
  oneBus.first(unit, unit.read('COLD.hoursToCold'))
}, 120_000)
test('one bus is back, four pumps run without feedwater and heaters, and the lead is too cold when the first minutes said', () => { oneBus.toTheLimit() }, 120_000)
test('the power goes half an hour after a trip, and the lead is too hot when the first minute said', () => {
  const unit = operate()
  unit.order('PROT.manualTrip', true); unit.run(2_160); power(unit, true); unit.run(60)
  const said = unit.read('COLD.hoursToHot')
  let minutes = 0
  while (unit.read('COLD.hottestLead') < 480 && minutes < 300) { unit.run(60); minutes++ }
  expect(Math.abs(said / (minutes / 60) - 1), `${said} h said, ${minutes / 60} came`).toBeLessThan(0.15)
}, 120_000)
test('the last feedwater that runs out as the power goes is not taken for feedwater that lasts', () => {
  // More than twice the third day's decay heat, as some hours after a trip: the feedwater then takes some 500 kW.
  const unit = thirdDay({ decay: 2.4 })
  unit.run(1_200); expect(unit.read('COLD.heatToWater')).toBeGreaterThan(200); power(unit, true)
  // Once "too cold in 4.6 hours" stood here for a minute, four hours after a trip, where neither limit comes in four days.
  for (const seconds of [5, 20, 60, 180]) { unit.run(seconds); expect(unit.read('COLD.hoursToCold')).toBeGreaterThan(50) }
}, 60_000)
test('whatever the lead, its pumps, its slag and its frozen tubes, the reckoning comes to an end and stops no unit', () => {
  const { lead } = thirdDay().save().physics.primary
  // Always the same mixes, from a simple row of numbers.
  let row = 12_345
  const some = (least: number, most: number): number => { row = (row * 1_103_515_245 + 12_345) % 2_147_483_648; return least + (most - least) * row / 2_147_483_648 }
  for (let mix = 0; mix < 400; mix++) {
    const meanC = some(340, 560), coldC = meanC - some(0, 20), pumps = [0, 1, 4, 8][mix % 4]!
    const mixed = { ...lead, hotC: meanC + some(0, 90), coldC, bottomC: coldC - some(0, 20), upperC: coldC + some(0, 40), legC: lead.legC.map(() => meanC + some(-40, 40)), driven: lead.driven.map((_one, index) => index < pumps), asked: lead.asked.map(() => some(0.2, 1)), coreKgPerS: some(-300, 300), legKgPerS: lead.legKgPerS.map(() => some(-60, 400)) }
    const lies = settled(mixed, { decayKw: some(200, 9_000), pumpKw: 20 * pumps, airKw: some(100, 1_500), waterKw: mix % 3 === 0 ? some(0, 9_000) : 0, ringHeaterKw: 500 * (mix % 2), bottomHeaterKw: 500 * (mix % 2) }, lead.legC.map((_one, index) => index === mix % 16 ? 10 ** some(3, 8) : 0), mix % 5 === 0 ? 10 ** some(0, 3) : 1)
    expect([lies.hotC, lies.coldC, lies.bottomC, lies.upperC, ...lies.legC].filter(one => !Number.isFinite(one))).toEqual([]); expect(lies).not.toBe(mixed)
  }
}, 60_000)
