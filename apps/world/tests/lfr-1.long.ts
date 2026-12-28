import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import type { ProcessVariableValue } from '../src/engines/lead-plant/laws/plant-kit.ts'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { giveLead } from '../src/engines/lead-plant/laws/sim/physics/primary.ts'
import { keptStart, thirdDayFile } from '../src/engines/lead-plant/laws/sim/starts.ts'
import { at, operate } from './fixtures/lfr-1-operate.ts'
import { wronglySaid } from './fixtures/lfr-1-said.ts'
import { onceAndTicking } from './fixtures/lfr-1-scene.ts'
import { saidWrongly, wayBack } from './fixtures/lfr-1-way-back.ts'
import { runToThirdDay } from '../scripts/lfr-1/make-starts.ts'

// The long runs of LFR-01: days without power, and every fault watched for ten minutes. They take over an hour together, so no
// check runs this file. Run it by name after a change to what heats or cools the lead, or to the alarms, several at a time if
// the machine is free, and put new figures on the wiki's pages:
//   bun test --isolate --timeout 7200000 ./tests/lfr-1.long.ts -t "<name>"
// What fits into seconds stands in lfr-1-third-day.test.ts and lfr-1-faults.test.ts, which every whole check runs.

const start = () => operate(keptStart(readFileSync(thirdDayFile, 'utf8'), 'LFR-01'))
type Unit = ReturnType<typeof start>
const hourS = 3_600, coldC = valueOf('coldLeadAlarmC'), hotC = valueOf('hotStandbyAlarmC')
const meanC = (unit: Unit): number => giveLead(unit.save().physics.primary).meanLeadC
/** Every sentence the shut-down unit says, held against its numbers once a minute; what is not so is kept with the minute it was first said in. */
const listen = () => {
  const wrong = new Map<string, number>()
  let second = 0
  return { wrong, hear: (unit: Unit): void => { second++; if (second % 60 === 0 && unit.is('CORE.shutDown')) for (const one of wronglySaid(unit.instance, undefined, unit.list())) if (!wrong.has(one)) wrong.set(one, second / 60) } }
}
/** The same, while the unit is started. */
const listenToStart = () => {
  const wrong = new Map<string, number>()
  let second = 0
  return { wrong, hear: (unit: Unit): void => { second++; if (second % 60 === 0 && (unit.is('CORE.starting') || unit.is('CORE.shutDown'))) for (const one of wronglySaid(unit.instance, undefined, unit.list())) if (!wrong.has(one)) wrong.set(one, second / 60) } }
}
const powerGoes = (unit: Unit): void => { for (const path of ['GRID.lost', 'DGA.fails', 'DGB.fails']) unit.order(path, true) }
const powerComes = (unit: Unit): void => { for (const path of ['GRID.lost', 'DGA.fails', 'DGB.fails']) unit.order(path, false) }

/** Every number of the one within a millionth of the other's, and all else the same: another machine may round a last digit differently. */
const alike = (one: unknown, other: unknown, where = ''): ReadonlyArray<string> => {
  if (typeof one === 'number' && typeof other === 'number') return Math.abs(one - other) <= 1e-6 * Math.max(1, Math.abs(one)) ? [] : [`${where}: ${one} and ${other}`]
  if (one === null || other === null || typeof one !== 'object' || typeof other !== 'object') return one === other ? [] : [`${where}: ${String(one)} and ${String(other)}`]
  return [...new Set([...Object.keys(one), ...Object.keys(other)])].flatMap(key => alike((one as Record<string, unknown>)[key], (other as Record<string, unknown>)[key], `${where}.${key}`))
}

test('the third day starts from the shipped file as the plant itself reached it, and goes on from the file as the run that made it, bit for bit', () => {
  const made = runToThirdDay(), save = made.save(), file = readFileSync(thirdDayFile, 'utf8')
  expect(alike(save, JSON.parse(file))).toEqual([])
  const fromFile = operate(keptStart(JSON.stringify(save), 'LFR-01'))
  made.advance(hourS * 1_000, () => at)
  fromFile.run(hourS)
  expect(fromFile.save()).toEqual({ ...made.save(), plantId: 'LFR-01' })
})

