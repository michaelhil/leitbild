// The oxygen station (src/common): the goal, the voltage, the slag limit, the doser and the sensor's lift follow from one another.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'lead-oxygen-station', G = 9.81, R = 8.314, F = 96485
const value = (name: string, part?: string) => resolve(lib, part ? `${id}/${part}` : id, name).value as number
const near = (a: number, b: number, by: number) => expect(a, `${a} against ${b}`).toBeWithin(b - by, b + by + 1e-9)
/** Grams of oxygen that all the lead can hold at this temperature: the law of the 2015 handbook for lead, in per cent of the mass. */
const holds = (K: number) => value('lead-mass') * 1e6 * 10 ** (3.23 - 5043 / K) / 100
/** Density of liquid lead. */
const lead = (K: number) => 11441 - 1.2795 * K
/** The voltage of a sensor with bismuth and its oxide inside, V: heats of formation in joules, `grams` of oxygen in all the lead. */
const volts = (K: number, grams: number) => (50730 - 6.2 * K - 2 * R * K * Math.log(grams / holds(K))) / (4 * F)
const warm = value('cold-temperature')

test('13 grams in all the lead are the goal', () => near(value('lead-mass') * 1e6 * value('goal-share') / 100, value('goal'), .01))
test('slag falls out at 35 times the goal, and below the high alarm none can as long as the lead is liquid', () => {
  near(holds(value('coldest-surface')), value('slag-from'), 1); near(value('slag-from') / value('goal'), 35, .1); near(holds(warm), value('holds-warm'), 5)
  expect(holds(600.6) / value('goal') * 100).toBeGreaterThan(value('high-share')); near(holds(600.6) / value('goal'), 6.8, .05)
  near(holds(value('coldest-surface') + 5) / holds(value('coldest-surface')) - 1, .15, .03)
})
test('the sensor: 255 mV at the goal, 69 more for ten times less oxygen, 120 when the lead is full', () => {
  near(1000 * volts(warm, value('goal')), value('voltage'), 1); near(1000 * (volts(warm, value('goal') / 10) - volts(warm, value('goal'))), value('voltage-tenth'), .3)
  near(1000 * volts(warm, holds(warm)), value('voltage-slag'), 1); near(1000 * volts(warm, value('slag-from')), 149, 1.5)
  near(10 ** (value('drift') / value('voltage-tenth')), 3.2, .1)                       // what 35 mV do
  near(10 ** (.05 * value('voltage') / value('voltage-tenth')), 1.5, .05); near(resolve(lib, id, 'voltage').range as number, .05 * value('voltage'), .5)
})
test('the measured voltage in lead-bismuth, to which nothing here was fitted, lies within 10 mV of the same law', () => {
  // full of oxygen at 420 °C. The handbook's calibration: 137 - 0.067 T. Our law for lead, less what the lead's lower activity in the alloy takes (its equation 4.9). Its own theory, table 4.4.2: 119.8 - 0.0539 T
  const measured = 137 - .067 * warm, ours = 1000 * (volts(warm, holds(warm)) + R * warm / (2 * F) * (-135.21 / warm - .8598)), table = 119.8 - .0539 * warm
  near(ours, 88.8, .2); near(table, 82.4, .2); near(measured, ours, 10); near(measured, table, 10); near(10 ** ((measured - table) / value('voltage-tenth')), 1.3, .05)
})
test('hotter lead: the same 13 grams give 298 mV in the still lead and 372 in the hot one, more than the drift of 35', () => {
  const still = 1000 * volts(value('still-temperature'), value('goal')), hot = 1000 * volts(823.15, value('goal')); near(still, 298, 1); near(hot, 372, 1); expect(still - value('voltage')).toBeGreaterThan(value('drift'))
  expect(String(resolve(lib, id, 'still-temperature').stmt?.evidence)).toContain('298 mV here, 372 in the hot lead')
})
test('above 0.8 g/h two dosers cannot keep up; ten hours of both bring the still third to 2.7 times the goal', () => { near(value('dosers') * value('doses'), .8, .001); near((value('goal') / value('lead-mass') * value('still-mass') + 10 * .8) / (value('goal') / value('lead-mass') * value('still-mass')), 2.7, .05) })
test('the job: the sensor pushes for its last 0.6 m and with 8 kg; three times down to 80 mbar leave 0.01 % of oxygen', () => {
  const metre = Math.PI / 4 * (value('sensor-width') / 1000) ** 2 * lead(668), own = value('mass', 'lead-sensor'); near(value('sensor-depth') - own / metre, .6, .02); near(metre * value('sensor-depth') - own, 8, .2); near(20.9 * (80 / 1013) ** 3, .01, .001)
})
test('the bed: six tenths grains, 27 kg, 7.17 % of it oxygen, two of them for nine years', () => {
  const litres = Math.PI / 4 * (value('bed-width') / 1000) ** 2 * .5 * 1000; near(litres, 4.8, .1); near(litres * .6 / 1000 * value('oxide-density'), value('bed-oxide'), .5)
  near(value('bed-oxide') * .0717, value('bed-oxygen'), .03); near(value('dosers') * value('bed-oxygen'), value('oxygen-stock'), .05); near(value('oxygen-stock') * 1000 / value('steel-takes') / 8766, value('lasts'), .2)
})
test('the heater: 1.2 kW warm the lead by 20 degrees, and that lifts it with 250 Pa over a metre', () => {
  near(value('doser-flow') * .146 * value('warming'), value('heater-power'), .05); near((lead(warm) - lead(warm + value('warming'))) * G, 250, 3)
})
test('a leak of a litre a minute brings as much oxygen as 45 dosers', () => { near(.3 * 60, value('air-gives'), .5); near(value('air-gives') / value('doses'), 45, .5) })
test('a third of the lead stands still, and the rest goes round in three minutes', () => { near(value('still-mass') / value('lead-mass'), 1 / 3, .025); near(value('lead-mass') * 1000 / value('lead-flow') / 60, value('turn-time'), .1) })
test('the closed sensor floats, the station weighs what its parts weigh', () => {
  const aside = Math.PI / 4 * (value('sensor-width') / 1000) ** 2 * value('sensor-depth') * lead(value('still-temperature')); near(aside, 19.8, .1); near((aside - value('mass', 'lead-sensor')) * G, value('sensor-lift'), 3)
  const parts = ['station-flange', 'doser-head', 'sensor-valve', 'valve-slide', 'sensor-clamp', 'sensor-plug', 'lead-sensor', 'sensor-tip', 'guard-tube', 'doser-tube', 'oxide-bed', 'doser-heater'].reduce((a, p) => a + value('mass', p), 0)
  near(parts / 1000, value('mass'), .01)
})
