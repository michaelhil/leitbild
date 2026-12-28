import { expect, test } from 'bun:test'
import type { LfrEventId } from '../src/engines/lead-plant/laws/model.ts'
import { units } from '../src/engines/lead-plant/laws/plant/graph.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { steamGeneratorsNow } from '../src/engines/lead-plant/laws/projection.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// A broken tube in a steam generator that cannot be isolated: its steam valve sticks open. Its feedwater shuts, since that has two valves in a row, but
// the unit stays on the steam header, and the other seven blow steam backwards through its tube into the gas over the lead.
//
// Every number here was reckoned by hand before the first run of this file, from these values of the plant:
// - a whole tube passes 1.8 kg/s at 165 bar, and what passes goes with the pressure over the 4 bar of the lead: 1.8 × (bar − 4) / 161;
// - the steam header holds 5 m³, 263 kg of steam at 165 bar and 500 °C (0.019 m³/kg);
// - the relief tank holds 5,000 kg of water of 25 °C in 8.6 m³; 1,900 kg of it stand over the ends of the pipes, which so stand free at 3,100 kg, 36.05 %;
// - a kilogram of steam of T °C gives 1.9 × (T − 100) kJ as it cools to 100 °C, and a kilogram of boiling water takes 2,272 kJ to boil away;
// - the gas over the lead holds 480 mol for each bar, the first disc bursts at 1.51 bar, the second at 1.71, and the seals of the lid hold 2.5 bar.
// Where a number could not be reckoned, the test says so and holds only what the plant tells a person.

type Unit = ReturnType<typeof operate>
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
/** An event as the instructor's button sends it; one that is refused throws why. */
const ordersOf = (unit: Unit, event: LfrEventId, when = 'x'): ReadonlyArray<string> => eventOrders(path => unit.is(path), event, when).map(({ path }) => String(path))
const happens = (unit: Unit, event: LfrEventId, when = 'x'): void => { for (const { path, value } of eventOrders(path => unit.is(path), event, when)) unit.order(path, value) }
const stuckTold = (one: number): string => `SG ${one} steam valve stuck`
const lidTold = 'Gas blew out at the lid', lowTold = 'Relief tank: water low', boilsTold = 'Relief tank boils'
/** The alarms this fault brought with it: none of them may come where it is not. */
const itsAlarms = [...units.map(stuckTold), lidTold, lowTold]
const ofIts = (unit: Unit): ReadonlyArray<string> => unit.alarms().filter(title => itsAlarms.includes(title))
/** Steam through the holes of all tubes, kg/s, as the calculation has it. */
const leakOf = (unit: Unit): number => unit.save().physics.steam.units.reduce((sum, { shown }) => sum + shown.leakKgPerS, 0)
const headerBar = (unit: Unit): number => 10 * unit.read('HDR.pressure'), gasBar = (unit: Unit): number => unit.read('VESSEL.coverGasPressure') / 1e5
/** What a whole tube passes with the steam header at so many bar, kg/s. */
const wholeTube = (bar: number): number => 1.8 * (bar - 4) / 161
/** The calculation's own numbers, without what the people out in the plant know of the valve. */
const physicsOf = (unit: Unit): string => { const { physics } = unit.save(); return JSON.stringify({ ...physics, work: { ...physics.work, steamValve: null } }) }
const others = units.filter(one => one !== 1)

// --- Today's plant, with valves that work

