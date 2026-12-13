import { describe, expect, test } from 'bun:test'
import type { SimulationRunId } from '../src/core/model/index.ts'
import {
  compileProcessPlant,
  createProcessPlantProtectionRunner,
  createProcessPlantRuntime,
  createPwrReferencePlantDefinition,
  type VariablePath,
} from '../src/packs/process-plant/index.ts'
import { reactorNeutronics } from '../src/packs/process-plant/graph/reactor-component-definitions.ts'
import { reactorKineticsPowerStep } from '../src/packs/process-plant/runtime/physics.ts'
import { resolveProcessPlantSignalBinding } from '../src/packs/process-plant/signals.ts'
import { guardPlantTests, PLANT_HANG_GUARD_MS } from './plant-hang-guard.ts'

guardPlantTests()

// The four-loop reference PWR tripped from steady full power, against what a
// Westinghouse-type four-loop plant does: the power drops promptly as the rods
// fall, then falls on the longest-lived delayed-neutron group's period, about
// -80 s (-1/3 decade a minute); decay heat follows the measured curve; the
// source range comes back on below P-6 some 10 to 20 minutes after the trip.

const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'plant:post-trip-neutronics', loopCount: 4 }))
const core = plant.graph.components[plant.graph.componentIndexById.get('core' as never)!]!
const ratedPowerMw = 3_400

/** The decay heat of U-235 after a long time at power, seconds after shutdown and MeV a fission: J. L. Yarnell and
 * P. J. Bendt, Los Alamos LA-UR-77-1758 (1977), the table's infinite irradiation, measured to 1 to 4 %. */
const measuredDecayHeatMev: ReadonlyArray<readonly [number, number]> = [
  [10, 9.65], [20, 8.48], [30, 7.882], [60, 6.904], [100, 6.212], [200, 5.384], [400, 4.673], [600, 4.28], [1_000, 3.789], [1_200, 3.614],
  [1_800, 3.229], [2_500, 2.925], [3_500, 2.641], [5_000, 2.36], [7_000, 2.135], [10_000, 1.912], [20_000, 1.552], [30_000, 1.375], [62_183, 1.105], [100_000, 0.971],
]
/** The same as a share of full power, at the 200 MeV a fission gives a core. */
const measuredDecayHeatFraction = (seconds: number): number => measuredDecayHeatMev.find(([at]) => at === seconds)![1] / 200

const started = () => {
  const runtime = createProcessPlantRuntime({ system: plant })
  const protection = createProcessPlantProtectionRunner({ system: plant, protection: plant.automation })
  const read = (path: string): number => Number(runtime.readVariable(path as VariablePath))
  const tag = (tagId: string): unknown => runtime.readVariable(resolveProcessPlantSignalBinding(plant.graph, { tagId: tagId as never }).path)
  const run = (seconds: number, each?: (second: number) => void): void => {
    for (let second = 1; second <= seconds; second++) {
      runtime.tick(1_000)
      protection.evaluate({ runtime, elapsedMs: runtime.elapsedMs(), simulationRunId: 'run-post-trip-neutronics' as SimulationRunId, sourceRuntimeId: 'process-plant.local' })
      each?.(second)
    }
  }
  return { runtime, read, tag, run }
}

