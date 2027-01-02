import { expect, test } from 'bun:test'
import { evaluateCondition } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// No steam generator takes the reactor's heat. Above a tenth of its power it trips, five seconds after the last feedwater, whatever keeps
// the water away. Below that hot lead lowers its power by itself, nothing trips it, and one alarm says it. In service, in a planned
// shutdown and through a turbine trip neither comes.

const alarm = 'No steam generator takes heat', little = 'Steam generators take too little heat', lost = 'Feedwater lost'
type Unit = ReturnType<typeof operate>
const all = (unit: Unit, isolated: boolean): void => { for (let one = 1; one <= 8; one++) unit.order(`SG${one}.isolate`, isolated) }
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
/** After how many seconds the alarm comes, or 0. */
const comes = (unit: Unit, seconds: number, title = alarm, look = (): void => {}): number => { let at = 0, second = 0; unit.run(seconds, () => { second++; look(); if (at === 0 && unit.alarms().includes(title)) at = second }); return at }
/** After how many seconds the reactor trips, or 0; the run ends there. */
const trips = (unit: Unit, seconds: number): number => { for (let second = 1; second <= seconds; second++) { unit.run(1); if (unit.is('CORE.tripOrder')) return second } return 0 }

test.each([[57.8, 8], [15, 6]])('all eight isolated at %p MW: the reactor trips within nine seconds, and nothing gets hotter than in service', (loadMw, tripS) => {
  const unit = operate(); if (loadMw < 57) unit.order('TG.loadDemand', loadMw); unit.run(loadMw < 57 ? 2_400 : 60)
  let cladding = unit.read('CORE.claddingTemperature')
  all(unit, true)
  // A feedwater valve takes 2 s for its whole way, and 5 s without water make the trip. At full power it stands 81 % open: 1.6 s. At 15 MW 16 %: 0.3 s.
  // (Before the first run 7 to 9 s were expected at both; at 15 MW 6 were read, because its short way had been forgotten.)
  within(trips(unit, 60), tripS, 1); expect(unit.firstCause()).toBe(lost)
  // 140 MW for these seconds, into 0.27 GJ for each degree, are 4 °C, and the lead before the core is as cold as it was: the hottest cladding, 576 °C, gains less than that.
  let called = false, second = 0, past = 0, far = 0, beside = 0
  unit.run(3_600, () => {
    second++; cladding = Math.max(cladding, unit.read('CORE.claddingTemperature')); called ||= unit.alarms().includes(alarm)
    // The whole pool too hot: the alarm waits ten seconds and not five minutes; and while it stands, "near the limit" stands under it and not beside it.
    if (past === 0 && unit.is('COLD.hoursReckoned') && unit.read('COLD.temperature') > 480) past = second
    if (far === 0 && unit.alarms().includes('Cold pool too hot after the trip')) far = second
    if (/(?:Lead|Cold pool) too hot after/u.test(unit.lines().join()) && unit.lines().some(line => line.startsWith('Lead near hot limit'))) beside++
  })
  expect(beside).toBe(0); if (loadMw > 57) { expect(past).toBeGreaterThan(0); within(far - past, 10, 1) }
  expect(cladding).toBeLessThan(583); expect(called).toBe(false); expect(unit.procedure()).toBe('LFR01-TRIP')
  // Read from the run, not foretold: 485 was expected and 497 read, and the number does not change again. The heat of that hour, from the run's own record, in GJ: made in the
  // core 10.93, given by the hot fuel 0.97, taken by the steam generators 0.76 and by the air 2.83. That leaves 8.31 for the lead, 33.0 °C at 0.252 for each degree; its mean
  // rose by 33.1, from 465.3 to 498.4 °C. The 0.03 between them is
  // no more than the rounding of these figures; the lead pumps, slow after a trip, bring in less than that and were left out. The pool is 1 °C colder than the mean.
  if (loadMw > 57) within(unit.read('COLD.temperature'), 497, 10)
}, 120_000)

test('isolated one by one, no sound valve is called stuck, and with the last one the reactor trips', () => {
  const unit = operate(); unit.run(60)
  const stuck = (): void => { expect([...unit.lines(), ...unit.over()].filter(line => /stuck/iu.test(line))).toEqual([]) }
  for (let one = 1; one <= 7; one++) { unit.order(`SG${one}.isolate`, true); unit.run(20, stuck); expect(unit.firstCause(), `steam generator ${one}`).toBeUndefined() }
  unit.order('SG8.isolate', true); within(trips(unit, 60), 8, 1); expect(unit.firstCause()).toBe(lost)
  unit.run(600, stuck)
}, 60_000)

// Sharing the water, eight take from the pool what one alone would take from its own small stream: none gets colder than the pool by more than its own few degrees.
test('put back in service after the trip, all eight have water within four minutes, no lead gets much colder than the pool, and the lead cools', () => {
  const unit = operate(); unit.run(60); all(unit, true); unit.run(300); expect(unit.firstCause()).toBe(lost)
  all(unit, false)
  let second = 0, water = 0, furthest = 0
  unit.run(1_800, () => { second++; if (water === 0 && unit.read('FWH.flow') > 0.5) water = second; furthest = Math.max(furthest, unit.read('COLD.temperature') - unit.read('COLD.coldestLead')) })
  expect(water).toBeGreaterThan(60); expect(water).toBeLessThan(240)
  expect(furthest).toBeLessThan(30); expect(unit.read('COLD.changePerHour')).toBeLessThan(-20)
}, 120_000)