test('all power is lost: buses, diesels, batteries and dampers go in the order and at the times of the reckoning, each with its alarm, and come back', () => {
  const unit = start()
  // One diesel runs already, without need: it stops too.
  unit.order('DGA.start', true); unit.run(20)
  expect(unit.read('DGA.speed')).toBe(1_500)
  powerGoes(unit)
  unit.run(10)
  expect([unit.is('BUSA.energized'), unit.is('BUSB.energized'), unit.read('DGA.speed'), unit.read('DGB.speed'), unit.read('VESSEL.heaterPower')]).toEqual([false, false, 0, 0, 0])
  expect(unit.alarms()).toContain('Diesel A does not run'); expect(unit.alarms()).toContain('Diesel B does not run')
  // On a battery the motors take the dampers to a position in at most a minute: 40 % in 24 s.
  unit.order('DMP.positionDemand', 60); unit.run(23)
  expect(unit.read('DMP.position')).toBeGreaterThan(60); unit.run(3); expect(unit.read('DMP.position')).toBeCloseTo(60, 6)
  // Both batteries were full: a quarter is left after three hours, nothing after four. The buses died within a step of the order.
  let lowS = 0, emptyS = 0, openS = 0, second = 36
  const { wrong, hear } = listen()
  unit.run(4 * hourS + 200, () => {
    second++; hear(unit)
    if (lowS === 0 && unit.alarms().includes('Battery A low')) lowS = second
    if (emptyS === 0 && unit.is('DMP.byHand')) emptyS = second
    if (openS === 0 && emptyS > 0 && unit.read('DMP.position') === 100) openS = second
  })
  expect(Math.abs(lowS - 3 * hourS - 5)).toBeLessThanOrEqual(2); expect(Math.abs(emptyS - 4 * hourS)).toBeLessThanOrEqual(2)
  // The springs take 40 % in 24 s.
  expect(Math.abs(openS - emptyS - 24)).toBeLessThanOrEqual(2)
  expect(unit.read('DMP.positionDemand')).toBe(100); expect(unit.alarms()).toContain('Dampers only by hand'); expect([...wrong]).toEqual([])
  // A person winds them shut: 60 % at a tenth of a percent for each 0.6 s takes 360 s, and the springs do not take them back.
  unit.order('DMP.positionDemand', 40); unit.run(180)
  expect(unit.read('DMP.position')).toBeCloseTo(70, 0)
  unit.run(182); expect(unit.read('DMP.position')).toBeCloseTo(40, 6)
  unit.run(hourS); expect(unit.read('DMP.position')).toBeCloseTo(40, 6); expect(unit.alarms()).not.toContain('Air dampers stuck')
  powerComes(unit); unit.run(20)
  expect([unit.is('BUSA.energized'), unit.is('BUSB.energized'), unit.is('DMP.byHand')]).toEqual([true, true, false])
  expect(unit.lines().filter(line => /Diesel|Battery|by hand/u.test(line))).toEqual([]); expect(unit.read('DMP.positionDemand')).toBe(40)
})

/** One lump of lead with the law of the air path worked out by hand, in steps of half an hour. `share`: how far the dampers are open. Gives the hours until it has moved by so many K. Decay heat at the start and the way to go are the plant's own. */
const reckoned = (fromC: number, decayKw: number, share: number, byK: number): number => {
  // Decay heat falls as Way and Wigner have it, from what the plant shows at the start.
  const shape = (seconds: number): number => seconds ** -0.2 - (seconds + 4 * 365.25 * 86_400) ** -0.2, from = 72 * hourS
  // Open: 650 kW at a wall of 420 °C and 1,040 at 550, so the power 1.69 of its difference to air of 15 °C. The wall is 23 K for each MW colder than the lead.
  // Shut: 3 % of the way is left. The air gets nearly as hot as the wall, and carries 0.03 × (rise / 130 K)^1.5 of the 650 kW.
  // At 60 %: less air comes through, gets hotter by it, and is drawn the harder: 512 of 563 kW at 400 °C (the limits page of the procedure has that table), 0.91 of what open dampers let out.
  const airKw = (leadC: number): number => share === 0 ? 650 * 0.03 * ((leadC - 15) * 0.93 / 130) ** 1.5 : (share === 1 ? 1 : 0.91) * 650 * ((leadC - 23 * 0.57 - 15) / 405) ** 1.69
  let celsius = fromC, hours = 0
  while (hours < 200 && Math.abs(celsius - fromC) < byK) { celsius += (decayKw * shape(from + hours * hourS) / shape(from) - airKw(celsius)) * 1_800 / 269_000; hours += 0.5 }
  return hours
}

