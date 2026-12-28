import { expect, test } from 'bun:test'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrControls, lfrEvents, type LfrControl, type LfrEvent } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// The generator's breaker by hand, the grid that goes and comes back, and a diesel stopped by hand: what a person presses, and what the
// plant answers. The reckonings were written before the runs:
//   by itself the breaker is closed whenever the turbine turns at 3,000 a minute and the grid is there, as it always was;
//   by hand it stays as it is until a person presses. Opened at power, the turbine keeps the 1.5 kg/s of steam it runs up with and gives
//   no power, the bypass (60 % of full steam) has the rest, and the feedwater runs back to half, 38.8 kg/s, as after a turbine trip;
//   the plant then settles at 70 MW of heat, the core outlet stays below its trip at 590 °C and the feedwater above 335 °C;
//   closed again, the turbine takes 5 % of 63.5 kg/s more each minute, 3.2 kg/s;
//   a diesel is at its 1,500 turns a minute 8 s after its start and takes a dead bus after 10 s; with the grid there it carries nothing,
//   and stops by itself after 600 s or by a press; without the grid a press does not stop it.

type Unit = ReturnType<typeof operate>
const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
const fullSpeed = valueOf('turbineSpeedRpm'), perMinute = valueOf('turbineLoadingPercentPerMin') / 100 * (valueOf('steamFlowKgPerS') - valueOf('topHeaterSteamKgPerS'))
const waits = 'Turbine at speed, breaker open'
/** What a press is answered with: undefined where it is taken. */
const refused = (unit: Unit, path: string): string | undefined => { try { unit.order(path, true); return undefined } catch (error) { return (error as Error).message } }
const happens = (unit: Unit, event: Parameters<typeof eventOrders>[1]): void => { for (const { path, value } of eventOrders(path => unit.is(path), event, 'x')) unit.order(path, value) }
const until = (unit: Unit, so: () => boolean, most: number): number => {
  for (let second = 0; second < most; second++) { if (so()) return second; unit.run(1) }
  expect(so(), `not so after ${most} s`).toBe(true)
  return most
}
const byHand = (): Unit => { const unit = operate(); unit.run(5); unit.order('GCB.automatic', false); unit.run(1); return unit }

test('the breaker and the diesels have their controls, and the one that takes the turbine off the grid is guarded like a trip', () => {
  const controls: ReadonlyArray<LfrControl> = lfrControls, of = (path: string): LfrControl => controls.find(control => control.path === path)!
  expect(['GCB.automatic', 'GCB.close', 'GCB.open', 'DGA.stop', 'DGB.stop'].map(path => of(path).form)).toEqual(['switch', 'press', 'press', 'press', 'press'])
  expect([of('GCB.open'), of('GCB.close'), of('DGA.stop')].map(control => control.form === 'press' && control.trips)).toEqual([true, false, false])
  expect(of('GCB.automatic')).toMatchObject({ on: 'Automatic', off: 'By hand', at: ['GCB'] })
  const events: ReadonlyArray<LfrEvent> = lfrEvents, lost = events.find(({ id }) => id === 'grid-lost')!, back = events.find(({ id }) => id === 'grid-back')!
  expect(lost.back).toBe('grid-back'); expect(lost.what).toContain('trip the reactor'); expect(back.what).toContain('can be reset')
})

test('by itself the breaker takes no press, and a diesel that stands is not stopped: each refusal says why', () => {
  const unit = operate(); unit.run(5)
  expect(unit.is('GCB.automatic')).toBe(true)
  expect(refused(unit, 'GCB.open')).toBe('The generator breaker is automatic. Put it by hand first')
  expect(refused(unit, 'GCB.close')).toBe('The generator breaker is automatic. Put it by hand first')
  expect(refused(unit, 'DGA.stop')).toBe('Diesel A stands already'); expect(refused(unit, 'DGB.stop')).toBe('Diesel B stands already')
  unit.run(60)
  expect([unit.is('GCB.closed'), unit.alarms()]).toEqual([true, []]); within(unit.read('TG.electricPower'), 57.5, 0.3)
})

