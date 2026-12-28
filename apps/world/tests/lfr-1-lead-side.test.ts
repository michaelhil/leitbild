import { expect, test } from 'bun:test'
import { valueOf } from '../src/engines/lead-plant/laws/plant/values.ts'
import { airCooling } from '../src/engines/lead-plant/laws/sim/physics/air-path.ts'
import { eight, leadHeatCapacity, leadHeatKw } from '../src/engines/lead-plant/laws/sim/physics/contract.ts'
import { gasMpa, startGas, stepGas, type CoverGas, type GasTask } from '../src/engines/lead-plant/laws/sim/physics/cover-gas.ts'
import { coreLeadKj, coreLeadKjPerK, coreOf, feedbackPcm, fuelKj, fullInletC, hottestCladdingC, startCore, stepCore, type CoreData, type CoreState } from '../src/engines/lead-plant/laws/sim/physics/core.ts'
import { decayShare, startDecay, stepDecay } from '../src/engines/lead-plant/laws/sim/physics/decay-heat.ts'
import { carryHeat, circuitKj, circuitKjPerK, leadDensity, levelsM, startCircuit, stepCircuit, type Circuit, type HeatTask, type PumpTask } from '../src/engines/lead-plant/laws/sim/physics/lead-circuit.ts'
import { heatersTakeKw, startHeaters, switchHeaters, warmHeaters, type HeaterTask } from '../src/engines/lead-plant/laws/sim/physics/lead-heaters.ts'
import { startingOrders } from '../src/engines/lead-plant/laws/sim/physics/plant.ts'
import { flowPrimary, giveLead, heatPrimary, primarySchema, readPrimary, startPrimary, type PrimaryState } from '../src/engines/lead-plant/laws/sim/physics/primary.ts'
import { coreLossTimes, hottestKgPerS } from '../src/engines/lead-plant/laws/sim/physics/core-slag.ts'
import { goalG, mostG, sensorsApart, sensorsPercent, shownPercent, startOxygen, stepOxygen, type LeadOxygen, type OxygenTask } from '../src/engines/lead-plant/laws/sim/physics/lead-oxygen.ts'
import { bankIn, fall, gravityRod, rodPcm, springRod, startRods, startWithdrawn, stepRods, worthShare, type RodBuild } from '../src/engines/lead-plant/laws/sim/physics/rods.ts'

// The lead side of LFR-01 by itself, against numbers and tolerances that were reckoned
// by hand first. The steam side is a stand-in that says only how warm the lead leaves each generator.

/** How warm the lead leaves a generator that it enters with this flow and temperature. */
type StandIn = (index: number, kgPerS: number, enteringC: number, seconds: number) => number
const atPower: StandIn = () => 420
/** Generators without water: 7.4 t of lead each, which mixes with what flows through and gives nothing away. */
const dry = (startC = 485): StandIn => {
  const heldC = Array.from({ length: 8 }, () => startC)
  return (index, kgPerS, enteringC, seconds) => heldC[index] = (7_400 * heldC[index]! + Math.abs(kgPerS) * seconds * enteringC) / (7_400 + Math.abs(kgPerS) * seconds)
}

const leadSide = (standIn: StandIn, start: PrimaryState = startPrimary()) => {
  const orders: Record<string, number | boolean> = { ...startingOrders }
  let state = start, elapsed = 0, loadShare = 1, asked = 1, storedKj: number | undefined, worstKw = 0
  const side = {
    orders,
    state: () => state,
    elapsed: () => elapsed,
    /** The course of the load, as the steam side gives it: 5 % a minute. */
    follow: (share: number) => { asked = share },
    read: (path: string) => Number(readPrimary(state, order => orders[order]!)[path]),
    meanC: () => giveLead(state).meanLeadC,
    /** The most by which the heat account of any step did not close. */
    worstKw: () => worstKw,
    run: (seconds: number, each: () => void = () => {}, stepS = 0.1) => {
      for (let step = Math.round(seconds / stepS); step > 0; step--) {
        loadShare += Math.max(-stepS / 1_200, Math.min(stepS / 1_200, asked - loadShare))
        const read = (path: string) => orders[path]!, flowing = flowPrimary(state, read, { buses: [true, true], frozenPa: eight(() => 0), loadShare }, stepS), given = giveLead(flowing)
        const leavingKw = eight(index => { const { kgPerS, enteringC } = given.through[index]!; return leadHeatKw(kgPerS, standIn(index, kgPerS, enteringC, stepS)) })
        const { state: next, book } = heatPrimary(flowing, read, given, { leavingKw, buses: [true, true], dampersDrivenS: Number.POSITIVE_INFINITY, feedKgPerS: 0, frozenPa: eight(() => 0), loadShare, holdsLead: false, leakKgPerS: 0, blownKgPerS: 0, blownKw: 0, coldestTubeC: 1_000 }, stepS)
        if (storedKj !== undefined) worstKw = Math.max(worstKw, Math.abs((book.storedKj - storedKj) / stepS - book.inKw + book.outKw))
        state = next
        storedKj = book.storedKj
        elapsed += stepS
        each()
      }
      return side
    },
  }
  return side
}
const within = (value: number, expected: number, tolerance: number): void => {
  expect(value).toBeGreaterThanOrEqual(expected - tolerance)
  expect(value).toBeLessThanOrEqual(expected + tolerance)
}
const fullFlow = valueOf('leadFlowKgPerS'), legFlow = fullFlow / 8

test('full power stands still for ten minutes, and the heat account closes in every step', () => {
  const side = leadSide(atPower)
  let lowest = Infinity, highest = 0
  side.run(600, () => { const heat = side.read('CORE.thermalPower'); lowest = Math.min(lowest, heat); highest = Math.max(highest, heat) })
  within(lowest, 140, 1.4)
  within(highest, 140, 1.4)
  within(side.read('CORE.outletTemperature'), 550, 3)
  within(side.read('CORE.inletTemperature'), 420, 3)
  within(side.read('CORE.claddingTemperature'), 576, 10)
  within(side.read('LP1.flow'), 922, 9)
  within(side.read('LP1.motorLoad') / 100 * valueOf('leadPumpMotorKw'), 16.4, 0.16)
  expect(side.worstKw()).toBeLessThan(0.01)
})

test('all lead and steel with the fuel hold 269 MJ for each kelvin, the lead inside the generators counted', () => {
  within((circuitKjPerK(startPrimary().lead) + coreLeadKjPerK + 9_000 + 8 * 7_400 * leadHeatCapacity) / 1_000, 269, 1)
})

test('the load goes to 70 % and back: the pumps follow it, the rods hold the outlet, and nothing comes near a trip', () => {
  const side = leadSide(atPower), slow = () => [1, 2, 3, 4, 5, 6, 7, 8].some(unit => side.read(`LP${unit}.slow`) === 1)
  let hottest = 0, mostPower = 0, anySlow = false
  const watch = () => { hottest = Math.max(hottest, side.read('CORE.outletTemperature')); mostPower = Math.max(mostPower, side.read('CORE.neutronPower')); anySlow ||= slow() }
  side.follow(0.7)
  side.run(600, watch)
  within(side.read('CORE.leadFlow') / fullFlow, 0.7, 0.02)
  within(side.read('CORE.thermalPower') / 140, 0.7, 0.02)
  within(side.read('CORE.outletTemperature'), 550, 2)
  side.follow(1)
  side.run(600, watch)
  within(side.read('CORE.thermalPower') / 140, 1, 0.02)
  within(side.read('CORE.outletTemperature'), 550, 2)
  expect(hottest).toBeLessThan(580)
  expect(mostPower).toBeLessThan(115)
  expect(anySlow).toBe(false)
  expect(side.worstKw()).toBeLessThan(0.01)
})

