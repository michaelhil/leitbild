import { expect, test } from 'bun:test'
import type { SceneId } from '../src/core/model/index.ts'
import type { ProcessVariableValue, VariablePath } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { formatQuantity } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { followsFrom } from '../src/engines/lead-plant/laws/plant/automation.ts'
import { units } from '../src/engines/lead-plant/laws/plant/graph.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { boilingAt } from '../src/engines/lead-plant/laws/sim/physics/steam-properties.ts'
import { lfrEvents, type LfrEvent, type LfrEventId } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { unitSaveSchema } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { createLfrUnit } from '../src/engines/lead-plant/laws/sim/unit.ts'
import { at, operate, plant } from './fixtures/lfr-1-operate.ts'
import { wronglySaid } from './fixtures/lfr-1-said.ts'
import { saidWrongly, wayBack } from './fixtures/lfr-1-way-back.ts'

// The faults an instructor can cause, each with its own reckoning beside it. Those that take hours of the plant stand in lfr-1-long-runs.test.ts.

const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }

test('a feedwater valve sticks open and the reactor trips: water comes instead of steam, and the steam generator isolates itself before any lead freezes', () => {
  const unit = operate()
  unit.order('SG1.feedValveSticks', true)
  unit.order('PROT.manualTrip', true)
  let water = 0, shutOff = 0, frozen = 0, second = 0
  unit.run(600, () => {
    second++
    if (water === 0 && unit.alarms().includes('SG 1 sends water')) water = second
    if (shutOff === 0 && unit.is('SG1.isolate')) shutOff = second
    frozen = Math.max(frozen, unit.read('SG1.frozenShut'))
  })
  // The full feedwater of a unit, 9.7 kg/s, meets a fifth of its lead. Boiling and heating it to 370 °C would take 14 MW, the slow lead gives 27 kW for each K: 3.5 MW at most. So water must come, after the unit's own warmth is used up.
  expect(water).toBeGreaterThan(10); expect(water).toBeLessThan(60)
  // The alarm comes after 2 s of water, the order after 10.
  within(shutOff - water, 8, 1)
  expect(frozen).toBe(0); expect(unit.alarms()).toContain('SG 1 off, valve stuck'); expect(unit.alarms()).not.toContain('Feed valve 1 stuck')
}, 120_000)

test('a feedwater valve that is still stuck is never called over: its alarm hands over to the one of the isolated unit, and both are over once it moves', () => {
  for (const acknowledged of [false, true]) {
    const unit = operate(), handed = 'SG 1 off, valve stuck'
    unit.order('SG1.feedValveSticks', true); unit.order('PROT.manualTrip', true)
    let second = 0, stands = 0
    unit.run(600, () => {
      second++
      if (acknowledged && second === 20) unit.acknowledge('Feed valve 1 stuck')
      if (unit.lines().includes(handed)) stands++
      expect(unit.over().filter(line => /valve 1|valve stuck/iu.test(line)), `after ${second} s`).toEqual([])
      expect(unit.lines().some(line => /valve 1 stuck|valve stuck/iu.test(line)) || second < 12, `after ${second} s nothing says that the valve is stuck`).toBe(true)
    })
    expect(stands).toBeGreaterThan(500)
    unit.order('SG1.feedValveSticks', false)
    unit.run(60)
    expect(unit.lines().filter(line => /valve 1|valve stuck/iu.test(line))).toEqual([])
    expect(unit.over()).toContain(`Over: ${handed}`)
    if (acknowledged) expect(unit.over()).not.toContain('Over: Feed valve 1 stuck')
    // Whoever acknowledges the one has seen the other.
    if (!acknowledged) expect(unit.over()).toContain('Over: Feed valve 1 stuck')
  }
}, 120_000)

test('air gets into the lead at a seal: the nitrogen it leaves in the gas has an alarm within ten minutes, and nothing else raises it', () => {
  const unit = operate(), told = 'Air gets into the gas'
  unit.order('OX.airLeak', true)
  let alarmS = 0, second = 0, ppm = 0
  unit.run(1_200, () => {
    second++
    if (alarmS === 0 && unit.alarms().includes(told)) alarmS = second
    if (second === 600) ppm = unit.read('VESSEL.nitrogen')
  })
  // A litre a minute at 0 °C is 0.0446 mol, 78 % of it nitrogen, 0.0348 mol. The gas is 506 mol: 31 m³ at 1.05 bar and 500 °C. That is 69 ppm a minute.
  within((unit.read('VESSEL.nitrogen') - ppm) / 10, 69, 6.9)
  expect(alarmS).toBeGreaterThan(180); expect(alarmS).toBeLessThan(600)
  // 18 g of oxygen an hour comes into the lead, which has 13.3 g at its goal: 6 g more after 20 minutes, less what steel and hydrogen take.
  within(unit.read('OX.oxygen'), 1.45, 0.1)
  // Once it is tight the nitrogen no longer rises.
  unit.order('OX.airLeak', false); unit.run(300)
  const left = unit.read('VESSEL.nitrogen'); unit.run(300)
  expect(unit.read('VESSEL.nitrogen')).toBeLessThanOrEqual(left)
}, 120_000)