test('a broken tube in a steam generator whose valves work: the plant shuts it on both sides within seconds, it empties through its own hole, and none of the new alarms comes', () => {
  const unit = operate()
  unit.run(60); happens(unit, 'tube-breaks')
  let second = 0, isolatedS = 0, endedS = 0
  const told = new Set<string>()
  unit.run(600, () => {
    second++
    for (const title of ofIts(unit)) told.add(title)
    if (isolatedS === 0 && unit.is('SG1.isolated')) isolatedS = second
    if (endedS === 0 && isolatedS > 0 && leakOf(unit) < 0.02) endedS = second
  })
  // The gas passes 1.15 bar within a second, the rule that names the unit waits one second, and a sound steam valve shuts in two: both sides shut by the sixth second.
  expect(isolatedS).toBeGreaterThan(0); expect(isolatedS).toBeLessThanOrEqual(6)
  // Shut on both sides it holds what the page of the gas says comes in all, 33 kg. At 2.3 kg/s at first, falling with its pressure, that is a time of 14 s:
  // under a hundredth of the first flow after five of them, 72 s.
  expect(endedS).toBeGreaterThan(0); expect(endedS).toBeLessThanOrEqual(90)
  expect(unit.alarms()).toContain('SG 1 tube broken'); expect([...told]).toEqual([])
  expect(unit.read('VESSEL.gasLostAtLid')).toBe(0); expect(unit.read('RT.level')).toBeGreaterThan(58)
}, 120_000)

// --- The steam valve of the broken unit sticks open

test('a broken tube behind a steam valve that sticks open, and nobody acts for four hours: an alarm says that the unit is not isolated, the header blows through the tube all the time, the relief tank boils down to the ends of its pipes, and the calculation goes on', () => {
  const unit = operate()
  unit.run(60); happens(unit, 'steam-valve-sticks'); unit.run(1)
  expect(unit.alarms()).toEqual([])
  happens(unit, 'tube-breaks')
  let second = 0, stuckS = 0, boilsS = 0, lowS = 0, freeS = 0, highest = 0, lowestLevel = 100, steamKg = 0, waterAtBoil = 0, steamAtBoil = 0, waterAtLow = 0, steamAtLow = 0
  const told = new Set<string>(), tubeAt = new Map<number, readonly [number, number]>()
  unit.run(4 * 3_600, () => {
    second++
    const alarms = unit.alarms(), level = unit.read('RT.level')
    for (const title of alarms) told.add(title)
    steamKg += unit.read('HOT-RT.flowKgPerS'); highest = Math.max(highest, gasBar(unit)); lowestLevel = Math.min(lowestLevel, level)
    if (stuckS === 0 && alarms.includes(stuckTold(1))) stuckS = second
    if (boilsS === 0 && alarms.includes(boilsTold)) { boilsS = second; waterAtBoil = unit.save().physics.primary.gas.tank.waterKg; steamAtBoil = steamKg }
    if (lowS === 0 && alarms.includes(lowTold)) { lowS = second; waterAtLow = unit.save().physics.primary.gas.tank.waterKg; steamAtLow = steamKg }
    if (freeS === 0 && level < 36.06) freeS = second
    if (second === 1_800 || second === 7_200 || second === 14_400) tubeAt.set(second, [leakOf(unit), headerBar(unit)])
    // From the tenth second on its feedwater is shut and its steam valve stands wide open: it is not isolated, and stays so.
    if (second >= 10 && second % 600 === 0) expect([unit.read('SG1.feedFlow'), unit.read('SG1.steamValvePosition'), unit.is('SG1.isolated'), unit.is('SG1.isolate')], `after ${second} s`).toEqual([0, 100, false, true])
  })
  // The unit is named within three seconds, and its steam valve is told to shut at once. Five seconds later it still stands open: the alarm.
  expect(stuckS).toBeGreaterThanOrEqual(5); expect(stuckS).toBeLessThanOrEqual(9)
  expect(unit.alarms()).toContain(stuckTold(1)); expect(unit.alarms()).toContain('SG 1 tube broken')
  expect(unit.list().map(({ text }) => text).join(' ')).toContain('Steam generator 1 is not isolated: its steam valve does not shut.')
  expect(unit.list().find(({ text }) => text.includes('is not isolated'))!.good).toBe(false)
  // What passes the tube goes with the header's pressure, as steam from the other seven does: after half an hour, two hours and four.
  for (const [at, [leak, bar]] of tubeAt) { expect(leak, `after ${at} s`).toBeGreaterThan(0.2); within(leak / wholeTube(bar), 1, 0.05) }
  // The tank: 5,000 kg from 25 to 99 °C, where its alarm comes, take 1,550 MJ, and a kilogram of steam of 500 °C gives about 3,190 kJ into water of 62 °C: 486 kg,
  // at 1.83 kg/s in 4.4 minutes. The first seconds bring more, with the water of the unit; the trip cools the gas a little. Between 4 and 5.2 minutes.
  within(boilsS / 60, 4.6, 0.6)
  // From then on the heat of the steam boils water away. The lead stands between 390 and 500 °C after the trip, and the gas with it:
  // 1.9 × (290 to 400) / 2,272, between 0.24 and 0.34 kg of water for each kilogram of steam.
  expect(lowS).toBeGreaterThan(boilsS)
  within((waterAtBoil - waterAtLow) / (steamAtLow - steamAtBoil), 0.29, 0.05)
  // Its alarm comes at 37 % of the tank, 3,182 kg. From about 5,490 kg at 99 °C that is 2,310 kg of water, the work of at least 6,800 kg of steam:
  // at no more than 1.84 kg/s, 62 minutes after it began to boil at the earliest.
  within(waterAtLow, 3_182, 3); expect((lowS - boilsS) / 60).toBeGreaterThan(62)
  // At 3,100 kg the ends of the pipes stand free, and no more goes: 36.05 % of the tank, for the rest of the four hours.
  expect(freeS).toBeGreaterThan(lowS); within(unit.read('RT.level'), 36.05, 0.02); expect(lowestLevel).toBeGreaterThan(36.04)
  // Steam still comes, and keeps the water at the ends of the pipes at boiling: that alarm stands to the end.
  expect(unit.read('RT.temperature')).toBeGreaterThan(99); expect(unit.alarms()).toContain(boilsTold); expect(unit.alarms()).toContain(lowTold)
  // The gas: 1.51 bar as the first disc bursts and never more, so the second stays whole and the lid shut.
  within(highest, 1.51, 0.02); expect([unit.is('RT.discOneBurst'), unit.is('RT.discTwoBurst')]).toEqual([true, false])
  expect(unit.read('VESSEL.gasLostAtLid')).toBe(0); expect(told.has(lidTold)).toBe(false); expect(others.filter(one => told.has(stuckTold(one)))).toEqual([])
  // In the end the gas stands over the air outside by what the steam needs through the tank's vent and through the pipe to the tank: 11 and 10 kPa at 1.8 kg/s,
  // and with the square of the flow for less. No water stands over the pipes any more.
  const [leak] = tubeAt.get(14_400)!
  within(unit.read('VESSEL.coverGasPressure') / 1_000, 101.3 + 21 * (leak / 1.8) ** 2, 1.5)
}, 300_000)

