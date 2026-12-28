import { expect, test } from 'bun:test'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrControls } from '../src/engines/lead-plant/laws/model.ts'
import { unitSaveSchema, type UnitSave } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// Water that the plant loses and what brings it back: the tank of make-up water and its pump, the alarms on the way down, and the
// feedwater pumps that stop before their tank is empty. The stuck safety valve itself stands in lfr-1-faults.test.ts.

const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
type Unit = ReturnType<typeof operate>
/** A save as a file keeps it. */
const asKept = (unit: Unit): UnitSave => unitSaveSchema.parse(JSON.parse(JSON.stringify(unit.save())))
/** Runs on and notes the second at which each alarm first stood, and at which the reactor tripped. */
const watch = (unit: Unit, seconds: number, seen: Map<string, number>, from = 0): void => {
  let second = from
  unit.run(seconds, () => {
    second++
    for (const title of unit.alarms()) if (!seen.has(title)) seen.set(title, second)
    if (!seen.has('trip') && unit.is('CORE.tripOrder')) seen.set('trip', second)
  })
}

const tankKg = valueOf('makeUpTankKg'), pump = valueOf('makeUpPumpKgPerS'), hotwellKg = 40_000
/** What the stuck valve of one steam generator blows off at full power (lfr-1-faults.test.ts holds it): 1.1 x 9.69 kg/s x 165 / 185 bar. */
const lostKgPerS = 9.5

test('the make-up water is a tank of 50 t and a pump of 5 kg/s, with a switch for automatic and one to run it by hand, both on the card of the condenser', () => {
  expect([tankKg, pump, valueOf('makeUpStartPercent'), valueOf('makeUpStopPercent'), valueOf('makeUpHighPercent'), valueOf('makeUpLowPercent')]).toEqual([50_000, 5, 45, 50, 90, 20])
  expect(lfrControls.filter(({ path }) => path.startsWith('COND.makeUp')).map(({ path, form, at }) => [path, form, at])).toEqual([['COND.makeUpAutomatic', 'switch', ['COND']], ['COND.makeUpRun', 'switch', ['COND']]])
  const unit = operate()
  unit.run(5)
  expect([unit.read('COND.makeUpLevel'), unit.read('COND.makeUpFlow'), unit.is('COND.makeUpRuns'), unit.is('COND.makeUpAutomatic'), unit.is('FP.shortOfWater')]).toEqual([100, 0, false, true, false])
})

test('a safety valve sticks open and nobody acts: the make-up pump starts by itself and brings half of what is lost, so the trip comes after 133 minutes and not after 65, and five alarms say why on the way', () => {
  const unit = operate(), seen = new Map<string, number>()
  unit.order('SG1.safetyValveSticks', true)
  watch(unit, 8_400, seen)
  // The condensate stands at 50.1 % of 40 t. The pump starts below 45 %: 2,040 kg at 9.5 kg/s are 215 s, and its alarm waits 5 s more.
  within(seen.get('Make-up pump runs')!, (0.501 - 0.45) * hotwellKg / lostKgPerS + 5, 15)
  // From there on 9.5 - 5 = 4.5 kg/s are lost. Down to the alarm at 30 %: 6,000 kg, 1,333 s more.
  within(seen.get('Condensate level low')!, 220 + 0.15 * hotwellKg / (lostKgPerS - pump), 90)
  // The condenser is empty at 1,000 kg: 17,000 kg from 45 %, 3,778 s. Then the deaerator falls from 60 % to the 10 % at which the feedwater pumps stop. Without make-up that took
  // 1,890 s at 9.5 kg/s (seen on the plant before it had any), so 17,950 kg, and 3,990 s at 4.5 kg/s. Together 215 + 3,778 + 3,990 = 7,983 s: 133 minutes.
  const reckoned = 215 + 17_000 / (lostKgPerS - pump) + 1_890 * lostKgPerS / (lostKgPerS - pump)
  within(reckoned, 7_983, 2); within(seen.get('trip')!, reckoned, 300)
  expect(unit.firstCause()).toBe('Feedwater lost')
  const order = ['SG 1 safety valve stuck', 'Make-up pump runs', 'Condensate level low', 'Deaerator level low', 'Feed pumps stopped: no water', 'trip'].map(title => seen.get(title)!)
  expect(order).toEqual([...order].sort((one, other) => one - other)); expect(order.every(second => second > 0)).toBe(true)
  expect(seen.get('Deaerator level low')!).toBeLessThan(seen.get('trip')! - 600)
  // The pump ran from 215 s to the trip: 5 kg/s x 7,768 s = 38.8 t of the 50 t, so 22 % are left then, and the alarm at 20 % comes 240 s later.
  within(seen.get('Make-up water low')! - seen.get('trip')!, (tankKg - pump * (reckoned - 215) - 0.2 * tankKg) / pump, 150)
  expect(unit.read('COND.makeUpLevel')).toBeLessThan(20)
}, 120_000)