test('without argon after a trip a leaking seal has the same alarm, and with no leak at all it comes once the gas stands below the air outside', () => {
  const unit = operate()
  unit.order('PROT.manualTrip', true); unit.order('VESSEL.argonLost', true)
  unit.run(300)
  expect(unit.read('VESSEL.nitrogen')).toBe(0)
  const tight = operate(unit.save())
  unit.order('OX.airLeak', true)
  let alarmS = 0, second = 0
  unit.run(600, () => { second++; if (alarmS === 0 && unit.alarms().includes('Air gets into the gas')) alarmS = second })
  // The gas is at most a tenth less than with argon, so the nitrogen in it rises at least as fast: 300 ppm within six minutes.
  expect(alarmS).toBeGreaterThan(180); expect(alarmS).toBeLessThan(420)
  // Shut in at 1.05 bar and some 500 °C it stands at 1.013 bar 27 °C colder, which the cooling lead brings within the first half hour. Only then does air come in, at every seal.
  let belowS = 0, told = 0
  second = 300
  tight.run(2_400, () => {
    second++
    if (belowS === 0 && tight.read('VESSEL.coverGasPressure') < 101_325) { belowS = second; expect(tight.read('VESSEL.nitrogen')).toBeLessThan(5) }
    if (told === 0 && tight.alarms().includes('Air gets into the gas')) told = second
  })
  expect(belowS).toBeGreaterThan(300); expect(belowS).toBeLessThan(1_800); expect(told).toBeGreaterThan(belowS)
}, 120_000)

test('every event that can be taken back is watched, and the two whose line once said "Over:" while the fault stood no longer do', () => {
  // The second button of such an event puts the same orders the other way. All of them are watched in lfr-1.long.ts.
  const taken = lfrEvents.filter(({ id }) => { const orders = id === 'tube-leaks' || id === 'steam-valve-sticks' ? [{ value: true }] : eventOrders(path => !/^(?:CORE\.(?:outlet|inlet|shutDown|starting)|COLD\.bottom)/u.test(path), id, ''); return orders.every(({ value }) => value === false) && !id.startsWith('lead-pump') && id !== 'all-lead-pumps-stop' }).map(({ id }) => id)
  expect([...new Set(wayBack.map(({ back }) => back))].sort()).toEqual([...taken].sort())
  // The instructor's window shows each fault once, in its group, with the same way back beside it.
  const events: ReadonlyArray<LfrEvent> = lfrEvents
  expect(events.filter(({ group }) => group === undefined).map(({ id }) => id).sort()).toEqual([...taken].sort())
  expect([...new Set(events.flatMap(({ id, back }) => back === undefined ? [] : [`${id}: ${back}`]))].sort()).toEqual([...new Set(wayBack.map(({ fault, back }) => `${fault}: ${back}`))].sort())
  expect(wayBack.filter(({ before }) => before !== undefined).flatMap(one => saidWrongly(one, false))).toEqual([])
}, 120_000)

test('an hour at full power, after a trip and after a broken tube: no air in the gas is told, and the argon supply keeps the pressure over its low alarm', () => {
  for (const path of [undefined, 'PROT.manualTrip', 'SG1.tubeBroken']) {
    const unit = operate()
    if (path !== undefined) unit.order(path, true)
    let lowest = Infinity
    unit.run(3_600, () => {
      expect(unit.alarms(), path ?? 'full power').not.toContain('Air gets into the gas')
      lowest = Math.min(lowest, unit.read('VESSEL.coverGasPressure') / 1e5)
    })
    // The lead cools and with it the gas: 1.6 kg of argon have to come in the first hour, and the valve gives 10 g/s. A broken tube lets all of the gas go into the tank first.
    if (path !== 'SG1.tubeBroken') expect(lowest, path ?? 'full power').toBeGreaterThan(1.02)
    if (path === 'PROT.manualTrip') within(lowest, 1.024, 0.003)
  }
}, 120_000)

