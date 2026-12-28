import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import type { ObjectId } from '../src/core/model/index.ts'
import { readingWords } from '../src/plugins/process-plant/observation/reading-words.ts'
import { discoverScenes } from '../src/scenes/definitions.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { keptStart, thirdDayFile } from '../src/engines/lead-plant/laws/sim/starts.ts'
import { feedbackPcm, type Channel } from '../src/engines/lead-plant/laws/sim/physics/core.ts'
import { leadSignals } from '../src/engines/lead-plant/laws/projection.ts'
import { startWithdrawn, worthShare } from '../src/engines/lead-plant/laws/sim/physics/rods.ts'
import { operate } from './fixtures/lfr-1-operate.ts'
import { warmer, wronglySaid } from './fixtures/lfr-1-said.ts'

// Starting up again: from the third day after a trip, with the rods in, to where the unit follows the load again. Each
// number has its own reckoning beside it. The way from 420 to 540 °C takes hours and stands in lfr-1.long.ts.

type Unit = ReturnType<typeof operate>
const text = readFileSync(thirdDayFile, 'utf8')
const thirdDay = (): Unit => operate(keptStart(text, 'LFR-01'))
const within = (value: number, wanted: number, by: number): void => { expect(value).toBeGreaterThanOrEqual(wanted - by); expect(value).toBeLessThanOrEqual(wanted + by) }
/** Reset, the regulating rods by hand, and the drives draw both banks out. */
const drawn = (): Unit => {
  const unit = thirdDay()
  unit.reset(); unit.run(2); unit.order('CORE.rodsAutomatic', false); unit.run(1); unit.order('RODS.draw', true); unit.run(1_402)
  return unit
}
/** The regulating rods asked to a place, and waited for. */
const rodsTo = (unit: Unit, percent: number): void => {
  unit.order('CORE.rodDemand', percent)
  for (let second = 0; second < 1_300 && Math.abs(unit.read('CORE.rodPosition') - percent) > 0.01; second++) unit.run(1)
}

// What warmth and rods give, by hand, against full power, where fuel is at 632 °C in the mean, lead at 492 °C and the plate at 420 °C. All at 400 °C: the fuel 500·ln(905/673) = 148 pcm and 0.2·232 = 46, the
// lead 0.3·92 = 28, the plate 0.45·20 = 9: 231 pcm. Four rods of 300 pcm by the curve x - sin(2πx)/2π: 0.6 is 0.694 of the whole. Critical where 1,200·(share - 0.694) = -231: share 0.501, so 50.0 % out.
test('at 400 °C the reactor is critical with the regulating rods half out, as the sum by hand says', () => {
  const warmthPcm = 500 * Math.log(905 / 673) + 0.2 * 232 + 0.3 * 92 + 0.45 * 20
  within(warmthPcm, 231, 1); within(1_200 * (worthShare(0.5) - worthShare(startWithdrawn)), -warmthPcm, 2)
  const unit = drawn()
  // Lead a little colder than 400 °C moves the place by 1.4 % for 20 °C; between 49 and 51 % the neutrons turn from dying out to rising by themselves.
  rodsTo(unit, 49); unit.run(900); const below = unit.read('CORE.startupRate'), counts = unit.read('CORE.sourceRange'); unit.run(300)
  expect(unit.read('CORE.startupRate')).toBeLessThan(below); expect(unit.read('CORE.sourceRange') / counts).toBeLessThan(1.15)
  rodsTo(unit, 51); unit.run(600); const rate = unit.read('CORE.startupRate'); unit.run(300)
  within(unit.read('CORE.startupRate'), rate, 0.01); expect(rate).toBeGreaterThan(0.08)
}, 120_000)

// The same sum at 380 and 420 °C: 500·ln(905/653) + 0.2·252 + 0.3·112 + 0.45·40 = 265 pcm, and 500·ln(905/693) + 0.2·212 + 0.3·72 = 197. The shares of 1,200 pcm left are 0.473 and 0.529, so 48.6 and 51.5 % out.
test('20 °C of lead move the place where the reactor is critical by 1.4 %', () => {
  for (const [atC, percent] of [[380, 48.6], [420, 51.5]] as const) {
    const even = (channel: Channel): Channel => Object.fromEntries(Object.entries(channel).map(([name, cells]) => [name, (cells as ReadonlyArray<number>).map(() => atC)])) as Channel
    const { core } = thirdDay().save().physics.primary, warmthPcm = feedbackPcm({ average: even(core.average), plateC: atC })
    const pcm = (out: number): number => warmthPcm + 1_200 * (worthShare(out / 100) - worthShare(startWithdrawn))
    expect(pcm(percent - 0.5)).toBeLessThan(0); expect(pcm(percent + 0.5)).toBeGreaterThan(0)
  }
})