/** `ahead`: so many hours before the limit the page must have been right. Each must fit into the run. */
const failing: Array<{ readonly name: string; readonly damper: 0 | 60 | 100; readonly wallC: number; readonly path: string; readonly hours: string; readonly other: string; readonly ahead: ReadonlyArray<number> }> = [
  { name: 'left open', damper: 100, wallC: coldC, path: 'COLD.coldestLead', hours: 'COLD.hoursToCold', other: 'COLD.hoursToHot', ahead: [20, 10, 5] },
  { name: 'held at 60 %', damper: 60, wallC: coldC, path: 'COLD.coldestLead', hours: 'COLD.hoursToCold', other: 'COLD.hoursToHot', ahead: [40, 20, 5] },
  { name: 'left shut', damper: 0, wallC: hotC, path: 'COLD.hottestLead', hours: 'COLD.hoursToHot', other: 'COLD.hoursToCold', ahead: [10, 5] },
]
test.each(failing)('dampers $name: the lead reaches its limit about when one lump of lead does, and the hours shown beforehand were right', ({ name, damper, wallC, path, hours, other, ahead }) => {
  const unit = start()
  powerGoes(unit); unit.order('DMP.positionDemand', damper)
  const shown: Array<{ readonly at: number; readonly hours: number; readonly other: number }> = []
  const past = (): boolean => damper === 0 ? unit.read(path) >= wallC : unit.read(path) <= wallC
  const beganC = meanC(unit), decayKw = unit.read('CORE.decayHeat')
  const { wrong, hear } = listen(), [soon, never] = damper === 0 ? ['Lead near hot limit', 'Lead near cold limit'] : ['Lead near cold limit', 'Lead near hot limit']
  let second = 0, summedKj = 0, midC = 0, soonS = 0
  while (!past() && second < 90 * hourS) {
    unit.run(60, () => { second++; hear(unit); if (second > hourS) summedKj += unit.read('COLD.heatSum') })
    if (soonS === 0 && unit.alarms().includes(soon!)) soonS = second
    expect(unit.alarms()).not.toContain(never!)
    if (second === hourS) midC = meanC(unit)
    // The springs opened them after four hours: a person winds them back.
    if (damper < 100 && unit.is('DMP.byHand') && unit.read('DMP.positionDemand') === 100) unit.order('DMP.positionDemand', damper)
    shown.push({ at: second, hours: unit.read(hours), other: unit.read(other) })
  }
  const took = second / hourS, endC = meanC(unit)
  console.log(`${name}: ${took.toFixed(1)} h to ${wallC} °C; mean ${beganC.toFixed(1)} to ${endC.toFixed(1)}, coldest ${unit.read('COLD.coldestLead').toFixed(1)}, hottest ${unit.read('COLD.hottestLead').toFixed(1)}, decay ${decayKw.toFixed(0)} to ${unit.read('CORE.decayHeat').toFixed(0)} kW`)
  const lump = reckoned(beganC, decayKw, damper / 100, Math.abs(endC - beganC))
  console.log(`one lump: ${lump} h`)
  expect(Math.abs(took / lump - 1), `${took} h, reckoned ${lump} h`).toBeLessThan(0.2)
  // The sum of the heats is what changes the lead's heat: 1,330 t with 0.146 kJ/kgK are 194 MJ/K, the steel in it 66 and the fuel 9: 269.
  expect(Math.abs(summedKj - (endC - midC) * 269_000) / (second - hourS)).toBeLessThan(30)
  console.log(`shown: ${[1, 10, 20, 30, 60, 240].map(minute => `${shown[minute - 1]!.hours.toFixed(1)} after ${minute} min (${(took - minute / 60).toFixed(1)} came)`).join(', ')}; ${ahead.map(before => `${shown.find(({ at }) => at >= second - before * hourS)!.hours.toFixed(1)} at ${before} h before`).join(', ')}`)
  for (const before of ahead) {
    expect(took, `the run is too short to look ${before} h ahead`).toBeGreaterThan(before + 1)
    const said = shown.find(({ at }) => at >= second - before * hourS)!
    expect(Math.abs(said.hours / before - 1), `${before} h before, ${said.hours} h were shown`).toBeLessThan(0.25); expect(said.other).toBe(99)
  }
  // It speaks at 8 hours shown, and what is shown is right within a quarter: 6.4 to 10.7 hours before the limit, less its own five minutes.
  console.log(`the alarm "${soon}" came ${((second - soonS) / hourS).toFixed(1)} h before the limit`)
  expect(soonS).toBeGreaterThan(0); expect((second - soonS) / hourS).toBeGreaterThan(6.3); expect((second - soonS) / hourS).toBeLessThan(10.7)
  if (damper === 0) {
    // The melting link stands in the cold pool, and a person is told of the hottest lead, which comes to the pool from the legs. Without a pump the lead goes round by its warmth, with
    // the cube root of the heat: 232 kg/s at 1.1 MW, so 178 at 0.5, which carries 26 kW for each K. Shut dampers let 118 kW out of the pool at 480 °C: 4.5 K. And 251 t of it follow a rise of
    // 5 K an hour 0.4 h late: 2 K. So the pool is up to 6.5 K behind, and there within an hour and a half. The springs need no current.
    const poolC = unit.read('COLD.temperature'), hot = 'Lead too hot after the trip'; let later = 0, told = false
    expect(wallC - poolC).toBeGreaterThan(2); expect(wallC - poolC).toBeLessThan(6.5)
    while (unit.read('DMP.position') < 100 && later < 1.5 * hourS) { unit.run(10, () => { hear(unit) }); later += 10; told ||= unit.alarms().includes(hot) }
    console.log(`the pool was at ${poolC.toFixed(1)} °C with ${unit.read('CORE.leadFlow').toFixed(0)} kg/s through the core and ${unit.read('RVAC.heat').toFixed(0)} kW to the air; the dampers stood open ${(later / 60).toFixed(0)} minutes later`)
    // Its alarm stands until all lead outside the hot pool is below the limit, not only the pool where the link sits, and stays as one that is over until a person has seen it.
    expect([unit.read('DMP.position'), told]).toEqual([100, true])
    let cools = 0
    while (unit.read(path) > wallC && cools < 6 * hourS) { expect(unit.alarms()).toContain(hot); unit.run(60, () => { hear(unit) }); cools += 60 }
    console.log(`all lead was below ${wallC} °C again ${(cools / 60).toFixed(0)} minutes after that`)
    // Since the pool has an alarm of its own (above 480 °C), the one that is over stands under it: "Over: Cold pool too hot after the trip (+2 follow)".
    unit.run(2); expect(unit.alarms()).not.toContain(hot); expect(unit.over().join()).toMatch(/Over: Cold pool too hot after the trip \(\+\d follows?\)/u)
  } else { expect(unit.alarms().some(title => title.startsWith('Lead cold '))).toBe(true); expect(unit.alarms()).toContain(soon!) }
  expect([...wrong]).toEqual([])
})

