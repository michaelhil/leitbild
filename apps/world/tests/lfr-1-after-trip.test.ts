import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import type { UnitSave } from '../src/engines/lead-plant/laws/sim/saves.ts'
import { keptStart, thirdDayFile } from '../src/engines/lead-plant/laws/sim/starts.ts'
import { lfrControls, whoSet, type NumberControl } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { factsNow } from '../src/engines/lead-plant/laws/list.ts'
import type { VariablePath } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { leadStates } from '../src/engines/lead-plant/laws/plant/after-trip.ts'
import { leadCourse } from '../src/engines/lead-plant/laws/projection.ts'
import { coreLeadKj } from '../src/engines/lead-plant/laws/sim/physics/core.ts'
import { circuitKj, settled } from '../src/engines/lead-plant/laws/sim/physics/lead-circuit.ts'
import { leadStoreKjPerK } from '../src/engines/lead-plant/laws/sim/physics/primary.ts'
import { operate } from './fixtures/lfr-1-operate.ts'
import { plantAnnunciation } from '../src/plugins/process-plant/observation/annunciation.ts'
import { processPlantIcLifecycleIdFor } from '../src/plugins/process-plant/runtime/index.ts'
import { linesOf, warmer, wronglySaid } from './fixtures/lfr-1-said.ts'

// What a shut-down unit says, in every situation in which it once said something untrue or asked for what could not be
// done. The rows are those of the list of 24 December 2026; minute by minute over whole days they stand in lfr-1.long.ts.

const file = readFileSync(thirdDayFile, 'utf8')
type Unit = ReturnType<typeof operate>
/** The third day, its lead so many K warmer or colder than it was, its batteries as full as given, and so much of its decay heat left. */
const thirdDay = ({ byK = 0, battery = 1, decay = 1 }: { readonly byK?: number; readonly battery?: number; readonly decay?: number } = {}): Unit => {
  const save = structuredClone(warmer(keptStart(file, 'LFR-01'), byK)) as UnitSave
  save.physics.steam.electrical.batteries = [battery, battery]
  const { products, uranium239, neptunium239 } = save.physics.primary.core.decay
  Object.assign(save.physics.primary.core.decay, { products: products.map(one => one * decay), uranium239: uranium239 * decay, neptunium239: neptunium239 * decay })
  return operate(save)
}
const power = (unit: Unit, gone: boolean): void => { for (const path of ['GRID.lost', 'DGA.fails', 'DGB.fails']) unit.order(path, gone) }
const dampers = (unit: Unit, percent: number): void => { unit.order('DMP.positionDemand', percent) }
const all = (unit: Unit): string => linesOf(unit.instance, 'standing', unit.list()).map(({ text }) => text).join(' ')
/** Runs on, and holds every sentence against the plant twice a minute, and in every second of the first quarter of a minute. */
const watched = (unit: Unit, minutes: number): ReadonlyArray<string> => {
  const wrong = new Set<string>()
  let second = 0
  unit.run(minutes * 60, () => { second++; if (second <= 15 || second % 30 === 0) for (const one of wronglySaid(unit.instance, undefined, unit.list())) wrong.add(one) })
  return [...wrong]
}