// One trip from full power, held for 20 minutes and sampled each second; the tests below read it.
let tripTrajectory: { readonly before: { readonly powerMw: number }; readonly samples: ReadonlyArray<Readonly<Record<string, number | boolean>>> } | null = null
const tripped = () => {
  if (tripTrajectory !== null) return tripTrajectory
  const plantRun = started()
  plantRun.run(60)
  const before = { powerMw: plantRun.read('core.powerMw') }
  // A manual trip: both trip breakers open and the rod control drives in, as every protection trip does.
  plantRun.runtime.writeCommand({ type: 'setVariable', path: 'reactorTripBreakerA.closed' as VariablePath, value: false })
  plantRun.runtime.writeCommand({ type: 'setVariable', path: 'reactorTripBreakerB.closed' as VariablePath, value: false })
  plantRun.runtime.writeCommand({ type: 'setVariable', path: 'core.rodInsertionFraction' as VariablePath, value: 1 })
  const samples: Array<Record<string, number | boolean>> = []
  plantRun.run(1_200, second => samples.push({
    second,
    powerMw: plantRun.read('core.powerMw'),
    decayHeatMw: plantRun.read('core.decayHeatMw'),
    reactivityPcm: plantRun.read('core.reactivityPcm'),
    powerRange: plantRun.read('core.powerRangePercent'),
    intermediateRange: plantRun.read('core.intermediateRangeCurrentAmps'),
    startupRate: Number(plantRun.tag('NIS-IR-SUR')),
    p6: plantRun.tag('P-6') as boolean,
    p10: plantRun.tag('P-10') as boolean,
    highVoltage: plantRun.tag('NIS-SR-HV') as boolean,
    sourceRange: Number(plantRun.tag('NIS-SR')),
    rodPosition: Number(plantRun.tag('ROD-POS-IND')),
    rodBottom: plantRun.tag('ROD-BOTTOM') as boolean,
    rodSteps: Number(plantRun.tag('ROD-STEPS')),
    ...Object.fromEntries(['SA', 'SB', 'SC', 'SD', 'A', 'B', 'C', 'D'].map(bank => [`bank${bank}`, Number(plantRun.tag(`ROD-BANK-${bank}`))])),
  }))
  tripTrajectory = { before, samples }
  return tripTrajectory
}
const at = (second: number) => tripped().samples[second - 1]!

describe('at steady full power', () => {
  test('the critical operating point starts without a neutron-power transient and instruments follow actual heat feedback', () => {
    const plantRun = started()
    const { read, tag } = plantRun
    expect(read('core.powerMw')).toBe(ratedPowerMw)
    expect(read('core.reactivityPcm')).toBe(0)
    expect(read('deltaTChannelA.deltaTC')).toBeCloseTo(35.54, 2)
    expect(read('deltaTChannelA.overtemperatureSetpointC')).toBeCloseTo(41.84, 2)
    expect(read('deltaTChannelA.overpowerSetpointC')).toBeCloseTo(38.88, 2)
    plantRun.run(60)
    // Normal charging/letdown exchanges real enthalpy with the primary loop.
    // Its small temperature feedback must reach neutronics and the instruments,
    // rather than being clamped back to the nominal full-power number.
    expect(Number(tag('NIS-PR-AVG'))).toBeCloseTo(read('core.powerMw') / ratedPowerMw * 100, 8)
    expect(Number(tag('NIS-IR'))).toBeCloseTo(read('core.powerMw') / ratedPowerMw * 5e-4, 10)
    expect(read('core.totalThermalPowerMw')).toBeCloseTo(read('core.powerMw'), 1)
    // Decay heat holds its 6.5 % share of fission power; each precursor group sustains the power it has.
    expect(read('core.decayHeatMw') / read('core.powerMw')).toBeCloseTo(0.065, 5)
    for (let group = 1; group <= 6; group++) expect(read(`core.delayedNeutronGroup${group}PowerMw`)).toBeCloseTo(read('core.powerMw'), 1)
    // The protection channels follow their actual loop temperatures, with
    // positive OT/OP margins; the Tavg-program bound below remains independent.
    // Link transport is refreshed after the channel's substep sample. Compare
    // at its displayed temperature precision, not an impossible simultaneous
    // floating-point identity across those two integration phases.
    expect(read('deltaTChannelA.deltaTC')).toBeCloseTo(read('rcs-hot-leg-a.temperatureC') - read('rcs-cold-leg-a.temperatureC'), 2)
    expect(read('deltaTChannelA.overtemperatureSetpointC')).toBeGreaterThan(read('deltaTChannelA.deltaTC'))
    expect(read('deltaTChannelA.overpowerSetpointC')).toBeGreaterThan(read('deltaTChannelA.deltaTC'))
    // The instruments: power range at 100 %, the intermediate range high and steady, both permissives in, the source range off.
    expect(Number(tag('NIS-PR-AVG'))).toBeCloseTo(100, 2)
    expect(Number(tag('NIS-IR'))).toBeCloseTo(5e-4, 6)
    expect(Number(tag('NIS-IR-SUR'))).toBeCloseTo(0, 3)
    expect(tag('P-6')).toBe(true)
    expect(tag('P-10')).toBe(true)
    expect(tag('NIS-SR-HV')).toBe(false)
    expect(tag('NIS-SR')).toBe(0)
    // The rods stand where rod control holds them, off the bottom: in the overlap program control bank D 220 steps
    // out at the critical insertion, the other control banks and the shutdown banks full out at 228.
    expect(Number(tag('ROD-POS-IND'))).toBeCloseTo(Number(tag('ROD-POS-AVG')), 6)
    expect(tag('ROD-BOTTOM')).toBe(false)
    expect(Number(tag('ROD-STEPS'))).toBeCloseTo((1 - 0.15) * 228, 6)
    expect(['SA', 'SB', 'SC', 'SD', 'A', 'B', 'C', 'D'].map(bank => Math.round(Number(tag(`ROD-BANK-${bank}`))))).toEqual([228, 228, 228, 228, 228, 228, 228, 220])
    // Tavg sits on its program: Tref at full load.
    expect(Number(tag('TREF'))).toBeCloseTo(305.7, 1)
    expect(Math.abs(Number(tag('TAVG-TREF')))).toBeLessThan(0.1)
  })
})