test('the lead is held between its limits for 48 hours by a change of the dampers at most every eight hours, and the plant takes over when the grid is back', () => {
  const unit = start()
  powerGoes(unit)
  let least = Infinity, most = 0, changes = 0
  const { wrong, hear } = listen()
  const look = (): void => { hear(unit); least = Math.min(least, unit.read('COLD.coldestLead')); most = Math.max(most, unit.read('COLD.hottestLead')) }
  unit.run(4 * hourS + 60, look)
  // A plain rule for a person who looks every eight hours and goes by the cold pool alone: warm it below 415 °C, cool it above 440. One change after the fourth hour would do (25 %, seen in the app).
  for (let look8 = 0; look8 < 6; look8++) {
    const pool = unit.read('COLD.temperature'), wanted = pool < 415 ? 25 : pool > 440 ? 100 : 60
    if (unit.read('DMP.positionDemand') !== wanted) { unit.order('DMP.positionDemand', wanted); changes++ }
    unit.run(look8 === 5 ? 4 * hourS - 60 : 8 * hourS, look)
    console.log(`after ${Math.min(48, 4 + 8 * (look8 + 1))} h: asked ${wanted} %, coldest ${unit.read('COLD.coldestLead').toFixed(1)}, hottest ${unit.read('COLD.hottestLead').toFixed(1)}, hours ${unit.read('COLD.hoursToCold').toFixed(0)} / ${unit.read('COLD.hoursToHot').toFixed(0)}`)
  }
  console.log(`held between ${least.toFixed(1)} and ${most.toFixed(1)} °C with ${changes} changes`)
  expect(least).toBeGreaterThan(coldC); expect(most).toBeLessThan(hotC); expect(changes).toBeLessThanOrEqual(6)
  powerComes(unit); unit.run(hourS, look)
  expect(unit.is('BUSA.energized') && unit.is('BUSB.energized')).toBe(true); expect(least).toBeGreaterThan(coldC - 5); expect(most).toBeLessThan(hotC)
  expect([...wrong]).toEqual([])
})