test('a feedwater valve sticks open and all lead pumps are lost: with its own isolation the plant goes on, and without it water comes down the steam line, the drains take it, and the plant goes on until a person isolates the unit', () => {
  const begin = (staysOpen: boolean) => {
    const unit = operate()
    unit.order('SG1.staysOpen', staysOpen); unit.order('SG1.feedValveSticks', true)
    unit.run(5)
    for (let pump = 1; pump <= 8; pump++) unit.order(`LP${pump}.run`, false)
    return unit
  }
  const watched = (unit: ReturnType<typeof operate>, seconds: number) => {
    let second = 0, alarmAt = 0, overAt = 0, mostDrain = 0
    unit.run(seconds, () => {
      second++
      const said = unit.alarms().includes('Water in the steam line')
      if (alarmAt === 0 && said) alarmAt = second
      if (alarmAt > 0 && overAt === 0 && !said) overAt = second
      mostDrain = Math.max(mostDrain, unit.read('HDR.drainFlow'))
    })
    return { alarmAt, overAt, mostDrain }
  }
  // With its own isolation no water reaches the line: no drain opens, and nothing is said of it.
  const own = begin(false), quiet = watched(own, 2_700)
  expect(own.firstCause()).toBe('Lead pumps slow'); within(own.read('HDR.pressure'), 16.6, 0.4); expect(own.read('SG1.frozenShut')).toBe(0)
  expect(quiet).toEqual({ alarmAt: 0, overAt: 0, mostDrain: 0 })

  // Without it, and nobody acting. The calculation once ended here after 2,262 s, with the line full. Reckoned before the run:
  // The alarm: 3 % of the line's 5 m³ are 150 l, 86 kg of water at 350 °C (575 kg/m³). SG 1 sends 11 kg/s from its own alarm at about 22 s on, so not
  // before 22 + 86 / 11 = 30 s; the 250 kg of steam in the line cool to boiling first, so later than that, and within three minutes.
  // Settled: the stuck valve stands where it passed 9.69 kg/s across 18.2 - 16.8 = 1.4 MPa. With no pressure left behind it, it has 17.5 - 1.4 = 16.1 MPa
  // across it: 9.69 x (16.1 / 1.4)^0.5 = 33 kg/s, and a little more through tubes that hold water alone: 31 to 37 kg/s. Turbine, bypass and top heater are
  // shut, so all of it leaves by the drains, which stand open by the water: 2 % + 23 % x 33 / 90 = 10.4 %. The line is far from full.
  const left = begin(true), alone = watched(left, 2_700)
  expect(alone.alarmAt).toBeGreaterThan(30); expect(alone.alarmAt).toBeLessThan(180); expect(alone.overAt).toBe(0)
  expect(left.alarms()).toContain('SG 1 sends water'); expect(left.alarms()).toContain('Turbine tripped')
  within(left.read('SG1.feedFlow'), 34, 3); within(left.read('HDR.drainFlow'), left.read('SG1.feedFlow'), 0.5)
  within(left.read('HDR.waterInLine'), valueOf('steamLineDrainsOpenPercent') + (valueOf('steamLineDrainsWidePercent') - valueOf('steamLineDrainsOpenPercent')) * left.read('HDR.drainFlow') / valueOf('steamLineDrainKgPerS'), 0.05)
  expect(left.read('HDR.waterInLine')).toBeLessThan(12)

  // A person isolates SG 1 by hand five minutes in, as the alarm says. Steam and feedwater shut together within 2 s. The drains then empty the line down
  // to their pots: from 4.8 % (2 + 23 x 11 / 90) to 3 % are 1.8 % of 5 m³, 52 kg, at 11 kg/s falling to 4 kg/s: some 8 s, so the alarm is over within half a minute.
  // The unit is blown down into the relief tank to what the lead around its tubes presses, 0.4 MPa; the other seven keep their steam.
  const helped = begin(true), before = watched(helped, 300)
  expect(before.alarmAt).toBe(alone.alarmAt); expect(before.overAt).toBe(0)
  helped.order('SG1.isolate', true)
  const after = watched(helped, 600)
  expect(after.alarmAt).toBeLessThanOrEqual(1); expect(after.overAt).toBeGreaterThan(0); expect(after.overAt).toBeLessThan(30)
  expect(helped.is('SG1.isolated')).toBe(true); within(helped.read('SG1.pressure'), 0.4, 0.05); expect(helped.read('HDR.pressure')).toBeGreaterThan(16)
  expect(helped.read('HDR.waterInLine')).toBeLessThan(valueOf('steamLineWaterPercent')); expect(helped.read('HDR.drainFlow')).toBeLessThan(1)

  // Isolated late, twenty minutes in, the unit is full of water at 179 °C that boils where it stands. This once ended the calculation about three minutes on. It holds 0.26 m³
  // at 886 kg/m³, 230 kg, and at 1 MPa its blow-down passes 9.5 x (1.0 - 0.4) / 16.1 = 0.35 kg/s: empty after 230 / 0.35 = 660 s, and down to the 0.4 MPa of the lead around its tubes.
  const late = begin(true)
  late.run(1_200); late.order('SG1.isolate', true); late.run(1_200)
  expect(late.is('SG1.isolated')).toBe(true); within(late.read('SG1.pressure'), 0.4, 0.05); expect(late.read('HDR.waterInLine')).toBeLessThan(valueOf('steamLineWaterPercent'))
}, 120_000)

test('water in the steam line trips the turbine and holds its reset while it stands; after a reactor trip, a turbine trip and a lost grid no water stands there and nothing is said', () => {
  for (const path of ['PROT.manualTrip', 'TG.trip', 'GRID.lost'] as const) {
    const unit = operate()
    unit.order(path, true)
    let mostDrain = 0, said = false, held = false
    unit.run(900, () => {
      mostDrain = Math.max(mostDrain, unit.read('HDR.drainFlow')); said ||= unit.alarms().includes('Water in the steam line'); held ||= unit.resetRefused()?.includes('water in the steam line') === true
    })
    expect({ path, mostDrain, said, held }).toEqual({ path, mostDrain: 0, said: false, held: false })
  }
  // Water laid into the line at full power, the turbine on line: a tenth of its 5 m³, 0.5 m³ of boiling water (288 kg at 165 bar) under 4.5 m³ of steam (510 kg).
  const first = operate()
  first.run(5)
  const save = first.save(), header = save.physics.steam.cycle.header, boiling = boilingAt(header.mpa), waterKg = 0.5 / boiling.waterV, steamKg = 4.5 / boiling.steamV
  within(waterKg, 288, 3); within(steamKg, 510, 5)
  const wet = operate({ ...save, physics: { ...save.physics, steam: { ...save.physics.steam, cycle: { ...save.physics.steam.cycle, header: { kg: waterKg + steamKg, kj: waterKg * boiling.waterH + steamKg * boiling.steamH - 5 * header.mpa * 1_000, mpa: header.mpa } } } } })
  wet.run(1)
  expect(wet.alarms()).toContain('Turbine tripped'); expect(wet.resetRefused()).toBe('"Turbine trip: water in the steam line" still stands'); expect(wet.read('HDR.drainFlow')).toBeGreaterThan(0)
  // The eight units send 77.5 kg/s of steam some 700 kJ/kg hotter than boiling, 54 MW; to boil 288 kg off takes 288 x 895 kJ = 258 MJ, less what the
  // drains take: the water is gone within 5 s, its alarm of 2 s may not even come, and the reset is free again. The plant goes on.
  wet.run(9)
  expect(wet.read('HDR.waterInLine')).toBe(0); expect(wet.read('HDR.drainFlow')).toBe(0); expect(wet.resetRefused()).toBeUndefined()
  wet.run(600)
  expect(wet.alarms()).not.toContain('Water in the steam line'); expect(wet.read('HDR.waterInLine')).toBe(0)
}, 120_000)