test('a small tube leak behind a steam valve that sticks open, and nobody acts for four hours: all goes as in a sound plant until the plant names the unit; then the valve shows, the tank boils, and the calculation goes on', () => {
  const sound = operate(), stuck = operate()
  for (const unit of [sound, stuck]) { unit.run(60); unit.order('SG5.tubeLeaks', true); unit.run(1) }
  // The valve that sticks is that of the unit whose tube leaks.
  expect(ordersOf(stuck, 'steam-valve-sticks')).toEqual(['SG5.steamValveSticks']); happens(stuck, 'steam-valve-sticks')
  // The plant names the unit 72 minutes after the leak began. For 70 minutes an open valve that sticks open changes nothing: every alarm alike, every number alike.
  for (let minute = 1; minute <= 70; minute++) { for (const unit of [sound, stuck]) unit.run(60); expect(stuck.alarms(), `minute ${minute}`).toEqual(sound.alarms()) }
  expect(physicsOf(stuck)).toBe(physicsOf(sound)); expect(ofIts(stuck)).toEqual([])
  let second = 70 * 60, namedS = 0, stuckS = 0, boilsS = 0, highest = 0, lowestLevel = 100
  const told = new Set<string>()
  stuck.run(4 * 3_600 - second, () => {
    second++
    const alarms = stuck.alarms()
    for (const title of alarms) told.add(title)
    highest = Math.max(highest, gasBar(stuck)); lowestLevel = Math.min(lowestLevel, stuck.read('RT.level'))
    if (namedS === 0 && alarms.includes('SG 5 tube broken')) namedS = second
    if (stuckS === 0 && alarms.includes(stuckTold(5))) stuckS = second
    if (boilsS === 0 && alarms.includes(boilsTold)) boilsS = second
  })
  within(namedS / 60, 72, 1.5)
  // Named, its steam valve is told to shut at once, and five seconds later the alarm says that it has not.
  expect(stuckS - namedS).toBeGreaterThanOrEqual(4); expect(stuckS - namedS).toBeLessThanOrEqual(7)
  // The sound plant ends the leak here with its tank at 97 °C. This one goes on at 1.6 kg/s: the 3 °C that are left, 69 MJ, are the heat of 23 kg of steam. Within a minute.
  expect(boilsS).toBeGreaterThan(namedS); expect(boilsS - namedS).toBeLessThanOrEqual(60)
  expect([stuck.read('SG5.feedFlow'), stuck.read('SG5.steamValvePosition'), stuck.is('SG5.isolated')]).toEqual([0, 100, false])
  expect(leakOf(stuck)).toBeGreaterThan(0.2); within(leakOf(stuck) / wholeTube(headerBar(stuck)), 1, 0.05)
  // The gas was highest as the first disc burst, before the unit was named; the tank never falls under the ends of its pipes, and the lid stays shut.
  expect(highest).toBeLessThan(1.53); expect([stuck.is('RT.discOneBurst'), stuck.is('RT.discTwoBurst')]).toEqual([true, false])
  expect(lowestLevel).toBeGreaterThan(36.04); expect(stuck.read('VESSEL.gasLostAtLid')).toBe(0)
  expect(told.has(lidTold)).toBe(false); expect(units.filter(one => one !== 5 && told.has(stuckTold(one)))).toEqual([])
}, 300_000)

