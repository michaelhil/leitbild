import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { nearerLimit, betweenPaths, howGoodWords, limitAtWords, lookBackWords, springsWords, type Between } from '../src/engines/lead-plant/laws/between.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import type { SceneId } from '../src/core/model/index.ts'
import { compileLfr } from '../src/engines/lead-plant/laws/definition.ts'
import { keptStart, thirdDayFile } from '../src/engines/lead-plant/laws/sim/starts.ts'
import { createLfrUnit } from '../src/engines/lead-plant/laws/sim/unit.ts'
import { plantVersion } from '../src/engines/lead-plant/laws/sim/version.ts'
import { operate } from './fixtures/lfr-1-operate.ts'
import { wronglySaid } from './fixtures/lfr-1-said.ts'

// The third day without power, as far as it shows within minutes. The full runs of days stand in lfr-1.long.ts.

const file = readFileSync(thirdDayFile, 'utf8'), kept = () => keptStart(file, 'LFR-01')
const coldC = valueOf('coldLeadAlarmC'), hotC = valueOf('hotStandbyAlarmC')
const powerLost = ['GRID.lost', 'DGA.fails', 'DGB.fails']

test('a save made with other alarms and trips is of another version of the plant, though the calculation is the same', () => {
  // One rule that waits a second longer: nothing of the graph or its kinds changes, so the calculation's own fingerprint stays.
  const plant = compileLfr('x'), [first, ...rest] = plant.automation.rules
  const other = { ...plant, automation: { ...plant.automation, rules: [{ ...first!, delayMs: first!.delayMs + 1_000 }, ...rest] } }
  expect(other.modelDigest).toBe(plant.modelDigest)
  expect(plantVersion(other)).not.toBe(plantVersion(plant))
  const sceneId = 'run:versions' as SceneId, save = createLfrUnit({ plant, sceneId }).save()
  expect(save.plantVersion).toBe(plantVersion(plant))
  expect(() => createLfrUnit({ plant, sceneId, saved: save })).not.toThrow()
  expect(() => createLfrUnit({ plant: other, sceneId, saved: save })).toThrow('another version of LFR-01')
})

