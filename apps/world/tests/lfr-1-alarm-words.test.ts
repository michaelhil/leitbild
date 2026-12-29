import { expect, test } from 'bun:test'
import type { LfrEventId } from '../src/engines/lead-plant/laws/model.ts'
import { alarmsAsk, unitAlerts } from '../src/engines/lead-plant/laws/projection.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { at, operate } from './fixtures/lfr-1-operate.ts'

// An alarm says what an automatic action has done only as far as it has done it: with each thing that can keep a valve from shutting,
// the words of the broken tube are held against the valves and the pump in every second.

type Unit = ReturnType<typeof operate>
const happens = (unit: Unit, event: LfrEventId): void => { for (const { path, value } of eventOrders(path => unit.is(path), event, 'x')) unit.order(path, value) }
/** The words of an alarm as a person reads them, without the list of what follows from it. */
const saidOf = (unit: Unit, title: string): string | undefined => alarmsAsk(unit.instance, unitAlerts('unit', unit.instance, at).filter(({ returned }) => returned !== true)).find(one => one.title === title)?.text.replace(/ From it follows?: .*$/u, '')
const broken = 'SG 1 tube broken'
/** What is said of the broken unit and is not so. */
const untrue = (unit: Unit): ReadonlyArray<string> => {
  const said = saidOf(unit, broken)
  if (said === undefined) return []
  const feedShut = unit.read('SG1.feedFlow') === 0, steamShut = unit.read('SG1.steamValvePosition') === 0, stopped = !unit.is('LP1.driven')
  const holds: ReadonlyArray<readonly [string, boolean]> = [
    ['Steam generator 1 is isolated: its feedwater and its steam are shut', feedShut && steamShut], ['Steam generator 1 is being isolated', !(feedShut && steamShut) && !unit.is('SG1.steamValveStuck')],
    ['Steam generator 1 is not isolated: its steam valve is stuck', !steamShut && unit.is('SG1.steamValveStuck')], ['ts feedwater is shut', feedShut], ['ts feedwater still flows', !feedShut],
    ['its steam valve is shut', steamShut], ['its steam valve is on its way', !steamShut], ['lead pump 1 is stopped', stopped], ['lead pump 1 still runs', !stopped],
  ]
  return holds.filter(([words, so]) => said.includes(words) && !so).map(([words]) => words)
}
/** Breaks the tube of the first steam generator and hears it for two minutes. */
const breaks = (...before: ReadonlyArray<LfrEventId>): Unit => {
  const unit = operate()
  unit.run(10)
  for (const event of before) happens(unit, event)
  unit.run(5); happens(unit, 'tube-breaks')
  const wrong = new Set<string>()
  unit.run(120, () => { for (const one of untrue(unit)) wrong.add(one) })
  expect([...wrong]).toEqual([]); expect(unit.alarms()).toContain(broken)
  return unit
}
const isolated = 'Steam generator 1 is isolated: its feedwater and its steam are shut, and lead pump 1 is stopped. What still flows in the detail of the pair belongs to its other unit. The steam in the gas over the lead is from this tube. Cool with the other seven.'

test('a broken tube alone: the alarm says that its unit is isolated once both sides are shut', () => {
  const unit = breaks()
  expect(saidOf(unit, broken)).toBe(isolated)
}, 60_000)

test('a broken tube behind a steam valve that sticks open: the alarm says that the unit is not isolated, why, and what to do; once the valve is shut it says so', () => {
  const unit = breaks('steam-valve-sticks')
  expect(saidOf(unit, broken)).toBe('Steam generator 1 is not isolated: its steam valve is stuck and does not shut. Its feedwater is shut, and lead pump 1 is stopped. Steam from the main steam line goes on through the broken tube into the gas over the lead, for as long as that line has pressure. Have the valve freed and shut by hand, on the card Main steam or of its pair. It takes about 30 minutes. The steam in the gas over the lead is from this tube. Cool with the other seven.')
  expect(unit.read('SG1.steamValvePosition')).toBeGreaterThan(0); expect(unit.alarms()).toContain('SG 1 steam valve stuck')
  happens(unit, 'steam-valve-free'); unit.run(5)
  expect(saidOf(unit, broken)).toBe(isolated); expect(untrue(unit)).toEqual([])
}, 60_000)

test('a broken tube behind a feedwater valve that sticks: a second valve shuts the feedwater, and both alarms say only that', () => {
  const unit = breaks('feed-valve-sticks')
  expect(saidOf(unit, broken)).toBe(isolated)
  expect(saidOf(unit, 'SG 1 off, valve stuck')).toBe('Its feedwater valve does not shut. A second valve behind it holds the feedwater shut for as long as steam generator 1 is told to isolate: leave it so, and cool with the other seven.')
}, 60_000)

test('a broken tube with both valves stuck, or with a lead pump that has seized: each is said as it is', () => {
  const both = breaks('feed-valve-sticks', 'steam-valve-sticks')
  expect(saidOf(both, broken)).toStartWith('Steam generator 1 is not isolated: its steam valve is stuck and does not shut. Its feedwater is shut, and lead pump 1 is stopped.')
  expect(saidOf(both, 'SG 1 off, valve stuck')).not.toContain('isolated by')
  expect(saidOf(breaks('lead-pump-seizes'), broken)).toBe(isolated)
}, 60_000)

test('a safety valve that sticks open: isolating the unit ends its loss, but not behind a steam valve that is stuck too, and the alarm says both', () => {
  const lost = (...events: ReadonlyArray<LfrEventId>): Unit => { const unit = operate(); unit.run(10); for (const event of events) happens(unit, event); unit.run(30); unit.order('SG1.isolate', true); unit.run(120); return unit }
  const ends = lost('safety-valve-sticks'), goesOn = lost('safety-valve-sticks', 'steam-valve-sticks')
  expect(Math.abs(ends.read('SG1.steamFlow'))).toBeLessThan(0.1); expect(ends.is('SG1.isolated')).toBe(true)
  // Steam comes back from the main steam line and leaves by the valve.
  expect(goesOn.is('SG1.isolated')).toBe(false); expect(goesOn.read('HDR.pressure')).toBeGreaterThan(goesOn.read('SG1.pressure'))
  expect(goesOn.read('DEA.level') + goesOn.read('COND.level')).toBeLessThan(ends.read('DEA.level') + ends.read('COND.level'))
  expect(goesOn.alarms()).toContain('SG 1 steam valve stuck')
  const said = saidOf(goesOn, 'SG 1 safety valve stuck') ?? saidOf(ends, 'SG 1 safety valve stuck')
  expect(said).toContain('it cuts its feedwater and ends the loss, unless its steam valve is stuck too: an alarm of its own says that.')
}, 60_000)