test('the grid is lost at full power and comes back: turbine, trip, diesels and pumps in their order', () => {
  const unit = operate(), seen = new Map<string, number>()
  unit.order('GRID.lost', true)
  let second = 0, coldestC = Infinity, dieselKw = 0
  const look = () => {
    second++
    for (const title of unit.alarms()) if (!seen.has(title)) seen.set(title, second)
    if (!seen.has('buses back') && second > 2 && unit.is('BUSA.energized') && unit.is('BUSB.energized')) seen.set('buses back', second)
    if (!seen.has('trip') && unit.is('CORE.tripOrder')) seen.set('trip', second)
    coldestC = Math.min(coldestC, unit.read('COLD.coldestLead')); dieselKw = Math.max(dieselKw, unit.read('DGA.power'), unit.read('DGB.power'))
  }
  unit.run(1_800, look)
  // With no grid to take its power the turbine trips in the same step, and both buses are dead. A lead pump halves its speed in 3 s, so after
  // 3 x (1/0.8 - 1) = 0.75 s it is under 80 %, and 1 s later the reactor trips. A diesel takes 8 s to its speed and 2 more to its bus.
  for (const title of ['Grid lost', 'Turbine tripped', 'Bus A without power', 'Bus B without power', 'Sea pump A stopped']) expect([title, seen.get(title)]).toEqual([title, 1])
  expect(seen.get('trip')).toBe(2); expect(unit.firstCause()).toBe('Lead pumps slow'); within(seen.get('buses back')!, 10, 1)
  expect(unit.is('GCB.closed')).toBe(false); expect(unit.read('GRID.netPower')).toBe(0)
  // The five pumps of a bus stand under it.
  const dark = operate()
  dark.order('GRID.lost', true)
  dark.run(3)
  expect(dark.lines()).toEqual(expect.arrayContaining(['Bus A without power (+5 follow)', 'Bus B without power (+5 follow)', 'Grid lost', 'Turbine tripped'])); expect(dark.lines()).toHaveLength(5)
  // The coldest is lead held up by standing pumps in the first quarter of a minute.
  expect(coldestC).toBeGreaterThan(370); expect(dieselKw).toBeGreaterThan(200); expect(dieselKw).toBeLessThan(1_500)
  const dieselsKw = unit.read('DGA.power') + unit.read('DGB.power')
  unit.order('GRID.lost', false)
  unit.run(2)
  expect([unit.is('BUSA.energized'), unit.is('BUSB.energized'), unit.read('DGA.power'), unit.alarms().includes('Grid lost')]).toEqual([true, true, 0, false])
  // The grid gives what the two diesels gave.
  within(unit.read('GRID.importPower'), dieselsKw, 0.1 * dieselsKw)
  unit.run(610)
  expect([unit.read('DGA.speed'), unit.read('DGB.speed')]).toEqual([0, 0])
}, 120_000)

test('a safety valve sticks open: an alarm names it, isolating the unit ends the loss, and without help the plant runs out of feedwater and trips', () => {
  const blowing = () => { const unit = operate(); unit.order('SG1.safetyValveSticks', true); unit.run(60); return unit }
  const helped = blowing()
  expect(helped.alarms()).toContain('SG 1 safety valve stuck')
  // Steam as fast as sound goes by the pressure: made for 1.1 x 9.7 kg/s at 185 bar, the valve passes 9.5 at 165.
  const lost = helped.read('SG1.feedFlow') - helped.read('SG1.steamFlow')
  within(lost, 1.1 * valueOf('steamFlowKgPerS') / 8 * 165 / 185, 0.95)
  helped.order('SG1.isolate', true)
  helped.run(60)
  const water = (unit: ReturnType<typeof operate>) => unit.read('COND.level') + unit.read('DEA.level'), before = water(helped)
  expect(helped.read('SG1.feedFlow')).toBe(0); within(helped.read('SG1.pressure'), 0.1, 0.01)
  helped.run(900)
  within(water(helped), before, 1)
  expect(helped.is('CORE.tripOrder')).toBe(false); expect(helped.read('TG.electricPower')).toBeGreaterThan(49)
  // Shut again and put back, it fills with steam and takes its feedwater.
  helped.order('SG1.safetyValveSticks', false); helped.order('SG1.isolate', false)
  helped.run(900)
  within(helped.read('SG1.feedFlow'), valueOf('steamFlowKgPerS') / 8, 0.2); expect(helped.alarms()).toEqual([])

  const left = blowing(), seen = new Map<string, number>()
  let minute = 1
  while (!left.is('CORE.tripOrder') && minute < 200) { left.run(60); minute++; for (const title of left.alarms()) if (!seen.has(title)) seen.set(title, minute) }
  expect(left.firstCause()).toBe('Feedwater lost')
  // Half of 40 t in the condenser and 18 t in the deaerator, from 60 % down to the 10 % at which the pumps stop, lasted 66 minutes at 9.5 kg/s while nothing filled the plant up.
  // Now the make-up pump brings 5 kg/s from the fourth minute on, and 4.5 kg/s are lost: 215 s + 17,000 kg / 4.5 + 17,950 kg / 4.5 = 7,983 s, 133 minutes (lfr-1-water.test.ts).
  within(minute, 134, 5)
  expect(seen.get('Make-up pump runs')).toBeLessThan(seen.get('Condensate level low')!)
  expect(seen.get('Condensate level low')).toBeLessThan(seen.get('Deaerator level low')!); expect(seen.get('Deaerator level low')).toBeLessThan(minute - 5)
}, 120_000)