test('put by hand, the breaker stays closed. Opened at full power, the turbine turns on without load, the bypass has the steam and the plant runs back to half; closed again, the turbine takes up load by 5 % a minute', () => {
  const unit = byHand()
  expect([unit.is('GCB.closed'), refused(unit, 'GCB.close')]).toEqual([true, 'The generator breaker is closed already']); unit.run(30)
  expect(unit.is('GCB.closed')).toBe(true); within(unit.read('TG.electricPower'), 57.5, 0.3)
  expect(refused(unit, 'GCB.open')).toBeUndefined()
  let highest = 0, hottest = 0, coldestFeed = 999, slowest = fullSpeed
  const look = (): void => { highest = Math.max(highest, unit.read('HDR.pressure')); hottest = Math.max(hottest, unit.read('CORE.outletTemperature')); coldestFeed = Math.min(coldestFeed, unit.read('TOP.outletTemperature')); slowest = Math.min(slowest, unit.read('TG.speed')) }
  unit.run(2, look)
  expect([unit.is('GCB.closed'), unit.is('TG.onLine'), unit.is('TG.tripped'), unit.is('TG.waitsForBreaker'), unit.read('TG.electricPower')]).toEqual([false, false, false, true, 0])
  expect(refused(unit, 'GCB.open')).toBe('The generator breaker is open already')
  unit.run(18, look); within(unit.read('TCV.flow'), 1.5, 0.2); within(unit.read('FP.flow'), 38.8, 1.5); expect(unit.read('BYP.flow')).toBeGreaterThan(20)
  // The alarm comes after a minute, not before.
  unit.run(35, look); expect(unit.alarms()).toEqual([]); unit.run(10, look); expect(unit.alarms()).toEqual([waits])
  unit.run(535, look)
  within(unit.read('CORE.thermalPower'), 70, 5); expect([unit.is('CORE.tripOrder'), unit.is('TG.tripped'), slowest, unit.alarms()]).toEqual([false, false, fullSpeed, [waits]])
  expect(highest).toBeLessThan(valueOf('safetyValveMpa')); expect(hottest).toBeLessThan(580); expect(coldestFeed).toBeGreaterThan(335)
  // Closed: on the grid at once, with what 1.5 kg/s give, and the alarm goes.
  expect(refused(unit, 'GCB.close')).toBeUndefined(); unit.run(2)
  expect([unit.is('GCB.closed'), unit.is('TG.onLine'), unit.is('TG.loading'), unit.is('TG.waitsForBreaker'), unit.alarms()]).toEqual([true, true, true, false, []])
  const first = unit.read('TCV.flow'); unit.run(120); within(unit.read('TCV.flow') - first, 2 * perMinute, 0.3)
  // 8.3 minutes for the steam of half load, 10 more to full load, 3 to settle: 21.3 minutes after closing.
  unit.run(1_160); within(unit.read('TG.electricPower'), 57.5, 1.5); expect([unit.is('CORE.tripOrder'), unit.alarms()]).toEqual([false, []])
}, 120_000)

test('by hand the breaker closes only at full speed: refused while the turbine is tripped and on its way up, and at speed the turbine waits for the press', () => {
  const unit = byHand()
  unit.order('TG.trip', true); unit.run(60)
  expect(refused(unit, 'GCB.close')).toBe('The turbine is tripped. Reset its trip first: the breaker closes only at 3000 turns a minute')
  unit.reset(); unit.run(10)
  expect(refused(unit, 'GCB.close')).toMatch(/^The turbine turns at \d{4} of 3000 turns a minute\. The breaker closes only at full speed$/u)
  // After 70 s it has lost at most 10.5 turns a minute each second: up again within 150 s, at 5 a second.
  const up = until(unit, () => unit.read('TG.speed') >= fullSpeed, 150); expect(up).toBeGreaterThan(20)
  unit.run(30)
  expect([unit.is('GCB.closed'), unit.is('TG.waitsForBreaker'), unit.read('TG.speed'), unit.read('TG.electricPower')]).toEqual([false, true, fullSpeed, 0]); within(unit.read('TCV.flow'), 1.5, 0.2)
  expect(refused(unit, 'GCB.close')).toBeUndefined(); unit.run(2)
  expect([unit.is('GCB.closed'), unit.is('TG.loading')]).toEqual([true, true])
  // Back on automatic it stays closed; and an open breaker put on automatic at speed closes by itself.
  unit.order('GCB.automatic', true); unit.run(5); expect(unit.is('GCB.closed')).toBe(true)
  unit.order('GCB.automatic', false); unit.run(1); unit.order('GCB.open', true); unit.run(5); expect(unit.is('GCB.closed')).toBe(false)
  unit.order('GCB.automatic', true); unit.run(2); expect([unit.is('GCB.closed'), unit.is('TG.loading')]).toEqual([true, true])
}, 120_000)

