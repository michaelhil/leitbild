import { expect, test } from 'bun:test'
import { repairs } from '../src/engines/lead-plant/laws/plant/repairs.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrEvents } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { unitSaveSchema } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// One sea pump of two, and one condensate pump of two: what the condenser still carries, which pump starts by itself, what the
// alarms say, and the way back. Both sea pumps lost at once stand in lfr-1-faults.test.ts and lfr-1-repairs.test.ts.

const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
type Unit = ReturnType<typeof operate>
const repair = (id: typeof repairs[number]['id']) => repairs.find(one => one.id === id)!
const mendS = 60 * valueOf('pumpMendedMin')

test('each of the four pumps has an event of its own, each pair one way back, and people who can be sent to it', () => {
  for (const [back, both] of [['sea-pump-runs', [['sea-pump-stops', 'SP.aFails'], ['sea-pump-b-stops', 'SP.bFails']]], ['condensate-pump-runs', [['condensate-pump-stops', 'CP.oneFails'], ['condensate-pump-2-stops', 'CP.twoFails']]]] as const) {
    for (const [id, path] of both) {
      expect(lfrEvents.find(event => event.id === id)).toMatchObject({ group: 'steam', back })
      expect(eventOrders(() => false, id, '')).toEqual([{ path, value: true }] as never)
    }
    expect(eventOrders(() => false, back, '')).toEqual(both.map(([, path]) => ({ path, value: false })) as never)
  }
  expect([repair('seaPump').order, repair('condensatePump').order, valueOf('pumpMendedMin')]).toEqual(['SP.mendPump', 'CP.mendPump', 60])
})

test('one sea pump of two: the condenser still takes full load, at 7.5 kPa in place of 4.5, the output falls a little, and one alarm names the pump', () => {
  const unit = operate()
  unit.run(5)
  const before = { pa: unit.read('COND.pressure'), mw: unit.read('TG.electricPower'), toSeaMw: unit.read('COND.heatToSea') }
  within(before.pa, 4_500, 150); within(before.toSeaMw, 83, 3)
  expect(() => unit.order('SP.mendPump', true)).toThrow('No sea pump stands while its bus has power: nothing says that a pump has failed')
  unit.order('SP.aFails', true); unit.run(1_200)
  expect([unit.read('SP.running'), unit.is('SP.aStands'), unit.is('SP.bStands')]).toEqual([1, true, false]); within(unit.read('SP.flow'), valueOf('seaFlowKgPerS') / 2, 1)
  // The condenser's law (steam-cycle.ts): both pumps carry 12,000 kW/K and take 1 - exp(-6,800 / 12,000) = 43 % of what the sea could take: 5,190 kW for each K between
  // condenser and sea, so 83 MW at 31 °C. One pump carries 6,000 kW/K, and the tubes pass 6,800 x sqrt(1/2) = 4,810 kW/K: 1 - exp(-0.80) = 55 %, 3,310 kW/K. The same heat,
  // and a little more since the turbine makes less of it, needs 25 to 26 K: 40 to 41 °C, at which water boils at 7.4 to 7.7 kPa.
  within(unit.read('COND.pressure'), 7_550, 350)
  // The sea water leaves 14 K warmer, not 7: 85 MW / (1,500 kg/s x 4 kJ/kgK).
  within(unit.read('OUTFALL.temperature'), valueOf('seaC') + 85_000 / (1_500 * 4), 1)
  // That is under the alarm at 12 kPa and far from the trip at 25. A turbine of this kind loses about 1 % of its output for each kPa: 3 kPa, some 1.7 MW. Up to twice that is taken.
  expect(valueOf('condenserHighPa')).toBe(12_000)
  expect(before.mw - unit.read('TG.electricPower')).toBeGreaterThan(0.5); expect(before.mw - unit.read('TG.electricPower')).toBeLessThan(3.5)
  expect(unit.is('CORE.tripOrder')).toBe(false); expect(unit.alarms()).toEqual(['Sea pump A stopped'])

  // The way back: people change the motor in 60 minutes. The order is taken now, since a pump stands while its bus has power.
  unit.order('SP.mendPump', true); unit.run(mendS - 5)
  expect([unit.read('SP.minutesToPump'), unit.is('SP.aFails')]).toEqual([1, true])
  unit.run(600)
  expect([unit.read('SP.minutesToPump'), unit.is('SP.aFails'), unit.read('SP.running')]).toEqual([0, false, 2])
  within(unit.read('COND.pressure'), before.pa, 100); within(unit.read('TG.electricPower'), before.mw, 0.3); expect(unit.alarms()).toEqual([])
}, 120_000)

