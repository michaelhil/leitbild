import { expect, test } from 'bun:test'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrEvents, type LfrEvent } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// A vessel that leaks into the space between it and its guard vessel, against the reckoning by hand that stands beside its law
// (sim/physics/lead-circuit.ts) and was written before the first run:
//   at first 91 kg/s, and both pools fall by 1 % of their gauges a minute;
//   with slow pumps pools and ring end alike at 3.61 m above the middle of the core, 3.58 m once the lead has cooled to 400 °C,
//   with 178 t of lead outside the wall and 12 cm of lead left over the tubes of the steam generators (3.46 m), after 67 minutes;
//   with the pumps at full speed the hot pool ends at 3.21 m, and 25 cm of the tubes stand dry.

type Unit = ReturnType<typeof operate>
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
/** The gauges reach 1 m up and down, 2 cm for each per cent; at full power the pools stand at 3.90 m and 70 %, and at 4.63 m and 75 %. */
const hotM = (unit: Unit): number => 3.9 + (unit.read('HOT.level') - 70) / 50, coldM = (unit: Unit): number => 4.631 + (unit.read('COLD.level') - 75) / 50
/** The lead outside the wall, above the middle of the core, and how much of it there is. */
const gapM = (unit: Unit): number => unit.read('COLD.gapLevel') - valueOf('vesselBottomM'), gapT = (unit: Unit): number => unit.save().physics.primary.lead.gapKg / 1_000
const leaks = (unit: Unit): void => { for (const { path, value } of eventOrders(path => unit.is(path), 'vessel-leaks', 'x')) unit.order(path, value) }
const pumpsByHand = (unit: Unit, percent: number): void => { unit.order('CORE.flowAutomatic', false); unit.run(1); unit.order('CORE.flowDemand', percent) }
const first = "Lead between the vessel's walls", low = 'Lead level low', veryLow = 'Lead level very low'
const tubesM = valueOf('steamGeneratorTubesTopM')

test('a tight vessel: whatever its lead pumps do, the hot pool stays far above both limits, and nothing is told of lead outside the wall', () => {
  const unit = operate()
  let lowest = Infinity
  const look = (): void => {
    lowest = Math.min(lowest, unit.read('HOT.level'))
    for (const alarm of [first, low, veryLow]) expect(unit.alarms()).not.toContain(alarm)
  }
  // The hot pool is lowest with the pumps at full speed, which hold it 73 cm under the cold pool, and with cool lead, which takes less room.
  // So: full power, a trip, and then the pumps by hand at full speed again while the lead cools. On the third day at 400 °C the same reads 67.8 %.
  unit.run(60, look); unit.order('PROT.manualTrip', true); unit.run(600, look)
  expect(unit.read('HOT.level')).toBeGreaterThan(85)
  pumpsByHand(unit, 100); unit.run(1_800, look)
  // The room the trip by level has: it comes at 50 %, the alarm before it at 60 %.
  expect(lowest).toBeGreaterThan(valueOf('leadLevelLowPercent') + 7); expect(lowest).toBeGreaterThan(valueOf('leadLevelVeryLowPercent') + 17)
  expect(unit.firstCause()).toBe('Manual reactor trip')
  expect([unit.is('COLD.leadBetweenWalls'), unit.read('COLD.gapLevel'), gapT(unit)]).toEqual([false, 0, 0])
}, 120_000)