/** So long the cladding and the lead stand past their limits with an alarm, and no person does anything. */
const uncooled: Array<{ readonly name: string; readonly from: () => Unit; readonly orders: ReadonlyArray<readonly [string, ProcessVariableValue]> }> = [
  { name: 'dampers stuck and no lead pump, from full power', from: () => operate(), orders: [['DMP.fallenShut', true], ...[1, 2, 3, 4, 5, 6, 7, 8].map(unit => [`LP${unit}.run`, false] as const)] },
  { name: 'dampers stuck and no feedwater, from full power', from: () => operate(), orders: [['DMP.fallenShut', true], ['FP.feedAutomatic', false], ['PROT.manualTrip', true]] },
  { name: 'dampers stuck and no power, from the third day', from: start, orders: [['DMP.fallenShut', true], ['GRID.lost', true], ['DGA.fails', true], ['DGB.fails', true]] },
]
test.each(uncooled)('$name: the calculation ends in words that say for how long the lead took in more heat than it lost, long after its alarms', ({ name, from, orders }) => {
  const unit = from()
  for (const [path, value] of orders) unit.order(path, value)
  if (name.includes('feedwater')) { unit.run(2); unit.order('FP.feedDemand', 0) }
  const { wrong, hear } = listen()
  let second = 0, alarmS = 0, why = ''
  try {
    unit.run(120 * hourS, () => { second++; hear(unit); if (alarmS === 0 && (unit.alarms().includes('Lead too hot after the trip') || unit.alarms().includes('Fuel cladding hot'))) alarmS = second })
  } catch (error) { why = (error as Error).message }
  console.log(`${name}: ${(second / hourS).toFixed(1)} h, first alarm of heat after ${(alarmS / hourS).toFixed(1)} h: ${why}`)
  expect(why).toMatch(/hot pool has reached 690 °C: for \d+ hours more heat has gone into the lead than left it\. The steam table ends/u)
  expect(Math.abs(Number(/for (\d+) hours/u.exec(why)![1]) - second / hourS)).toBeLessThan(1.5)
  expect(alarmS).toBeGreaterThan(0); expect(second - alarmS).toBeGreaterThan(hourS); expect([...wrong]).toEqual([])
})