test('one lead pump stops at full power: it stands, its lead runs backwards, the other seven carry the core, and it can be started again', () => {
  const side = leadSide(atPower)
  let reversedAt = 0, standsAt = 0, hottest = 0
  side.orders['LP1.run'] = false
  side.run(300, () => {
    if (reversedAt === 0 && side.read('LP1.flow') < 0) reversedAt = side.elapsed()
    if (standsAt === 0 && side.read('LP1.speed') === 0) standsAt = side.elapsed()
    hottest = Math.max(hottest, side.read('CORE.outletTemperature'))
  })
  within(reversedAt, 3, 1)
  within(standsAt, 7, 2)
  within(100 * side.read('CORE.leadFlow') / fullFlow, 88, 2)
  within(100 * side.read('LP1.flow') / legFlow, -41, 5)
  within(100 * side.read('LP2.flow') / legFlow, 106.5, 2)
  expect([side.read('LP1.runsBackwards'), side.read('LP1.driven'), side.read('LP1.slow'), side.read('LP2.slow')]).toEqual([1, 0, 1, 0])
  // The rods bring the power down with the flow, below the trip of the outlet.
  expect(hottest).toBeLessThan(590)
  within(side.read('CORE.outletTemperature'), 550, 2)
  within(side.read('CORE.neutronPower'), 88, 3)
  side.orders['LP1.run'] = true
  side.run(60)
  within(100 * side.read('LP1.flow') / legFlow, 100, 2)
  expect(side.read('LP1.slow')).toBe(0)
  expect(side.worstKw()).toBeLessThan(0.01)
})

test('by hand each pump has its own speed, and one far slower than the others lets its lead run backwards', () => {
  const side = leadSide(atPower)
  Object.assign(side.orders, { 'CORE.flowAutomatic': false, 'LP1.speedDemand': 40 })
  side.run(60)
  within(side.read('LP1.speed') / 450, 0.4, 0.001)
  within(side.read('LP2.speed') / 450, 1, 0.001)
  expect(side.read('LP1.flow')).toBeLessThan(0)
  expect(side.read('LP1.slow')).toBe(0)
})

/** The circuit alone, its temperatures held. */
const flowOnly = (circuit: Circuit, task: PumpTask, seconds: number, each: (circuit: Circuit, second: number) => Circuit = same => same): Circuit => {
  for (let step = 1; step <= Math.round(seconds / 0.1); step++) {
    const next = stepCircuit(circuit, Array.from({ length: 8 }, () => task), eight(() => 0), 1, 0.1), rise = 0.1 * (next.coreKgPerS - next.legKgPerS.reduce((sum, flow) => sum + flow, 0))
    circuit = each({ ...next, hotKg: next.hotKg + rise, coldKg: next.coldKg - rise }, step / 10)
  }
  return circuit
}

test('lead enters a steam generator over the edge at the top of its tubes: under it none comes in, a little over it less than fast pumps draw, and a full pool loses nothing', () => {
  // Both pools 13 m² (lead-circuit.ts). A full circuit, and one with the hot pool 0.5 m lower, at 3.40 m and 6 cm under the edges (3.46 m), and the cold pool 0.6 m lower.
  const full = startCircuit(420, 0), running = { driven: true, asked: 1, seized: false }
  const low = { ...full, hotKg: full.hotKg - 0.5 * 13 * leadDensity(full.hotC), upperKg: full.upperKg - 0.6 * 13 * leadDensity(full.upperC) }
  within(levelsM(low).hot, -0.5, 0.001)
  // Under the edges: no lead enters any generator, whatever its pump does, and each pump has drawn its generator empty. The core goes on, and fills the hot pool.
  const first = stepCircuit(low, Array.from({ length: 8 }, () => running), eight(() => 0), 1, 0.1)
  expect(first.legKgPerS).toEqual([0, 0, 0, 0, 0, 0, 0, 0]); expect(first.covered).toEqual(Array.from({ length: 8 }, () => valueOf('tubesWetLeastPercent') / 100))
  expect(first.coreKgPerS).toBeGreaterThan(0.8 * fullFlow)
  // Reckoned before the run: the two pools hold 7.43 m together. With h over the edges the cold pool stands 0.51 m - 2 h over the hot one, where 0.73 m
  // drive the full flow, and losses go with the flow to the power of 1.9: h = 3.1 cm and 5,700 kg/s, 77 % of full flow, for which the eight edges need
  // just that depth (2.1 × 6.0 × 0.031^1.5 = 0.069 m³/s each). A pump at full speed gives 1.16 of its rated head there, 162 kPa, and its leg takes 39 kPa:
  // the lead inside the generator stands at 2.74 m, and 63 % of the tubes between 1.54 and 3.46 m stand in it.
  const settled = flowOnly(low, running, 120), flow = settled.legKgPerS.reduce((sum, one) => sum + one, 0)
  within(3.9 + levelsM(settled).hot - valueOf('steamGeneratorTubesTopM'), 0.031, 0.005); within(flow, 5_700, 300); within(settled.coreKgPerS, flow, 1)
  for (const covered of settled.covered) within(covered, 0.63, 0.08)
  // A full pool, 44 cm over the edges: they take nothing, and every tube stands in lead.
  expect(flowOnly(full, running, 30).covered).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
  // Pumps that stand let the lead of a low circuit level out through the core; lead that then runs backwards through a generator is not held.
  const stopped = flowOnly(low, { driven: false, asked: 0, seized: false }, 120)
  expect(stopped.covered).toEqual([1, 1, 1, 1, 1, 1, 1, 1]); within(levelsM(stopped).hot - levelsM(stopped).cold, 0.73, 0.1)
})

test('all lead pumps lost: they halve in 3 s, their flywheels and the levels carry the core on, and buoyancy takes over', () => {
  let halvedAt = 0, afterFive = 0, backwardsS = 0, least = Infinity, leastCore = Infinity
  flowOnly(startCircuit(420, 0), { driven: false, asked: 1, seized: false }, 30, (circuit, second) => {
    if (halvedAt === 0 && circuit.speeds[0]! <= 0.5) halvedAt = second
    if (second === 5) afterFive = 100 * circuit.coreKgPerS / fullFlow
    least = Math.min(least, ...circuit.legKgPerS); leastCore = Math.min(leastCore, circuit.coreKgPerS)
    if (Math.min(...circuit.legKgPerS) < 0) backwardsS += 0.1
    return circuit
  })
  within(halvedAt, 3, 0.5)
  // The cold pool stands higher than the hot one, and as the pumps die its lead leans back through the generators for a moment.
  expect(least).toBeGreaterThan(-0.18 * fullFlow / 8); expect(backwardsS).toBeLessThan(8); expect(leastCore).toBeGreaterThan(0.03 * fullFlow)
  // The 0.7 m by which the cold pool stands higher is some 48 t of lead: it goes on through the core.
  within(afterFive, 75, 8)
  // 2 % of full power, carried away at 420 °C: the hot pool settles where the lead that rises carries just that.
  const natural = flowOnly(startCircuit(420, 0), { driven: false, asked: 0, seized: false }, 1_200, circuit => ({ ...circuit, hotC: circuit.hotC + 0.01 * (Math.min(560, 420 + 2_800 / (Math.max(1, circuit.coreKgPerS) * leadHeatCapacity)) - circuit.hotC) }))
  within(100 * natural.coreKgPerS / fullFlow, 5.9, 1)
  expect(natural.speeds).toEqual(Array.from({ length: 8 }, () => 0))
})

