import { expect, test } from 'bun:test'
import { repairs } from '../src/engines/lead-plant/laws/plant/repairs.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrEvents } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { unitSaveSchema, type UnitSave } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// The make-up pump that fails, and the tank of make-up water that people have filled. What the pump and the tank do while both are
// sound stands in lfr-1-water.test.ts.

const within = (value: number, wanted: number, by: number): void => { expect(Math.abs(value - wanted), `${value} is not ${wanted} within ${by}`).toBeLessThanOrEqual(by) }
type Unit = ReturnType<typeof operate>
const repair = (id: typeof repairs[number]['id']) => repairs.find(one => one.id === id)!
const tankKg = valueOf('makeUpTankKg'), pump = valueOf('makeUpPumpKgPerS'), fills = valueOf('makeUpFillKgPerS'), mendS = 60 * valueOf('makeUpPumpMendedMin'), beginsS = 60 * valueOf('makeUpFillBeginsMin')
/** At full power, with so much make-up water left. */
const withTank = (kg: number, running = false): Unit => {
  const first = operate(); first.run(5)
  const save = first.save() as UnitSave & { physics: { steam: { makeUp: { kg: number; fills: boolean } } } }
  save.physics.steam.makeUp.kg = kg; save.physics.steam.makeUp.fills = running
  return operate(unitSaveSchema.parse(save))
}

test('the make-up pump has an event with its way back, and people can be sent to mend it and to fill its tank', () => {
  expect([pump, fills, valueOf('makeUpFillBeginsMin'), valueOf('makeUpPumpMendedMin'), valueOf('makeUpTankFullPercent')]).toEqual([5, 2.5, 20, 30, 80])
  expect(lfrEvents.find(({ id }) => id === 'make-up-pump-fails')).toMatchObject({ group: 'steam', back: 'make-up-pump-runs' })
  for (const [id, value] of [['make-up-pump-fails', true], ['make-up-pump-runs', false]] as const) expect(eventOrders(() => false, id, '')).toEqual([{ path: 'COND.makeUpPumpFails', value }] as never)
  expect([repair('makeUpPump').order, repair('makeUpTank').order]).toEqual(['COND.mendMakeUpPump', 'COND.fillMakeUpTank'])
})

test('a make-up pump that nobody wants fails unseen; run by hand it stands, its alarm says so, and people mend it in half an hour', () => {
  const unit = operate()
  unit.order('COND.makeUpPumpFails', true)
  unit.run(600, () => { expect(unit.alarms()).toEqual([]); expect(unit.is('COND.makeUpStands')).toBe(false) })
  // Nothing tells it, the refusal neither.
  expect(() => unit.order('COND.mendMakeUpPump', true)).toThrow('The make-up pump does not stand while it is wanted: nothing says that it has failed')
  unit.order('COND.makeUpAutomatic', false); unit.run(1); unit.order('COND.makeUpRun', true); unit.run(10)
  expect([unit.is('COND.makeUpStands'), unit.is('COND.makeUpRuns'), unit.read('COND.makeUpFlow'), unit.alarms()]).toEqual([true, false, 0, ['Make-up pump does not run']])
  unit.order('COND.mendMakeUpPump', true); unit.run(mendS - 5)
  expect([unit.read('COND.minutesToMakeUpPump'), unit.is('COND.makeUpPumpFails'), unit.read('COND.makeUpLevel')]).toEqual([1, true, 100])
  unit.run(15)
  expect([unit.read('COND.minutesToMakeUpPump'), unit.is('COND.makeUpPumpFails'), unit.is('COND.makeUpStands'), unit.is('COND.makeUpRuns'), unit.read('COND.makeUpFlow'), unit.alarms()]).toEqual([0, false, false, true, pump, ['Make-up pump runs']])
}, 120_000)

test('a safety valve sticks open with the make-up pump failed: the alarm comes when the pump should start, the trip comes after 65 minutes, and half an hour later where people mended the pump', () => {
  // 9.5 kg/s are lost. From 50.1 % to the 45 % at which the pump should start are 2,040 kg: 215 s, and 5 s more for the alarm (lfr-1-water.test.ts has the same start).
  // Without make-up 19,000 kg of the condenser and 17,950 kg of the deaerator last 36,950 / 9.5 = 3,890 s; "Feedwater lost" follows some 20 s later.
  // Mended from the alarm on (at 220 s, and one for the press): the pump brings 5 kg/s from 2,020 s on. 9.5 t - 5 (t - 2,020) = 36,950, so t = 5,967 s.
  const until = (mended: boolean): { readonly alarmS: number; readonly runsS: number; readonly tripS: number; readonly seen: ReadonlySet<string> } => {
    const unit = operate(), seen = new Set<string>()
    let second = 0, alarmS = 0, runsS = 0, tripS = 0
    unit.order('SG1.safetyValveSticks', true); unit.order('COND.makeUpPumpFails', true)
    while (tripS === 0 && second < 7_000) {
      unit.run(1); second++
      for (const title of unit.alarms()) seen.add(title)
      if (alarmS === 0 && seen.has('Make-up pump does not run')) { alarmS = second; if (mended) unit.order('COND.mendMakeUpPump', true) }
      if (runsS === 0 && unit.is('COND.makeUpRuns')) runsS = second
      if (unit.is('CORE.tripOrder')) tripS = second
    }
    return { alarmS, runsS, tripS, seen }
  }
  const left = until(false)
  within(left.alarmS, 220, 15); expect(left.runsS).toBe(0); within(left.tripS, 3_910, 60); expect(left.seen.has('Make-up pump runs')).toBe(false)
  const helped = until(true)
  expect(helped.alarmS).toBe(left.alarmS); within(helped.runsS, helped.alarmS + mendS, 2); within(helped.tripS, 5_990, 120); expect(helped.seen.has('Make-up pump runs')).toBe(true)
}, 120_000)