for (const tripped of [false, true]) test(`${tripped ? 'after a trip' : 'at power'} no line calls a fault over while it stands, and once it is taken back none goes on saying that it stands`, () => {
  expect(wayBack.filter(({ atPowerOnly }) => !(tripped && atPowerOnly === true)).flatMap(one => saidWrongly(one, tripped))).toEqual([])
})

type Act = readonly [seconds: number, act: (unit: Unit) => void]
const byHand: Act = [1, unit => unit.order('CORE.rodsAutomatic', false)], rodsAt = (percent: number, seconds: number): Act => [seconds, unit => unit.order('CORE.rodDemand', percent)]
const at15: Act = [hourS, unit => unit.order('TG.loadDemand', 15)], reset: Act = [5, unit => unit.reset()], banksOut = (seconds: number): Act => [seconds, unit => unit.order('RODS.draw', true)]
/**
 * The regulating rods at both ends of their travel, a core critical but cold, and very little power.
 * Reckoned apart from the runs, but for the last paragraph. From 60 % to all the way out the four rods give 4 x 300 x (1 - 0.69) = 370 pcm. A kelvin more in the whole core takes
 * 1.4 pcm back (fuel 0.7, lead 0.3, plate 0.45), so without a trip all of it would get about 250 K hotter. The outlet's trip stands 40 K over full power:
 * it has to come, and from 15 MW too, where the rods stand deeper and have more to give. Then the lead leaves the core at 590 °C and the hottest cladding,
 * 576 °C at an outlet of 550, stands at 420 + 156 x 170 / 130 = 624 °C. With the 2 seconds the trip waits and little flow at 15 MW: below 650.
 * All the way in they take 830 pcm away: less heat, nothing gets hotter than at full power.
 * In for an hour and then out: a rise of 0.7 powers of ten a minute stops the rods, some 105 pcm beyond critical (lfr-1-start-up), and there they stay until a person asks for a new place.
 * 105 pcm are worth 75 K of the whole core. No steam generator takes heat by then, so the power swings over and warms it by twice that at most: from 420 °C the outlet stays below 570,
 * under its trip at 590, and until 25 December 2026 nothing tripped. 150 K in the 30 % of the lead that flows then are some 48 MW, a third of full power, with no feedwater: it has to trip now, "Feedwater lost".
 */
const atTheEnds: Array<{ readonly name: string; readonly from: () => Unit; readonly acts: ReadonlyArray<Act>; readonly cause?: RegExp }> = [
  { name: 'full power, all the way out', from: () => operate(), acts: [byHand, rodsAt(100, 2 * hourS)], cause: /^Core outlet lead too hot$/u },
  { name: 'full power, all the way in', from: () => operate(), acts: [byHand, rodsAt(0, 2 * hourS)] },
  { name: '15 MW, all the way out', from: () => operate(), acts: [at15, byHand, rodsAt(100, 2 * hourS)], cause: /^Core outlet lead too hot$/u },
  { name: '15 MW, all the way in and all the way out', from: () => operate(), acts: [at15, byHand, rodsAt(0, hourS), rodsAt(100, 2 * hourS)], cause: /^Feedwater lost$/u },
  { name: 'a start, tripped while the banks are half out', from: start, acts: [reset, byHand, banksOut(400), [2 * hourS, unit => unit.order('PROT.manualTrip', true)]], cause: /^Manual reactor trip$/u },
  { name: 'a start, the regulating rods left in for a day', from: start, acts: [reset, byHand, banksOut(24 * hourS)] },
  { name: 'a start, just critical and cold for a day', from: start, acts: [reset, byHand, banksOut(1_500), rodsAt(50, 24 * hourS)] },
  { name: 'a start, 55 % at once and back in', from: start, acts: [reset, byHand, banksOut(1_500), rodsAt(55, 900), rodsAt(0, 2 * hourS)] },
]
test.each(atTheEnds)('rods at the ends of their travel: $name', ({ name, from, acts, cause }) => {
  const unit = from()
  let hottest = 0
  for (const [seconds, act] of acts) { act(unit); unit.run(seconds, () => { hottest = Math.max(hottest, unit.read('CORE.claddingTemperature')) }) }
  if (cause === undefined) expect({ name, trips: unit.tripCount(), cause: unit.firstCause() }).toEqual({ name, trips: 0, cause: undefined })
  else expect(unit.firstCause()).toMatch(cause)
  expect(hottest).toBeLessThan(cause === undefined ? 600 : 650)
}, 7_200_000)
test('from full power with the rods all in for an hour, automatic is refused while power is below 1 %, in words', () => {
  const unit = operate()
  for (const [seconds, act] of [byHand, rodsAt(0, hourS)]) { act(unit); unit.run(seconds) }
  expect(() => unit.order('CORE.rodsAutomatic', true)).toThrow('1 %')
}, 7_200_000)