test('a trip sends both banks in, slows the pumps to 20 % in automatic but not by hand, and a reset leaves the reactor shut down', () => {
  for (const automatic of [true, false]) {
    const side = leadSide(dry())
    side.orders['CORE.flowAutomatic'] = automatic
    side.orders['CORE.tripOrder'] = true
    side.run(3)
    expect([side.read('RODS.heavyRodsIn'), side.read('RODS.lightRodsIn'), side.read('CORE.rodsIn')]).toEqual([1, 1, 1])
    expect(side.read('CORE.neutronPower')).toBeLessThan(12)
    // No leg turns back while the pumps slow down.
    side.run(60, () => expect(Math.min(...side.state().lead.legKgPerS)).toBeGreaterThan(0))
    // The rule that trips also puts them on automatic; what stands by hand after that is a person's own order.
    within(side.read('LP1.speed') / 450, automatic ? 0.2 : 1, 0.001)
    side.orders['CORE.tripOrder'] = false
    side.run(1_200)
    expect(side.read('CORE.rodsIn')).toBe(1)
    expect(side.read('CORE.rodPosition')).toBe(0)
    expect(side.read('CORE.neutronPower')).toBeLessThan(0.001)
    within(side.read('LP1.speed') / 450, automatic ? 0.2 : 1, 0.001)
    expect(side.worstKw()).toBeLessThan(0.01)
  }
})

/** Seconds from the order until a rod is in; the first half second it hangs still. */
const secondsIn = (rod: RodBuild, leadC: number, flowShare: number): number => {
  let bank = { inM: 0, mPerS: 0 }
  for (let part = 1; part <= 425; part++) {
    bank = fall(rod, bank, leadC, flowShare, 0.02)
    if (bankIn(bank)) return 0.5 + part * 0.02
  }
  return Infinity
}

test('the heavy rods sink and the light ones are pushed, each at its own pace, after half a second of nothing', () => {
  within(secondsIn(gravityRod, 550, 1), 2.5, 0.2)
  within(secondsIn(springRod, 550, 1), 1.45, 0.15)
  within(secondsIn(gravityRod, 335, 1), 2.7, 0.2)
  expect(secondsIn(gravityRod, 335, 1)).toBeGreaterThan(secondsIn(gravityRod, 550, 1))
  // Without its tungsten the heavy rod hardly sinks, and the push of the pumps holds it up.
  const bare: RodBuild = { kg: 139, litres: 13, springN: 0 }
  within(secondsIn(bare, 550, 0), 5.1, 0.5)
  expect(secondsIn(bare, 550, 1)).toBe(Infinity)
  // One dollar, both banks together; the regulating rods stand.
  let rods = startRods(), dollarAt = 0
  for (let part = 1; part <= 100; part++) {
    rods = stepRods(rods, { release: true, draw: false, risesTooFast: false, holdsLead: true, automatic: false, onHold: false, asked: startWithdrawn, mayGoOut: true }, { leadC: 550, shownC: 550, settlingC: 550, flowShare: 1 }, 0.02).rods
    if (part <= 25) expect(rods.gravity.inM + rods.spring.inM).toBe(0)
    if (dollarAt === 0 && rodPcm(rods) <= -680) dollarAt = part * 0.02
  }
  within(dollarAt, 0.9, 0.1)
  let alone = { inM: 0, mPerS: 0 }, aloneAt = 0.5
  while (2_000 * worthShare(alone.inM / 1.4) < 680) { alone = fall(gravityRod, alone, 550, 1, 0.02); aloneAt += 0.02 }
  within(aloneAt, 1.7, 0.15)
})

test('by hand the regulating rods go where they are sent, at 1 mm a second', () => {
  const side = leadSide(atPower)
  Object.assign(side.orders, { 'CORE.rodsAutomatic': false, 'CORE.rodDemand': 55 })
  side.run(30)
  within(side.read('CORE.rodPosition'), 60 - 30 / 13, 0.01)
  side.run(60)
  within(side.read('CORE.rodPosition'), 55, 0.001)
  side.run(600)
  expect(side.read('CORE.thermalPower')).toBeLessThan(130)
  expect(side.read('CORE.outletTemperature')).toBeLessThan(545)
})

const held = (core: CoreState, pcm: number, seconds: number): CoreState => stepCore(core, { rodPcm: [pcm], kgPerS: fullFlow, enteringC: fullInletC, hottestKgPerS: fullFlow }, seconds)
/** One regulating rod runs out at 1 mm a second until neutron power is 120 %; the others, the inlet and the flow stay. */
const rodRunsOut = () => {
  let core = startCore(), withdrawn = startWithdrawn, givenPcm = 0, hottestC = 0
  while (core.neutrons < 1.2) {
    withdrawn += 0.1 / 1_300
    givenPcm = 300 * (worthShare(withdrawn) - worthShare(startWithdrawn))
    core = held(core, givenPcm, 0.1)
    hottestC = Math.max(hottestC, hottestCladdingC(core, fullInletC))
  }
  return { givenPcm, hottestC }
}
// A first sum by hand gave 33 pcm for 120 % power, and so 85 s. That was an estimate: with inlet and flow held
// this core needs 37.7 pcm, and power comes some seconds after the rod has given them, since the delayed neutrons lag.
test('one regulating rod runs out by itself: 120 % power comes soon after the rod has given what holds it', () => {
  let settled = startCore(), need = 0
  // Twenty minutes of reactivity given bit by bit until power stands at 120 %, then ten more with what it came to.
  for (let step = 0; step < 2_400; step++) { need += 0.5 * (1.2 - settled.neutrons); settled = held(settled, need, 0.5) }
  for (let step = 0; step < 1_200; step++) settled = held(settled, need, 0.5)
  within(settled.neutrons, 1.2, 0.002)
  within(need, 37.7, 2)
  const { givenPcm } = rodRunsOut()
  expect(givenPcm).toBeGreaterThan(need)
  expect(givenPcm).toBeLessThan(need + 10)
})
/**
 * A published lead-cooled core of 8 MW with uranium dioxide, not ours. T012 and T013 are its two theses, as the wiki
 * numbers them (world/plugins/lfr-1/phase-0/sources.md). Rods, pool and neutron times: the input set printed in T012,
 * pp. 58 to 61. Power, flow, inlet, the
 * hottest assembly and the delayed neutrons: T013, pp. 21, 43 and 67.
 * Feedbacks: T013's Doppler constant and plate of table 4.18. For the lead and the fuel's length (that of the cladding
 * counted in) those that acted in its runs, read by us from the end state of its figures 5.6 and 5.13; its table
 * prints -1.31 and -0.46 for the fresh core. Its hottest rod shows no resistance between pellet and cladding.
 */