test('by itself the turbine never waits for its breaker: tripped and reset, no alarm of an open breaker comes on its way back', () => {
  const unit = operate(); unit.run(5)
  unit.order('TG.trip', true); unit.run(30); unit.reset()
  let waited = 0
  unit.run(400, () => { if (unit.is('TG.waitsForBreaker') || unit.alarms().includes(waits)) waited++ })
  expect([waited, unit.is('GCB.closed')]).toEqual([0, true])
}, 120_000)

test('the grid is lost at full power: the reactor trips by its slowing lead pumps, the diesels take the buses after 10 s, and the turbine trip cannot be reset; with the grid back it can, and a diesel is stopped by hand or stops by itself after 10 minutes', () => {
  const unit = operate(); unit.run(5)
  happens(unit, 'grid-lost'); unit.run(5)
  expect([unit.is('TG.tripped'), unit.is('CORE.tripOrder'), unit.is('GCB.closed'), unit.is('BUSA.energized'), unit.is('BUSB.energized')]).toEqual([true, true, false, false, false])
  unit.run(10)
  expect([unit.is('BUSA.energized'), unit.is('BUSB.energized'), unit.read('DGA.speed'), unit.read('DGB.speed')]).toEqual([true, true, 1_500, 1_500]); expect(unit.alarms()).toContain('Grid lost')
  unit.run(285)
  expect(unit.resetRefused()).toBe('"Turbine trip: grid lost" still stands')
  expect(refused(unit, 'DGA.stop')).toBe('Diesel A is not stopped while the grid is lost: bus A would lose its power')
  happens(unit, 'grid-back'); unit.run(2)
  expect([unit.is('GRID.energized'), unit.resetRefused(), unit.alarms().includes('Grid lost')]).toEqual([true, undefined, false])
  // Both run on without load. A press stops A; B stops by itself 600 s after the grid came back.
  expect([unit.read('DGA.speed'), unit.read('DGB.speed'), unit.read('DGA.power'), unit.read('DGB.power')]).toEqual([1_500, 1_500, 0, 0])
  expect(refused(unit, 'DGA.stop')).toBeUndefined(); unit.run(2)
  expect([unit.read('DGA.speed'), unit.read('DGB.speed'), unit.is('BUSA.energized'), unit.is('BUSB.energized')]).toEqual([0, 1_500, true, true])
  expect(refused(unit, 'DGA.stop')).toBe('Diesel A stands already')
  unit.run(586); expect(unit.read('DGB.speed')).toBe(1_500); unit.run(20); expect(unit.read('DGB.speed')).toBe(0)
  expect(unit.alarms().filter(alarm => /Diesel|Bus|Grid/u.test(alarm))).toEqual([])
}, 120_000)