test('with one sea pump the condenser also takes the steam of a turbine trip, through the bypass, and the reactor stays on', () => {
  const unit = operate()
  unit.order('SP.aFails', true); unit.run(600)
  unit.order('TG.trip', true)
  let mostPa = 0
  unit.run(1_800, () => { mostPa = Math.max(mostPa, unit.read('COND.pressure')) })
  // Without its turbine the plant runs back to half load: about 72 MW of heat, all of it into the condenser, where 85 MW went before. So the vacuum is no worse than at
  // full load with one pump, but for the first minute, in which the bypass takes 46 kg/s of live steam: those 149 MW would need 45 K, so 60 °C and 20 kPa, if it lasted.
  expect(mostPa).toBeLessThan(valueOf('condenserTripPa')); expect(unit.read('COND.pressure')).toBeLessThan(8_000)
  expect(unit.is('CORE.tripOrder')).toBe(false)
}, 120_000)

test('condensate pump 1 fails: pump 2 starts by itself, the plant goes on as before, and the alarm says that no pump is left in reserve', () => {
  const unit = operate()
  unit.run(5)
  const before = { mw: unit.read('TG.electricPower'), flow: unit.read('CP.flow'), level: unit.read('COND.level'), tank: unit.read('DEA.level') }
  expect([unit.read('CP.running'), unit.is('CP.oneStands')]).toEqual([1, false]); within(before.flow, valueOf('condensateFlowKgPerS'), 1.5)
  expect(() => unit.order('CP.mendPump', true)).toThrow('No condensate pump that is wanted stands while its bus has power: nothing says that one has failed')
  unit.order('CP.oneFails', true); unit.run(2)
  expect(unit.is('CP.oneStands')).toBe(true); expect(unit.alarms()).toEqual(['Condensate pump 1 stopped'])
  // Pump 1 stands after 5 s and pump 2 is at speed after 10 s. In between they pass less than the 43 kg/s that come: some 100 kg stay in the condenser, a quarter of a percent of its level.
  unit.run(13)
  expect(unit.read('CP.running')).toBe(1)
  unit.run(600)
  within(unit.read('CP.flow'), before.flow, 0.5); within(unit.read('COND.level'), before.level, 0.6); within(unit.read('DEA.level'), before.tank, 0.6); within(unit.read('TG.electricPower'), before.mw, 0.1)
  expect(unit.is('CORE.tripOrder')).toBe(false); expect(unit.alarms()).toEqual(['Condensate pump 1 stopped'])
  // Mended after 60 minutes: pump 1 runs again. Pump 2 runs on beside it, as it always has once it runs, while more than 0.8 x 48 = 38.4 kg/s flow: at full load 43 kg/s do.
  unit.order('CP.mendPump', true); unit.run(mendS + 30)
  expect([unit.is('CP.oneFails'), unit.is('CP.oneStands'), unit.read('CP.running'), unit.read('CP.minutesToPump')]).toEqual([false, false, 2, 0]); expect(unit.alarms()).toEqual([])
  within(unit.read('TG.electricPower'), before.mw, 0.1)
  // At 40 MW about 30 kg/s flow: pump 2 stops and stands in reserve again.
  unit.order('TG.loadDemand', 40); unit.run(900)
  expect(unit.save().physics.steam.electrical.condensatePumps).toEqual([1, 0]); expect(unit.read('CP.flow')).toBeLessThan(38.4)
}, 120_000)

test('the alarm of condensate pump 1 stays away while its bus is dead, after a trip and after a turbine trip, and the alarm of a sea pump comes for a dead bus as before', () => {
  for (const [path, value] of [['GRID.lost', true], ['PROT.manualTrip', true], ['TG.trip', true], ['COND.seaWaterLost', true], ['SP.aFails', true]] as const) {
    const unit = operate(), seen = new Set<string>()
    unit.run(5); unit.order(path, value)
    unit.run(900, () => { for (const title of unit.alarms()) seen.add(title); expect(unit.is('CP.oneStands'), path).toBe(false) })
    expect(seen.has('Condensate pump 1 stopped'), path).toBe(false)
    expect(seen.has('Sea pump A stopped'), path).toBe(['GRID.lost', 'COND.seaWaterLost', 'SP.aFails'].includes(path))
    expect(seen.has('Sea pump B stopped'), path).toBe(['GRID.lost', 'COND.seaWaterLost'].includes(path))
  }
}, 120_000)