test('isolated after five minutes the unit stays at power, and the make-up pump fills the condenser again and stops', () => {
  const unit = operate()
  unit.order('SG1.safetyValveSticks', true); unit.run(300)
  expect(unit.alarms()).toEqual(expect.arrayContaining(['SG 1 safety valve stuck', 'Make-up pump runs'])); expect(unit.read('COND.makeUpFlow')).toBe(pump)
  unit.order('SG1.isolate', true); unit.run(1_200)
  // Before the plant had make-up water this left the condensate at 42.2 % for good: 3,170 kg were gone, of them what the unit held when it was shut.
  // The pump brings them back and stops at 50 %: 40 kg less than at the beginning, so 3,130 kg, in 626 s of running. 93.7 % are left in the tank.
  within(unit.read('COND.level'), valueOf('makeUpStopPercent'), 0.2); within(unit.read('COND.makeUpLevel'), 100 * (tankKg - 3_130) / tankKg, 0.5)
  expect([unit.is('COND.makeUpRuns'), unit.read('COND.makeUpFlow'), unit.is('CORE.tripOrder')]).toEqual([false, 0, false])
  expect(unit.read('TG.electricPower')).toBeGreaterThan(49)
  expect(unit.alarms().sort()).toEqual(['SG 1 safety valve stuck', 'Safety valve open'])
}, 120_000)

test('with the make-up pump stopped by hand the feedwater pumps stop before their tank is empty, the reactor trips, and the plant goes on for hours on air alone; water brought back brings the feedwater back', () => {
  const unit = operate(), seen = new Map<string, number>()
  expect(() => unit.order('COND.makeUpRun', true)).toThrow('The make-up pump is automatic. Put it by hand first')
  unit.order('COND.makeUpAutomatic', false); unit.order('SG1.safetyValveSticks', true)
  watch(unit, 4_200, seen)
  // As before the plant had make-up water: 19,000 kg of the condenser and 17,950 kg of the deaerator at 9.5 kg/s are 3,890 s, 65 minutes.
  within(seen.get('trip')!, (19_000 + 17_950) / lostKgPerS, 240); expect(unit.firstCause()).toBe('Feedwater lost')
  expect(seen.has('Make-up pump runs')).toBe(false); expect(seen.get('Feed pumps stopped: no water')!).toBeLessThanOrEqual(seen.get('trip')!)
  // The pumps stopped at a tenth of the tank's level, and what they drew while they ran down left it far from empty.
  within(unit.read('DEA.level'), valueOf('feedPumpsStopPercent'), 0.5); expect(unit.save().physics.steam.cycle.tankKg).toBeGreaterThan(3_000)
  // Two hours with no water at all. The dampers stand open, and the lead warms slowly: 497 °C an hour after such a trip and 523 °C after four (wiki page "Faults").
  unit.run(7_200)
  expect(unit.alarms()).toEqual(expect.arrayContaining(['Feed pumps stopped: no water', 'Cold pool too hot after the trip'])); expect([unit.read('FP.running'), unit.read('FP.flow')]).toEqual([0, 0])
  expect(unit.read('COLD.temperature')).toBeGreaterThan(497); expect(unit.read('COLD.temperature')).toBeLessThan(523)
  // A person starts the pump. The deaerator needs 3,650 kg of hot water, or some 4,000 kg of cold, from 10 % to the 20 % at which the feedwater pumps run again: 13 minutes at 5 kg/s.
  const poolC = unit.read('COLD.temperature')
  unit.order('COND.makeUpRun', true); unit.run(1_500)
  expect(unit.alarms()).not.toContain('Feed pumps stopped: no water'); expect(unit.alarms()).toContain('Make-up pump runs')
  expect(unit.read('FP.running')).toBe(2); expect(unit.read('FP.flow')).toBeGreaterThan(1); expect(unit.read('COLD.temperature')).toBeLessThan(poolC)
}, 120_000)