const smallRods = { count: 19 * 91, heatedM: 1.106, diameterM: 0.01452, spacingM: 0.01637, pelletRadiusM: 0.0067, claddingInsideM: 0.00676 }
const ringM3 = (outerM: number, innerM: number): number => Math.PI * (outerM ** 2 - innerM ** 2) * smallRods.count * smallRods.heatedM
const smallCore: Omit<CoreData, 'yearsBefore' | 'feedback'> = {
  fullKw: 8_000, kgPerS: 1_311, inletC: 390, delayedPcm: 717, generationS: 2.12e-7, rods: smallRods, gapWPerM2K: Infinity, hottestShare: 1.52,
  // Its plate follows the inlet with hardly any delay: figures 5.6 and 5.13 beside 5.3 and 5.9.
  plateS: 20,
  // By volume: dioxide of 10,960 kg/m³ with 4 % pores (T012), steel of 7,900 kg/m³ and 0.55 kJ/kgK, lead of 10,500 kg/m³ (handbook values).
  fuelKg: 10_960 * 0.96 * ringM3(smallRods.pelletRadiusM, 0), claddingKjPerK: 7_900 * 0.55 * ringM3(smallRods.diameterM / 2, smallRods.claddingInsideM),
  leadKg: 10_500 * (Math.sqrt(3) / 2 * smallRods.spacingM ** 2 - Math.PI / 4 * smallRods.diameterM ** 2) * smallRods.count * smallRods.heatedM,
}
/** Its inlet in each run, by seconds after the reactivity began to come in: °C read from T013's figures 5.3 (fresh) and 5.9 (mid-life), within 3 K. */
const freshInlet = [[0, 390], [20, 392], [40, 407], [60, 424], [80, 446], [100, 473], [120, 492]] as const
const midLifeInlet = [[0, 390], [20, 390], [40, 393], [60, 401], [80, 409], [100, 419], [120, 432]] as const
/**
 * The boundary is the published inlet, not a heat sink of our own: this tries the laws of the core, and T013 does not
 * print how large its pools are. The pumps run on, nothing trips, and the reactivity comes in evenly over one second.
 */
const peakPower = (data: CoreData, dollars: number, inlet: ReadonlyArray<readonly [number, number]>): number => {
  const small = coreOf(data), stepS = 0.05
  let core = small.startCore(), peak = 0
  for (let step = 1; step <= 120 / stepS; step++) {
    const second = step * stepS, next = inlet.findIndex(([at]) => at >= second), [from, fromC] = inlet[next - 1]!, [to, toC] = inlet[next]!
    core = small.stepCore(core, { rodPcm: [dollars * data.delayedPcm * Math.min(1, second)], kgPerS: data.kgPerS, enteringC: fromC + (toC - fromC) * (second - from) / (to - from), hottestKgPerS: data.kgPerS }, stepS)
    peak = Math.max(peak, small.reactorKw(core) / data.fullKw)
  }
  return peak
}
/** No decay heat before the start of a fresh core; 5,913 days of full power in mid-life (T013, p. 43). */
const freshCore: CoreData = { ...smallCore, yearsBefore: 0, feedback: { doppler: -259, fuelLength: -0.53, lead: -0.33, plate: -0.52 } }
const midLifeCore: CoreData = { ...smallCore, yearsBefore: 5_913 / 365.25, feedback: { doppler: -291, fuelLength: -0.46, lead: -0.29, plate: -0.55 } }

test('a published small core, fresh, given half a dollar in a second: power peaks at 5.6 times full, as published, within a tenth', () => {
  within(peakPower(freshCore, 0.5, freshInlet), 5.6, 0.56)
})
test('the same core in mid-life, given a quarter of a dollar: 2.9 times full, within a tenth', () => {
  within(peakPower(midLifeCore, 0.25, midLifeInlet), 2.9, 0.29)
})

test('hotter fuel, lead or inlet slows the chain, and cooling down after a trip gives back what was reckoned by hand', () => {
  const core = startCore(), flat = (celsius: number): Pick<CoreState, 'average' | 'plateC'> => {
    const level = core.average.leadC.map(() => celsius)
    return { average: { innerFuelC: level, outerFuelC: level, claddingC: level, leadC: level }, plateC: celsius }
  }
  const warmer = (by: number) => (numbers: ReadonlyArray<number>) => numbers.map(celsius => celsius + by), { average, plateC } = core
  expect(feedbackPcm(core)).toBeCloseTo(0, 9)
  expect(feedbackPcm({ plateC, average: { ...average, innerFuelC: warmer(50)(average.innerFuelC) } })).toBeLessThan(0)
  expect(feedbackPcm({ plateC, average: { ...average, leadC: warmer(50)(average.leadC) } })).toBeLessThan(0)
  expect(feedbackPcm({ average, plateC: plateC + 50 })).toBeLessThan(0)
  within(feedbackPcm(flat(400)), 220, 30)
  // One bank with its best rod stuck, 335 °C, the fuel of a fresh year and one regulating rod out: still 500 pcm below.
  expect(2_000 - 450 - 700 - feedbackPcm(flat(335))).toBeGreaterThan(500)
})

test('decay heat is part of the 140 MW and falls as reckoned by hand', () => {
  let stores = startDecay(4), before = 0
  for (const [seconds, megawatts] of [[10, 6.9], [60, 5.1], [600, 3.2], [3_600, 2.0], [86_400, 0.76], [604_800, 0.39]] as const) {
    for (let part = 0; part < 20; part++) stores = stepDecay(stores, 0, (seconds - before) / 20)
    before = seconds
    within(140 * decayShare(stores), megawatts, 0.03 * megawatts)
  }
  within(giveLead(startPrimary()).reactorKw, 140_000, 1)
})

test('the wall gives the air what was reckoned by hand, by outside temperature and dampers', () => {
  const megawatts = (wallC: number, damper: number, outsideC: number): number => airCooling(wallC, damper, outsideC, 0).heatKw / 1_000
  within(megawatts(420, 1, 15), 0.65, 0.005)
  within(megawatts(550, 1, 15), 1.04, 0.005)
  within(airCooling(420, 1, 15, 0).airKgPerS, 4.97, 0.1)
  within(megawatts(420, 1, -20), 0.76, 0.02)
  within(megawatts(420, 1, 35), 0.59, 0.02)
  within(megawatts(420, 0.5, 15), 0.56, 0.02)
  within(megawatts(420, 0, 15), 0.11, 0.02)
})

test('an hour after a trip the lead warms by 24 K an hour if only shut dampers cool it', () => {
  const side = leadSide(dry())
  Object.assign(side.orders, { 'CORE.tripOrder': true, 'DMP.positionDemand': 0 })
  side.run(3_600)
  within(side.read('DMP.position'), 0, 0.001)
  const byHandNow = () => (side.read('CORE.decayHeat') - side.read('RVAC.heat')) * 3.6 / 269
  const before = side.meanC(), first = byHandNow()
  side.run(600)
  // By hand: what the core still gives, less what the wall loses, over the 269 MJ that all the lead and steel hold for each kelvin.
  const byHand = (first + byHandNow()) / 2
  within(byHand, 24, 1); within((side.meanC() - before) * 6, byHand, 0.5); within(side.read('COLD.changePerHour'), byHand, 1)
})