test('a kept state of another version is refused in words', () => {
  expect(() => keptStart(file.replace(/"plantVersion": "[a-f0-9]{8}/u, '"plantVersion": "00000000'), 'x')).toThrow('Make it anew')
  expect(() => keptStart(file.replace(/"layout": \d+/u, '"layout": 1'), 'x')).toThrow('Make it anew')
})

test('the third day is what the scene says: tripped, held warm at about 400 °C, dampers open, all on automatic', () => {
  const unit = operate(kept())
  expect(unit.is('CORE.tripOrder')).toBe(true); expect(unit.is('CORE.shutDown')).toBe(true); expect(unit.read('DMP.position')).toBe(100)
  expect(unit.is('FP.feedAutomatic') && unit.is('VESSEL.heatersAutomatic') && unit.is('GRID.energized')).toBe(true)
  // The heaters come on below 390 °C, and the feedwater takes what is above 400: two degrees more on each side for a pool that is not the mean of all lead.
  expect(unit.read('COLD.temperature')).toBeGreaterThan(388); expect(unit.read('COLD.temperature')).toBeLessThan(402)
  // Decay heat after three days, by the rule of Way and Wigner after four years at power: 140 MW × 0.0622 × (259,200^-0.2 - (259,200 + 126,230,400)^-0.2) = 500 kW, good to a quarter.
  expect(Math.abs(unit.read('CORE.decayHeat') - 500)).toBeLessThan(125)
  // A line for every hour, from the trip on.
  expect(unit.save().sheet).toHaveLength(72)
})

test('from the shipped file two units run alike to the last bit, one of them saved and read again on the way', () => {
  const [one, other] = [operate(kept()), operate(kept())]
  one.run(300); other.run(120)
  const again = operate(JSON.parse(JSON.stringify(other.save())))
  again.run(180)
  expect(again.save()).toEqual(one.save())
})

test('all power is lost: buses and a running diesel go at once, empty batteries let the springs open the dampers once, and a person can wind them', () => {
  // Two minutes from empty: four hours for a full battery, so 120 s are 120 / 14,400 of it.
  const save = structuredClone(kept())
  save.physics.steam.electrical.batteries = [120 / 14_400, 120 / 14_400]
  const unit = operate(save)
  // One diesel runs already, without need: it stops too. The batteries charge meanwhile, in eight hours to the full: 20 s are 10 s of use.
  unit.order('DGA.start', true); unit.run(20)
  expect(unit.read('DGA.speed')).toBe(1_500)
  for (const path of powerLost) unit.order(path, true)
  unit.run(10)
  expect([unit.is('BUSA.energized'), unit.is('BUSB.energized'), unit.read('DGA.speed'), unit.read('DGB.speed'), unit.read('VESSEL.heaterPower')]).toEqual([false, false, 0, 0, 0])
  for (const title of ['Grid lost', 'Diesel A does not run', 'Diesel B does not run', 'Battery A low', 'Battery B low']) expect(unit.alarms()).toContain(title)
  // On a battery the motors take the dampers down 40 % in 24 s.
  unit.order('DMP.positionDemand', 60); unit.run(23)
  expect(unit.read('DMP.position')).toBeGreaterThan(60); unit.run(3); expect(unit.read('DMP.position')).toBeCloseTo(60, 6)
  // 36 s of the 130 are used. The springs take 40 % in 24 s, and write their number once.
  let second = 36, emptyS = 0, openS = 0
  unit.run(130, () => { second++; if (emptyS === 0 && unit.is('DMP.byHand')) emptyS = second; if (openS === 0 && emptyS > 0 && unit.read('DMP.position') === 100) openS = second })
  expect(Math.abs(emptyS - 130)).toBeLessThanOrEqual(2); expect(Math.abs(openS - emptyS - 24)).toBeLessThanOrEqual(2)
  expect(unit.read('DMP.positionDemand')).toBe(100); expect(unit.alarms()).toContain('Dampers only by hand')
  // By hand 600 s for the full way: 60 % in 360 s. The springs do not take them back, and they are not called stuck.
  unit.order('DMP.positionDemand', 40); unit.run(180)
  expect(unit.read('DMP.position')).toBeCloseTo(70, 0)
  unit.run(182); expect(unit.read('DMP.position')).toBeCloseTo(40, 6); expect(unit.read('DMP.hoursToSprings')).toBe(0)
  unit.run(300); expect(unit.read('DMP.position')).toBeCloseTo(40, 6); expect(unit.alarms()).not.toContain('Air dampers stuck')
  for (const path of powerLost) unit.order(path, false)
  unit.run(20)
  expect([unit.is('BUSA.energized'), unit.is('BUSB.energized'), unit.is('DMP.byHand')]).toEqual([true, true, false]); expect(unit.read('DMP.positionDemand')).toBe(40)
  expect(unit.lines().filter(line => /Diesel|by hand/u.test(line))).toEqual([])
})

test('what the page between hot and frozen says fits its readings', () => {
  const now = (given: Partial<Between>): Between => ({ ...Object.fromEntries(betweenPaths.map(path => [path, 0])), 'COLD.hoursReckoned': 1, 'DMP.hoursToSprings': 99, 'COLD.coldestLead': 395, 'COLD.hottestLead': 402, 'COLD.hoursToCold': 99, 'COLD.hoursToHot': 99, ...given }) as Between
  for (const [given, words] of [
    [{}, 'reaches neither limit'], [{ 'BUSB.energized': 1, 'COLD.heatSum': -2_712 }, 'There is power. With everything left as it is, feedwater and heaters keep the lead away from both limits'],
    [{ 'COLD.hoursToCold': 22.4, 'COLD.heatSum': -40.2 }, 'too cold (380 °C) in about 22 hours. It now loses 40 kW more than it gets. Decay heat falls all the time.'],
    // Never more hours than there are: a procedure asks for 16.
    [{ 'COLD.hoursToCold': 15.9, 'COLD.heatSum': -26 }, 'in about 15 hours'],
    [{ 'COLD.hoursToHot': 1.2, 'COLD.heatSum': 480 }, 'too hot (480 °C) in about an hour. It now gets 480 kW more than it loses.'], [{ 'COLD.hoursToCold': 60, 'COLD.heatSum': 12 }, 'first warms, and then gets too cold (380 °C) in about 60 hours. It now gets 12 kW more than it loses. Decay heat falls'],
    [{ 'COLD.hottestLead': 481, 'COLD.heatSum': 300, 'DMP.position': 0 }, 'already. It now gets 300 kW more than it loses. Open the air dampers further, and look at the hours again.'], [{ 'COLD.coldestLead': 379, 'COLD.heatSum': -30, 'DMP.position': 100 }, 'already. It now loses 30 kW more than it gets. Close the air dampers further, and look at the hours again.'],
    // On its way back, or with dampers that do not follow, there is nothing to ask for.
    [{ 'COLD.hottestLead': 483, 'COLD.heatSum': -3_295, 'DMP.position': 38, 'BUSA.energized': 1 }, /already\. It now loses 3295 kW more than it gets\.$/u], [{ 'COLD.hottestLead': 483, 'COLD.heatSum': 300, 'DMP.stuck': 1 }, /already\. It now gets 300 kW more than it loses\.$/u], [{ 'COLD.coldestLead': 378, 'COLD.heatSum': 700, 'DMP.position': 100 }, /already\. It now gets 700 kW more than it loses\.$/u],
    [{ 'COLD.coldestLead': 379.6 }, 'below 380 °C already'], [{ 'COLD.hottestLead': 481 }, 'outside the hot pool is above 480 °C already'], [{ 'COLD.hoursReckoned': 0 }, 'The reactor makes heat'],
  ] as const) if (typeof words === 'string') expect(nearerLimit(now(given), coldC, hotC, 72)).toContain(words); else expect(nearerLimit(now(given), coldC, hotC, 72)).toMatch(words)
  // While hot lead still mixes with the rest after a trip, no hours are named.
  expect(nearerLimit(now({ 'COLD.heatSum': 900, 'BUSA.energized': 1 }), coldC, hotC, 0.1)).toBe('In the first half hour after a trip hot lead still mixes with the rest, and the hours to a limit are not known yet. It now gets 900 kW more than it loses.')
  expect(nearerLimit(now({ 'COLD.hottestLead': 485, 'COLD.heatSum': 888 }), coldC, hotC, 0.05)).toBe('The hottest lead outside the hot pool is above 480 °C. In an ordinary trip that lasts up to three minutes. After a trip from hotter lead, or with a steam generator isolated, it lasts longer: up to two hours, while feedwater flows. It now gets 888 kW more than it loses.')
})

test('on batteries the hours reckon with the springs that open the dampers, and the page says so; the water left in the steam generators is not taken for cooling that lasts', () => {
  const unit = operate(kept()), page = (): Between => Object.fromEntries(betweenPaths.map(path => [path, Number(unit.read(path))])) as Between
  expect(springsWords(page())).toBe(''); expect(unit.read('DMP.hoursToSprings')).toBe(99)
  for (const path of powerLost) unit.order(path, true)
  // Dampers open: one lump of lead takes 23 hours (lfr-1.long.ts reckons it by hand). For some twenty minutes the water left takes a hundred kilowatts, and the hours stay what they are.
  let least = Infinity, most = 0, water = 0
  unit.run(30 * 60, () => { water = Math.max(water, unit.read('COLD.heatToWater')); if (unit.read('COLD.hoursToCold') < 99) { least = Math.min(least, unit.read('COLD.hoursToCold')); most = Math.max(most, unit.read('COLD.hoursToCold')) } })
  expect(water).toBeGreaterThan(80); expect(least).toBeGreaterThan(23 * 0.75); expect(most).toBeLessThan(23 * 1.15)
  expect(springsWords(page())).toMatch(/^The batteries are empty in about [34] hours\./u)
  // At 25 % the lead gains heat and would reach neither limit for days, but in 3.5 hours the springs open the dampers: then it cools for a day.
  unit.order('DMP.positionDemand', 25); unit.run(120)
  expect(unit.read('COLD.heatSum')).toBeGreaterThan(0); expect(Math.abs(unit.read('DMP.hoursToSprings') - 3.47)).toBeLessThan(0.05)
  expect(unit.read('COLD.hoursToCold')).toBeGreaterThan(20); expect(unit.read('COLD.hoursToCold')).toBeLessThan(35)
  expect(springsWords(page())).toContain('The batteries are empty in about 3 hours. Springs then open the air dampers fully'); expect(nearerLimit(page(), coldC, hotC, 72)).toContain('first warms, and then gets too cold')
  // Held shut they would let the lead get too hot in 15.7 hours (lfr-1.long.ts), while the page warns of cold: once the springs open them, cold comes first (99 for the hot limit means no more than that). So page and list say what was reckoned with, and only while it is so.
  const counted = 'That counts on springs opening the air dampers fully when the batteries are empty.'
  unit.order('DMP.positionDemand', 0); unit.run(120)
  // Both hours, each with its own run to the end beside it: 15.7 hours held shut, 48.2 held at 60 % (lfr-1.long.ts). The limit, a quarter, stood before the first run.
  expect(unit.read('COLD.hoursToHot')).toBe(99); expect(Math.abs(unit.read('COLD.hoursToHotHeld') / 15.7 - 1)).toBeLessThan(0.25)
  expect(springsWords(page())).toMatch(/The hours above count on that\. Wound back to 0 % by a person, they would let the lead get too hot in about 1\d hours from now\.$/u)
  expect(unit.list()!.filter(({ text }) => text.includes(counted))).toHaveLength(1); expect(wronglySaid(unit.instance, undefined, unit.list())).toEqual([])
  unit.order('DMP.positionDemand', 60); unit.run(120); expect(Math.abs(unit.read('COLD.hoursToColdHeld') / 48.2 - 1)).toBeLessThan(0.25); expect(unit.read('COLD.hoursToCold')).toBeLessThan(unit.read('COLD.hoursToColdHeld'))
  // Fully open there is nothing to wind back: one number, said once.
  unit.order('DMP.positionDemand', 100); unit.run(120); expect(unit.list()!.filter(({ text }) => text.includes(counted))).toEqual([])
  expect([unit.read('COLD.hoursToColdHeld'), unit.read('COLD.hoursToHotHeld')]).toEqual([unit.read('COLD.hoursToCold'), unit.read('COLD.hoursToHot')]); expect(springsWords(page())).toMatch(/The hours above count on that\.$/u)
  // Stuck dampers no spring moves.
  unit.order('DMP.fallenShut', true); unit.run(90)
  expect(unit.read('DMP.hoursToSprings')).toBe(99); expect(unit.read('COLD.hoursToHot')).toBeLessThan(30); expect(springsWords(page())).toBe('')
}, 60_000)

test('the page looks back over the last two days, or since the shutdown, and says of the first minutes after a trip that they are ordinary', () => {
  const now = { 'COLD.coldestLead': 398.2, 'COLD.hottestLead': 405.3 }, line = (hoursAgo: number, coldestC: number, hottestC: number) => ({ hoursAgo, coldestC, hottestC })
  const first = line(0.2, 396, 484), ordinary = 'That was in the first hour. In the first minutes after every trip some lead gets that hot.'
  expect(lookBackWords(now, [first], 380, 480)).toBe(`Since the shutdown, less than an hour ago, the coldest lead was 396 °C. The hottest outside the hot pool was 484 °C, over the limit of 480 °C. ${ordinary}`)
  expect(lookBackWords(now, [line(0.4, 397, 410), line(1.4, 396, 484)], 380, 480)).toContain(`Since the shutdown, 1.4 hours ago, the coldest lead was 396 °C. The hottest outside the hot pool was 484 °C, over the limit of 480 °C. ${ordinary}`)
  // Too hot again later, or now: that is not ordinary.
  expect(lookBackWords(now, [line(0.4, 397, 481), line(6.4, 396, 484)], 380, 480)).not.toContain('first hour'); expect(lookBackWords({ ...now, 'COLD.hottestLead': 482 }, [line(6.4, 396, 484)], 380, 480)).not.toContain('first hour')
  // The first hour of all is out of sight after two days.
  expect(lookBackWords(now, [line(0.4, 397, 405), line(30.4, 378.4, 410), line(72.4, 396, 484)], 380, 480)).toBe('In the last two days the coldest lead was 378 °C, under the limit of 380 °C. The hottest outside the hot pool was 410 °C.')
  // At which time the nearer limit comes: only where the hours are known and a limit is in sight and not reached.
  const at = (cold: number, hot: number, shutDownForH = 6, reckoned = 1) => limitAtWords({ 'COLD.hoursToCold': cold, 'COLD.hoursToHot': hot, 'COLD.hoursReckoned': reckoned } as Between, shutDownForH, hours => `<${hours}>`)
  expect(at(19, 40)).toStartWith('That is at about <19>. At a later look the hours are fewer'); expect(at(40, 12)).toStartWith('That is at about <12>.'); expect([at(99, 99), at(0, 40), at(19, 40, 0.2), at(19, 40, 6, 0)]).toEqual(['', '', '', ''])
  expect(howGoodWords({ 'COLD.hoursToCold': 12, 'COLD.hoursToHot': 99 } as Between)).toContain('a little later'); expect(howGoodWords({ 'COLD.hoursToCold': 99, 'COLD.hoursToHot': 99 } as Between)).toBe(''); expect(howGoodWords({ 'COLD.hoursToCold': 0, 'COLD.hoursToHot': 99 } as Between)).toBe('')
})