test('the air dampers fall shut: an alarm says so, and the lead warms by what the air no longer takes', () => {
  const dry = (shut: boolean) => {
    const unit = operate()
    unit.order('PROT.manualTrip', true); unit.order('FP.feedAutomatic', false); unit.order('FP.feedDemand', 0); unit.order('DMP.fallenShut', shut)
    unit.run(120)
    const alarm = unit.asks().includes('Air dampers stuck')
    let airKj = 0
    unit.run(1_800, () => { airKj += unit.read('RVAC.heat') })
    return { alarm, airKj, leadC: unit.read('COLD.temperature') }
  }
  const open = dry(false), shut = dry(true)
  expect([open.alarm, shut.alarm]).toEqual([false, true])
  // All lead and steel hold 269 MJ for each K.
  expect(shut.leadC - open.leadC).toBeGreaterThan(3)
  within(shut.leadC - open.leadC, (open.airKj - shut.airKj) / 269e3, 0.7)
}, 120_000)

test('the lead heaters of bus A are lost: half the heat at the same setting, an alarm, and the lead is still held', () => {
  const unit = operate()
  unit.order('PROT.manualTrip', true)
  // Above 420 °C no rod heats, whoever asks for it, so much feedwater cools the lead first.
  unit.order('FP.feedAutomatic', false); unit.order('FP.feedDemand', 100)
  unit.run(1_500)
  expect(unit.read('COLD.temperature')).toBeLessThan(415)
  unit.order('VESSEL.heatersAutomatic', false); unit.order('VESSEL.heaterDemand', 100)
  unit.run(5)
  within(unit.read('VESSEL.heaterPower'), 960, 1)
  unit.order('VESSEL.heatersLost', true)
  unit.run(5)
  within(unit.read('VESSEL.heaterPower'), 480, 1); expect(unit.alarms()).toContain('Half the lead heaters lost')
  // After a trip it still speaks for itself, though the list speaks for the lead.
  expect(unit.asks()).toContain('Half the lead heaters lost')
  unit.order('VESSEL.heatersLost', false)
  unit.run(2)
  within(unit.read('VESSEL.heaterPower'), 960, 1); expect(unit.alarms()).not.toContain('Half the lead heaters lost')
}, 120_000)

test('one steam generator alone has feedwater after a trip: it takes what its own lead can warm, and the state of the unit does not come and go', () => {
  const unit = operate()
  unit.order('PROT.manualTrip', true)
  unit.run(60)
  for (let other = 2; other <= 8; other++) unit.order(`SG${other}.isolate`, true)
  let state = unit.leadState(), changes = 0
  // It used to change 183 times in this hour and a half.
  unit.run(5_400, () => { const now = unit.leadState(); if (now !== state) changes++; state = now })
  expect(changes).toBeLessThan(10)
}, 120_000)

test('with both sea pumps stopped their alarms come before anything that follows from it', () => {
  const unit = operate()
  unit.order('COND.seaWaterLost', true)
  unit.run(5)
  expect(unit.lines().sort()).toEqual(['Sea pump A stopped', 'Sea pump B stopped'])
})

test('the size of the slices of time and a save at any moment never change a run, bit for bit', () => {
  const run = (sliceMs: number, saveEach: number) => {
    let unit = createLfrUnit({ plant, sceneId: 'run:slices' as SceneId }), order = (path: string, value: ProcessVariableValue) => unit.instance.runtime.writeCommand({ type: 'setVariable', path: path as VariablePath, value })
    const until = (ms: number) => { for (let n = 1; unit.instance.runtime.advancedMs() < ms; n++) {
      unit.advance(Math.min(sliceMs, ms - unit.instance.runtime.advancedMs()), () => at)
      if (n % saveEach === 0) unit = createLfrUnit({ plant, sceneId: 'run:slices' as SceneId, saved: unitSaveSchema.parse(structuredClone(unit.save())) })
    } }
    until(5_000); order('SG1.safetyValveSticks', true); until(20_000); order('GRID.lost', true); until(90_000)
    return unit.save()
  }
  const whole = run(1_000, Infinity)
  expect(run(37, 90)).toEqual(whole); expect(run(20_000, 1)).toEqual(whole)
}, 120_000)