// The standing lead above the pump outlets: the conditions were written down before the first run.
test('the lead above the pump outlets is 48 K warmer than the rest, and gives way when that becomes the warmer one', () => {
  const steady = leadSide(atPower)
  within(steady.state().lead.upperC, 468, 1)
  steady.run(1_800)
  within(steady.state().lead.upperC, 468, 6)
  within(steady.state().lead.coldC, 420, 1.5)

  // Nothing takes the heat away: the lead below overtakes the upper lead, rises into it, and both warm together.
  const hot = leadSide(dry())
  Object.assign(hot.orders, { 'CORE.tripOrder': true, 'DMP.positionDemand': 0, 'VESSEL.heatersAutomatic': false, 'VESSEL.heaterDemand': 0 })
  hot.run(3_600)
  const { coldC, upperC } = hot.state().lead
  expect(coldC).toBeGreaterThan(470)
  within(coldC - upperC, 0, 3)
  expect(hot.worstKw()).toBeLessThan(5)
})

/** All lead with the steel in it, the fuel, and the lead inside the generators, kJ for each kelvin. */
const generatorsKjPerK = 8 * 7_400 * leadHeatCapacity, lumpKjPerK = circuitKjPerK(startPrimary().lead) + coreLeadKjPerK + 9_000 + generatorsKjPerK
/** All of it as one lump, from full power on: warmed by the decay heat and cooled by the air, a minute at a time. */
const oneLump = () => {
  const { core, lead } = startPrimary(), minute = 60
  // The generators' lead is at 485 °C as in the stand-in; the last fissions give about 3.5 s of full power after the order
  // to trip: half a second until the rods move, some 1.5 s until they work, and then the delayed neutrons, 6 % of full power dying away in about 25 s.
  let celsius = (fuelKj(core) + coreLeadKj(core) + circuitKj(lead) + generatorsKjPerK * 485 + 3.5 * 140_000) / lumpKjPerK
  let decay = core.decay, seconds = 0, peakC = celsius
  while (celsius > 327) {
    const before = 140_000 * decayShare(decay)
    decay = stepDecay(decay, 0, minute)
    celsius += minute * ((before + 140_000 * decayShare(decay)) / 2 - airCooling(celsius, 1, valueOf('outsideAirC')).heatKw) / lumpKjPerK
    seconds += minute; peakC = Math.max(peakC, celsius)
  }
  return { peakC, frozenDay: seconds / 86_400 }
}
test('days on air alone with the lead pumps turning at a fifth: the lead is hottest after half a day, then freezes from the bottom, and shut dampers turn it round', () => {
  // Five seconds a step: nothing moves quickly any more, and every part is implicit in itself.
  const side = leadSide(dry()), day = 86_400
  // The lead heaters are off: this is what they are for.
  Object.assign(side.orders, { 'CORE.tripOrder': true, 'VESSEL.heatersAutomatic': false, 'VESSEL.heaterDemand': 0 })
  side.run(300)
  let hottest = 0, hottestAt = 0, cold = 0, dayFour: PrimaryState | undefined, end = ''
  try {
    side.run(10 * day, () => {
      const mean = side.meanC(), { bottomC, coldC, legC } = side.state().lead
      if (mean > hottest) { hottest = mean; hottestAt = side.elapsed() / 3_600 }
      if (cold === 0 && Math.min(bottomC, coldC, ...legC) < 380) {
        cold = side.elapsed() / day
        expect(bottomC).toBeLessThan(Math.min(coldC, ...legC))
      }
      // The wall cools the upper lead too, and it sinks when it is the colder one: the bottom freezes first, never the top.
      expect(side.state().lead.upperC).toBeGreaterThan(Math.min(bottomC, coldC) - 3)
      if (dayFour === undefined && side.elapsed() >= 4 * day) dayFour = structuredClone(side.state())
    }, 5)
  } catch (error) { end = String(error) }
  // The same heat in one lump, reckoned here and not by the plant's steps: it shows an error in the plant's bookkeeping of
  // heat. It shares the decay heat and the air cooling with the plant, so it says nothing about how good those two are.
  const lump = oneLump()
  within(hottest, lump.peakC, 5)
  within(hottestAt, 12, 3)
  within(cold, 4.7, 0.7)
  within(side.elapsed() / day, 8.2, 0.9)
  within(side.elapsed() / day, lump.frozenDay, 0.4)
  expect(end).toContain('The lead at the bottom of the pool has cooled to 327.0 °C and freezes')
  expect(side.worstKw()).toBeLessThan(5)
  // A day of shutdown and more: the source alone still gives the counters something to count.
  expect(side.read('CORE.sourceRange')).toBeGreaterThan(1)

  const shut = leadSide(dry(giveLead(dayFour!).coreOutletC), dayFour!)
  Object.assign(shut.orders, { 'CORE.tripOrder': true, 'DMP.positionDemand': 0, 'VESSEL.heatersAutomatic': false, 'VESSEL.heaterDemand': 0 })
  shut.run(1_800)
  const before = shut.meanC()
  within(before, 400, 10)
  shut.run(3_600)
  // By hand, the same lump: what the core still gives on day four, less what the wall loses with shut dampers.
  within(shut.meanC() - before, 3_600 * (shut.read('CORE.decayHeat') - airCooling(before, 0, valueOf('outsideAirC')).heatKw) / lumpKjPerK, 0.5)
}, 30_000)

test('days on air alone with standing lead pumps, as when all power is gone: the bottom is cold some hours earlier, though all lead together is as warm', () => {
  const day = 86_400, untilCold = (pumpsRun: boolean) => {
    const side = leadSide(dry())
    Object.assign(side.orders, { 'CORE.tripOrder': true, 'VESSEL.heatersAutomatic': false, 'VESSEL.heaterDemand': 0 }, pumpsRun ? {} : Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(unit => [`LP${unit}.run`, false])))
    side.run(300)
    let belowMeanK = 0, perHourK = 0
    while (side.read('COLD.coldestLead') >= 380 && side.elapsed() < 7 * day) { const before = side.meanC(); side.run(3_600, undefined, 5); belowMeanK = side.meanC() - side.read('COLD.coldestLead'); perHourK = before - side.meanC() }
    return { hours: side.elapsed() / 3_600, belowMeanK, perHourK }
  }
  const turning = untilCold(true), standing = untilCold(false)
  // Reckoned before the run: standing lead lies in layers, so its coldest place is about 10 K farther below the mean, and the mean falls by just under 2 K an hour.
  within(standing.hours, 111, 4)
  within(turning.hours - standing.hours, (standing.belowMeanK - turning.belowMeanK) / standing.perHourK, 2)
  // Nine and a half days of the plant in two runs: 11.0 s alone on the PC (27 December 2026), where the ten days below took 13.3 s and then 30.4 s
  // on GitHub's machine. Its slices stay at 5 s, because its hours were reckoned for them. So the limit is this test's own.
}, 60_000)