// Below critical by r pcm each neutron of the source is worth 1/r: the counts go as 1/r. At 398 °C the place is 49.9 %, and r is 1,200·(share there - share here): 600, 420, 236, 121 pcm at 0, 30, 40 and 45 % out.
// The first is 50 counts a second (from the source and the counter, both our own choice), so the others are 50·600/r: 71, 127, 248.
test('drawn out by its drives, the reactor stays 600 pcm below critical, and the counts rise as the distance to critical falls', () => {
  const unit = thirdDay(), before = unit.read('CORE.sourceRange')
  within(before, 50 * 600 / 4_600, 0.5)
  unit.reset(); unit.run(2); unit.order('CORE.rodsAutomatic', false); unit.run(1)
  // 1.4 m at 2 mm/s: 700 s for each bank, the gravity bank first.
  unit.order('RODS.draw', true); unit.run(690); expect(unit.read('RODS.bankAInsertion')).toBeGreaterThan(0); expect(unit.read('RODS.bankBInsertion')).toBe(100)
  unit.run(15); expect(unit.read('RODS.bankAInsertion')).toBe(0); unit.run(690); expect(unit.read('RODS.bankBInsertion')).toBeGreaterThan(0); unit.run(10); expect(unit.read('RODS.bankBInsertion')).toBe(0)
  unit.run(300); const out = unit.read('CORE.sourceRange'); within(out, 50, 2)
  for (const [percent, belowPcm] of [[30, 420], [40, 236], [45, 121]] as const) { rodsTo(unit, percent); unit.run(900); within(unit.read('CORE.sourceRange') / out, 600 / belowPcm, 0.06 * 600 / belowPcm) }
}, 120_000)

// The inhour equation with the eight groups of delayed neutrons: r = Σ b·w/(w + rate) for neutrons that grow as exp(w·t). At 2 % beyond the critical place r is 48 pcm, w is 1/130 s: 0.20 powers of ten a minute; at 3 % 72 pcm and 0.32.
test('beyond critical the neutrons rise as fast as the delayed ones let them', () => {
  const groups = [11.1, 98.2, 81.1, 140.2, 198.0, 99.4, 65.0, 23.8].map(pcm => pcm / 716.8 * 680), rates = [0.0125, 0.0283, 0.0425, 0.133, 0.292, 0.666, 1.63, 3.55]
  const needs = (w: number): number => 0.04 * w + groups.reduce((sum, pcm, group) => sum + pcm * w / (w + rates[group]!), 0)
  const unit = drawn(), criticalPercent = 49.9
  for (const percent of [52, 53]) {
    rodsTo(unit, percent); unit.run(420)
    const w = unit.read('CORE.startupRate') * Math.LN10 / 60, pcm = 1_200 * (worthShare(percent / 100) - worthShare(criticalPercent / 100))
    within(needs(w), pcm, 5)
  }
  // Nothing has got warm by all that, and the list says how many powers of ten are left.
  expect(unit.read('CORE.neutronPower')).toBeLessThan(1); within(unit.read('CORE.outletTemperature'), 399, 3)
  const said = unit.list().find(({ text }) => text.startsWith('Neutron power'))!.text, shown = Number(/is ([\d.]+)(?:×10|%| )/u.exec(said)![1])
  within(shown / Number(unit.read('CORE.wideRange').toExponential().split('e')[0]), 1, 0.06)
}, 120_000)

