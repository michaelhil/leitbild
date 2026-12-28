import { expect, test } from 'bun:test'
import type { SceneId } from '../src/core/model/index.ts'
import type { ProcessVariableValue, VariablePath } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { formatQuantity } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { followsFrom } from '../src/engines/lead-plant/laws/plant/automation.ts'
import { units } from '../src/engines/lead-plant/laws/plant/graph.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrEvents, type LfrEvent } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { unitSaveSchema } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { createLfrUnit } from '../src/engines/lead-plant/laws/sim/unit.ts'
import { at, operate, plant } from './fixtures/lfr-1-operate.ts'
import { claims, linesOf, sentences, wronglySaid } from './fixtures/lfr-1-said.ts'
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
  const taken = lfrEvents.filter(({ id }) => { const orders = id === 'tube-leaks' ? [{ value: true }] : eventOrders(path => !/^(?:CORE\.(?:outlet|inlet|shutDown|starting)|COLD\.bottom)/u.test(path), id, ''); return orders.every(({ value }) => value === false) && !id.startsWith('lead-pump') && id !== 'all-lead-pumps-stop' }).map(({ id }) => id)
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

test('a feedwater valve sticks open and all lead pumps are lost: the plant goes on, and only without its own isolation the steam line fills with water, which ends the calculation in words', () => {
  const run = (staysOpen: boolean) => {
    const unit = operate()
    unit.order('SG1.staysOpen', staysOpen); unit.order('SG1.feedValveSticks', true)
    unit.run(5)
    for (let pump = 1; pump <= 8; pump++) unit.order(`LP${pump}.run`, false)
    unit.run(2_700)
    return unit
  }
  const unit = run(false)
  expect(unit.firstCause()).toBe('Lead pumps slow'); within(unit.read('HDR.pressure'), 16.6, 0.4); expect(unit.read('SG1.frozenShut')).toBe(0)
  // One unit's stuck feedwater, at least 10 kg/s and up to 35 as the pressure falls, fills the 5 m³ of the steam line and all the cold steam in the condenser's way within the hour.
  expect(() => run(true)).toThrow('The main steam line has filled with water')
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
  while (!left.is('CORE.tripOrder') && minute < 100) { left.run(60); minute++; for (const title of left.alarms()) if (!seen.has(title)) seen.set(title, minute) }
  expect(left.firstCause()).toBe('Feedwater lost')
  // Nothing fills the plant up. Half of 40 t in the condenser and 18 t in the deaerator, from 60 % down to the 10 % at which the pumps stop, last 66 minutes at 9.5 kg/s.
  within(minute, 66, 4)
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
  expect(unit.list()).toContainEqual({ text: 'The air dampers are 0 % open and do not follow: they were set to 100 % when the scene began. With that the lead, too hot already, gets more heat than it loses. The lead heaters are off.', good: false }); expect(wronglySaid(unit.instance, undefined, unit.list())).toEqual([])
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

// What parts a leaking tube from a meter that drifts and from an argon valve that sticks: reckoned by hand on 25 December, before the run, with 506 mol of gas.
const minutesAfter = [5, 10, 18, 22, 30] as const
for (const [event, moisturePpm, hydrogenPpm, bar] of [
  ['tube-leaks', [66, 197, 1_000, 2_220, 10_900], [5.5, 6.9, 15.5, 29, 123], [1.05, 1.05, 1.051, 1.053, 1.063]],
  ['moisture-meter-off', [220, 420, 740, 900, 1_220], [5, 5, 5, 5, 5], [1.05, 1.05, 1.05, 1.05, 1.05]],
  ['argon-valve-sticks', [18, 16, 13, 12, 11], [5, 5, 5, 5, 5], [1.117, 1.12, 1.12, 1.12, 1.12]],
] as const) test(`${event}: moisture, hydrogen and pressure go as reckoned, and no alarm says what is not so`, () => {
  const unit = operate()
  for (const { path, value } of eventOrders(path => unit.is(path), event, 'any')) unit.order(path, value)
  const wrong = new Set<string>()
  let second = 0, ventS = 0
  unit.run(2_100, () => {
    second++
    if (ventS === 0 && unit.alarms().includes('Gas vent almost wide open')) ventS = second
    if (second % 10 === 0) {
      const said = linesOf(unit.instance, 'standing', []).filter(({ where }) => where === 'alarm').flatMap(({ text }) => sentences(text))
      for (const sentence of said) if (!claims.some(([words]) => words.test(sentence))) wrong.add(`not checked: ${sentence}`)
      for (const one of wronglySaid(unit.instance, undefined, []).filter(one => one.startsWith('alarm'))) wrong.add(one)
    }
    const at = minutesAfter.indexOf(second / 60 as never)
    if (at < 0) return
    within(unit.read('VESSEL.moisture'), moisturePpm[at]!, 0.2 * moisturePpm[at]!); within(unit.read('VESSEL.hydrogen'), hydrogenPpm[at]!, Math.max(0.6, 0.15 * hydrogenPpm[at]!)); within(unit.read('VESSEL.coverGasPressure') / 1e5, bar[at]!, 0.008)
  })
  expect([...wrong]).toEqual([]); expect(unit.firstCause()).toBeUndefined()
  // From 1.05 bar on, 2 g of argon for each mbar: 1.11 bar after three and a half minutes, with the vent opening all the while.
  if (event === 'argon-valve-sticks') within(ventS, 210, 40); else expect(ventS).toBe(0)
}, 120_000)

test('the vent is never almost wide open in an ordinary trip, a change of load, or a trip without lead pumps, when the pool warms', () => {
  for (const orders of [[['PROT.manualTrip', true]], [['TG.loadDemand', 25]], [['PROT.manualTrip', true], ...units.map(unit => [`LP${unit}.run`, false] as const)]] as const) {
    const unit = operate()
    for (const [path, value] of orders) unit.order(path, value)
    let highest = 0
    const look = (): void => { highest = Math.max(highest, unit.read('VESSEL.coverGasPressure') / 1e5) }
    unit.run(1_800, look)
    if (orders[0]![0] === 'TG.loadDemand') { unit.order('TG.loadDemand', valueOf('grossPowerMw')); unit.run(1_800, look) }
    expect(highest, String(orders[0]![0])).toBeLessThan(1.1)
  }
}, 120_000)

test('a tube leaks in any of the eight steam generators, never in one that is isolated, and only one at a time', () => {
  const leaks = (when: string, read: (path: string) => boolean = () => false): string => String(eventOrders(read, 'tube-leaks', when)[0]!.path)
  // Sixty-four times: were it by chance, each unit would be left out by one try in 5,000.
  const found = Array.from({ length: 64 }, (_, n) => leaks(`run:${n} 600000`))
  expect([...new Set(found)].sort()).toEqual(units.map(unit => `SG${unit}.tubeLeaks`)); expect(leaks('run:7 600000')).toBe(leaks('run:7 600000'))
  expect(Array.from({ length: 64 }, (_, n) => leaks(`run:${n} 600000`, path => path === 'SG3.isolate'))).not.toContain('SG3.tubeLeaks')
  expect(() => leaks('run', path => path === 'SG5.tubeLeaks')).toThrow('A tube leaks already'); expect(() => leaks('run', path => path.endsWith('.isolate'))).toThrow('No steam generator is in service')
  // Once the leaking one is isolated, another may leak.
  expect(leaks('run', path => path === 'SG5.tubeLeaks' || path === 'SG5.isolate')).not.toBe('SG5.tubeLeaks')
})

test('a leak is found in time: begun at the second alarm, three minutes for each steam generator, also where the last one leaks', () => {
  const unit = operate()
  unit.order('SG8.tubeLeaks', true)
  let second = 0
  while (!unit.alarms().includes('Much moisture in the gas') && second < 2_400) { unit.run(1); second++ }
  within(second / 60, 18, 2)
  // Two flow meters do not name the unit before the trip: 3 % of 9.7 kg/s are 290 g/s, and the leak is at 0.04 g/s. Growing by a factor of e every 300 s, it would get there after an hour.
  expect(units.map(one => unit.read(`SG${one}.missingSteam`))).toEqual(units.map(() => 0))
  const rises: number[] = []
  for (const one of units) {
    unit.order(`SG${one}.isolate`, true); unit.run(120)
    const before = unit.read('VESSEL.moisture'); unit.run(60); rises.push(unit.read('VESSEL.moisture') / before)
    if (one < 8) unit.order(`SG${one}.isolate`, false)
  }
  // The right one is told by the moisture: it grows by a fifth in a minute as long as the hole is fed. After it only the dryer works, 0.124 mol/s out of 506 mol: 1.5 % less in a minute, and a quarter less in twenty.
  for (const rise of rises.slice(0, -1)) expect(rise).toBeGreaterThan(1.1)
  within(rises.at(-1)!, 0.985, 0.01)
  const found = unit.read('VESSEL.moisture'); unit.run(1_200)
  expect(unit.firstCause()).toBeUndefined(); expect(unit.is('RT.discOneBurst')).toBe(false); within(unit.read('VESSEL.moisture') / found, 0.74, 0.08)
  // Each one that was isolated has emptied itself into the relief tank: eight times 2 K bring its alarm, which says so.
  within(unit.read('RT.temperature'), 25 + 8 * 2, 1); expect(unit.alarms()).toContain('Relief tank warm')
}, 120_000)

/** Steps 1 to 3 of the procedure LFR01-GAS, by its rules alone, with nothing read that a crew does not see. Each look is two minutes after the last. */
const gasProcedureWorked = (unit: ReturnType<typeof operate>): { readonly found: 'argon' | 'meter' | 'too late' | number; readonly atMin: number } => {
  let second = 0
  const run = (seconds: number): void => { unit.run(seconds); second += seconds }
  while (unit.procedure() !== 'LFR01-GAS' && second < 3_600) run(1)
  while (second < 5_400) {
    const moisture = unit.read('VESSEL.moisture'), hydrogen = unit.read('VESSEL.hydrogen')
    if (unit.read('VESSEL.argonVent') >= 80) return { found: moisture > 1_000 ? 'too late' : 'argon', atMin: second / 60 }
    if (hydrogen >= 10 && hydrogen < moisture) break
    if (moisture >= 1_000) return { found: 'meter', atMin: second / 60 }
    run(120)
  }
  for (const one of units) {
    unit.order(`SG${one}.isolate`, true); run(120)
    const before = unit.read('VESSEL.moisture'); run(60)
    if (unit.read('VESSEL.moisture') <= before) return { found: one, atMin: second / 60 }
    // The foldout: a leak that still goes on, and the vent at 80 %.
    if (unit.read('VESSEL.argonVent') >= 80) return { found: 'too late', atMin: second / 60 }
    unit.order(`SG${one}.isolate`, false)
  }
  return { found: 'too late', atMin: second / 60 }
}

test('the procedure for steam in the gas, worked by its rules alone, tells the three causes apart, finds the leaking unit and trips nothing', () => {
  for (const [order, found, atMin] of [['SG8.tubeLeaks', 8, 40], ['VESSEL.moistureDrifts', 'meter', 27], ['VESSEL.argonValveSticks', 'argon', 4]] as const) {
    const unit = operate()
    expect(unit.procedure()).toBeUndefined()
    unit.order(order, true)
    const worked = gasProcedureWorked(unit)
    expect(worked.found, order).toBe(found); within(worked.atMin, atMin, 2)
    unit.run(600)
    expect(unit.firstCause(), order).toBeUndefined(); expect(units.filter(one => unit.is(`SG${one}.isolate`))).toEqual(typeof found === 'number' ? [found] : [])
  }
}, 120_000)

test('with one steam generator isolated the output settles by itself, and a lower "Load asked for" only takes more away: the procedure leaves it alone', () => {
  // Whoever tried it read 50 MW with the load left at 57.8, and 42 with 49 asked for: the feedwater and the lead of all follow the load asked for, and its correction is at most 5 %.
  const left = operate(), lowered = operate()
  for (const unit of [left, lowered]) unit.order('SG6.isolate', true)
  lowered.order('TG.loadDemand', 49)
  for (const unit of [left, lowered]) unit.run(1_200)
  within(left.read('TG.electricPower'), 50, 1.5); within(lowered.read('TG.electricPower'), 42, 2)
}, 120_000)

/** The one condition for every way into the trip by hand (LFR01-GAS): the moisture still rises, read twice a minute apart, and there is hydrogen from steam on hot lead. */
const steamStillComesIn = (unit: ReturnType<typeof operate>): boolean => {
  const before = unit.read('VESSEL.moisture'); unit.run(60)
  return unit.read('VESSEL.moisture') > before && unit.read('VESSEL.hydrogen') > 10
}
test('only a leak that still goes on leads to the trip by hand: not one that was isolated, nor a meter that is off, nor too much argon, with a trip or without', () => {
  const trip = (unit: ReturnType<typeof operate>): void => { unit.order('PROT.manualTrip', true); unit.run(20) }
  const leak = operate()
  leak.order('SG8.tubeLeaks', true); leak.run(2_100); expect(steamStillComesIn(leak)).toBe(true)
  const tripped = operate(leak.save()); trip(tripped); expect(steamStillComesIn(tripped)).toBe(true)
  // Found and isolated: an ordinary trip later leads nowhere but to its own procedure, though the moisture stays over 1,000 ppm for hours.
  leak.order('SG8.isolate', true); leak.run(600); expect(leak.read('VESSEL.moisture')).toBeGreaterThan(10_000); expect(steamStillComesIn(leak)).toBe(false)
  trip(leak); for (let minute = 0; minute < 10; minute++) expect(steamStillComesIn(leak)).toBe(false)
  // The meter is off, for longer than a search takes; then the argon valve sticks too, and the reactor trips.
  const meter = operate()
  meter.order('VESSEL.moistureDrifts', true); meter.run(2_400); expect(meter.read('VESSEL.moisture')).toBeGreaterThan(1_000); expect(steamStillComesIn(meter)).toBe(false)
  meter.order('VESSEL.argonValveSticks', true); meter.run(600); expect(meter.read('VESSEL.argonVent')).toBeGreaterThan(80); expect(steamStillComesIn(meter)).toBe(false)
  trip(meter); expect(steamStillComesIn(meter)).toBe(false)
}, 120_000)

test('a leak not found in time: a trip by hand alone does not save the bursting disc; with all eight isolated it stays shut, and two sound ones then cool the lead', () => {
  const late = operate()
  late.order('SG5.tubeLeaks', true)
  let second = 0
  while (late.read('VESSEL.argonVent') < 80 && second < 3_600) { late.run(1); second++ }
  // The time set for the hand is before the unit's own trip after 48.6 minutes.
  within(second / 60, 42.6, 2)
  const alone = operate(late.save()), all = operate(late.save())
  alone.order('PROT.manualTrip', true); alone.run(600); expect(alone.is('RT.discOneBurst')).toBe(true)
  all.order('PROT.manualTrip', true); for (const one of units) all.order(`SG${one}.isolate`, true)
  let highest = 0, coldest = 1_000
  const watch = (): void => { highest = Math.max(highest, all.read('VESSEL.coverGasPressure')) }
  // Read after two minutes and again after one more, the moisture falls: all eight are shut and empty.
  all.run(120, watch); const twoMinutes = all.read('VESSEL.moisture'); all.run(60, watch); expect(all.read('VESSEL.moisture')).toBeLessThan(twoMinutes); all.run(420, watch)
  expect(all.is('RT.discOneBurst')).toBe(false); expect(highest).toBeLessThan(1e5 * 1.13); expect(all.procedure()).toBe('LFR01-TRIP')
  // The leaking one put back by mistake: a minute later the moisture shows it, and isolated again at once it does not open the disc.
  const wrong = operate(all.save()), before = wrong.read('VESSEL.moisture')
  wrong.order('SG5.isolate', false); wrong.run(60); expect(wrong.read('VESSEL.moisture') / before).toBeGreaterThan(1.05)
  wrong.order('SG5.isolate', true); wrong.run(600); expect(wrong.is('RT.discOneBurst')).toBe(false)
  // Sound ones, one after the other.
  for (const one of [1, 2]) { all.order(`SG${one}.isolate`, false); expect(steamStillComesIn(all)).toBe(false) }
  all.run(3_600, () => { coldest = Math.min(coldest, all.read('COLD.coldestLead')) })
  // By the planned 30 °C an hour, from 479 °C.
  within(all.read('COLD.temperature'), 449, 8); expect(coldest).toBeGreaterThan(380); expect(all.is('RT.discOneBurst')).toBe(false)
}, 120_000)

test('a broken tube names its own steam generator, and not one that loses steam through a stuck valve', () => {
  // Before, the gas named every unit that lost steam: also one that blows through its safety valve, or that a stuck feedwater valve fills.
  for (const [fault, other, says] of [['SG5.safetyValveSticks', 5, 'SG 5 safety valve stuck'], ['SG6.feedValveSticks', 6, 'SG 6 off, valve stuck']] as const) {
    const unit = operate()
    unit.order(fault, true); unit.run(120)
    unit.order('SG3.tubeBroken', true); unit.run(240)
    expect(unit.firstCause(), fault).toBe('Gas pressure high')
    expect(unit.alarms().filter(title => title.endsWith('tube broken')), fault).toEqual(['SG 3 tube broken'])
    expect(unit.alarms(), fault).toContain(says)
    // Its lead pump is not stopped for a tube that is whole; the pump beside the broken tube is.
    expect([unit.is('SG3.tubeBreak'), unit.is('LP3.run'), unit.is(`SG${other}.tubeBreak`), unit.is(`LP${other}.run`)], fault).toEqual([true, false, false, true])
  }
  // Both in one unit: nothing else explains the steam in the gas, so that unit is named all the same.
  const one = operate()
  one.order('SG3.safetyValveSticks', true); one.run(120)
  one.order('SG3.tubeBroken', true); one.run(240)
  expect(one.alarms().filter(title => title.endsWith('tube broken'))).toEqual(['SG 3 tube broken'])
  expect([one.is('SG3.isolate'), one.is('LP3.run')]).toEqual([true, false])
}, 120_000)