describe('a reactor trip from full power', () => {
  test('the rod position indication follows the rods down and reads them on the bottom within their drop time', () => {
    const { scram } = reactorNeutronics(core)
    // A second after the trip signal the rods are on their way; by the drop time's end they are on the bottom, and stay.
    expect(at(1).rodPosition as number).toBeGreaterThan(0.15)
    expect(at(1).rodPosition as number).toBeLessThan(scram.rodBottomInsertionFraction)
    expect(at(1).rodBottom).toBe(false)
    expect(at(Math.ceil(scram.insertionTimeS)).rodBottom).toBe(true)
    expect(at(Math.ceil(scram.insertionTimeS)).rodPosition as number).toBeCloseTo(1, 6)
    expect(at(600).rodBottom).toBe(true)
    // Every bank falls with the indication, each the share of its height the rods fall by: all on the bottom together.
    const banks = ['SA', 'SB', 'SC', 'SD', 'A', 'B', 'C', 'D'].map(bank => `bank${bank}`)
    // A second in, every bank is on its way, the shutdown banks level with one another and above the average rod.
    for (const bank of banks) expect(at(1)[bank] as number).toBeLessThan(228)
    for (const bank of ['bankSB', 'bankSC', 'bankSD']) expect(at(1)[bank]).toBe(at(1).bankSA)
    expect(at(1).bankSA as number).toBeGreaterThan(at(1).rodSteps as number)
    for (const bank of banks) expect(at(Math.ceil(scram.insertionTimeS))[bank]).toBe(0)
    for (const bank of banks) expect(at(600)[bank]).toBe(0)
  })

  test('drops power promptly as the rods fall, then settles on a -1/3 decade a minute period', () => {
    const { before } = tripped()
    // The rods insert their 4,000 pcm scram worth in their 2.7 s drop time.
    expect(at(3).reactivityPcm as number).toBeCloseTo(-4_000, 0)
    // The prompt drop: within seconds the power falls to the share the delayed neutrons sustain, beta / (beta - rho).
    expect(at(5).powerMw as number).toBeLessThan(before.powerMw * 0.1)
    expect(at(5).powerMw as number).toBeGreaterThan(before.powerMw * 0.03)
    // 93 s after the trip: some 0.2 to 0.5 % power, the intermediate range about 1e-6 A, the source range still off.
    expect(at(93).powerRange as number).toBeGreaterThan(0.2)
    expect(at(93).powerRange as number).toBeLessThan(0.5)
    expect(at(93).intermediateRange as number).toBeGreaterThan(1e-6)
    expect(at(93).intermediateRange as number).toBeLessThan(5e-6)
    expect(at(93).highVoltage).toBe(false)
    // From five minutes on, the longest-lived group sets the period: about -80 s, -1/3 decade a minute.
    const periodS = (600 - 300) / Math.log((at(600).powerMw as number) / (at(300).powerMw as number))
    expect(periodS).toBeLessThan(-75)
    expect(periodS).toBeGreaterThan(-90)
    for (const second of [300, 450, 600]) {
      expect(at(second).startupRate as number).toBeGreaterThan(-0.35)
      expect(at(second).startupRate as number).toBeLessThan(-0.3)
    }
    // The meter pins at the bottom of its -0.5 DPM span through the prompt drop, and never reads a rise.
    expect(at(2).startupRate).toBe(-0.5)
    expect(Math.max(...tripped().samples.map(sample => sample.startupRate as number))).toBeLessThanOrEqual(0)
  }, PLANT_HANG_GUARD_MS) // The trip is held for 20 minutes, the same watchdog as the runtime's long trajectories.

  test('leaves decay heat on the measured curve', () => {
    // The fission power still falling in the first seconds adds its own share, a few percent at most.
    for (const second of [10, 30, 100, 400, 600, 1_200]) {
      const fraction = (at(second).decayHeatMw as number) / ratedPowerMw
      expect(fraction / measuredDecayHeatFraction(second)).toBeGreaterThan(0.98)
      expect(fraction / measuredDecayHeatFraction(second)).toBeLessThan(1.05)
    }
  }, PLANT_HANG_GUARD_MS)

  test('re-energizes the source range below P-6, some 10 to 20 minutes after the trip', () => {
    const { samples } = tripped()
    // P-10 clears within seconds of the trip; P-6 holds while the intermediate range reads above 1e-10 A.
    expect(samples.findIndex(sample => sample.p10 === false) + 1).toBeLessThan(10)
    const clearedAt = samples.findIndex(sample => sample.p6 === false) + 1
    expect(clearedAt).toBeGreaterThan(10 * 60)
    expect(clearedAt).toBeLessThan(20 * 60)
    for (const sample of samples) {
      expect(sample.highVoltage).toBe(!(sample.p6 as boolean))
      expect(sample.p6).toBe((sample.intermediateRange as number) >= 1e-10)
      if (!sample.highVoltage) expect(sample.sourceRange).toBe(0)
    }
    // It comes on overlapping the intermediate range, at the 2.5e4 cps a Westinghouse source range reads at P-6,
    // and counts down from there.
    expect(at(clearedAt).sourceRange as number).toBeGreaterThan(2e4)
    expect(at(clearedAt).sourceRange as number).toBeLessThanOrEqual(2.5e4 + 10)
    expect(at(1_200).sourceRange as number).toBeLessThan(at(clearedAt).sourceRange as number)
    expect(at(1_200).sourceRange as number).toBeGreaterThan(10)
  }, PLANT_HANG_GUARD_MS)
})