test('what is refused on the way, and why: each in words, and none of it after its reason has gone', () => {
  const unit = thirdDay(), refused = (path: string, value: number | boolean): string => { try { unit.order(path, value); return 'taken' } catch (problem) { return String(problem) } }
  expect(refused('RODS.draw', true)).toContain('The trip still stands. Reset it first')
  unit.reset(); unit.run(2); expect(refused('RODS.draw', true)).toContain('The regulating rods are automatic. Put them by hand first')
  unit.order('CORE.rodsAutomatic', false); unit.run(1); expect(refused('CORE.rodDemand', 30)).toContain('stay in until both banks of shutdown rods are out')
  expect(refused('RODS.draw', true)).toBe('taken'); unit.run(300); expect(refused('CORE.rodDemand', 30)).toContain('stay in until both banks')
  // Held half-way, the bank stays there; and with the drives on again it goes on from there.
  expect(refused('RODS.draw', false)).toBe('taken'); unit.run(1); const held = unit.read('RODS.bankAInsertion'); unit.run(60); expect(unit.read('RODS.bankAInsertion')).toBe(held)
  unit.order('RODS.draw', true); unit.run(1_110); expect(refused('CORE.rodDemand', 60)).toContain('no more than 55 %'); expect(refused('CORE.rodDemand', 30)).toBe('taken')
  unit.run(1); expect(refused('CORE.rodsAutomatic', true)).toContain('from 1 % neutron power on')
}, 60_000)

test('rods drawn too far in one go are stopped before the reactor trips, an alarm says so, and what it asks for leads on', () => {
  const unit = drawn(); let fastest = 0, stoppedAt = 0
  unit.order('CORE.rodDemand', 55)
  unit.run(1_200, () => { fastest = Math.max(fastest, unit.read('CORE.startupRate')); if (stoppedAt === 0 && unit.is('CORE.rodsStopped')) stoppedAt = unit.read('CORE.rodPosition') })
  // Critical at 49.9 %, one per cent in 13 s: at 0.7 powers of ten a minute the rods are 3 to 5 % beyond, and the lag of the counters adds a little.
  within(stoppedAt, 54, 1); expect(fastest).toBeLessThan(valueOf('startupRateTrip')); expect(unit.firstCause()).toBeUndefined()
  // Not even when the rate has fallen do they go on by themselves.
  expect(unit.read('CORE.rodPosition')).toBeLessThan(54.9); expect(unit.alarms()).toContain('Rods stopped, too fast'); expect(unit.list().some(({ text, good }) => !good && text.includes('They were stopped'))).toBe(true)
}, 60_000)

test('after such a stop every place asked for counts: 2 % less slows the rise and ends the alarm, and the same number as before moves the rods again', () => {
  const unit = drawn(); unit.order('CORE.rodDemand', 55)
  for (let second = 0; second < 1_200 && !unit.is('CORE.rodsStopped'); second++) unit.run(1)
  unit.run(10); const stands = unit.read('CORE.rodPosition'); within(unit.read('CORE.rodDemand'), stands, 0.11)
  // 2 % is 26 s of travel and 48 pcm: with 48 of some 105 pcm less, the rate falls from 0.7 to some 0.3, as at 52 to 53 % on the page of the limits.
  unit.order('CORE.rodDemand', Math.round(stands) - 2); unit.run(120)
  expect(unit.is('CORE.rodsStopped')).toBe(false); expect(unit.alarms()).not.toContain('Rods stopped, too fast'); within(unit.read('CORE.startupRate'), 0.3, 0.1)
  unit.order('CORE.rodDemand', 53); unit.run(60); within(unit.read('CORE.rodPosition'), 53, 0.01)
  unit.order('CORE.rodDemand', 55); unit.run(20); expect(unit.read('CORE.rodPosition')).toBeGreaterThan(53.5)
}, 60_000)

test('a rise faster than a period of 20 seconds trips the reactor, and so does more than 45 % power before the lead is hot', () => {
  // 20 s to grow by the factor e are 60 / (20 · ln 10) = 1.30 powers of ten a minute.
  within(60 / (20 * Math.LN10), valueOf('startupRateTrip'), 0.005)
  const rises = drawn(); rodsTo(rises, 48)
  // No hand can do it, so the rods are put there: 59 % out are 215 pcm beyond critical, and at 200 the period is 17 s.
  const saved = rises.save(); saved.physics.primary.rods.regulating = [0.59, 0.59, 0.59, 0.59]; for (const order of saved.orders) if (String(order.path) === 'CORE.rodDemand') order.value = 59
  const fast = operate(saved); fast.run(60); expect(fast.firstCause()).toBe('Neutrons rise too fast'); expect(fast.is('CORE.tripOrder')).toBe(true)
  const strong = rises.save(); strong.physics.primary.core.neutrons = 0.5; strong.physics.primary.core.precursors = strong.physics.primary.core.precursors.map(() => 0.5)
  const hot = operate(strong); hot.run(5); expect(hot.firstCause()).toBe('Too much power for a start')
}, 60_000)