test('with both diesels started beforehand the buses keep their power when the grid goes, and the reactor stays on at half power; grid back, trip reset, and a person puts the turbine on the grid again', () => {
  const unit = byHand()
  unit.order('DGA.start', true); unit.order('DGB.start', true); unit.run(20)
  expect([unit.read('DGA.speed'), unit.read('DGB.speed'), unit.read('DGA.power')]).toEqual([1_500, 1_500, 0])
  happens(unit, 'grid-lost')
  let dead = 0, hottest = 0
  const look = (): void => { if (!unit.is('BUSA.energized') || !unit.is('BUSB.energized')) dead++; hottest = Math.max(hottest, unit.read('CORE.outletTemperature')) }
  unit.run(300, look)
  expect([dead, unit.is('CORE.tripOrder'), unit.is('TG.tripped'), unit.is('GCB.closed')]).toEqual([0, false, true, false]); expect(hottest).toBeLessThan(580)
  // Each carries its bus: more than the 200 kW of a shut-down unit, less than its 1,500 kW.
  for (const diesel of ['DGA', 'DGB']) { expect(unit.read(`${diesel}.power`)).toBeGreaterThan(200); expect(unit.read(`${diesel}.power`)).toBeLessThan(1_000 * valueOf('dieselMw')) }
  expect(refused(unit, 'GCB.close')).toBe('The grid is lost. The generator breaker closes only onto a grid that is there')
  expect(refused(unit, 'DGB.stop')).toBe('Diesel B is not stopped while the grid is lost: bus B would lose its power')
  happens(unit, 'grid-back'); unit.run(2)
  expect(unit.resetRefused()).toBeUndefined(); unit.reset()
  expect(refused(unit, 'DGA.stop')).toBeUndefined(); expect(refused(unit, 'DGB.stop')).toBeUndefined(); unit.run(2)
  expect([unit.read('DGA.speed'), unit.read('DGB.speed'), unit.is('BUSA.energized'), unit.is('BUSB.energized')]).toEqual([0, 0, true, true])
  // Five minutes after its trip the turbine still turns at 1,400: up again within 330 s. It waits there, and a person closes the breaker.
  until(unit, () => unit.is('TG.waitsForBreaker'), 330); unit.run(10)
  expect([unit.is('GCB.closed'), unit.read('TG.electricPower')]).toEqual([false, 0])
  expect(refused(unit, 'GCB.close')).toBeUndefined(); unit.run(2)
  expect([unit.is('GCB.closed'), unit.is('TG.loading'), unit.is('CORE.tripOrder')]).toEqual([true, true, false])
  unit.run(1_280); within(unit.read('TG.electricPower'), 57.5, 1.5); expect(unit.alarms()).toEqual([])
}, 120_000)

test('with the grid there a diesel is started and stopped by hand, and leaves the plant to the last bit as it was', () => {
  const unit = operate(), plain = operate(); unit.run(5); plain.run(5)
  unit.order('DGA.start', true); unit.run(4); within(unit.read('DGA.speed'), 750, 20); unit.run(6)
  expect([unit.read('DGA.speed'), unit.read('DGA.power'), unit.is('DGA.stands'), unit.alarms()]).toEqual([1_500, 0, false, []])
  expect(refused(unit, 'DGB.stop')).toBe('Diesel B stands already')
  expect(refused(unit, 'DGA.stop')).toBeUndefined(); unit.run(1)
  expect(unit.read('DGA.speed')).toBe(0); expect(refused(unit, 'DGA.stop')).toBe('Diesel A stands already')
  unit.run(49); plain.run(60)
  expect(unit.save().physics).toEqual(plain.save().physics)
  // It can be started again, and stops by itself after 10 minutes without work.
  unit.order('DGA.start', true); unit.run(595); expect(unit.read('DGA.speed')).toBe(1_500); unit.run(10); expect(unit.read('DGA.speed')).toBe(0)
}, 120_000)

test('the breaker by hand runs alike to the last bit twice, and from a save read again while it is open', () => {
  const run = (unit: Unit, seconds: number): Unit => { unit.run(seconds); return unit }
  const begin = (): Unit => { const unit = byHand(); unit.order('GCB.open', true); unit.run(90); return unit }
  const end = (unit: Unit): Unit => { unit.order('GCB.close', true); unit.order('DGB.start', true); return run(unit, 200) }
  const one = end(run(begin(), 60)), other = begin()
  expect([other.is('GCB.closed'), other.is('GCB.automatic')]).toEqual([false, false])
  const again = end(run(operate(JSON.parse(JSON.stringify(other.save()))), 60))
  expect(again.save()).toEqual(one.save()); expect(again.is('TG.loading')).toBe(true)
  expect(end(run(begin(), 60)).save()).toEqual(one.save())
}, 120_000)