// --- What a person can do

/** A tube breaks behind the stuck valve, and after a minute people are sent to the valve; so many seconds in all after the break. */
const sentToTheValve = (seconds: number, from?: { readonly unit: Unit; readonly already: number }): Unit => {
  const unit = from?.unit ?? operate()
  if (from === undefined) { unit.run(60); happens(unit, 'steam-valve-sticks'); unit.run(1); happens(unit, 'tube-breaks') }
  for (let second = from?.already ?? 0; second < seconds; second++) { if (second === 60) unit.order('HDR.freeSteamValve', true); unit.run(1) }
  return unit
}

test('people sent to the valve free it and shut it by hand in half an hour: until then the tube blows, then the unit is isolated and the leak ends', () => {
  const unit = operate()
  unit.run(60); happens(unit, 'steam-valve-sticks'); unit.run(1)
  // Nothing shows yet: an open valve that sticks open looks like any other. Nobody is sent to it.
  expect(() => unit.order('HDR.freeSteamValve', true)).toThrow('No steam valve that was told to shut stands open')
  happens(unit, 'tube-breaks'); unit.run(60)
  expect(unit.alarms()).toContain(stuckTold(1))
  // The box "The unit now" says why it is not isolated yet.
  expect(steamGeneratorsNow(unit.instance)).toContain('Being isolated: 1 (tube broken, steam valve stuck).')
  unit.order('HDR.freeSteamValve', true); unit.run(1)
  expect(unit.read('HDR.minutesToSteamValve')).toBe(valueOf('steamValveFreedMin'))
  expect(() => unit.order('HDR.freeSteamValve', true)).toThrow('People are at it already, about 30 min left')
  let second = 1, lostKg = 0, isolatedS = 0, endedS = 0
  unit.run(2_100, () => {
    second++
    const leak = leakOf(unit)
    lostKg += leak
    if (isolatedS === 0 && unit.is('SG1.isolated')) isolatedS = second
    if (endedS === 0 && isolatedS > 0 && leak < 0.02) endedS = second
    if (second === 900) { expect(unit.read('HDR.minutesToSteamValve')).toBe(15); expect(unit.is('SG1.steamValveStuck')).toBe(true) }
  })
  // 30 minutes, and two seconds for the valve to go shut.
  expect(isolatedS).toBeGreaterThanOrEqual(1_800); expect(isolatedS).toBeLessThanOrEqual(1_806)
  // The unit holds only steam now, less than the 33 kg of a full one: empty within the same 90 s.
  expect(endedS).toBeGreaterThan(0); expect(endedS - isolatedS).toBeLessThanOrEqual(90)
  // In those 31 minutes the tube passed no more than 1.84 kg/s, 3,420 kg. And not much less: the other seven hold the header. With it at 100 bar all the time it would be 2,000 kg.
  expect(lostKg).toBeLessThan(3_420); expect(lostKg).toBeGreaterThan(2_000)
  expect(unit.alarms()).not.toContain(stuckTold(1)); expect(unit.is('SG1.steamValveSticks')).toBe(false); expect(unit.read('HDR.minutesToSteamValve')).toBe(0)
  expect(unit.list().map(({ text }) => text).join(' ')).toContain('Steam generator 1 is isolated because of a broken tube.')
  // With nothing stuck any more nobody is sent again.
  expect(() => unit.order('HDR.freeSteamValve', true)).toThrow('No steam valve that was told to shut stands open')
}, 120_000)