test('what follows from one cause stands under it, with its number and its name: with four faults and all lead pumps lost no more lines stand than the picture has room for', () => {
  const rules = new Set(plant.automation.rules.map(({ id }) => id))
  for (const [follower, causes] of followsFrom) expect([follower, ...causes].filter(id => !rules.has(id))).toEqual([])
  const two = operate()
  two.order('LP1.run', false); two.order('LP3.run', false)
  two.run(5)
  // Two of a kind are still named one by one.
  expect(two.lines()).toEqual(expect.arrayContaining(['Lead pump 1 stopped', 'Lead pump 3 stopped']))
  const unit = operate()
  let most = 0, all = 0
  const look = () => {
    const lines = unit.lines(), hidden = lines.reduce((sum, line) => sum + Number(/\(\+(\d+) follows?\)$/u.exec(line)?.[1] ?? 0), 0)
    // Every alarm that stands is a line, or counted on one.
    expect(lines.length + hidden).toBe(unit.alarms().length + unit.tripCount())
    most = Math.max(most, lines.length); all = Math.max(all, unit.alarms().length)
  }
  for (const path of ['OX.airLeak', 'VESSEL.argonLost', 'SG1.feedValveSticks']) unit.order(path, true)
  unit.run(60, look)
  unit.order('SG1.tubeBroken', true)
  unit.run(120, look)
  unit.order('TOP.steamLost', true)
  for (let pump = 2; pump <= 8; pump++) unit.order(`LP${pump}.run`, false)
  unit.run(120, look)
  // Pump 1 stands beside the broken tube, and so does the steam in the gas; the other seven are one alarm.
  expect(unit.lines()).toContain('Lead pumps stopped (+7 follow)'); expect(unit.lines()).toContain('SG 1 tube broken (+3 follow)')
  expect(all).toBeGreaterThan(14); expect(most).toBeLessThanOrEqual(10)
}, 120_000)

test('the long fault that once left more than thirty alarms standing: an oxygen probe, a pump, a feedwater valve and the heating steam, then all lead pumps', () => {
  const unit = operate()
  let most = 0, all = 0
  const look = () => {
    const lines = unit.lines(), hidden = lines.reduce((sum, line) => sum + Number(/\(\+(\d+) follows?\)$/u.exec(line)?.[1] ?? 0), 0), standing = unit.alarms().length + unit.tripCount()
    expect(lines.length + hidden).toBe(standing)
    most = Math.max(most, lines.length); all = Math.max(all, standing)
  }
  for (const [path, value] of [['OX.sensorDrifts', true], ['LP1.run', false], ['SG1.feedValveSticks', true], ['TOP.steamLost', true]] as const) { unit.order(path, value); unit.run(60, look) }
  for (const pump of units) unit.order(`LP${pump}.run`, false)
  unit.run(900, look)
  expect(all).toBeGreaterThan(24); expect(most).toBeLessThanOrEqual(10)
}, 120_000)

test('an alarm that comes under a cause acknowledged before calls again on that line, and one press acknowledges it', () => {
  const unit = operate()
  for (const pump of [1, 2, 3]) unit.order(`LP${pump}.run`, false)
  unit.run(5)
  expect(unit.calling()).toContain('Lead pumps stopped (+3 follow)')
  unit.acknowledge('Lead pumps stopped')
  expect(unit.calling().filter(line => line.startsWith('Lead pump'))).toEqual(['Lead pumps slow'])
  for (const pump of [4, 5, 6, 7, 8]) unit.order(`LP${pump}.run`, false)
  unit.run(5)
  expect(unit.calling()).toContain('Lead pumps stopped (+8 follow)')
  // It goes on calling, though the cause itself was acknowledged and has long stood.
  unit.run(60)
  expect(unit.calling()).toContain('Lead pumps stopped (+8 follow)'); expect(unit.standing()).not.toContain('Lead pumps stopped (+8 follow)')
  // Started again, all that is over and nobody has seen is one line, and says that it is over. No pump rings for coming up to speed.
  for (const pump of units) unit.order(`LP${pump}.run`, true)
  unit.run(30)
  expect(unit.calling()).toContain('Over: Lead pump 4 stopped (+4 alike)'); expect(unit.calling().filter(line => /Lead pump \d/.test(line))).toHaveLength(1)
  unit.acknowledge('Over: Lead pump 4')
  expect(unit.calling().filter(line => /Lead pump \d/.test(line))).toEqual([])
  for (const pump of units) unit.order(`LP${pump}.run`, false)
  unit.run(5)
  unit.acknowledge('Lead pumps stopped')
  expect(unit.calling().filter(line => line.startsWith('Lead pumps stopped'))).toEqual([])
})

test('the dampers are stuck and all lead pumps lost: the list says where the dampers stand, and their alarm still speaks', () => {
  const unit = operate()
  unit.order('DMP.fallenShut', true)
  for (const pump of units) unit.order(`LP${pump}.run`, false)
  // The pool passes 480 °C after about half an hour, a little sooner without the air.
  unit.run(2_700)
  expect(unit.leadState()).toBe('too-hot'); expect(unit.asks()).toContain('Air dampers stuck')
  expect(unit.list()).toContainEqual({ text: 'The air dampers are 0 % open and do not follow: they were set to 100 % when the session began. With that the lead, too hot already, gets more heat than it loses. The lead heaters are off.', good: false }); expect(wronglySaid(unit.instance, undefined, unit.list())).toEqual([])
}, 120_000)