test('the vessel leaks at full power and a person trips the reactor at the first alarm: the pools end where the reckoning says, over the tubes, and the lead goes on cooling', () => {
  const unit = operate()
  unit.run(60); leaks(unit)
  // The detector between the walls says it first, within seconds: nothing else has an alarm yet.
  let second = 0, toldS = 0
  unit.run(10, () => { second++; if (toldS === 0 && unit.alarms().length > 0) { toldS = second; expect(unit.alarms()).toEqual([first]) } })
  expect(toldS).toBeGreaterThan(0); expect(toldS).toBeLessThan(6)
  expect(unit.is('COLD.leadBetweenWalls')).toBe(true)
  unit.order('PROT.manualTrip', true)
  // Slow pumps let the hot pool stand higher at once, so its level alarm comes late: after more than half an hour.
  let minute = 0, lowAt = 0, at45 = 0, at70 = 0
  for (; minute < 80; minute++) {
    unit.run(60, () => { expect(unit.alarms()).not.toContain(veryLow) })
    if (lowAt === 0 && unit.alarms().includes(low)) lowAt = minute + 1
    if (minute + 1 === 45) at45 = gapT(unit)
    if (minute + 1 === 70) at70 = gapT(unit)
  }
  expect(lowAt).toBeGreaterThan(30); expect(lowAt).toBeLessThan(45)
  // After 67 minutes by the reckoning: at 45 it still runs, and from 70 on only the cooling lead moves it, by less than 200 kg in ten minutes.
  expect(at45).toBeLessThan(170); within(gapT(unit), at70, 0.2)
  // The end, with the lead between 400 °C and what it was at full power: 3.60 m within 5 cm for the pools, 178 t within 5 t outside the wall.
  within(hotM(unit), 3.6, 0.05); within(coldM(unit), 3.6, 0.05); within(gapT(unit), 178, 5)
  // Pools and ring stand alike: the cold pool, at the wall, to a centimetre, and the hot pool under it by what slow pumps hold.
  within(gapM(unit), coldM(unit), 0.01); within(coldM(unit) - hotM(unit), 0.03, 0.03)
  // Low, but over the tubes of the steam generators, by the 12 cm of the reckoning within 4 cm; and over the level at which the reactor trips.
  within(hotM(unit) - tubesM, 0.12, 0.04); expect(unit.read('HOT.level')).toBeGreaterThan(valueOf('leadLevelVeryLowPercent') + 3)
  // Heat goes on leaving the lead: feedwater flows, the air takes its share, the lead cools, and nothing of it has an alarm.
  expect(unit.read('FP.flow')).toBeGreaterThan(0.5); expect(unit.read('RVAC.heat')).toBeGreaterThan(500); expect(unit.read('COLD.changePerHour')).toBeLessThan(0)
  expect(unit.read('COLD.temperature')).toBeGreaterThan(valueOf('standbyLeadC')); expect(unit.read('COLD.temperature')).toBeLessThan(440)
  expect(unit.read('CORE.leadFlow')).toBeGreaterThan(1_300)
  // What is on the list at the end: the leak, and under it the level and the gas alarm of the first half hour, which is over and waits to be seen; and the trip.
  expect(unit.lines()).toEqual([`${first} (+2 follow)`, 'Turbine tripped', 'Manual reactor trip'])
  expect(unit.alarms()).toEqual([first, low, 'Turbine tripped'])
  // With the reactor shut down the list speaks for the lead, and calls a unit that stays shut down good. The leak's own alarm goes on asking beside it.
  expect(unit.asks()).toContain(first); expect(unit.first()).toBe(first)
  // A vessel that leaks is not started again.
  expect(unit.resetRefused()).toBe('Lead stands between the walls of the vessel, which leaks, and the unit stays shut down')
  expect(unit.list().find(({ text }) => text.startsWith('The unit stays shut down'))?.text).toBe('The unit stays shut down: lead stands between the walls of the vessel, which leaks.')
}, 120_000)