test('the same run twice is alike to the last bit, and so is one that goes on from a save read on the way', () => {
  const first = sentToTheValve(2_400), second = sentToTheValve(2_400)
  expect(JSON.stringify(second.save())).toBe(JSON.stringify(first.save()))
  // Read on the way while the people are at the valve, with the tank boiling and its water going.
  const half = sentToTheValve(900)
  expect(half.read('HDR.minutesToSteamValve')).toBe(16); expect(half.alarms()).toContain(boilsTold)
  const again = sentToTheValve(2_400, { unit: operate(JSON.parse(JSON.stringify(half.save()))), already: 900 })
  expect(JSON.stringify(again.save())).toBe(JSON.stringify(first.save()))
  expect(first.is('SG1.isolated')).toBe(true)
}, 120_000)

// --- The two events meet, whichever comes first

test('the valve that sticks is that of the unit whose tube leaks or will break, a leak that comes later takes the unit whose valve sticks, and what cannot be is refused with its reason', () => {
  const leaksIn = (unit: Unit): ReadonlyArray<string> => [...new Set(Array.from({ length: 64 }, (_, n) => ordersOf(unit, 'tube-leaks', `run:${n} 600000`)[0]!))]
  // In a sound plant the leak goes to another unit each time.
  const sound = operate(); sound.run(5)
  expect(leaksIn(sound).length).toBeGreaterThan(4)
  // With no leak the valve of the first sticks: there "A tube breaks" breaks one.
  expect(ordersOf(sound, 'steam-valve-sticks')).toEqual(['SG1.steamValveSticks']); expect(ordersOf(sound, 'tube-breaks')).toEqual(['SG1.tubeBroken'])
  happens(sound, 'steam-valve-sticks'); sound.run(1)
  expect(leaksIn(sound)).toEqual(['SG1.tubeLeaks'])
  expect(() => ordersOf(sound, 'steam-valve-sticks')).toThrow('A steam valve sticks already')
  // The way back frees all eight, whichever it was.
  expect(eventOrders(path => sound.is(path), 'steam-valve-free', 'x').map(({ path, value }) => `${String(path)} ${value}`)).toEqual(units.map(one => `SG${one}.steamValveSticks false`))
  happens(sound, 'steam-valve-free'); sound.run(1)
  expect(leaksIn(sound).length).toBeGreaterThan(4)
  // A leak first, in the sixth: the valve of the sixth.
  const leaking = operate(); leaking.run(5); leaking.order('SG6.tubeLeaks', true); leaking.run(1)
  expect(ordersOf(leaking, 'steam-valve-sticks')).toEqual(['SG6.steamValveSticks'])
  // Only an open valve sticks open: not that of a unit a person has isolated, nor that of a broken one the plant has shut already.
  const isolated = operate(); isolated.run(5); isolated.order('SG1.isolate', true); isolated.run(1)
  expect(() => ordersOf(isolated, 'steam-valve-sticks')).toThrow('The steam valve of steam generator 1 does not stand wide open')
  const broken = operate(); broken.run(5); happens(broken, 'tube-breaks'); broken.run(5)
  expect(() => ordersOf(broken, 'steam-valve-sticks')).toThrow('The steam valve of steam generator 1 does not stand wide open')
  // Nor that of a unit that has just come back and still fills with steam through a valve that is hardly open.
  isolated.run(120); isolated.order('SG1.isolate', false); isolated.run(5)
  expect(isolated.is('SG1.filling')).toBe(true); expect(() => ordersOf(isolated, 'steam-valve-sticks')).toThrow('does not stand wide open')
}, 120_000)