test('by hand the pump runs until a person stops it, but never fills the condenser to the top, and an empty tank or a full condenser is said in words', () => {
  const unit = operate()
  unit.run(5); unit.order('COND.makeUpAutomatic', false); unit.run(1)
  // By hand it goes on as it was: standing.
  expect([unit.is('COND.makeUpRun'), unit.is('COND.makeUpRuns')]).toEqual([false, false])
  unit.order('COND.makeUpRun', true); unit.run(600)
  // 5 kg/s for 600 s are 3,000 kg: 7.5 % of the condenser's 40 t, 6 % of the tank.
  within(unit.read('COND.level'), 50.1 + 7.5, 0.3); within(unit.read('COND.makeUpLevel'), 94, 0.1)
  unit.order('COND.makeUpRun', false); unit.run(60)
  within(unit.read('COND.level'), 57.6, 0.3); expect(unit.read('COND.makeUpFlow')).toBe(0)
  // Left running, it stops by itself at 90 %: 40 % of 40 t, 16,000 kg, of which 3,000 are there. 2,600 s more.
  unit.order('COND.makeUpRun', true); unit.run(2_700)
  within(unit.read('COND.level'), valueOf('makeUpHighPercent'), 0.1); within(unit.read('COND.makeUpLevel'), 100 - 16_000 / 500, 0.3); expect(unit.is('COND.makeUpRuns')).toBe(false)
  expect(() => unit.order('COND.makeUpRun', true)).toThrow('The condensate level is at 90 %. From 90 % on the make-up pump does not run, or the condenser would fill with water')
  expect(unit.alarms()).toEqual([]); expect(unit.read('TG.electricPower')).toBeGreaterThan(57)
  // Back on automatic it stands, and stays so: the level is above the 50 % at which it stops.
  unit.order('COND.makeUpAutomatic', true); unit.run(60)
  expect(unit.is('COND.makeUpRuns')).toBe(false)

  // A tank that is nearly empty has its alarm, and an empty one gives nothing: the pump stands, whatever is asked of it.
  const low = asKept(operate())
  low.physics.steam.makeUp.kg = 0.19 * tankKg
  const little = operate(low)
  little.run(10)
  expect(little.alarms()).toEqual(['Make-up water low'])
  const none = asKept(operate())
  none.physics.steam.makeUp.kg = 0; none.physics.steam.cycle.hotwellKg = 0.4 * hotwellKg
  const empty = operate(none)
  empty.run(10)
  expect([empty.is('COND.makeUpRuns'), empty.read('COND.makeUpFlow')]).toEqual([false, 0]); within(empty.read('COND.level'), 40, 0.2)
  empty.order('COND.makeUpAutomatic', false)
  expect(() => empty.order('COND.makeUpRun', true)).toThrow('The tank of make-up water is empty: the pump has nothing to bring')
}, 120_000)

test('the pump goes by the condensate level alone, so it tops up what a leaking tube loses into the lead as well; without a loss it never starts', () => {
  // A small leak loses 3 kg in the 48 minutes before it trips the reactor (seen), which no level shows. So the level is set low here, as after a long loss.
  const leaking = operate()
  leaking.order('SG3.tubeLeaks', true); leaking.run(60)
  const save = asKept(leaking)
  save.physics.steam.cycle.hotwellKg = 0.44 * hotwellKg
  const unit = operate(save)
  unit.run(10)
  expect(unit.is('COND.makeUpRuns')).toBe(true); expect(unit.alarms()).toEqual(['Make-up pump runs'])
  // 6 % of 40 t at 5 kg/s: 480 s.
  unit.run(450); expect(unit.is('COND.makeUpRuns')).toBe(true)
  unit.run(50); expect(unit.is('COND.makeUpRuns')).toBe(false); within(unit.read('COND.level'), 50, 0.1)

  // The lowest level of a tight plant is 48.3 %, 41 minutes after the load is set to 27 MW (seen). A trip and a turbine trip move it by less.
  for (const [path, value] of [['TG.loadDemand', 27], ['PROT.manualTrip', true], ['TG.trip', true]] as const) {
    const tight = operate()
    let lowest = Infinity
    tight.order(path, value)
    tight.run(2_700, () => { lowest = Math.min(lowest, tight.read('COND.level')); expect(tight.is('COND.makeUpRuns'), path).toBe(false) })
    expect(lowest, path).toBeGreaterThan(48); expect(tight.read('COND.makeUpLevel'), path).toBe(100)
  }
}, 120_000)

test('a loss with make-up water runs alike to the last bit twice, and from a save read again while the pump runs', () => {
  const begin = (): Unit => { const unit = operate(); unit.order('SG1.safetyValveSticks', true); unit.run(300); return unit }
  const one = begin(), other = begin()
  expect(other.is('COND.makeUpRuns')).toBe(true)
  const again = operate(asKept(other))
  one.run(200); again.run(200)
  expect(again.save()).toEqual(one.save())
  expect(one.save().physics.steam.makeUp.kg).toBeLessThan(tankKg - 1_000)
})

// ---- The alarm of the safety valves

