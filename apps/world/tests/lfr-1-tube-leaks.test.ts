import { expect, test } from 'bun:test'
import { units } from '../src/engines/lead-plant/laws/plant/graph.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { at, operate } from './fixtures/lfr-1-operate.ts'
import { claims, linesOf, sentences, wronglySaid } from './fixtures/lfr-1-said.ts'

// Steam and water that reach the lead or the gas over it: a tube that leaks or breaks, and what only looks like it. The other
// faults an instructor can cause stand in lfr-1-faults.test.ts.

const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }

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