test('people connect water to a tank that is low: after twenty minutes it fills by itself, its alarm is over, and at the brim it stops', () => {
  const unit = withTank(0.19 * tankKg)
  unit.run(10); expect(unit.alarms()).toEqual(['Make-up water low'])
  unit.order('COND.fillMakeUpTank', true); unit.run(beginsS - 5)
  expect([unit.read('COND.minutesToMakeUpWater'), unit.is('COND.makeUpFills')]).toEqual([1, false]); within(unit.read('COND.makeUpLevel'), 19, 0.01)
  // From 19 to 20 % are 500 kg: 200 s at 2.5 kg/s. 1,000 s after the beginning 2,500 kg have come: 24 %.
  unit.run(5 + 190); expect([unit.read('COND.minutesToMakeUpWater'), unit.is('COND.makeUpFills'), unit.alarms()]).toEqual([0, true, ['Make-up water low']])
  unit.run(20); expect(unit.alarms()).toEqual([])
  unit.run(790); within(unit.read('COND.makeUpLevel'), 24, 0.05)
  expect(() => unit.order('COND.fillMakeUpTank', true)).toThrow('Water runs into the tank of make-up water already')
  // The last half tonne: 200 s.
  const nearly = withTank(tankKg - 500, true)
  nearly.run(190); expect(nearly.is('COND.makeUpFills')).toBe(true); expect(nearly.read('COND.makeUpLevel')).toBeLessThan(100)
  nearly.run(20); expect([nearly.is('COND.makeUpFills'), nearly.read('COND.makeUpLevel')]).toEqual([false, 100])
  // Nobody is sent while it holds more than 80 %.
  const enough = withTank(0.81 * tankKg + 1)
  enough.run(5); expect(() => enough.order('COND.fillMakeUpTank', true)).toThrow('The tank of make-up water still holds 81 %. It is filled at 80 % or less')
  const little = withTank(0.8 * tankKg - 1)
  little.run(5); little.order('COND.fillMakeUpTank', true); little.run(2); expect(little.read('COND.minutesToMakeUpWater')).toBe(valueOf('makeUpFillBeginsMin'))
}, 120_000)

test('while the plant loses water, an empty tank that is being filled gives the pump what runs in and no more: half of its flow', () => {
  const unit = withTank(0, true)
  unit.order('SG1.safetyValveSticks', true); unit.run(300)
  // The pump starts at 45 % after some 215 s. By then 215 x 2.5 = 540 kg have come, which the pump, taking 2.5 kg/s more than comes, has used up 215 s later.
  expect(unit.read('COND.makeUpFlow')).toBe(pump)
  unit.run(300); within(unit.read('COND.makeUpFlow'), fills, 1e-6); expect(unit.is('COND.makeUpRuns')).toBe(true); expect(unit.read('COND.makeUpLevel')).toBeLessThan(0.01)
})

test('with the pump failed and the tank being filled the plant runs alike to the last bit twice, and from a save read again while people are at both', () => {
  const begin = (): Unit => {
    const unit = withTank(0.5 * tankKg)
    unit.order('COND.makeUpPumpFails', true); unit.order('COND.makeUpAutomatic', false); unit.run(1); unit.order('COND.makeUpRun', true); unit.run(10)
    unit.order('COND.mendMakeUpPump', true); unit.order('COND.fillMakeUpTank', true); unit.run(beginsS - 60)
    return unit
  }
  const one = begin(), again = operate(unitSaveSchema.parse(JSON.parse(JSON.stringify(begin().save()))))
  one.run(200); again.run(200)
  expect(again.save()).toEqual(one.save())
  expect(one.save().physics.steam.makeUp).toMatchObject({ runs: false, fills: true }); expect(one.save().physics.work.makeUpPump.leftS).toBeGreaterThan(0)
}, 120_000)