test('nobody acts: the pools fall by 1 % a minute, the level has its alarm after ten minutes, the reactor trips by it after 23, and the slow pumps lift the hot pool over its tubes again', () => {
  const unit = operate()
  unit.run(60); leaks(unit); unit.run(60)
  // At first, with the reactor at full power: 1 % of a gauge a minute in each pool, and in no minute more than 1.1.
  let hot = unit.read('HOT.level'), cold = unit.read('COLD.level')
  const fromHot = hot, fromCold = cold
  for (let minute = 0; minute < 5; minute++) {
    unit.run(60)
    expect(hot - unit.read('HOT.level')).toBeLessThan(1.1); expect(cold - unit.read('COLD.level')).toBeLessThan(1.1)
    hot = unit.read('HOT.level'); cold = unit.read('COLD.level')
  }
  within((fromHot - hot) / 5, 1, 0.1); within((fromCold - cold) / 5, 1, 0.1)
  // The gas over the lead gets the room the lead leaves, 0.5 m³ a minute: its supply opens, the pressure stands under its alarm, and that alarm stands under the leak's.
  expect(unit.read('VESSEL.argonSupply')).toBeGreaterThan(30); expect(unit.read('VESSEL.coverGasPressure')).toBeLessThan(102_000); expect(unit.read('VESSEL.coverGasPressure')).toBeGreaterThan(100_000)
  expect(unit.alarms()).toEqual([first, 'Gas pressure low']); expect(unit.lines()).toEqual([`${first} (+1 follows)`])
  // 10 % of the gauge at 1 % a minute: the alarm. Then the head over the lead outside falls, to 3 m of 6.3 m where the hot pool reads 50 %:
  // the last minutes run at 0.68 of the first rate, 0.86 in the mean, so the 20 % to the trip take 23 minutes.
  let second = 360, lowS = 0, tripS = 0, lowest = Infinity
  unit.run(1_440, () => {
    second++
    if (lowS === 0 && unit.alarms().includes(low)) lowS = second
    if (tripS === 0 && unit.is('CORE.tripOrder')) tripS = second
    lowest = Math.min(lowest, unit.read('HOT.level'))
  })
  within(lowS / 60, 10.5, 1.5); within(tripS / 60, 23, 3)
  expect(unit.firstCause()).toBe('Lead level too low')
  // The tubes stayed under lead: the trip comes 4 cm over them, and two minutes later the hot pool stands more than 20 cm higher.
  expect(2.5 + lowest / 50).toBeGreaterThan(tubesM); expect(unit.read('HOT.level')).toBeGreaterThan(valueOf('leadLevelLowPercent'))
  expect(unit.alarms()).not.toContain(veryLow)

  // Pumps put to full speed by hand draw the hot pool down again: its second alarm stands and asks for slow pumps. Of tubes that stand dry the calculation knows nothing.
  pumpsByHand(unit, 100); unit.run(1_200)
  expect(unit.alarms()).toContain(veryLow); expect(hotM(unit)).toBeLessThan(tubesM); expect(hotM(unit)).toBeGreaterThan(3.21 - 0.05)
  expect(unit.asks()).toContain(first)
  unit.order('CORE.flowAutomatic', true); unit.run(120)
  expect(unit.alarms()).not.toContain(veryLow); expect(hotM(unit)).toBeGreaterThan(tubesM + 0.08)
}, 120_000)

test('the same leak runs alike to the last bit twice, and from a save read again on the way', () => {
  const run = (unit: Unit, seconds: number): Unit => { unit.run(seconds); return unit }
  const begin = (): Unit => { const unit = operate(); unit.run(30); leaks(unit); unit.run(30); unit.order('PROT.manualTrip', true); return unit }
  const one = run(begin(), 600), other = run(begin(), 240)
  expect(other.save().physics.primary.lead.gapKg).toBeGreaterThan(10_000)
  const again = run(operate(JSON.parse(JSON.stringify(other.save()))), 360)
  expect(again.save()).toEqual(one.save())
  expect(run(begin(), 600).save()).toEqual(one.save())
}, 120_000)

test('the leak is an event of the lead group that nothing takes back, and a second press changes nothing', () => {
  const events: ReadonlyArray<LfrEvent> = lfrEvents, event = events.find(({ id }) => id === 'vessel-leaks')!
  expect([event.group, event.back]).toEqual(['lead', undefined]); expect(event.what).toContain('A crack does not mend')
  const unit = operate()
  leaks(unit); unit.run(60)
  const twin = operate(unit.save())
  leaks(unit); unit.run(60); twin.run(60)
  expect(unit.save()).toEqual(twin.save())
})