const rows: ReadonlyArray<{ readonly row: string; readonly minutes: number; readonly begin: () => Unit; readonly after?: (unit: Unit) => void }> = [
  { row: '1, 2, 3 and 11: no bus has power for good, three days after the trip', minutes: 3, begin: () => { const unit = thirdDay(); power(unit, true); return unit }, after: unit => {
    expect(all(unit)).toContain('No bus has power.'); expect(all(unit)).toContain('No lead pump runs.'); expect(unit.procedure()).toBe('LFR01-NOPOWER')
    expect(unit.lines().join()).toContain('Grid lost')
  } },
  { row: '4: a battery is low, and then both are empty', minutes: 4, begin: () => { const unit = thirdDay({ battery: 0.01 }); power(unit, true); return unit }, after: unit => {
    expect(unit.read('BATA.charge')).toBe(0); expect(unit.alarms()).toContain('Battery A empty'); expect(unit.alarms()).not.toContain('Battery A low'); expect(unit.alarms()).toContain('Dampers only by hand')
    // The low one has handed over to the empty one: it is not said to be over.
    expect(unit.over().join()).not.toContain('Battery')
  } },
  { row: '5: no power, the dampers shut, and the lead warms', minutes: 40, begin: () => { const unit = thirdDay({ byK: 30 }); power(unit, true); dampers(unit, 0); return unit }, after: unit => {
    expect(unit.leadState()).toBe('warms'); expect(unit.list()[4]).toEqual({ text: 'The lead has warmed over the last minutes, and no feedwater flows.', good: false }); expect(unit.procedure()).toBe('LFR01-NOPOWER')
  } },
  { row: '6: power comes back, and feedwater cools the lead towards 400 °C and past it', minutes: 15, begin: () => { const unit = thirdDay({ byK: 12 }); power(unit, true); unit.run(120); power(unit, false); return unit }, after: unit => { expect(unit.procedure()).toBe('LFR01-TRIP') } },
  // Two thirds of the decay heat are left about a week after the trip.
  { row: '7 and 8: no power, the dampers open, the lead between its limits and hours from the cold one', minutes: 10, begin: () => { const unit = thirdDay({ byK: -11, decay: 0.65 }); power(unit, true); return unit }, after: unit => {
    expect(unit.leadState()).toBe('between'); expect(unit.read('COLD.hoursToCold')).toBeLessThan(8)
    expect(unit.list()[5]).toEqual({ text: expect.stringMatching(/^With all settings as they are, the lead is reckoned to get too cold \(380 °C\) in (?:about|less than) .+\.$/u), good: false })
  } },
  { row: '12: power is back, and the heaters work against open dampers', minutes: 5, begin: () => thirdDay({ byK: -14 }), after: unit => {
    expect(unit.read('VESSEL.heaterPower')).toBeGreaterThan(100); expect(unit.list()[7]).toEqual({ text: expect.stringMatching(/^The air dampers are 100 % open\. The lead heaters are on, with \d+ kW\.$/u), good: false })
    // The list says how the two stand, the alarm beside it what to do about them.
    expect(unit.alarms()).toContain('Lead heated with open dampers'); expect(unit.asks()).toContain('Lead heated with open dampers')
  } },
  { row: '13: pool and legs all cold, one diesel failed', minutes: 10, begin: () => { const unit = thirdDay({ byK: -30 }); unit.order('GRID.lost', true); unit.order('DGB.fails', true); return unit }, after: unit => {
    expect(all(unit)).toContain('Lead pumps 2, 4, 6 and 8 stand.'); expect(unit.procedure()).toBe('LFR01-TRIP')
  } },
  { row: '13: lead near freezing, and no power', minutes: 5, begin: () => { const unit = thirdDay({ byK: -55 }); power(unit, true); return unit }, after: unit => { expect(unit.leadState()).toBe('freezing') } },
  { row: '13: the dampers stuck shut and no power, the lead far above 400 °C', minutes: 10, begin: () => { const unit = thirdDay({ byK: 40 }); unit.order('DMP.fallenShut', true); power(unit, true); return unit } },
  { row: '13: feedwater cut by hand and the dampers shut, with power', minutes: 40, begin: () => { const unit = thirdDay({ byK: 20 }); unit.order('FP.feedAutomatic', false); unit.run(2); unit.order('FP.feedDemand', 0); dampers(unit, 0); return unit } },
  { row: '13: all power lost at full power', minutes: 20, begin: () => { const unit = operate(); power(unit, true); unit.run(15); return unit }, after: unit => {
    // The air alone cannot take the heat yet: the lead passes 480 °C within the hour, and the early alarm rings.
    expect(unit.procedure()).toBe('LFR01-TRIP'); expect(unit.alarms()).toContain('Lead near hot limit')
  } },
  { row: 'an ordinary trip', minutes: 20, begin: () => { const unit = operate(); unit.order('PROT.manualTrip', true); unit.run(5); return unit }, after: unit => {
    expect(unit.list().filter(({ good }) => !good).map(({ text }) => text)).toEqual(['The trip stands.']); expect(unit.procedure()).toBe('LFR01-TRIP'); expect(unit.alarms().filter(title => title.startsWith('Lead near'))).toEqual([])
  } },
]
test.each([...rows])('row $row: every sentence is a fact the plant shows at that second', ({ begin, minutes, after }) => {
  const unit = begin()
  expect(watched(unit, minutes)).toEqual([])
  after?.(unit)
}, 60_000)

test('an ordinary trip: what is said of the hours to a limit comes true, and that some lead passes 480 °C for some minutes is said to be ordinary', () => {
  const unit = operate(), wrong: string[] = []
  let second = 0, promised = 0, past = 0, lastPast = 0
  unit.order('PROT.manualTrip', true)
  unit.run(60 * 60, () => {
    second++
    if (!unit.is('CORE.shutDown')) return
    const said = unit.list()[5]!.text
    if (/for four days/u.test(said) && promised === 0) promised = second
    if (unit.read('COLD.hottestLead') > 480) { past++; lastPast = second; if (!/In an ordinary trip that lasts up to three minutes\. After a trip from hotter lead, or with a steam generator isolated, it lasts longer: up to two hours, while feedwater flows\.$/u.test(said)) wrong.push(`${second} s: ${said}`) } else if (/reckoned to get too/u.test(said)) wrong.push(`${second} s: ${said}`)
  })
  expect(wrong).toEqual([])
  // Half an hour after the trip it is reckoned for the first time, and nothing after that speaks against it.
  expect(past).toBeGreaterThan(60); expect(past).toBeLessThan(180); expect(promised).toBeGreaterThan(1_790); expect(promised).toBeLessThan(1_810); expect(lastPast).toBeLessThan(promised)
  expect(unit.over().join()).not.toMatch(/hot/iu)
}, 60_000)