// --- The gas over 2.5 bar: the lid blows, and the calculation goes on

test('seven steam generators emptied at once into a tank that boils bring the gas over 2.5 bar: the seals of the lid lift and sit again, an alarm says so and stays, and with the seven shut the header empties through the tube', () => {
  const unit = operate()
  unit.run(60); happens(unit, 'steam-valve-sticks'); unit.run(1); happens(unit, 'tube-breaks')
  unit.run(600)
  expect(unit.alarms()).toContain(boilsTold); expect(unit.read('VESSEL.gasLostAtLid')).toBe(0)
  for (const one of others) unit.order(`SG${one}.isolate`, true)
  let second = 0, highest = 0, overS = 0, lostAtMinute = 0
  unit.run(1_200, () => {
    second++
    const bar = gasBar(unit)
    highest = Math.max(highest, bar)
    if (bar > 10 * valueOf('lidHoldsMpa')) overS++
    if (second === 60) { lostAtMinute = unit.read('VESSEL.gasLostAtLid'); expect(bar).toBeLessThan(1.5) }
    // 15 s until the steam valves are told, 2 s for them to shut. Then the header has only the tube to go through: 263 kg at 1.8 kg/s, a time of 146 s.
    // After ten minutes 161 bar × e^(−600/146) are left over the 4 bar of the lead: 6.6 bar, and 0.03 kg/s through the tube.
    if (second === 617) { within(headerBar(unit), 6.6, 3); expect(leakOf(unit)).toBeLessThan(0.1) }
  })
  // Each is emptied at 9.5 kg/s, 66 kg/s in all, and a tank that boils condenses none of it: its vent would need over 10 bar for that. The flap that lets the tank's
  // gas back, 0.005 m², passes about 180 mol/s into the gas at such a pressure. The seals pass 400 mol/s for each bar over 2.5: they hold the gas at about 2.95 bar,
  // between 2.5 and 3.3. Before, the calculation ended here.
  expect(highest).toBeGreaterThan(2.5); expect(highest).toBeLessThan(3.3)
  // The units are empty within ten seconds: no more than that many seconds over 2.5 bar, and no more than 180 mol/s of steam and argon, 18 to 40 g each: under 72 kg, and over 1.
  expect(overS).toBeGreaterThan(0); expect(overS).toBeLessThanOrEqual(10)
  expect(lostAtMinute).toBeGreaterThan(1); expect(lostAtMinute).toBeLessThan(72)
  // The seals sit again: nothing more went after the first minute. The alarm stays, for what went out is out. The second disc has burst on the way.
  expect(unit.read('VESSEL.gasLostAtLid')).toBe(lostAtMinute); expect(unit.alarms()).toContain(lidTold)
  expect([unit.is('RT.discOneBurst'), unit.is('RT.discTwoBurst')]).toEqual([true, true])
}, 120_000)