test('pump 1 failed and no power for pump 2: no condensate flows, the feedwater pumps stop when their tank is low, and the plant goes on; the mended pump brings the water back', () => {
  const unit = operate()
  unit.run(5)
  // The grid goes and diesel B does not start: the reactor trips, bus A lives on its diesel, and pump 1 has failed.
  for (const path of ['GRID.lost', 'DGB.fails', 'CP.oneFails']) unit.order(path, true)
  unit.run(120)
  expect([unit.is('BUSA.energized'), unit.is('BUSB.energized'), unit.read('CP.running'), unit.read('CP.flow')]).toEqual([true, false, 0, 0])
  expect(unit.alarms()).toContain('Condensate pump 1 stopped')
  const tank = unit.read('DEA.level'), level = unit.read('COND.level')
  // After the trip the feedwater takes 2 to 4 kg/s from the deaerator, and its steam comes back to the condenser and stays there. An hour takes 7 to 14 t: 20 to 40 % of the tank's level.
  unit.order('CP.mendPump', true); unit.run(mendS - 60)
  expect(unit.read('CP.flow')).toBe(0); expect(tank - unit.read('DEA.level')).toBeGreaterThan(10); expect(unit.read('COND.level')).toBeGreaterThan(level + 10); expect(unit.read('COND.level')).toBeLessThan(100)
  // The pump is back, and within half an hour the water is where it belongs.
  unit.run(60 + 1_800)
  expect([unit.is('CP.oneFails'), unit.read('CP.running')]).toEqual([false, 1]); expect(unit.alarms()).not.toContain('Condensate pump 1 stopped')
  within(unit.read('DEA.level'), 60, 5); expect(unit.is('FP.shortOfWater')).toBe(false)
}, 120_000)

test('with a pump failed the plant runs alike to the last bit twice, and from a save read again while people are at it', () => {
  const begin = (): Unit => { const unit = operate(); unit.order('SP.aFails', true); unit.order('CP.oneFails', true); unit.run(120); unit.order('SP.mendPump', true); unit.order('CP.mendPump', true); unit.run(60); return unit }
  const one = begin(), again = operate(unitSaveSchema.parse(JSON.parse(JSON.stringify(begin().save()))))
  one.run(200); again.run(200)
  expect(again.save()).toEqual(one.save()); expect(one.save().physics.work.seaPump.leftS).toBeGreaterThan(0)
})

test('sea pump B fails as A does, and with both failed one after the other the turbine and the reactor trip; one mend brings both back', () => {
  const unit = operate()
  unit.order('SP.bFails', true); unit.run(1_200)
  // The two are alike, so it stands as with A alone: half the sea water, and 7.4 to 7.7 kPa by the same reckoning.
  expect([unit.read('SP.running'), unit.is('SP.aStands'), unit.is('SP.bStands')]).toEqual([1, false, true]); within(unit.read('COND.pressure'), 7_550, 350)
  expect(unit.is('CORE.tripOrder')).toBe(false); expect(unit.alarms()).toEqual(['Sea pump B stopped'])
  unit.order('SP.aFails', true); unit.run(300)
  expect(unit.read('SP.running')).toBe(0); expect(unit.is('CORE.tripOrder')).toBe(true)
  unit.order('SP.mendPump', true); unit.run(mendS + 30)
  expect([unit.is('SP.aFails'), unit.is('SP.bFails'), unit.read('SP.running')]).toEqual([false, false, 2])
}, 120_000)

test('condensate pump 2 fails unseen in reserve, and nobody is told; when pump 1 fails too no condensate flows, its alarm comes, and one mend brings both back', () => {
  const unit = operate()
  unit.run(5); unit.order('CP.twoFails', true); unit.run(600)
  expect([unit.read('CP.running'), unit.is('CP.twoStands')]).toEqual([1, false]); expect(unit.alarms()).toEqual([])
  expect(() => unit.order('CP.mendPump', true)).toThrow('No condensate pump that is wanted stands while its bus has power: nothing says that one has failed')
  unit.order('CP.oneFails', true); unit.run(20)
  expect([unit.read('CP.running'), unit.is('CP.oneStands'), unit.is('CP.twoStands'), unit.read('CP.flow')]).toEqual([0, true, true, 0])
  expect(unit.alarms()).toContain('Condensate pump 1 stopped'); expect(unit.alarms()).toContain('Condensate pump 2 does not run')
  unit.order('CP.mendPump', true); unit.run(mendS + 30)
  expect([unit.is('CP.oneFails'), unit.is('CP.twoFails'), unit.is('CP.oneStands'), unit.is('CP.twoStands')]).toEqual([false, false, false, false]); expect(unit.read('CP.running')).toBeGreaterThan(0)
}, 120_000)

test('pump 2 that fails while both run comes to a stand and is wanted no more: no alarm of it', () => {
  const unit = operate(), seen = new Set<string>()
  // Mended, pump 1 runs again and pump 2 runs on beside it, at full load.
  unit.run(5); unit.order('CP.oneFails', true); unit.run(60); unit.order('CP.mendPump', true); unit.run(mendS + 30)
  expect(unit.read('CP.running')).toBe(2)
  unit.order('CP.twoFails', true); unit.run(300, () => { for (const title of unit.alarms()) seen.add(title) })
  expect(unit.read('CP.running')).toBe(1); expect([...seen]).toEqual([])
}, 120_000)