test('the dampers wound shut and forgotten without power, an alarm comes hours before the lead is too hot', () => {
  const unit = thirdDay({ byK: 45, battery: 0.001 }), soon = 'Lead near hot limit'
  power(unit, true); unit.run(60)
  expect(unit.is('DMP.byHand')).toBe(true)
  dampers(unit, 0)
  expect(watched(unit, 25)).toEqual([])
  expect(unit.alarms()).toContain(soon); expect(unit.asks()).toContain(soon); expect(unit.read('COLD.hoursToHot')).toBeGreaterThan(3); expect(unit.read('COLD.hoursToHot')).toBeLessThan(8); expect(unit.read('COLD.hottestLead')).toBeLessThan(470)
  expect(unit.list()[5]!.good).toBe(false)
  // Shut dampers are what brings the lead to that limit: their line is not marked as in order either.
  expect(unit.list()[7]).toEqual({ text: 'The air dampers are 0 % open. With that the lead is reckoned to get too hot (480 °C) in less than 16 hours. The lead heaters are off.', good: false })
  // Opened again in time, it goes.
  dampers(unit, 80); expect(watched(unit, 12)).toEqual([]); expect(unit.alarms()).not.toContain(soon)
}, 60_000)

test('nobody touches the open dampers without power, an alarm comes hours before the lead is too cold', () => {
  // About a week after the trip, with two thirds of the third day's decay heat, open dampers take more than the lead gets. How good the hours are, the tests below hold against runs to the limit; here it is the
  // alarm. (Numbers of hours stood here until 25 December, each from a sum by hand, and had to be changed twice.) On the third day itself the same way takes most of a day (lfr-1.long.ts, "left open").
  const unit = thirdDay({ decay: 0.65, battery: 0.001 }), soon = 'Lead near cold limit'
  power(unit, true); unit.run(60)
  expect([unit.is('DMP.byHand'), unit.read('DMP.positionDemand')]).toEqual([true, 100])
  expect(watched(unit, 10)).toEqual([])
  expect(unit.alarms()).toContain(soon); expect(unit.asks()).toContain(soon); expect(unit.read('COLD.hoursToCold')).toBeLessThan(8); expect(unit.read('COLD.coldestLead')).toBeGreaterThan(393)
  expect(unit.list()[5]!.good).toBe(false); expect(unit.list()[7]).toEqual({ text: 'The air dampers are 100 % open. With that the lead is reckoned to get too cold (380 °C) in less than 16 hours. The lead heaters are off.', good: false }); expect(unit.procedure()).toBe('LFR01-NOPOWER')
  // Wound to 15 % in time, the air takes about as much as the decay heat gives (the table of the procedure), and the alarm goes.
  dampers(unit, 15); expect(watched(unit, 12)).toEqual([]); expect(unit.alarms()).not.toContain(soon)
}, 60_000)

test('power comes back with the cold limit hours away, and no line goes on naming hours that no longer hold', () => {
  const unit = thirdDay({ byK: -8, decay: 0.65 })
  // Not on a full minute, when the hours are reckoned anyway.
  power(unit, true); unit.run(620)
  expect(unit.read('COLD.hoursToCold')).toBeLessThan(8)
  power(unit, false)
  // The first second in which the heaters work and a lead pump runs: from then on heaters and feedwater hold the lead.
  let waited = 0
  while (waited < 120 && !(unit.read('VESSEL.heaterPower') > 0 && unit.read('LP1.driven') === 1)) { unit.run(1); waited++ }
  expect(waited).toBeLessThan(120); unit.run(1)
  expect(unit.read('COLD.hoursToCold')).toBe(99); expect(unit.list()[5]!.good).toBe(true)
  const later = unit.list()[5]!.text; unit.run(120); expect(unit.list()[5]!.text).toBe(later)
}, 60_000)

/** The hours shown at some minutes, each with the time that has passed since the first of them: while nothing is changed they all have to name the same moment. */
const namedMoments = (unit: Unit, path: string, minutes: ReadonlyArray<number>): ReadonlyArray<number> => {
  let passed = 0
  return minutes.map(minute => { unit.run(60 * (minute - passed)); passed = minute; return unit.read(path) + minute / 60 })
}
const within = (moments: ReadonlyArray<number>, hours: number, share: number): void => { for (const moment of moments) expect(Math.abs(moment / hours - 1), `${moments.map(one => one.toFixed(1)).join(', ')} h, not ${hours}`).toBeLessThan(share) }