// The lead heaters: numbers and tolerances were written down before the first run.

/** All lead at one temperature, moved by pumps at a fifth of their speed, with neither core nor steam generators. */
const lukewarm = (celsius: number, flowShare = 0.2): Circuit => ({
  ...startCircuit(celsius, 0), hotC: celsius, legC: Array.from({ length: 8 }, () => celsius), coldC: celsius, bottomC: celsius, upperC: celsius,
  coreKgPerS: flowShare * fullFlow, legKgPerS: Array.from({ length: 8 }, () => flowShare * legFlow),
})
const nothing = eight(() => 0)
const idle = (circuit: Circuit): HeatTask => {
  const throughKw = eight(index => leadHeatKw(circuit.legKgPerS[index]!, circuit.hotC))
  return { enteringKw: throughKw, leavingKw: throughKw, pumpKw: nothing, airKw: 0, ringHeaterKw: 0, bottomHeaterKw: 0, throughCore: enteringC => enteringC }
}

test('the lead heaters against the air: with all rods the lead warms, with one bus on a cold day it cools', () => {
  const perHour = (heaterKw: number, damper: number, outsideC: number): number => {
    let circuit = lukewarm(400)
    const meanC = () => circuitKj(circuit) / circuitKjPerK(circuit), before = meanC()
    for (let step = 0; step < 3_600; step++) circuit = carryHeat(circuit, { ...idle(circuit), airKw: airCooling(circuit.coldC, damper, outsideC).heatKw, ringHeaterKw: 0.75 * heaterKw, bottomHeaterKw: 0.25 * heaterKw }, 1)
    return meanC() - before
  }
  within(perHour(960, 1, 15), 5.7, 0.7)
  within(perHour(480, 1, -20), -2.7, 0.7)
  within(perHour(0, 0, 15), -1.4, 0.4)
})

// By hand: 3.2 kW/K from the lead round the pump well and 0.69 through the generator's own shell give 66 kW at 17 K.
test('a leg whose lead stands still settles 17 K below the lead round it if a leaking feedwater valve takes 66 kW from it', () => {
  let circuit = lukewarm(400, 0)
  for (let step = 0; step < 6 * 3_600; step++) circuit = carryHeat(circuit, { ...idle(circuit), pumpKw: eight(index => index === 0 ? -66 : 0) }, 1)
  within(circuit.upperC - circuit.legC[0]!, 17, 2)
  within(circuit.upperC - circuit.legC[1]!, 0, 1)
})

test('the lead heaters switch by the temperature of each zone, and their heat follows the current', () => {
  const cool: HeaterTask = { automatic: true, asked: 1, buses: [true, true], ringC: 389, bottomC: 395 }
  let heaters = switchHeaters(startHeaters(), cool)
  expect(heatersTakeKw(heaters)).toEqual([360, 360])
  let seconds = 0
  while (heaters.ring.givesKw < 720 * (1 - Math.exp(-1))) { heaters = warmHeaters(heaters, 0.1); seconds += 0.1 }
  within(seconds, 242, 10)
  // On below 390 °C, off at 395; three rods hang on each bus.
  expect(switchHeaters(heaters, { ...cool, ringC: 394 }).ring.on).toBe(true)
  expect(switchHeaters(heaters, { ...cool, ringC: 395 }).ring.on).toBe(false)
  // The feedwater holds the lead at 400 °C, the bottom a degree or two colder. Heaters that went off at 405 °C never went off once water flowed: 240 kW were heated in, and taken out again.
  expect(valueOf('standbyLeadC') - valueOf('heaterOffC')).toBeGreaterThanOrEqual(5)
  expect(switchHeaters(startHeaters(), { ...cool, ringC: 391 }).ring.on).toBe(false)
  expect(heatersTakeKw(switchHeaters(heaters, { ...cool, bottomC: 380, buses: [true, false] }))).toEqual([480, 0])
  // By hand: as much as is asked for, and nothing above 420 °C.
  expect(heatersTakeKw(switchHeaters(heaters, { ...cool, automatic: false, asked: 0.5 }))).toEqual([240, 240])
  expect(heatersTakeKw(switchHeaters(heaters, { ...cool, automatic: false, ringC: 421, bottomC: 421 }))).toEqual([0, 0])
})

test('left alone for ten days after a trip, the lead heaters keep all lead liquid, and the heat account closes', () => {
  const side = leadSide(dry()), day = 86_400
  side.orders['CORE.tripOrder'] = true
  side.run(300)
  let coldest = Infinity
  // Slices of 20 s. Timed alone on 27 December 2026 with slices of 5, 10, 20, 30 and 60 s: the coldest lead of the ten days is 389.82, 389.81,
  // 389.82, 389.82 and 389.82 °C, and the account closes to the same 6e-7 kW. Rods and neutrons go in tenths of a second inside every slice:
  // 8.6 million of them for ten days, 7.5 s on the PC however coarse the slice, and about three times that on GitHub's machine, where slices
  // of 5 s took 30.4 s. So the limit is this test's own.
  side.run(10 * day, () => { coldest = Math.min(coldest, side.read('COLD.coldestLead')) }, 20)
  expect(coldest).toBeGreaterThan(380)
  expect(side.read('VESSEL.heaterPower')).toBeGreaterThanOrEqual(0)
  expect(side.worstKw()).toBeLessThan(5)
}, 60_000)

test('a vessel that leaks: 91 kg/s at first as reckoned, both pools fall by 2 cm a minute, the lead outside the wall keeps its heat in the account, and a tight vessel loses nothing', () => {
  const side = leadSide(atPower)
  side.orders['COLD.vesselLeaks'] = true
  side.run(60)
  // A head of 6.33 m gives 11.1 m/s; through 0.6 × 13 cm² that is 8.7 l/s of lead at 468 °C, 91 kg/s.
  within(side.state().lead.gapKg / 60, 91, 2)
  const hot = side.read('HOT.level'), cold = side.read('COLD.level'), storeKjPerK = circuitKjPerK(side.state().lead)
  side.run(300)
  // 8.7 l/s from 26 m² of pool: 2.0 cm a minute, 1 % of a gauge.
  within((hot - side.read('HOT.level')) / 5, 1, 0.1); within((cold - side.read('COLD.level')) / 5, 1, 0.1)
  expect(side.read('COLD.leadBetweenWalls')).toBe(1); expect(side.read('COLD.gapLevel')).toBeGreaterThan(0.2)
  // What all lead holds for each kelvin stays the same, and the account closes as in a tight vessel.
  within(circuitKjPerK(side.state().lead), storeKjPerK, 1e-6); expect(side.worstKw()).toBeLessThan(0.01)
  within(side.read('CORE.thermalPower'), 140, 1.4)
  const tight = leadSide(atPower).run(360)
  expect([tight.state().lead.gapKg, tight.read('COLD.gapLevel'), tight.read('COLD.leadBetweenWalls')]).toEqual([0, 0, 0])
})

// The gas over the lead and the relief tank. Reckoned by hand on 25 December, before the run, for 31 m³ under a lid whose underside follows the lead
// (own sums): 500 °C and 506 mol at full power, where one mol more is 207 Pa.