test('a start given up at any stage is the same shutdown again: rods in, the load low, the lead back between its limits, the hours going on', () => {
  for (const stage of ['half drawn', 'just critical', 'at 5 % power'] as const) {
    const unit = thirdDay(); unit.reset(); unit.run(2); unit.order('CORE.rodsAutomatic', false); unit.run(1); unit.order('RODS.draw', true); unit.run(stage === 'half drawn' ? 900 : 1_402)
    if (stage !== 'half drawn') rodsTo(unit, 51)
    if (stage === 'at 5 % power') { rodsTo(unit, 53); for (let minute = 0; minute < 60 && unit.read('CORE.neutronPower') < 5; minute++) unit.run(60); expect(unit.read('CORE.neutronPower')).toBeGreaterThanOrEqual(5) }
    const lines = unit.save().sheet.length
    expect(unit.procedure()).toBe('LFR01-START'); expect(unit.is('CORE.starting')).toBe(true)
    unit.order('PROT.manualTrip', true); unit.run(5)
    expect([unit.is('CORE.rodsIn'), unit.is('CORE.starting'), unit.is('CORE.shutDown'), unit.is('RODS.draw'), unit.read('TG.loadDemand')], stage).toEqual([true, false, true, false, 15]); expect(unit.procedure()).toBe('LFR01-TRIP')
    unit.run(1_800); expect(unit.read('CORE.rodPosition')).toBe(0); expect(unit.read('COLD.coldestLead'), stage).toBeGreaterThan(385); expect(unit.read('COLD.hottestLead')).toBeLessThan(430); expect(unit.save().sheet.length).toBeGreaterThanOrEqual(lines); expect(unit.save().sheet.length).toBeGreaterThanOrEqual(72)
  }
}, 240_000)

test('from 1 % power on automatic: what the start says is so at each second, and the lead that leaves the core warms by 30 °C an hour', () => {
  const unit = thirdDay(), wrong = new Set<string>(); let second = 0
  const look = (): void => { if (++second % 20 === 0) for (const one of wronglySaid(unit.instance, undefined, unit.list())) wrong.add(one) }
  unit.reset(); unit.run(2, look); unit.order('CORE.rodsAutomatic', false); unit.run(1); unit.order('RODS.draw', true); unit.run(1_402, look)
  expect(unit.instance.plant.automation.operatingModes.some(({ label }) => label === 'Starting up')).toBe(true); expect(unit.procedure()).toBe('LFR01-START')
  unit.order('CORE.rodDemand', 51); unit.run(660, look); unit.order('CORE.rodDemand', 53)
  for (const [until, then] of [[0.3, 51], [1, undefined]] as const) {
    for (let minute = 0; minute < 60 && unit.read('CORE.wideRange') < until; minute++) unit.run(60, look)
    if (then !== undefined) unit.order('CORE.rodDemand', then)
  }
  unit.order('CORE.rodsAutomatic', true); unit.run(1_200, look)
  const from = unit.read('CORE.outletTemperature'); unit.run(1_800, look)
  within(unit.read('CORE.outletTemperature') - from, 15, 2); within(unit.read('CORE.outletChangePerHour'), 30, 3)
  // The feedwater takes what the reactor makes and holds the cold pool, which may come up from 400 °C by as much of its 20 as the outlet has of its 150.
  within(unit.read('COLD.temperature'), 400 + 20 * (unit.read('CORE.outletTemperature') - 400) / 150, 4); expect(unit.read('COLD.coldestLead')).toBeGreaterThan(390)
  expect([...wrong]).toEqual([]); expect(unit.alarms().filter(title => title !== 'Turbine tripped')).toEqual([])
  // Feedwater by hand holds nothing, and the list no longer says that it does.
  unit.order('FP.feedAutomatic', false); unit.run(1); unit.order('FP.feedDemand', 0); unit.run(60, look)
  expect([...wrong]).toEqual([]); expect(unit.list().find(({ text }) => text.startsWith('The feedwater'))).toEqual({ text: 'The feedwater is by hand, at 0 %. It does not follow the lead.', good: false })
}, 240_000)