// The lead pumps stop, and the lead takes an hour to settle into its new layers. The long runs saw when the limits came (lfr-1.long.ts): 21.9 hours after the loss of power with the
// dampers open, 15.7 with them shut. The hours were once reckoned from the layers of the moment: 30.4 were shown after one minute, 28.8 after ten.
test('the power goes with the dampers open, and the hours to the cold limit hold from the first minute on', () => {
  const unit = thirdDay()
  power(unit, true)
  within(namedMoments(unit, 'COLD.hoursToCold', [1, 3, 10, 20, 30, 60]), 21.9, 0.15)
}, 60_000)
test('a week after the trip the power goes with the dampers open, and the lead is too cold when the first minute said', () => {
  const unit = thirdDay({ decay: 0.65, battery: 0.001 })
  power(unit, true); unit.run(60)
  const said = unit.read('COLD.hoursToCold')
  let minutes = 0
  while (unit.read('COLD.coldestLead') > 380 && minutes < 600) { unit.run(60); minutes++ }
  expect(Math.abs(said / (minutes / 60) - 1), `${said} h said, ${minutes / 60} came`).toBeLessThan(0.15)
}, 120_000)
test('the power goes with the dampers stuck shut, and the hours to the hot limit hold from the first minute on', () => {
  const unit = thirdDay()
  unit.order('DMP.fallenShut', true); unit.run(90); power(unit, true)
  within(namedMoments(unit, 'COLD.hoursToHot', [1, 3, 10, 20, 30, 60]), 15.7, 0.15)
}, 60_000)
test('the lead pumps start again after an hour, without feedwater and heaters, and the hours follow at once', () => {
  const unit = thirdDay()
  power(unit, true)
  for (const path of ['FP.feedAutomatic', 'VESSEL.heatersAutomatic']) unit.order(path, false)
  unit.run(2); unit.order('FP.feedDemand', 0); unit.order('VESSEL.heaterDemand', 0); unit.run(3_600)
  const before = unit.read('COLD.hoursToCold')
  power(unit, false); unit.run(90)
  expect([unit.read('LP1.driven'), unit.read('VESSEL.heaterPower'), unit.read('FP.flow')]).toEqual([1, 0, 0])
  // One hour is watched, as in the test above. Minute 100 stood here too, which made this the slowest test of the file: 44 s of its 60.
  const moments = namedMoments(unit, 'COLD.hoursToCold', [1, 10, 30, 60])
  // The coldest lead comes nearer to the mean by what it had fallen behind, 3 to 5 K, and the lead cools by 0.4 to 0.5 K an hour: 6 to 12 hours more.
  expect(moments[0]! - before).toBeGreaterThan(5); expect(moments[0]! - before).toBeLessThan(13)
  within(moments, moments.at(-1)!, 0.1)
}, 60_000)

test('one bus is back, four pumps run without feedwater and heaters, and the lead is too cold when the first minutes said', () => {
  const unit = thirdDay({ byK: -8, decay: 0.65 })
  for (const path of ['FP.feedAutomatic', 'VESSEL.heatersAutomatic']) unit.order(path, false)
  unit.run(2); unit.order('FP.feedDemand', 0); unit.order('VESSEL.heaterDemand', 0); unit.order('GRID.lost', true); unit.order('DGB.fails', true); unit.run(120)
  expect([1, 2, 3, 4, 5, 6, 7, 8].filter(pump => unit.is(`LP${pump}.driven`))).toEqual([1, 3, 5, 7])
  const said = unit.read('COLD.hoursToCold')
  let minutes = 0
  while (unit.read('COLD.coldestLead') > 380 && minutes < 600) { unit.run(60); minutes++ }
  expect(Math.abs(said / (minutes / 60) - 1), `${said} h said, ${minutes / 60} came`).toBeLessThan(0.15)
}, 120_000)
test('the power goes half an hour after a trip, and the lead is too hot when the first minute said', () => {
  const unit = operate()
  unit.order('PROT.manualTrip', true); unit.run(2_160); power(unit, true); unit.run(60)
  const said = unit.read('COLD.hoursToHot')
  let minutes = 0
  while (unit.read('COLD.hottestLead') < 480 && minutes < 300) { unit.run(60); minutes++ }
  expect(Math.abs(said / (minutes / 60) - 1), `${said} h said, ${minutes / 60} came`).toBeLessThan(0.15)
}, 120_000)
test('the last feedwater that runs out as the power goes is not taken for feedwater that lasts', () => {
  // More than twice the third day's decay heat, as some hours after a trip: the feedwater then takes some 500 kW.
  const unit = thirdDay({ decay: 2.4 })
  unit.run(1_200); expect(unit.read('COLD.heatToWater')).toBeGreaterThan(200); power(unit, true)
  // Once "too cold in 4.6 hours" stood here for a minute, four hours after a trip, where neither limit comes in four days.
  for (const seconds of [5, 20, 60, 180]) { unit.run(seconds); expect(unit.read('COLD.hoursToCold')).toBeGreaterThan(50) }
}, 60_000)
test('whatever the lead, its pumps, its slag and its frozen tubes, the reckoning comes to an end and stops no unit', () => {
  const { lead } = thirdDay().save().physics.primary
  // Always the same mixes, from a simple row of numbers.
  let row = 12_345
  const some = (least: number, most: number): number => { row = (row * 1_103_515_245 + 12_345) % 2_147_483_648; return least + (most - least) * row / 2_147_483_648 }
  for (let mix = 0; mix < 400; mix++) {
    const meanC = some(340, 560), coldC = meanC - some(0, 20), pumps = [0, 1, 4, 8][mix % 4]!
    const mixed = { ...lead, hotC: meanC + some(0, 90), coldC, bottomC: coldC - some(0, 20), upperC: coldC + some(0, 40), legC: lead.legC.map(() => meanC + some(-40, 40)), driven: lead.driven.map((_one, index) => index < pumps), asked: lead.asked.map(() => some(0.2, 1)), coreKgPerS: some(-300, 300), legKgPerS: lead.legKgPerS.map(() => some(-60, 400)) }
    const lies = settled(mixed, { decayKw: some(200, 9_000), pumpKw: 20 * pumps, airKw: some(100, 1_500), waterKw: mix % 3 === 0 ? some(0, 9_000) : 0, ringHeaterKw: 500 * (mix % 2), bottomHeaterKw: 500 * (mix % 2) }, lead.legC.map((_one, index) => index === mix % 16 ? 10 ** some(3, 8) : 0), mix % 5 === 0 ? 10 ** some(0, 3) : 1)
    expect([lies.hotC, lies.coldC, lies.bottomC, lies.upperC, ...lies.legC].filter(one => !Number.isFinite(one))).toEqual([]); expect(lies).not.toBe(mixed)
  }
}, 60_000)