test('of cold lead the list says that it is there, for as long as it is; the order that cannot wait is the alarm of the stuck valve', () => {
  const lead = (unit: ReturnType<typeof operate>) => unit.list()[4]!.text
  const stuck = operate()
  stuck.order('SG1.feedValveSticks', true); stuck.order('PROT.manualTrip', true)
  stuck.run(25)
  expect(lead(stuck)).toStartWith('Somewhere lead is below'); expect(stuck.asks()[0]).toBe('Feed valve 1 stuck')
  let isolated = 0
  stuck.run(90, () => { if (stuck.is('SG1.isolate') && /^Somewhere lead/.test(lead(stuck))) isolated++; expect(wronglySaid(stuck.instance, undefined, stuck.list())).toEqual([]) })
  // It dips on for about a minute after it is shut off.
  expect(isolated).toBeGreaterThan(20); expect(lead(stuck)).not.toContain('Somewhere lead')
  // The grid is lost: lead is cold for a few seconds while the pumps stand, and no word of it stays once it is warm.
  const dark = operate()
  let cold = 0
  dark.order('GRID.lost', true); dark.run(1)
  dark.run(300, () => { if (!dark.is('CORE.shutDown')) return; if (/^Somewhere lead/.test(lead(dark))) cold++; expect(wronglySaid(dark.instance, undefined, dark.list())).toEqual([]) })
  expect(cold).toBeLessThan(10); expect(dark.read('COLD.coldestLead')).toBeGreaterThan(400)
}, 120_000)

test('after a trip a lead pump turns slowly, and neither its motor nor the grid reads as if it took nothing', () => {
  const unit = operate()
  unit.order('PROT.manualTrip', true)
  unit.run(120)
  // A fifth of the speed takes a hundred and twenty-fifth of 16.4 kW: 0.13 of 30.
  within(unit.read('LP1.motorLoad'), 100 * 16.4 / 125 / valueOf('leadPumpMotorKw'), 0.05)
  expect(formatQuantity(unit.read('LP1.motorLoad'), 'percent')).toMatch(/^0\.[1-9]/)
  // Nothing is made any more, so the grid gives what the plant's own motors take, and says so.
  expect(unit.is('GCB.closed')).toBe(false); within(-1_000 * unit.read('GRID.netPower'), unit.read('GRID.importPower'), 0.01); expect(unit.read('GRID.importPower')).toBeGreaterThan(300)
})

test('all lead pumps stand for ten minutes and start again: the lead cools by the planned 30 degrees an hour, and nothing is caught up', () => {
  const unit = operate()
  for (const pump of units) unit.order(`LP${pump}.run`, false)
  unit.run(600)
  // No unit is fed while its pump stands, so the lead warmed meanwhile.
  expect(unit.read('FWH.flow')).toBe(0); expect(unit.read('COLD.changePerHour')).toBeGreaterThan(20)
  for (const pump of units) unit.order(`LP${pump}.run`, true)
  let fastest = 0
  const look = () => { fastest = Math.min(fastest, unit.read('COLD.changePerHour')) }
  unit.run(1_500, look)
  // By hand and back again the course starts from where the lead is, too: an hour by hand would have put it 30 degrees ahead.
  unit.order('FP.feedAutomatic', false); unit.order('FP.feedDemand', 1)
  unit.run(1_200)
  unit.order('FP.feedAutomatic', true)
  unit.run(1_200, look)
  // A course that ran on through the ten minutes would be 5 degrees and what the lead warmed ahead: 0.8 MW for each, over 270 MJ/K, is more than 50 degrees an hour on top.
  within(fastest, -valueOf('cooldownKPerH'), 6)
  expect(fastest).toBeGreaterThan(-valueOf('cooldownAlarmKPerH')); expect(unit.alarms()).not.toContain('Lead cools too fast')
}, 120_000)

const happens = (unit: ReturnType<typeof operate>, event: LfrEventId): void => { for (const { path, value } of eventOrders(path => unit.is(path), event, '')) unit.order(path, value) }