test('feedwater by hand at 0 % at full power trips the reactor too', () => {
  const unit = operate(); unit.order('FP.feedAutomatic', false); unit.run(2); unit.order('FP.feedDemand', 0)
  const at = trips(unit, 180)
  expect(at).toBeGreaterThanOrEqual(5); expect(at).toBeLessThan(75); expect(unit.firstCause()).toBe(lost)
}, 60_000)

test('rods put in by hand at 15 MW: cold lead gives wet steam, all eight isolate themselves, and with so little power nothing trips: the alarm says what follows, and the unit is not called shut down', () => {
  const unit = operate(); unit.order('TG.loadDemand', 15); unit.run(2_400)
  expect(unit.alarms()).toEqual([])
  unit.order('CORE.rodsAutomatic', false); unit.run(2); unit.order('CORE.rodDemand', 0)
  let none = 0, dark = 0
  const look = (): void => { if (unit.is('TG.onLine') && unit.read('TG.electricPower') < 0.1) { none++; if (!unit.is('TG-GCB.energized')) dark++ } }
  expect(comes(unit, 1_800, alarm, look)).toBeGreaterThan(300)
  expect([1, 2, 3, 4, 5, 6, 7, 8].every(one => unit.is(`SG${one}.isolate`))).toBe(true)
  const title = unit.instance.plant.automation.operatingModes.find(({ condition }) => evaluateCondition({ system: unit.instance.plant, runtime: unit.instance.runtime, condition: condition as never }).matches)!.label
  expect([unit.firstCause(), title]).toEqual([undefined, 'Reactor on, below 10 % power'])
  // Without steam the turbine gives no power, and trips after half a minute of that: the grid shall not turn it.
  unit.run(300, look)
  // For those seconds its cable has the grid's voltage: the breaker is still closed.
  expect(none).toBeGreaterThanOrEqual(29); expect(dark).toBe(0); expect(unit.is('TG-GCB.energized')).toBe(false)
  expect(none).toBeLessThanOrEqual(31); expect(unit.is('TG.onLine')).toBe(false); expect(unit.alarms()).toContain('Turbine tripped'); expect(unit.firstCause()).toBeUndefined()
}, 120_000)

// How much water flows for the power tells nothing: on the ordinary way to 5 MW it is too little for nine minutes, by design. Where the lead ends up does.
// At 3 % expected before the first run: 170 to 220 seconds. At 10 % the first forecast, 4 to 7 minutes, was wrong: a straight line between two recorded points. By the heat: after 2 minutes, at 511 °C, the
// reactor makes 73 MW and 7.8 kg/s of water take 14; 59 MW warm 0.252 GJ per degree by 0.23 °C a second, so 520 °C is passed after 160 to 170 seconds and the alarm comes 60 later, at 220 to 230, give or take 15.
test.each([[3, 170, 220], [10, 205, 245]])('feedwater by hand at %p %% at full power: nothing trips, and an alarm says that too little heat is taken, until the reactor is tripped', (percent, from, until) => {
  const unit = operate(); unit.run(60); unit.order('FP.feedAutomatic', false); unit.run(2); unit.order('FP.feedDemand', percent)
  const at = comes(unit, 600, little)
  expect(at).toBeGreaterThanOrEqual(from); expect(at).toBeLessThanOrEqual(until)
  expect([unit.firstCause(), unit.alarms().includes(alarm)]).toEqual([undefined, false])
  unit.order('PROT.manualTrip', true); unit.run(5); expect(unit.alarms()).not.toContain(little); expect(unit.procedure()).toBe('LFR01-TRIP')
}, 60_000)

test('seven of eight isolated at the least load: one steam generator takes too little, and the alarm says so', () => {
  const unit = operate(); unit.order('TG.loadDemand', 5); expect(comes(unit, 2_400, little)).toBe(0)
  for (let one = 1; one <= 7; one++) unit.order(`SG${one}.isolate`, true)
  const at = comes(unit, 1_500, little)
  expect(at).toBeGreaterThanOrEqual(480); expect(at).toBeLessThanOrEqual(1_200); expect(unit.firstCause()).toBeUndefined()
}, 120_000)

test('neither comes at the least load, in a planned shutdown from there, through a turbine trip or through a reactor trip', () => {
  const low = operate(); low.order('TG.loadDemand', 5); expect(comes(low, 2_400)).toBe(0); expect(low.is('TG.tripped')).toBe(false); expect(low.firstCause()).toBeUndefined(); expect(low.read('FWH.flow')).toBeGreaterThan(5)
  low.order('PROT.manualTrip', true); expect(comes(low, 1_200)).toBe(0); expect(low.firstCause()).toBe('Manual reactor trip')
  const turbine = operate(); turbine.run(60); turbine.order('TG.trip', true); expect(comes(turbine, 1_200)).toBe(0); expect(turbine.firstCause()).toBeUndefined()
  const reactor = operate(); reactor.run(60); reactor.order('PROT.manualTrip', true); expect(comes(reactor, 1_200)).toBe(0); expect(reactor.firstCause()).toBe('Manual reactor trip')
}, 120_000)

test('an ordinary trip with one steam generator isolated: the lead behind it is far above 500 °C for minutes, the pool is not, and only the pool calls at once', () => {
  const unit = operate(); unit.order('SG1.isolate', true); unit.run(900); unit.order('PROT.manualTrip', true)
  let hottest = 0; unit.run(300, () => { if (unit.is('COLD.hoursReckoned')) hottest = Math.max(hottest, unit.read('COLD.hottestLead')); expect(unit.alarms()).not.toContain('Cold pool too hot after the trip') })
  expect(hottest).toBeGreaterThan(530); expect(unit.read('COLD.temperature')).toBeLessThan(470)
}, 60_000)