test('sea water lost at full power: the safety valves blow dozens of times in the first hour, and their alarm comes once and stands', () => {
  const unit = operate(), comes = new Map<string, number>()
  unit.run(5); unit.order('COND.seaWaterLost', true)
  let second = 0, tripAt = 0, blows = 0, longestRestS = 0, restS = 0, wasOpen = false, standing = new Set<string>(), least = Infinity, most = 0
  unit.run(3_600, () => {
    second++
    const now = new Set(unit.alarms())
    for (const title of now) if (!standing.has(title)) comes.set(title, (comes.get(title) ?? 0) + 1)
    standing = now
    if (tripAt === 0 && unit.is('CORE.tripOrder')) tripAt = second
    const open = unit.is('SG1.safetyValveOpen')
    if (open && !wasOpen) { blows++; longestRestS = Math.max(longestRestS, blows > 1 ? restS : 0); restS = 0 } else if (!open) restS++
    wasOpen = open
    if (blows > 0) { least = Math.min(least, unit.read('HDR.pressure')); most = Math.max(most, unit.read('HDR.pressure')) }
  })
  // Nothing of the run itself is changed. As seen before the alarm was: the vacuum is gone and trips the reactor after 46 s, the first blow comes a second later.
  expect(unit.firstCause()).toBe('Condenser vacuum lost'); within(tripAt, 46, 2)
  // The valves open at 185 bar and shut 5 % lower, at 175.75 bar. The header, behind the steam lines, saws between the two.
  const opens = valueOf('safetyValveMpa'), shuts = opens * (100 - valueOf('safetyValveShutsPercent')) / 100
  expect([opens, shuts]).toEqual([18.5, 17.575]); within(most, opens, 0.05); within(least, shuts, 0.1)
  // Eight valves pass 85 kg/s and the lead makes some 4 kg/s of steam, so a blow lasts under a second and the rest between two is long: 59 blows were seen, the longest rest 345 s.
  expect(blows).toBeGreaterThan(30); expect(longestRestS).toBeLessThan(60 * valueOf('safetyAlarmHoldsMin'))
  // So the alarm, which stands for ten minutes after a blow, came once and still stands. Before, it came 59 times.
  expect(comes.get('Safety valve open')).toBe(1); expect(unit.alarms()).toContain('Safety valve open'); expect(unit.is('HDR.safetyValveOpened')).toBe(true)
  // The blows lose water, 5.5 t in the hour, and the make-up pump brings it back in a few runs.
  expect(comes.get('Make-up pump runs')!).toBeGreaterThanOrEqual(1); expect(comes.get('Make-up pump runs')!).toBeLessThanOrEqual(4)
  expect([...comes].filter(([, times]) => times > 4)).toEqual([])
}, 120_000)

test('the alarm of the safety valves goes ten minutes after the last blow, and stays away through a change of load and a trip by hand or of the turbine', () => {
  const unit = operate()
  unit.run(5); expect(unit.is('HDR.safetyValveOpened')).toBe(false)
  unit.order('SG1.safetyValveSticks', true); unit.run(30)
  expect(unit.alarms()).toContain('Safety valve open')
  unit.order('SG1.safetyValveSticks', false); unit.run(5)
  expect([unit.is('SG1.safetyValveOpen'), unit.is('HDR.safetyValveOpened')]).toEqual([false, true]); expect(unit.alarms()).toContain('Safety valve open')
  unit.run(585); expect(unit.alarms()).toContain('Safety valve open')
  unit.run(15); expect(unit.is('HDR.safetyValveOpened')).toBe(false); expect(unit.alarms()).not.toContain('Safety valve open')

  for (const [path, value] of [['TG.loadDemand', 40], ['PROT.manualTrip', true], ['TG.trip', true]] as const) {
    const quiet = operate()
    quiet.run(5); quiet.order(path, value)
    quiet.run(1_200, () => { expect(quiet.is('HDR.safetyValveOpened'), path).toBe(false) })
    expect(quiet.alarms(), path).not.toContain('Safety valve open')
  }
}, 120_000)

test('the time since the last blow is kept in a save: read again in the middle of the ten minutes, the alarm goes in the same second', () => {
  const begin = (): Unit => { const unit = operate(); unit.order('SG1.safetyValveSticks', true); unit.run(20); unit.order('SG1.safetyValveSticks', false); unit.run(300); return unit }
  const one = begin(), again = operate(asKept(begin()))
  expect(one.save().physics.steam.safetyQuietS).toBeGreaterThan(290); expect(one.save().physics.steam.safetyQuietS).toBeLessThan(301)
  one.run(320); again.run(320)
  expect(again.save()).toEqual(one.save()); expect(again.is('HDR.safetyValveOpened')).toBe(false)
})
