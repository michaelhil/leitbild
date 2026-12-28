import { expect, test } from 'bun:test'
import type { ProcessVariableValue } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { units } from '../src/engines/lead-plant/laws/plant/graph.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import type { HeatBook } from '../src/engines/lead-plant/laws/sim/physics/contract.ts'
import { stepDecay } from '../src/engines/lead-plant/laws/sim/physics/decay-heat.ts'
import { readPlant, startingOrders, stepBooked, stepPlant } from '../src/engines/lead-plant/laws/sim/physics/plant.ts'
import { startState } from '../src/engines/lead-plant/laws/sim/physics/state.ts'
import { operate } from './fixtures/lfr-1-operate.ts'

// LFR-01 over hours of its own time, each run with its own reckoning beside it.

type Given = Readonly<Record<string, ProcessVariableValue>>
const ordersOf = (given: Given) => (path: string): ProcessVariableValue => given[path] ?? startingOrders[path]!

test('a feedwater valve sticks open and all lead pumps are lost: three hours go by without an end, and the heat of both halves is accounted for', () => {
  // What the plant's own rules order in this fault (lfr-1-faults.test.ts holds them to it), given here by hand at their time.
  const given: Record<string, ProcessVariableValue> = { 'SG1.feedValveSticks': true }
  const missing = { primary: 0, steam: 0 }, hours = 3
  let state = startState(), before: { primary: HeatBook; steam: HeatBook } | undefined, coldestC = Infinity
  for (let step = 0; step < hours * 36_000; step++) {
    if (step === 50) for (const unit of units) given[`LP${unit}.run`] = false
    if (step === 70) { given['CORE.tripOrder'] = true; given['TG.tripOrder'] = true }
    if (step === 370) given['SG1.isolate'] = true
    const { state: next, books } = stepBooked(state, ordersOf(given), 0.1)
    if (before !== undefined) for (const half of ['primary', 'steam'] as const) missing[half] += books[half].storedKj - before[half].storedKj - (books[half].inKw - books[half].outKw) * 0.1
    state = next; before = books
    if (step % 10 === 0) coldestC = Math.min(coldestC, Number(readPlant(state, ordersOf(given))['COLD.coldestLead']))
  }
  const read = readPlant(state, ordersOf(given))
  expect(Math.abs(missing.primary) / (hours * 3_600)).toBeLessThan(5); expect(Math.abs(missing.steam) / (hours * 3_600)).toBeLessThan(5)
  // Before unit 1 is isolated its lead stands still under full feedwater: it comes close to freezing, at 327 °C, and lead that freezes holds it there.
  expect(coldestC).toBeGreaterThan(valueOf('leadFreezingC')); expect(coldestC).toBeLessThan(valueOf('coldLeadActionC'))
  // Nothing but the air cools: with 269 MJ for each K the decay heat of three hours, about 2.5 MW less 0.8 to the air, warms all lead by some 65 K. It stood at 485 °C in the mean.
  expect(Number(read['COLD.temperature'])).toBeGreaterThan(480); expect(Number(read['CORE.claddingTemperature'])).toBeLessThan(600)
}, 240_000)

test.each([15, 20, 40])('the output is the %d MW asked for from the second hour on, on automatic, and stays there', asked => {
  const unit = operate()
  unit.order('TG.loadDemand', asked)
  unit.run(3_600)
  let least = Infinity, most = 0
  unit.run(1_200, () => { const now = unit.read('TG.electricPower'); least = Math.min(least, now); most = Math.max(most, now) })
  expect(least).toBeGreaterThan(asked - 0.1); expect(most).toBeLessThan(asked + 0.1)
}, 240_000)

test('three hours without the grid, and half an hour after it is back: no lead gets cold and no diesel is overloaded', () => {
  const unit = operate()
  let coldestC = Infinity, dieselKw = 0
  const look = () => { coldestC = Math.min(coldestC, unit.read('COLD.coldestLead')); dieselKw = Math.max(dieselKw, unit.read('DGA.power'), unit.read('DGB.power')) }
  unit.order('GRID.lost', true)
  unit.run(3 * 3_600, look)
  unit.order('GRID.lost', false)
  unit.run(1_800, look)
  expect(coldestC).toBeGreaterThan(valueOf('coldLeadAlarmC') - 10); expect(dieselKw).toBeLessThan(1_500)
}, 300_000)

test('a week after a trip, with the heaters of bus A lost: the other three rods hold the lead', () => {
  const given: Given = { 'CORE.tripOrder': true, 'TG.tripOrder': true, 'VESSEL.heatersLost': true }
  let state = startState()
  const run = (seconds: number, look = () => {}): void => { for (let step = 0; step < seconds * 10; step++) { state = stepPlant(state, ordersOf(given), 0.1); if (step % 600 === 0) look() } }
  run(7_200)
  // The week itself is not run: the fuel gets the heat it has left after it.
  state = { ...state, primary: { ...state.primary, core: { ...state.primary.core, decay: stepDecay(state.primary.core.decay, 0, 7 * 86_400) } } }
  // About 380 kW of old heat, and 545 kW that the open dampers take at 393 °C: without rods the 283 MJ/K of lead and steel cool by 2.1 K an hour, with the 480 kW of three rods they warm by 4.
  // The rods go on at 390 °C and off at 395 °C: a rise of 1.2 hours and a fall of 2.4, on for a third of the time ((545 - 380) / 480 = 0.34).
  let coldestC = Infinity, warmestC = 0, heaterKw = 0
  const cameOnAt: number[] = [], onOf: boolean[] = []
  run(10 * 3_600, () => {
    const read = readPlant(state, ordersOf(given)), coldC = Number(read['COLD.coldestLead']), kw = Number(read['VESSEL.heaterPower']), on = kw > 240
    if (on && onOf.at(-1) === false) cameOnAt.push(onOf.length)
    onOf.push(on); coldestC = Math.min(coldestC, coldC); heaterKw = Math.max(heaterKw, kw); if (cameOnAt.length > 0) warmestC = Math.max(warmestC, coldC)
  })
  expect(heaterKw).toBeGreaterThan(470); expect(heaterKw).toBeLessThan(481); expect(coldestC).toBeGreaterThan(388); expect(coldestC).toBeLessThan(391)
  expect(warmestC).toBeGreaterThan(coldestC + 3); expect(warmestC).toBeLessThan(396)
  // Over a whole swing, from one time they come on to the next.
  expect(cameOnAt.length).toBeGreaterThanOrEqual(2)
  const swing = onOf.slice(cameOnAt[0], cameOnAt[1]), share = swing.filter(Boolean).length / swing.length
  expect(swing.length / 60).toBeGreaterThan(3); expect(swing.length / 60).toBeLessThan(4.3); expect(share).toBeGreaterThan(0.27); expect(share).toBeLessThan(0.41)
}, 300_000)