test('an hour in one advance is the hour at normal pace, bit for bit', async () => {
  const { once, ticking } = await onceAndTicking(hourS)
  expect(ticking).toEqual(once)
})

/** LFR01-START worked by its rules alone: what each step asks for, a look each minute, and nothing read that a crew does not see. Gives the minute at which each step was done. */
const startWorked = (unit: Unit, look: () => void, until: 'automatic' | 'hot' | 'load' = 'load'): Readonly<Record<string, number>> => {
  let minute = 0
  const done: Record<string, number> = {}
  const pass = (minutes: number): void => { for (let one = 0; one < minutes; one++) { unit.run(60, look); minute++ } }
  const wait = (step: string, ready: () => boolean, most: number): void => { for (let one = 0; one < most && !ready(); one++) pass(1); if (!ready()) throw new Error(`${step}: not ready after ${most} minutes`); done[step] = minute }
  /** The rods at a place, and still there for as long as the step of the procedure asks. */
  const still = (percent: number, seconds: number): void => { unit.order('CORE.rodDemand', percent); wait(`rods at ${percent}`, () => Math.abs(unit.read('CORE.rodPosition') - percent) < 0.5 && unit.read('CORE.rodsStillFor') >= seconds, 15) }
  unit.reset(); unit.order('DMP.positionDemand', 100); unit.run(5, look)
  unit.order('CORE.rodsAutomatic', false); unit.run(1, look); unit.order('RODS.draw', true)
  wait('shutdown rods out', () => unit.read('RODS.bankAInsertion') <= 0 && unit.read('RODS.bankBInsertion') <= 0, 40); expect(unit.read('CORE.sourceRange')).toBeLessThan(100)
  for (const [percent, low, high] of [[30, 60, 85], [40, 105, 155], [45, 190, 310], [48, 300, 1_000]] as const) { still(percent, 120); expect(unit.read('CORE.sourceRange'), `count at ${percent} %`).toBeGreaterThanOrEqual(low); expect(unit.read('CORE.sourceRange'), `count at ${percent} %`).toBeLessThanOrEqual(high) }
  let critical = 51
  for (; critical <= 55; critical++) { still(critical, 180); if (unit.read('CORE.startupRate') >= 0.1) break }
  done['critical'] = minute
  unit.order('CORE.rodDemand', Math.min(55, critical + 2)); wait('0.3 %', () => unit.read('CORE.wideRange') >= 0.3, 60)
  unit.order('CORE.rodDemand', critical); wait('1 %', () => unit.read('CORE.wideRange') >= 1, 20); unit.order('CORE.rodsAutomatic', true); pass(1); expect(unit.is('CORE.rodsOnA')).toBe(true); done['automatic'] = minute
  if (until === 'automatic') return done
  wait('hot', () => unit.read('CORE.outletTemperature') >= 540, 360)
  if (until === 'hot') return done
  const between = (path: string, low: number, high: number): boolean => unit.read(path) >= low && unit.read(path) <= high
  wait('grid', () => between('TG.electricPower', 12, 18) && between('CORE.outletTemperature', 545, 555), 60)
  unit.order('TG.loadDemand', 30); wait('load', () => between('TG.electricPower', 28, 32) && between('CORE.outletTemperature', 545, 555) && unit.read('COLD.coldestLead') >= 400, 90)
  return done
}