test('emptied one at a time with a minute between, as the alarm says, the same seven leave the lid shut', () => {
  // Not reckoned: how high one emptied unit brings a boiling tank hangs on how fast it empties. Seen once before this test was written: 1.79 bar.
  // The test holds what the alarm "Gas blew out at the lid" tells a person to do.
  const unit = operate()
  unit.run(60); happens(unit, 'steam-valve-sticks'); unit.run(1); happens(unit, 'tube-breaks')
  unit.run(600)
  let highest = 0
  for (const one of others) { unit.order(`SG${one}.isolate`, true); unit.run(60, () => { highest = Math.max(highest, gasBar(unit)) }) }
  expect(highest).toBeLessThan(10 * valueOf('lidHoldsMpa')); expect(unit.read('VESSEL.gasLostAtLid')).toBe(0); expect(unit.alarms()).not.toContain(lidTold)
  expect(others.every(one => unit.is(`SG${one}.isolated`))).toBe(true)
}, 120_000)

// --- Silent where the fault is not there

test('a search by hand through eight sound steam generators, a tube that breaks in one just isolated, and a trip: none of the new alarms comes', () => {
  const unit = operate()
  unit.run(60)
  const told = new Set<string>(), look = (): void => { for (const title of ofIts(unit)) told.add(title) }
  // Three minutes each, as the procedure searches: a sound steam valve is told after 15 s and is shut 2 s later, long before the 5 s are over.
  for (const one of units) { unit.order(`SG${one}.isolate`, true); unit.run(180, look); expect(unit.is(`SG${one}.isolated`), `SG ${one}`).toBe(true); unit.order(`SG${one}.isolate`, false); unit.run(60, look) }
  // Isolated by hand for 8 s, its steam valve not yet told to shut, and then its tube breaks: the valve is told at that second, and shuts.
  unit.run(600, look); unit.order('SG1.isolate', true); unit.run(8, look); unit.order('SG1.tubeBroken', true); unit.run(600, look)
  expect(unit.is('CORE.tripOrder')).toBe(true); expect(unit.is('SG1.isolated')).toBe(true)
  expect([...told]).toEqual([]); expect(units.filter(one => unit.is(`SG${one}.steamValveStuck`))).toEqual([])
}, 120_000)

test('the valve sticks open and nothing else happens: for three hours no alarm, and no number other than in a plant where nothing sticks; told to shut, it shows within 22 seconds', () => {
  const plain = operate(), stuck = operate()
  for (const unit of [plain, stuck]) unit.run(60)
  happens(stuck, 'steam-valve-sticks')
  for (const unit of [plain, stuck]) unit.run(3_600)
  expect(physicsOf(stuck)).toBe(physicsOf(plain)); expect(stuck.alarms()).toEqual([])
  let alarmed = 0
  stuck.run(2 * 3_600, () => { alarmed += stuck.alarms().length })
  expect(alarmed).toBe(0); within(stuck.read('CORE.neutronPower'), plain.read('CORE.neutronPower'), 0.5)
  // A person isolates it: 15 s until its steam valve is told to shut, and the 5 s of the alarm.
  stuck.order('SG1.isolate', true)
  let second = 0, stuckS = 0
  stuck.run(60, () => { second++; if (stuckS === 0 && stuck.alarms().includes(stuckTold(1))) stuckS = second })
  expect(stuckS).toBeGreaterThanOrEqual(20); expect(stuckS).toBeLessThanOrEqual(22)
  expect([stuck.read('SG1.steamValvePosition'), stuck.is('SG1.isolated')]).toEqual([100, false])
  // Put back in service, the valve is no longer told to shut, and the alarm goes: the fault is still there, and shows nothing.
  stuck.order('SG1.isolate', false); stuck.run(30)
  expect(stuck.alarms()).not.toContain(stuckTold(1)); expect(stuck.is('SG1.steamValveSticks')).toBe(true)
}, 180_000)