const atFullPower: GasTask = { hotC: 550, coldC: 468, meanLeadC: valueOf('fullPowerMeanLeadC'), steamKgPerS: 0, argonLost: false, airLeak: false, blownKgPerS: 0, blownKw: 0, hydrogen: false, moistureDrifts: false }
const allAt = (celsius: number): GasTask => ({ ...atFullPower, hotC: celsius, coldC: celsius, meanLeadC: celsius })
/** Runs the gas until it is so, or for as long as that; tells the seconds. */
const runGas = (task: GasTask, atMostS: number, until: (gas: CoverGas) => boolean = () => false, start = startGas(550, 468)): { readonly gas: CoverGas; readonly seconds: number; readonly highest: number } => {
  let gas = start, highest = 0, step = 0
  for (; step < atMostS * 10 && !until(gas); step++) { gas = stepGas(gas, task, 0.1); highest = Math.max(highest, bar(gas, task)) }
  return { gas, seconds: step / 10, highest }
}
const bar = (gas: CoverGas, task: GasTask): number => 10 * gasMpa(gas, task.meanLeadC)

test('the gas over the lead: held at 1.05 bar, pulled under the air outside where the lead cools and no argon comes', () => {
  within(startGas(550, 468).gasC, 500, 2)
  within(bar(startGas(550, 468), atFullPower), 1.05, 0.01)
  within(bar(runGas(atFullPower, 3_600).gas, atFullPower), 1.05, 0.01)
  // Shut in: only as warm, and as wide, as the lead makes it. That is 1.13 bar over lead of 547 °C, and would be 0.89 bar at 400 °C and 0.86 at 380.
  // But under 0.993 bar the seals of the lid lift and draw air in, 4 mol/s for each bar, of which 78 % stay: the 590 mol that each bar holds give a
  // factor e in 590 / 3.1 = 190 s. After 900 s, 0.133 bar x exp(-4.7) are left under the 0.993: 0.99 bar, at both temperatures.
  const shutIn = (celsius: number): number => bar(runGas({ ...allAt(celsius), supply: 0, vent: 0 }, 900).gas, allAt(celsius))
  within(shutIn(380), 0.99, 0.01)
  within(shutIn(400), 0.99, 0.01)
  within(shutIn(547), 1.13, 0.02)
  // With argon it stays above the air outside.
  expect(bar(runGas(allAt(380), 900).gas, allAt(380))).toBeGreaterThan(1.013)
  // Without it, air comes in.
  expect(runGas({ ...allAt(380), argonLost: true }, 3_600).gas.airKg).toBeGreaterThan(0)
  expect(runGas({ ...allAt(380), argonLost: true }, 3_600).gas.nitrogenPpm).toBeGreaterThan(0)
})

test('argon that flows without end lifts the gas to the trip in eight minutes', () => {
  const task = { ...atFullPower, supply: 1, vent: 0 }
  // 0.25 bar are 121 mol; the supply gives 0.25 mol a second.
  within(runGas(task, 3_600, gas => bar(gas, task) >= 1.3).seconds / 60, 8.1, 0.6)
})

test('a small steady leak shows in the moisture long before the pressure', () => {
  const milligram = { ...atFullPower, steamKgPerS: 1e-6 }, gram = { ...atFullPower, steamKgPerS: 1e-3 }
  const seen = runGas(milligram, 7_200, gas => gas.moisturePpm >= 100)
  within(seen.seconds / 60, 14.1, 1.6)
  within(runGas(milligram, 36_000, undefined, seen.gas).gas.moisturePpm, 465, 46.5)
  expect(runGas(gram, 600, gas => gas.moisturePpm >= 1_000).seconds).toBeLessThan(60)
  expect(runGas(gram, 7_200).highest).toBeLessThan(1.09)
})

test('the discs and the relief tank: ten kilograms a second stay under two bar and a little, a leak that never stops boils the tank', () => {
  // Both pipes open, as the page reckons it.
  const flood = { ...atFullPower, steamKgPerS: 10 }, open = { ...startGas(550, 468), discsBurst: [true, true] }
  within(runGas(flood, 8, undefined, open).highest, 2, 0.15)
  const stuck = { ...atFullPower, steamKgPerS: 1.8 }
  within(runGas(stuck, 600, gas => gas.tank.waterC >= 80).seconds / 60, 3.5, 0.5)
  // Then only the room cools it. By hand: 5,000 kg of water hold 20,950 kJ for each degree, and 0.2 kW go for each degree above 25: after ten hours exp(-36,000 / 104,750) = 0.709 of 15 degrees are left, 35.6 °C.
  const warm = startGas(550, 468)
  within(runGas(atFullPower, 36_000, undefined, { ...warm, tank: { ...warm.tank, waterC: 40 } }).gas.tank.waterC, 35.6, 0.1)
})

// Oxygen in the lead, against sums by hand, for our 1,330 t: the times of the sums are for 1,200 t.

const leftAlone: OxygenTask = { automatic: false, asked: 0, hydrogen: false, airGPerS: 0, coldestSurfaceC: 383, coldestLeadC: 420, coreKgPerS: fullFlow, coreInletC: 420, slagLoosens: false, driftMv: 0 }
/** Hours until it is so, a minute at a time. */
const oxygenUntil = (task: OxygenTask, until: (oxygen: LeadOxygen) => boolean, start = startOxygen(), atMostH = 24 * 90): { readonly oxygen: LeadOxygen; readonly hours: number } => {
  let oxygen = start, minutes = 0
  for (; minutes < atMostH * 60 && !until(oxygen); minutes++) oxygen = stepOxygen(oxygen, task, 60)
  return { oxygen, hours: minutes / 60 }
}
const larger = 1_330 / 1_200

test('oxygen in the lead: what it can hold, and how the four sensors show it', () => {
  // The page's table: 9.0e-5 % at 420 °C, 5.5e-5 at 400, 6.8e-6 where lead freezes.
  for (const [celsius, grams] of [[420, 1_080], [400, 657], [327, 82]] as const) within(mostG(celsius), larger * grams, 0.02 * larger * grams)
  const off = { ...startOxygen(), driftMv: [35, 0, 0, 0] }
  expect(sensorsPercent(startOxygen())).toEqual([100, 100, 100, 100])
  within(sensorsPercent(off)[0]!, 31, 1)
  expect([sensorsApart(startOxygen()), sensorsApart(off)]).toEqual([false, true])
  // One sensor that is off moves neither the reading nor the dosers.
  within(shownPercent(off), 100, 0.01)
})

test('oxygen left alone runs out in ten days, a doser left on overfills the lead in six, hydrogen takes it out in half a day', () => {
  within(oxygenUntil(leftAlone, oxygen => oxygen.dissolvedG <= 0.1 * goalG).hours, larger * 247, 10)
  within(oxygenUntil({ ...leftAlone, asked: 0.5 }, oxygen => oxygen.dissolvedG >= 5 * goalG).hours, larger * 144, 7)
  const full = { ...startOxygen(), dissolvedG: 5 * goalG, passingG: 5 * goalG }
  within(oxygenUntil({ ...leftAlone, hydrogen: true }, oxygen => oxygen.dissolvedG <= goalG, full).hours, larger * 11, 1)
  // By themselves the dosers hold it.
  let oxygen = startOxygen()
  for (let day = 0; day < 30; day++) {
    oxygen = oxygenUntil({ ...leftAlone, automatic: true }, () => false, oxygen, 24).oxygen
    expect(oxygen.dissolvedG / goalG).toBeGreaterThan(0.75); expect(oxygen.dissolvedG / goalG).toBeLessThan(1.25)
  }
})