test('dampers wound by hand are on their way for minutes: the list says so, and the hours are those of the position they go to', () => {
  const unit = thirdDay({ decay: 0.65, battery: 0.001 })
  power(unit, true); unit.run(60)
  const before = unit.read('COLD.hoursToCold')
  dampers(unit, 40); unit.run(6)
  expect(unit.list()[7]!.text).toMatch(/^The air dampers are 9\d % open, on their way to 40 %\. /u)
  // Six minutes from 100 to 40 %. Reckoned from where they stood, the hours went on naming those of 95, then of 90 %.
  const moments = namedMoments(unit, 'COLD.hoursToCold', [0, 1, 2, 4])
  expect(moments[0]! - before).toBeGreaterThan(2); within(moments, moments.at(-1)!, 0.05); expect(unit.read('DMP.position')).toBeGreaterThan(41)
  expect(watched(unit, 4)).toEqual([]); expect(unit.list()[7]!.text).toMatch(/^The air dampers are 40 % open\. /u)
  // Fallen shut they go nowhere else, whatever is asked for.
  unit.order('DMP.fallenShut', true); dampers(unit, 100); unit.run(120)
  expect(watched(unit, 1)).toEqual([]); expect(unit.read('COLD.hoursToCold')).toBeGreaterThan(20)
}, 60_000)

test('the link opens the dampers, an alarm says so until a person asks for a position below the limit, which then holds', () => {
  const unit = thirdDay({ byK: 90, battery: 0.001 }), link = 'Heat opened dampers', hot = 'Lead too hot after the trip'
  power(unit, true); unit.run(40); dampers(unit, 20)
  let opened = 0, second = 0
  while (opened === 0 && second < 600) { unit.run(1); second++; if (unit.alarms().includes(link)) opened = second; for (const one of wronglySaid(unit.instance, undefined, unit.list())) expect(one).toBe('') }
  expect(unit.read('DMP.positionDemand')).toBe(100)
  // It speaks beside the list: the list says how the dampers stand and not why.
  expect(unit.asks()).toContain(link)
  // Still too hot: asked shut, they open again a minute later.
  dampers(unit, 20); expect(watched(unit, 0.5)).toEqual([]); expect(unit.read('DMP.position')).toBeLessThan(100); unit.run(45); expect(unit.read('DMP.positionDemand')).toBe(100); expect(unit.alarms()).toContain(link)
  // In every trip some lead is that hot for up to three minutes: after five it is an alarm.
  expect(watched(unit, 4)).toEqual([]); expect(unit.alarms()).toContain(hot); expect(unit.list()[5]!.text).toBe('The hottest lead outside the hot pool is past the hot limit (480 °C).')
  // Below the limit it still stands, and is true; a position asked for then holds, and it goes.
  for (let minute = 0; minute < 120 && unit.read('COLD.temperature') > 479.9; minute++) expect(watched(unit, 1)).toEqual([])
  expect(unit.read('COLD.temperature')).toBeLessThan(480); expect(unit.alarms()).toContain(link)
  // The pool is below it, and other lead not yet: too hot is not over before all of it is.
  let between = 0
  while (unit.read('COLD.hottestLead') > 480) { expect(unit.alarms()).toContain(hot); expect(unit.over().join()).not.toContain(hot); unit.run(30); between++ }
  expect(between).toBeGreaterThan(10)
  // Over, it stands under the one that said the same of the whole pool.
  unit.run(1); expect(unit.alarms()).not.toContain(hot); expect(unit.over().join()).toContain('Cold pool too hot after the trip (+1 follows)')
  dampers(unit, 40); expect(watched(unit, 5)).toEqual([]); expect(unit.read('DMP.positionDemand')).toBe(40); expect(unit.alarms()).not.toContain(link)
}, 60_000)