// Row 213. A tube that leaks does not ask how much power the reactor makes: its steam comes from the water in the tubes. So the signs come as at power: the
// alarm at 100 ppm of moisture within a quarter of an hour, hydrogen past 10 ppm within half an hour, the moisture rising all the while. The start's own
// procedure stays the one at hand, and its page says in what holds in every step that these two signs end the start and lead to LFR01-GAS, Step 6.
test('a tube leaks while the lead warms in a start: moisture and hydrogen say so as at power, and the start\'s procedure leads on to the one for steam in the gas', () => {
  const unit = thirdDay()
  unit.reset(); unit.run(2); unit.order('CORE.rodsAutomatic', false); unit.run(1); unit.order('RODS.draw', true); unit.run(1_402)
  unit.order('CORE.rodDemand', 51); unit.run(660); unit.order('CORE.rodDemand', 53)
  for (const [until, then] of [[0.3, 51], [1, undefined]] as const) {
    for (let minute = 0; minute < 60 && unit.read('CORE.wideRange') < until; minute++) unit.run(60)
    if (then !== undefined) unit.order('CORE.rodDemand', then)
  }
  unit.order('CORE.rodsAutomatic', true); unit.run(1_200)
  expect(unit.procedure()).toBe('LFR01-START'); expect(unit.alarms()).toEqual([])
  for (const { path, value } of eventOrders(path => unit.is(path), 'tube-leaks', 'x')) unit.order(path, value)
  unit.run(300); expect(unit.alarms()).toEqual([])
  const early = unit.read('VESSEL.moisture'); unit.run(600)
  expect(unit.alarms()).toContain('Moisture in the gas'); expect(unit.read('VESSEL.moisture')).toBeGreaterThan(early)
  const later = unit.read('VESSEL.moisture'); unit.run(900)
  expect(unit.read('VESSEL.moisture')).toBeGreaterThan(later); expect(unit.read('VESSEL.hydrogen')).toBeGreaterThan(10)
  expect(unit.read('CORE.tripOrder')).toBe(0); expect(unit.procedure()).toBe('LFR01-START')
  const page = readFileSync(new URL('../src/engines/lead-plant/definitions/lead-plant/procedures/lfr01-start.json', import.meta.url), 'utf8')
  expect(page).toContain('A tube leaks in the start. IF steam comes in, THEN the start ends here: go to LFR01-GAS, Step 6.')
}, 240_000)

test('the lead is hot, but the load is still the one the trip set: the procedure stays at hand until a person asks for a load', () => {
  const kept = operate().save(); for (const order of kept.orders) if (String(order.path) === 'TG.loadSetByTrip') order.value = true
  const unit = operate(kept); expect([unit.is('CORE.starting'), unit.is('CORE.shutDown'), unit.procedure()]).toEqual([false, false, 'LFR01-START'])
  unit.order('TG.loadDemand', 30); unit.run(1); expect(unit.procedure()).toBeUndefined()
})

test('the hours since the trip can be looked back on until a person asks for a load, and the next trip begins new ones', () => {
  const lines = thirdDay().save().sheet, hot = (): Unit => { const kept = operate().save(); for (const order of kept.orders) if (String(order.path) === 'TG.loadSetByTrip') order.value = true; return operate({ ...kept, sheet: lines }) }
  expect(lines.length).toBeGreaterThan(70)
  const asks = hot(); asks.run(60); expect(asks.save().sheet).toEqual(lines); asks.order('TG.loadDemand', 30); asks.run(1); expect(asks.save().sheet).toEqual([])
  const trips = hot(); trips.order('PROT.manualTrip', true); trips.run(5); expect(trips.save().sheet.length).toBe(1); expect(trips.procedure()).toBe('LFR01-TRIP')
})

test('a reset trip leads to the start only while the lead stands where a start begins', () => {
  const after = (byK: number): string | undefined => { const unit = operate(warmer(keptStart(text, 'LFR-01'), byK)); unit.reset(); unit.run(2); return unit.procedure() }
  expect(after(0)).toBe('LFR01-START'); expect(after(-25)).toBe('LFR01-TRIP'); expect(after(20)).toBe('LFR01-TRIP')
})

test('regulating rods put in by hand at 15 MW: the turbine runs out of steam, and the calculation goes on', () => {
  const unit = operate(); unit.order('TG.loadDemand', 15); unit.run(3_000); unit.order('CORE.rodsAutomatic', false); unit.run(1); unit.order('CORE.rodDemand', 0)
  let least = 999; unit.run(1_800, () => { least = Math.min(least, unit.read('TG.exhaustFlow')) })
  expect(least).toBeGreaterThanOrEqual(0); expect(unit.read('TG.electricPower')).toBeLessThan(1); expect(unit.read('COLD.coldestLead')).toBeGreaterThan(valueOf('leadFreezingC'))
}, 240_000)