test('a lead pump seizes: it stands within a second where a stopped one runs down for seven, an alarm names it, no start is taken, and the lead does what it does past a pump that stands', () => {
  // Reckoned before the run. A rotor that seizes stands 1 s after (leadPumpSeizesS); a pump without its motor halves in 3 s and stands after about 7 s (systems/lead-pumps.md).
  // From then on both legs are the same: lead runs backwards through a standing pump with about 40 % of its full flow of 922 kg/s, and the seven others
  // push about 88 % of the full 7,377 kg/s through the core. So after five minutes the two plants are alike, and the cladding, which was hottest
  // with 587 °C after half a minute with a pump that ran down, is no hotter by more than 1 °C with one that seized: one leg of eight lost 6 s sooner.
  const seized = operate(), stopped = operate()
  seized.run(30); stopped.run(30)
  happens(seized, 'lead-pump-seizes'); happens(stopped, 'lead-pump-stops')
  let second = 0, stoodS = 0, ranDownS = 0, alarmS = 0, hottest = 0, hottestStopped = 0
  const look = (): void => {
    second++
    if (stoodS === 0 && seized.read('LP1.speed') === 0) stoodS = second
    if (ranDownS === 0 && stopped.read('LP1.speed') === 0) ranDownS = second
    if (alarmS === 0 && seized.alarms().includes('Lead pump 1 seized')) alarmS = second
    hottest = Math.max(hottest, seized.read('CORE.claddingTemperature')); hottestStopped = Math.max(hottestStopped, stopped.read('CORE.claddingTemperature'))
    // One pump of eight lost trips nothing, and the other seven are not called seized or slow.
    expect(seized.firstCause()).toBeUndefined(); expect(stopped.alarms().some(alarm => alarm.endsWith('seized'))).toBe(false)
    expect(units.filter(unit => seized.is(`LP${unit}.stuck`) || unit > 1 && seized.is(`LP${unit}.slow`))).toEqual(second < 2 ? [] : [1])
  }
  for (let each = 0; each < 300; each++) { seized.run(1); stopped.run(1); look() }
  expect(stoodS).toBeLessThanOrEqual(2); within(ranDownS, 7, 1); expect(alarmS).toBeLessThanOrEqual(2)
  // Its protection took the motor off and put the switch to "Stop". The alarm of the stopped motor stands under the one that says why.
  expect([seized.is('LP1.run'), seized.is('LP1.driven'), seized.is('LP1.stuck'), seized.is('LP1.slow'), seized.is('LP1.runsBackwards')]).toEqual([false, false, true, true, true])
  expect(seized.lines()).toContain('Lead pump 1 seized (+1 follows)'); expect(seized.lines()).not.toContain('Lead pump 1 stopped'); expect(seized.asks()).toContain('Lead pump 1 seized')
  expect(stopped.lines()).toContain('Lead pump 1 stopped'); expect(stopped.is('LP1.stuck')).toBe(false)
  within(seized.read('LP1.flow'), -0.4 * 922, 40); within(seized.read('CORE.leadFlow'), 0.88 * 7_377, 150)
  within(seized.read('CORE.leadFlow'), stopped.read('CORE.leadFlow'), 5); within(seized.read('CORE.claddingTemperature'), stopped.read('CORE.claddingTemperature'), 0.5)
  within(hottestStopped, 587, 3); expect(hottest).toBeLessThan(hottestStopped + 1); expect(hottest).toBeLessThan(valueOf('claddingAlarmC'))
  expect(seized.list()).toBeUndefined()
  // The stopped pump starts again. The seized one refuses in a plain sentence, as often as it is asked, and stays as it is.
  stopped.order('LP1.run', true); stopped.run(30)
  expect(stopped.is('LP1.driven')).toBe(true); expect(stopped.alarms()).not.toContain('Lead pump 1 stopped')
  for (let each = 0; each < 2; each++) expect(() => seized.order('LP1.run', true)).toThrow('Lead pump 1 stays off: its rotor is stuck, and it cannot be started again')
  seized.run(30)
  expect([seized.is('LP1.run'), seized.is('LP1.driven'), seized.read('LP1.speed')]).toEqual([false, false, 0])
}, 120_000)

test('a second pump lost beside a seized one trips the reactor as soon as beside a stopped one, the seized pump is named after the trip, and the run is alike twice and from a save', () => {
  // Reckoned before the run. A pump counts as slow under 80 % of the speed asked (pumpSlowPercent). One that runs down is there after 0.7 s, one that seizes
  // after 0.2 s, and two slow pumps trip the reactor 1 s later: after 1.7 s at the latest, which a look once a second sees at 2 s, and no later with a seized one.
  const tripS = (first: LfrEventId, other: LfrEventId): number => {
    const unit = operate(); unit.run(30)
    happens(unit, first); unit.run(5); happens(unit, other)
    let second = 0, tripped = 0
    unit.run(10, () => { second++; if (tripped === 0 && unit.firstCause() !== undefined) tripped = second })
    expect(unit.firstCause()).toBe('Lead pumps slow')
    return tripped
  }
  const bothStopped = tripS('lead-pump-stops', 'lead-pump-stops')
  expect(bothStopped).toBe(2)
  for (const [first, other] of [['lead-pump-seizes', 'lead-pump-stops'], ['lead-pump-stops', 'lead-pump-seizes'], ['lead-pump-seizes', 'lead-pump-seizes']] as const) expect(tripS(first, other)).toBeLessThanOrEqual(bothStopped)
  // The event takes the first pump that runs. Pressed again in the same second it finds the same pump, and changes nothing; a second later the next one.
  const begin = (): ReturnType<typeof operate> => { const unit = operate(); unit.run(30); happens(unit, 'lead-pump-seizes'); happens(unit, 'lead-pump-seizes'); unit.run(60); return unit }
  const one = begin(), other = begin()
  expect(units.filter(unit => one.is(`LP${unit}.stuck`))).toEqual([1]); expect(one.firstCause()).toBeUndefined()
  const again = operate(JSON.parse(JSON.stringify(other.save())))
  for (const unit of [one, other, again]) { happens(unit, 'lead-pump-seizes'); unit.run(120) }
  expect(units.filter(unit => one.is(`LP${unit}.stuck`))).toEqual([1, 2]); expect(one.firstCause()).toBe('Lead pumps slow')
  expect(other.save()).toEqual(one.save()); expect(again.save()).toEqual(one.save())
  // After the trip the list and its procedure speak for the lead, and ask to start pumps that stand. The two that cannot be started still have their own alarms, and the list names them.
  expect(one.asks()).toEqual(expect.arrayContaining(['Lead pump 1 seized', 'Lead pump 2 seized']))
  expect(one.list().map(({ text }) => text).join(' ')).toContain('Lead pumps 1 and 2 have seized and cannot be started.')
  // It is an event of the lead group that nothing takes back.
  const event: LfrEvent = lfrEvents.find(({ id }) => id === 'lead-pump-seizes')!
  expect([event.group, event.back]).toEqual(['lead', undefined])
}, 120_000)