test('dampers that are stuck no link opens: the alarm that heat opened them does not come, their own alarm speaks, and once they are free they open and it says so', () => {
  // Without power no feedwater cools the lead, and it stays above the limit.
  const unit = thirdDay({ byK: 90 }), link = 'Heat opened dampers'; power(unit, true)
  unit.order('DMP.fallenShut', true)
  let second = 0
  unit.run(240, () => { second++; expect(unit.alarms()).not.toContain(link); if (second % 5 === 0) for (const one of wronglySaid(unit.instance, undefined, unit.list())) expect(one).toBe('') })
  expect(unit.read('DMP.position')).toBeLessThan(1); expect(unit.alarms()).toContain('Air dampers stuck')
  // Asked shut they are where they are asked to be; a minute later the link has let go, and they do not follow it.
  dampers(unit, 0); unit.run(150); expect(unit.is('DMP.openedByHeat')).toBe(true); expect(unit.read('DMP.position')).toBeLessThan(1); expect(unit.alarms()).not.toContain(link); expect(unit.alarms()).toContain('Air dampers stuck')
  unit.order('DMP.fallenShut', false); unit.run(5); expect(unit.alarms()).toContain(link); unit.run(120); expect(unit.read('DMP.position')).toBeGreaterThan(99); expect(unit.alarms()).toContain(link)
}, 60_000)

const damperControl = lfrControls.find((control): control is NumberControl => control.path === 'DMP.positionDemand')!
/** What stands on the dampers' card over their number. */
const setOnCard = (unit: Unit): string => `Set to ${unit.read('DMP.positionDemand')} % ${whoSet(damperControl, Object.fromEntries(damperControl.setBy!.map(({ path }) => [path, unit.is(path)])))}`
test('the dampers\' card says who set them: a person, the springs, heat, or nobody since the session began', () => {
  // Heat: set to 20 %, too hot for a minute, and the link lets them go.
  const hot = thirdDay({ byK: 90 })
  power(hot, true); hot.run(40)
  expect(setOnCard(hot)).toBe('Set to 100 % when the session began')
  dampers(hot, 20); hot.run(2); expect(setOnCard(hot)).toBe('Set to 20 % by a person')
  hot.run(70); expect(setOnCard(hot)).toBe('Set to 100 % by heat')
  // From the next press on it is a person's number, also while the lead is still too hot, and also when it is the same number.
  dampers(hot, 60); hot.run(1); expect(setOnCard(hot)).toBe('Set to 60 % by a person'); hot.run(70); expect(setOnCard(hot)).toBe('Set to 100 % by heat')
  dampers(hot, 100); hot.run(70); expect(setOnCard(hot)).toBe('Set to 100 % by a person')
  // Springs: the batteries run empty, and it stays so when the power is back, until a person sets them.
  const dead = thirdDay({ battery: 0.004 })
  dampers(dead, 30); dead.run(40); power(dead, true); dead.run(5); expect(setOnCard(dead)).toBe('Set to 30 % by a person')
  dead.run(90); expect(dead.is('DMP.byHand')).toBe(true); expect(setOnCard(dead)).toBe('Set to 100 % by the springs')
  power(dead, false); dead.run(60); expect(setOnCard(dead)).toBe('Set to 100 % by the springs')
  dampers(dead, 0); dead.run(1); expect(setOnCard(dead)).toBe('Set to 0 % by a person')
  // Stuck, they go nowhere, and the list says who set them in vain.
  const stuck = thirdDay({ byK: 90 })
  dampers(stuck, 20); stuck.run(60); stuck.order('DMP.fallenShut', true); stuck.run(80)
  expect(stuck.list()[7]!.text).toMatch(/^The air dampers are 0 % open and do not follow: they were set to 100 % by heat\. /u); expect(watched(stuck, 1)).toEqual([])
}, 60_000)