test('air in the lead: slag falls out at the coldest surface after a day, and every gram of oxygen is accounted for', () => {
  const airGPerS = 18 / 3_600, task = { ...leftAlone, airGPerS, coldestSurfaceC: 380 }
  const { oxygen, hours } = oxygenUntil(task, ({ slagG }) => slagG > 0)
  within(hours, larger * 21, 1.2)
  const later = oxygenUntil(task, () => false, oxygen, 24).oxygen
  within(later.dissolvedG / larger, 398, 12)
  const gone = airGPerS * 3_600 * (hours + 24) + goalG - later.dissolvedG - later.slagG - later.coreSlagG
  // Only the steel took any: at most 0.055 g an hour.
  within(gone, 0.055 * (hours + 24), 0.05)
})

test('slag at the inlets of the core: half closed, the worst assembly keeps three quarters of its lead at power; where little flows, its own hot lead helps it', () => {
  expect(coreLossTimes(0)).toBe(1)
  for (const share of [1, 0.2, -0.1]) within(hottestKgPerS(0, share * fullFlow, 0) / fullFlow, share, 1e-9)
  // By hand: the average assembly is closed by a sixth, 0.7 + 0.3 / (5/6)² = 1.132; the worst by half, 0.7 + 0.3 / 0.5² = 1.9; and (1.132 / 1.9)^(1/1.9) = 0.761.
  within(coreLossTimes(4), 1.132, 1e-9)
  within(hottestKgPerS(4, fullFlow, 0) / fullFlow, 0.761, 0.002)
  // By hand, nearly shut (97 %) and 17.8 % flow: the others leave 1.355 x 0.178^1.9 x 80 kPa = 4.08 kPa. Lead 70 K warmer over 1.3 m pulls with
  // 9.81 x 1.2795 x 70 x 1.3 = 1.14 kPa. The worst assembly loses 334 times what a clean one does: (5.22 / 80 / 334)^(1/1.9) = 1.12 % flow.
  within(hottestKgPerS(100, 0.178 * fullFlow, 70) / fullFlow, 0.0112, 0.0002)
  // Nothing flows through the others: its own warmth alone still moves it.
  within(hottestKgPerS(100, 0, 100) / fullFlow, (1.632 / 80 / 334) ** (1 / 1.9), 0.0001)
})

test('air alone, for days: slag goes round with the lead, and after two of them a third of the worst inlet is closed; slag from the walls comes on top, and no gram is lost', () => {
  const task = { ...leftAlone, airGPerS: 18 / 3_600 }, closesG = 0.3 * 8 * 71.7
  const { hours } = oxygenUntil(task, ({ coreSlagG }) => coreSlagG > closesG)
  within(hours / 24, 2.25, 0.75)
  // Slag in the core lies in lead of 420 °C, which could hold 1,198 g where the coldest surface, at 383 °C, lets it hold 461: so some of it dissolves again.
  // A small sum of its own beside the plant, written before this was built, gives 54.9 hours. If that lead were as cool as the coldest surface, 51.8.
  within(hours, 54.9, 1); within(oxygenUntil({ ...task, coreInletC: 383 }, ({ coreSlagG }) => coreSlagG > closesG).hours, 51.8, 1)
  const start = startOxygen(), { oxygen } = oxygenUntil({ ...leftAlone, slagLoosens: true }, ({ wallsG }) => wallsG === 0, start)
  const all = ({ dissolvedG, slagG, coreSlagG, wallsG }: LeadOxygen) => dissolvedG + slagG + coreSlagG + wallsG
  // Ten kilograms at six an hour; the steel took at most 0.055 g of oxygen an hour meanwhile.
  within(all(start) - all(oxygen), 0.05, 0.06)
  expect(oxygen.coreSlagG).toBeGreaterThan(9 * 71.7)
})

test('above 105 % power the regulating rods go no further out, by hand or automatic, but still in', () => {
  const around = { leadC: 500, shownC: 500, settlingC: 500, flowShare: 1 }, moved = (mayGoOut: boolean, automatic: boolean, asked: number) => stepRods(startRods(), { release: false, draw: false, risesTooFast: false, holdsLead: false, automatic, onHold: false, asked, mayGoOut }, around, 1).rods.regulating[0]! - startWithdrawn
  expect(moved(true, false, 1)).toBeGreaterThan(0)
  expect(moved(true, true, 1)).toBeGreaterThan(0)
  expect([moved(false, false, 1), moved(false, true, 1)]).toEqual([0, 0])
  expect(moved(false, false, 0)).toBeLessThan(0)
})

test('feedwater left on after a trip: one leg is close to freezing within 21 minutes, while the mean of the lead looks safe', () => {
  // 7.75 kg/s of water at 170 °C becomes steam nearly as hot as the lead: 724 kJ/kg in, about 2,960 out at 400 °C and 3.2 more for each kelvin.
  const heldC = Array.from({ length: 8 }, () => 485)
  const side = leadSide((index, kgPerS, enteringC, seconds) => {
    const holds = 7_400 * leadHeatCapacity / seconds, carries = kgPerS * leadHeatCapacity
    return heldC[index] = (holds * heldC[index]! + carries * enteringC - 7.75 / 8 * (2_960 + 3.2 * (enteringC - 400) - 724)) / (holds + carries)
  })
  side.orders['CORE.tripOrder'] = true
  while (side.read('COLD.coldestLead') > 350) side.run(1)
  within(side.elapsed() / 60, 21, 6)
  expect(side.meanC()).toBeGreaterThan(385)
  expect(side.read('COLD.coldestLead')).toBe(side.state().lead.legC[0]!)
  expect(side.read('COLD.changePerHour')).toBeLessThan(0)
  expect(() => side.run(1_200)).toThrow('The lead behind steam generator 1 has cooled to')
})

test('saved and read back in the middle of a run-down and a trip, the lead side runs on as if it had never stopped', () => {
  const unbroken = leadSide(atPower), stop = (side: typeof unbroken) => Object.assign(side.orders, { 'LP3.run': false })
  stop(unbroken)
  unbroken.run(4)
  unbroken.orders['CORE.tripOrder'] = true
  unbroken.run(1)
  const reopened = leadSide(atPower, primarySchema.parse(JSON.parse(JSON.stringify(unbroken.state()))))
  stop(reopened)
  reopened.orders['CORE.tripOrder'] = true
  for (const side of [unbroken, reopened]) side.run(120)
  expect(reopened.state()).toEqual(unbroken.state())
})

test('pumps lost and no trip: the calculation ends in words once fuel rods would fail', () => {
  const side = leadSide(atPower)
  for (let unit = 1; unit <= 8; unit++) side.orders[`LP${unit}.run`] = false
  side.orders['CORE.rodsAutomatic'] = false
  expect(() => side.run(120)).toThrow('The calculation holds for whole fuel rods and ends at 900 °C')
})