test('how far the regulating rods are out reads as a number at every place, never in the words of a valve', () => {
  const { plant } = thirdDay().instance
  for (const path of ['CORE.rodPosition', 'CORE.rodDemand']) expect(readingWords('lfr-unit' as ObjectId, plant, plant.graph.signalBindingByPath.get(path as never)!, () => true).travel, path).toBeUndefined()
})

test('the scene begins where the procedure does: the third day, nothing broken, and no event', () => {
  const { arranged } = discoverScenes(new URL('../src/scenes/lfr-1', import.meta.url).pathname.replace(/^\/([A-Z]:)/u, '$1')).find(scene => scene.arranged.id === 'lfr-01-start-up-again')!
  expect(arranged.events).toBeUndefined(); expect(JSON.stringify(arranged.parts)).toContain('"start":"third-day"')
  const unit = thirdDay(); expect(unit.is('CORE.tripStands')).toBe(true); expect(unit.resetRefused()).toBeUndefined()
})

test('the display has what the start is worked by: the count until the counter ends, then the hottest cladding, and how long the rods have stood', () => {
  const unit = drawn(), leads = (): ReadonlyArray<string> => leadSignals(unit.instance).slice(0, 8).map(({ path }) => String(path))
  expect(leads()).toContain('CORE.sourceRange'); expect(unit.list().some(({ text }) => text.startsWith('The low-range count is '))).toBe(true)
  // 1 % in 13 s: 30 % take six and a half minutes, and only then the time begins.
  unit.order('CORE.rodDemand', 30); unit.run(380); expect(unit.read('CORE.rodsStillFor')).toBe(0)
  unit.run(20); const since = unit.read('CORE.rodsStillFor'); expect(since).toBeLessThan(15); unit.run(120); within(unit.read('CORE.rodsStillFor'), since + 120, 0.11)
  rodsTo(unit, 53)
  for (let second = 0; second < 1_800 && unit.read('CORE.sourceRange') < 1e6; second++) unit.run(1)
  expect(leads()).toContain('CORE.claddingTemperature'); expect(leads()).not.toContain('CORE.sourceRange'); expect(unit.list().some(({ text }) => text.includes('low-range count'))).toBe(false)
}, 120_000)

test('the list says so when the neutrons rise faster than the procedure allows, and when nobody but a hand holds the warming', () => {
  const unit = drawn(), looks = (words: string): boolean => unit.list().some(({ text, good }) => !good && text.includes(words)), wrong = new Set<string>()
  const look = (): void => { for (const one of wronglySaid(unit.instance, undefined, unit.list())) wrong.add(one) }
  let quickUnsaid = 0, lateUnsaid = 0, openUnsaid = 0
  unit.order('CORE.rodDemand', 55)
  unit.run(2_400, () => {
    look()
    const rate = unit.read('CORE.startupRate'), neutrons = unit.read('CORE.wideRange')
    if (rate > 0.5 && !looks('limit of the procedure')) quickUnsaid++
    if (neutrons >= 0.3 && rate > 0.2 && !looks('From 0.3 % power on the limit of the procedure is 0.2.')) lateUnsaid++
    if (neutrons >= 1 && !looks('From 1 % power on they can go on automatic.')) openUnsaid++
  })
  expect([quickUnsaid, lateUnsaid, openUnsaid, [...wrong]]).toEqual([0, 0, 0, []]); expect(unit.read('CORE.wideRange')).toBeGreaterThan(1)
  unit.order('CORE.rodsAutomatic', true); unit.run(1); expect(looks('can go on automatic')).toBe(false)
}, 240_000)

test('a start goes on for whoever works at it until a person asks for a load: its list stays, with the turbine in it', () => {
  const kept = operate().save(); for (const order of kept.orders) if (String(order.path) === 'TG.loadSetByTrip') order.value = true
  const unit = operate(kept); unit.run(1)
  expect(wronglySaid(unit.instance, undefined, unit.list())).toEqual([]); expect(unit.list().map(({ text }) => text).join(' ')).toContain('This list stays here until a person asks for a load.')
  expect(leadSignals(unit.instance).slice(0, 8).map(({ path }) => String(path))).toEqual(expect.arrayContaining(['TG.electricPower', 'COLD.coldestLead', 'CORE.claddingTemperature']))
  unit.order('TG.loadDemand', 30); unit.run(1); expect(unit.instance).toBeDefined(); expect(leadSignals(unit.instance).slice(0, 8).map(({ path }) => String(path))).toContain('HDR.pressure')
})