test('the dampers\' line asks to be looked at within the procedure\'s sixteen hours or on the wrong way past a limit, says what is wrong, and leaves a good setting alone', () => {
  // The whole list for readings that are put in, and the dampers' line of it.
  const { plant, runtime } = thirdDay().instance
  const line = (put: Readonly<Record<string, number>>, shutDownForH = 80) => {
    const asked: Readonly<Record<string, number>> = { 'DMP.stuck': 0, 'VESSEL.heaterPower': 0, 'COLD.coldestLead': 400, 'COLD.hottestLead': 420, 'COLD.hoursToCold': 99, 'COLD.hoursToHot': 99, 'COLD.heatSum': 0, 'DMP.positionDemand': put['DMP.position']!, ...put }
    const reading = { ...runtime, readVariable: (path: VariablePath) => asked[String(path)] ?? runtime.readVariable(path) } as typeof runtime
    return factsNow({ plant, runtime: reading }, leadStates.between, false, shutDownForH)[7]!
  }
  const off = ' The lead heaters are off.'
  for (const [put, good, text, hours] of [
    // A good setting, days without power: nearly every one gets too cold some day.
    [{ 'DMP.position': 60, 'COLD.hoursToCold': 48 }, true, 'The air dampers are 60 % open.'], [{ 'DMP.position': 60, 'COLD.hoursToCold': 16 }, true, 'The air dampers are 60 % open.'],
    [{ 'DMP.position': 100, 'COLD.hoursToCold': 15.9 }, false, 'The air dampers are 100 % open. With that the lead is reckoned to get too cold (380 °C) in less than 16 hours.'],
    [{ 'DMP.position': 0, 'COLD.hoursToHot': 12 }, false, 'The air dampers are 0 % open. With that the lead is reckoned to get too hot (480 °C) in less than 16 hours.'],
    // At the end of their way they can do no more.
    [{ 'DMP.position': 0, 'COLD.hoursToCold': 5 }, true, 'The air dampers are 0 % open.'], [{ 'DMP.position': 100, 'COLD.hoursToHot': 5 }, true, 'The air dampers are 100 % open.'],
    // Past a limit: only while the lead still goes the wrong way.
    [{ 'DMP.position': 41, 'COLD.hottestLead': 483, 'COLD.hoursToHot': 0, 'COLD.heatSum': -158 }, true, 'The air dampers are 41 % open.'],
    [{ 'DMP.position': 41, 'COLD.hottestLead': 483, 'COLD.hoursToHot': 0, 'COLD.heatSum': 158 }, false, 'The air dampers are 41 % open. With that the lead, too hot already, gets more heat than it loses.'],
    [{ 'DMP.position': 41, 'COLD.coldestLead': 378, 'COLD.hoursToCold': 0, 'COLD.heatSum': 90 }, true, 'The air dampers are 41 % open.'],
    [{ 'DMP.position': 41, 'COLD.coldestLead': 378, 'COLD.hoursToCold': 0, 'COLD.heatSum': -90 }, false, 'The air dampers are 41 % open. With that the lead, too cold already, loses more heat than it gets.'],
    // On their way they count for where they go; stuck, for where they stand.
    [{ 'DMP.position': 90, 'DMP.positionDemand': 0, 'COLD.hoursToCold': 9 }, true, 'The air dampers are 90 % open, on their way to 0 %.'],
    [{ 'DMP.position': 90, 'DMP.positionDemand': 0, 'DMP.stuck': 1, 'COLD.hoursToCold': 9 }, false, 'The air dampers are 90 % open and do not follow: they were set to 0 % when the session began. With that the lead is reckoned to get too cold (380 °C) in less than 16 hours.'],
    // While the hours are not known yet, nothing is said of them.
    [{ 'DMP.position': 0, 'COLD.hoursToHot': 3 }, true, 'The air dampers are 0 % open.', 0.4], [{ 'DMP.position': 0, 'COLD.hottestLead': 484, 'COLD.heatSum': 900 }, true, 'The air dampers are 0 % open.', 0.05],
  ] as ReadonlyArray<readonly [Readonly<Record<string, number>>, boolean, string, number?]>) expect(line(put, hours)).toEqual({ text: `${text}${off}`, good })
  // The line with the hours, over it, still marks a limit that is farther away; and says so where the hours are not known.
  const { list } = thirdDay()
  expect(list()[5]!.text).not.toContain('not known yet')
  const young = operate(); young.order('PROT.manualTrip', true); young.run(600); expect(young.list()[5]).toEqual({ text: 'In the first half hour after a trip hot lead still mixes with the rest, and the hours to a limit are not known yet.', good: true })
}, 60_000)

test('what the lead gains or loses at a second is what it warms or cools by, and whoever changes something sees it at once', () => {
  const unit = operate(), { read } = unit
  expect(leadCourse(read)).toBe('All lead together now gets about as much heat as it loses. That changes its mean by less than 1 °C an hour.')
  // At power what is left over is a small difference of two large numbers: under half a percent of the water's 139 MW, 695 kW, no figure is given.
  const at = (heatSum: number, heatToWater: number) => leadCourse(path => ({ 'COLD.heatSum': heatSum, 'COLD.heatToWater': heatToWater, 'LP3.driven': 1 })[path] ?? 0), even = 'All lead together now gets about as much heat as it loses.'
  expect(at(390, 139_000)).toBe(even); expect(at(-690, 139_000)).toBe(even)
  const power = operate(); power.run(120); expect(power.read('COLD.heatToWater')).toBeGreaterThan(130_000); expect(leadCourse(power.read)).toBe(even)
  // 700 kW for an hour are 2.52 GJ: 10 °C. Shut down half a percent is a few kilowatts, and 60 kW are 0.9 °C an hour.
  expect(at(700, 139_000)).toBe('At this moment the lead gets 700 kW more than it loses. That warms all of it by about 10 °C an hour.')
  expect(at(60, 1_000)).toBe(`${even} That changes its mean by less than 1 °C an hour.`)
  // With no lead pump running nothing mixes the lead: whichever way its mean goes, it says that the coldest place can cool faster.
  const still = (heatSum: number) => leadCourse(path => ({ 'COLD.heatSum': heatSum, 'COLD.heatToWater': 1_000 })[path] ?? 0)
  for (const kw of [0, 60, 700, -700]) { expect(still(kw)).toEndWith(' No lead pump mixes it: in the first hours after they stop the coldest place can cool by several degrees, whatever all lead together does. Go by the coldest lead.'); expect(at(kw, 1_000)).not.toContain('mixes') }
  // 2,060 kW for an hour are 7.4 GJ; all lead takes 0.2515 GJ for a degree: 29 °C.
  expect(Math.abs(leadStoreKjPerK - 251_500)).toBeLessThan(100); expect(Math.abs(2_060 * 3_600 / leadStoreKjPerK - 29.5)).toBeLessThan(0.1)
  const itsMeanC = () => { const { core, lead } = unit.save().physics.primary; return (coreLeadKj(core) + circuitKj(lead)) / leadStoreKjPerK }
  // From the second minute after a trip on, also while the fuel gives off what it had stored: the balance of every second, added up, is the lead's own course.
  unit.order('PROT.manualTrip', true); unit.run(60)
  for (let quarter = 0; quarter < 4; quarter++) {
    const before = itsMeanC(); let addedK = 0
    unit.run(300, () => { addedK += read('COLD.heatSum') / leadStoreKjPerK })
    expect(Math.abs(itsMeanC() - before - addedK), `${itsMeanC() - before} K came, ${addedK} K reckoned`).toBeLessThan(0.05)
  }
  expect(leadCourse(read)).toMatch(/^At this moment the lead loses \d+0 kW more than it gets: the water takes \d+0 kW, and the outside air takes \d+0 kW\. That cools all of it by about \d+ °C an hour\.$/u)
  // All feedwater shut off: after two minutes it says that the lead warms, where the mean of the last minutes still says it cools.
  unit.order('FP.feedAutomatic', false); unit.run(1); unit.order('FP.feedDemand', 0); unit.run(120)
  expect(read('COLD.heatSum')).toBeGreaterThan(0); expect(leadCourse(read)).toMatch(/^At this moment the lead gets \d+0 kW more than it loses\. That warms all of it by about \d+ °C an hour\.$/u); expect(read('COLD.changePerHour')).toBeLessThan(0)
}, 60_000)