describe('the declared decay heat groups', () => {
  test('follow the measured decay heat of U-235 from 10 s to 28 hours, from 6.5 % at shutdown', () => {
    const groups = reactorNeutronics(core).decayHeatGroups
    const decayHeat = (seconds: number): number => groups.reduce((sum, group) => sum + group.fractionOfFissionPower * Math.exp(-seconds / group.timeConstantS), 0)
    expect(decayHeat(0)).toBeCloseTo(0.065, 6)
    for (const [seconds] of measuredDecayHeatMev) expect(Math.abs(decayHeat(seconds) / measuredDecayHeatFraction(seconds) - 1)).toBeLessThan(0.01)
  })
})

describe('the shut-down kinetics step', () => {
  test('is stable and consistent at any step length', () => {
    const { delayedNeutrons } = reactorNeutronics(core)
    const settle = (dtSeconds: number): number => {
      let powerMw = ratedPowerMw
      let precursorPowerMw: ReadonlyArray<number> = delayedNeutrons.groups.map(() => ratedPowerMw)
      for (let elapsed = 0; elapsed < 600 - 1e-9; elapsed += dtSeconds) {
        const step = reactorKineticsPowerStep({
          currentPowerMw: powerMw, ratedPowerMw, nominalCriticalPowerMw: ratedPowerMw, effectiveReactivityPcm: -4_000, dtSeconds,
          pcmPerEfoldPerSecond: 2_400, maxPowerRampFractionPerS: 0.18, maxPowerFraction: 1.2,
          delayedNeutronFraction: delayedNeutrons.fraction, delayedNeutronGroups: delayedNeutrons.groups, precursorPowerMw,
        })
        expect(step.powerMw).toBeGreaterThan(0)
        expect(step.powerMw).toBeLessThanOrEqual(powerMw)
        powerMw = step.powerMw
        precursorPowerMw = step.precursorPowerMw
      }
      return powerMw
    }
    // The World's 100 ms step against a hundredfold finer and a hundredfold coarser one.
    const reference = settle(0.001)
    expect(settle(0.1) / reference).toBeCloseTo(1, 1)
    expect(settle(10) / reference).toBeGreaterThan(0.5)
    expect(settle(10) / reference).toBeLessThan(2)
  })
})