// Written before the first run of this test. The drives take 23.3 minutes; the warming from about 418 °C to 540 at 30 °C an hour 4.1 hours, and a quarter of an hour of settling before; the load goes up by 5 % of full load a minute.
test('the procedure for a start, worked by its rules alone from the third day, brings 30 MW to the grid without a trip, and every sentence on the way is so', () => {
  const unit = start(), { wrong, hear } = listenToStart(), rang = new Set<string>(); let coldest = 999, cladding = 0, fastest = 0
  const done = startWorked(unit, () => { hear(unit); for (const title of unit.alarms()) rang.add(title); coldest = Math.min(coldest, unit.read('COLD.coldestLead')); cladding = Math.max(cladding, unit.read('CORE.claddingTemperature')); if (unit.is('CORE.starting')) fastest = Math.max(fastest, unit.read('CORE.outletChangePerHour')) })
  console.log(JSON.stringify(done), 'coldest', coldest.toFixed(1), 'cladding', cladding.toFixed(0), 'warmed by at most', fastest.toFixed(0), 'alarms', [...rang].join(', '))
  expect(done['shutdown rods out']).toBe(24); expect(done['hot']! - done['automatic']!).toBeGreaterThan(230); expect(done['hot']! - done['automatic']!).toBeLessThan(300); expect(done['load']).toBeLessThan(7.5 * 60)
  expect(unit.firstCause()).toBeUndefined(); expect([...rang].filter(title => title !== 'Turbine tripped')).toEqual([]); expect([...wrong]).toEqual([])
  expect(coldest).toBeGreaterThan(390); expect(cladding).toBeLessThan(600); expect(fastest).toBeLessThan(60)
  // Left alone it stays there, and nothing that was said of a start is said any more.
  unit.run(3_600); expect(Math.abs(unit.read('TG.electricPower') - 30)).toBeLessThan(1); expect([unit.is('CORE.starting'), unit.is('CORE.shutDown'), unit.procedure()]).toEqual([false, false, undefined])
}, 900_000)

test.each(['warming', 'just on its load again'] as const)('a trip while a started unit is %s: the lead comes back to where it is held, and nothing gets cold or hot', stage => {
  const unit = start(); startWorked(unit, () => {}, stage === 'warming' ? 'automatic' : 'hot'); unit.run(stage === 'warming' ? 2 * hourS : 600)
  unit.order('PROT.manualTrip', true); let coldest = 999; unit.run(4 * hourS, () => { coldest = Math.min(coldest, unit.read('COLD.coldestLead')) })
  expect(coldest).toBeGreaterThan(380); expect(Math.abs(unit.read('COLD.temperature') - 400)).toBeLessThan(10); expect(unit.procedure()).toBe('LFR01-TRIP')
}, 900_000)

test('a start given up on the third day, and all power lost an hour later: the procedure without power at once, and hours to the limit that the decay heat of the third day gives', () => {
  const unit = start(), twin = start(), fromMs = unit.instance.runtime.elapsedMs(); startWorked(unit, () => {}, 'automatic'); unit.run(1_200); unit.order('PROT.manualTrip', true); unit.run(hourS); powerGoes(unit); unit.run(300)
  expect(unit.procedure()).toBe('LFR01-NOPOWER'); expect(unit.save().sheet.length).toBeGreaterThan(72)
  // A unit that was never started, at the same hour after its trip: some minutes at a few per cent of power add little to four years of it.
  twin.run((unit.instance.runtime.elapsedMs() - fromMs) / 1_000 - 300); powerGoes(twin); twin.run(300)
  expect(Math.abs(unit.read('CORE.decayHeat') / twin.read('CORE.decayHeat') - 1)).toBeLessThan(0.05); expect(Math.abs(unit.read('COLD.hoursToCold') - twin.read('COLD.hoursToCold'))).toBeLessThan(4)
}, 900_000)