test('a steam generator whose valve is stuck gets colder for half a minute once it is isolated, is past the limits of LFR01-TRIP Step 4 again before the three minutes it waits, and its coldest lead is named all the way', () => {
  const unit = operate(), { read } = unit, wrong = new Set<string>(), all = (): boolean => read('COLD.coldestLead') >= 380 && read('SG1.coldestTubeTemperature') >= 335 && read('COLD.changePerHour') >= -45
  unit.order('SG1.staysOpen', true); unit.order('SG1.feedValveSticks', true); unit.run(5); unit.order('PROT.manualTrip', true); unit.run(200)
  expect(all()).toBe(false)
  const then = read('COLD.coldestLead'); let least = then, met = 0, second = 0
  unit.order('SG1.isolate', true)
  unit.run(180, () => { second++; least = Math.min(least, read('COLD.coldestLead')); if (!all()) met = second + 1; for (const one of wronglySaid(unit.instance, undefined, unit.list())) wrong.add(one) })
  expect([...wrong]).toEqual([])
  expect(then - least).toBeGreaterThan(3); expect(then - least).toBeLessThan(10); expect(met).toBeLessThan(150)
}, 60_000)
test('the log sheet keeps a peak that comes and goes between two of its hours', () => {
  const unit = operate()
  unit.order('PROT.manualTrip', true)
  let hottestC = 0
  unit.run(15 * 60, () => { if (unit.is('CORE.shutDown')) hottestC = Math.max(hottestC, unit.read('COLD.hottestLead')) })
  const { sheet } = unit.save()
  // In an ordinary trip the lead behind the steam generators passes 480 °C in the third minute, and is below it again after the sixth. It is looked at once a second here and ten times by the sheet.
  expect(hottestC).toBeGreaterThan(480); expect(unit.read('COLD.hottestLead')).toBeLessThan(480)
  expect(sheet).toHaveLength(1); expect(sheet[0]!.hottestC).toBeGreaterThanOrEqual(hottestC); expect(sheet[0]!.hottestC).toBeLessThan(hottestC + 0.5)
}, 60_000)

test('the short tag beside an alarm says hot where it is hot and cold where it is cold', () => {
  const { plant } = operate().instance, tags = new Map(plantAnnunciation(plant).alerts.map(({ id, tag }) => [id, tag]))
  const tagOf = (rule: string): string | undefined => tags.get(processPlantIcLifecycleIdFor('alarm', rule as never, 'alarm' as never))
  expect([tagOf('alarm-hot-soon'), tagOf('alarm-cold-soon'), tagOf('alarm-heating-up'), tagOf('alarm-dampers-link')]).toEqual(['NEAR HOT · ALM', 'NEAR COLD · ALM', 'HI · ALM', 'OPENED BY HEAT & NOT STUCK · ALM'])
})

test('at power with two or more lead pumps off the procedure after a trip is at hand, whether or not the reactor has tripped by itself; with one off none is', () => {
  const one = operate()
  one.run(5); one.order('LP1.run', false); one.run(30)
  expect(one.is('CORE.tripOrder')).toBe(false); expect(one.procedure()).toBeUndefined()
  const all = operate(), named = new Set<string | undefined>()
  all.run(5); for (const { path, value } of eventOrders(path => all.is(path), 'all-lead-pumps-stop', '')) all.order(path, value)
  // From the second in which they are off on, and on through the trip: the name does not change under the hand of the person who opens it.
  all.run(1); all.run(120, () => named.add(all.procedure()))
  expect(all.is('CORE.tripOrder')).toBe(true); expect([...named]).toEqual(['LFR01-TRIP'])
}, 60_000)
