import { describe, expect, test } from 'bun:test'
import { compileProcessPlant } from '../src/plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition, processPlantDefinitionCatalog } from '../src/plugins/process-plant/plant-definitions.ts'
import { createProcessPlantRuntime } from '../src/plugins/process-plant/runtime/runtime.ts'
import type { VariablePath } from '../src/plugins/process-plant/graph/index.ts'
import { saturationTemperatureCFromPressureMPa } from '../src/plugins/process-plant/runtime/thermophysics.ts'
import { steamGeneratorFeedToSteamEnthalpyMjPerKg } from '../src/plugins/process-plant/steam-generator-operating-level.ts'
import { guardPlantTests, PLANT_HANG_GUARD_MS } from './plant-hang-guard.ts'

guardPlantTests()

describe('authoritative PWR full-power operating point', () => {
  test('saturation temperature agrees with the IAPWS region 4 verification points', () => {
    for (const [pressure, kelvin] of [[0.1, 372.755919], [1, 453.035632], [10, 584.149488]]) {
      expect(saturationTemperatureCFromPressureMPa(pressure!) + 273.15).toBeCloseTo(kelvin!, 6)
    }
  })
  for (const loopCount of [2, 3, 4, 5, 6]) {
    test(`resolves real initialized power and all ${loopCount} steam generators`, () => {
      const system = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'test:plant', loopCount }))
      const runtime = createProcessPlantRuntime({ system })
      const read = (path: string) => Number(runtime.readVariable(path as VariablePath))
      // The steam generators carry the core's 3,400 MW and the reactor coolant
      // pumps' heat; the generator turns it into power at 34% gross.
      const pumpHeat = read('core.pumpHeatMw')
      const steamGeneratorHeat = 3400 + pumpHeat
      const ratedElectric = steamGeneratorHeat * 0.34
      expect(pumpHeat).toBeGreaterThan(15)
      expect(pumpHeat).toBeLessThan(25)
      expect(read('core.powerMw')).toBe(3400)
      expect(read('core.totalThermalPowerMw')).toBe(3400)
      expect(read('turbine.electricMw')).toBeCloseTo(ratedElectric, 8)
      expect(read('turbine.loadFraction')).toBe(1)
      // The loops start full at the operating point's temperatures, so they hold their nominal inventory.
      const initialInventory = read('vessel.primaryCoolantInventoryKg')
      expect(initialInventory / Number((system.sourceGraph.components.find(component => component.id === 'vessel')!.parameters as Record<string, unknown>).nominalPrimaryCoolantInventoryKg)).toBeCloseTo(1, 6)
      // Each generator boils its share at its feedwater-to-steam enthalpy rise: saturated steam at 6.9 MPa
      // (2,774 kJ/kg) less 227 °C feedwater (977 kJ/kg), 1.80 MJ/kg, so the plant makes about 1,900 kg/s
      // of steam whatever its loop count, as a 3,411 MWt four-loop plant does.
      let steamFlow = 0
      for (const component of system.sourceGraph.components.filter(component => component.kind === 'steamGenerator')) {
        const enthalpyRise = steamGeneratorFeedToSteamEnthalpyMjPerKg(component.parameters as Record<string, unknown>)
        expect(enthalpyRise).toBeCloseTo(1.797, 3)
        expect(read(`${component.id}.steamFlowKgPerS`)).toBeCloseTo(steamGeneratorHeat / enthalpyRise / loopCount, 8)
        steamFlow += read(`${component.id}.steamFlowKgPerS`)
      }
      // Zero-time link propagation must precede the buoyancy solve. A pipe's
      // construction temperature must not create a spurious startup flow ramp.
      expect(read('rcs-hot-leg-a.flowKgPerS')).toBeCloseTo(17_000 / loopCount, 6)
      const initialMetalTemperature = read('sgA.tubeMetalTemperatureC')
      expect(runtime.elapsedMs()).toBe(0)
      expect(steamFlow).toBeGreaterThan(1_890)
      expect(steamFlow).toBeLessThan(1_910)
      runtime.tick(100)
      expect(read('core.temperatureFeedbackPcm')).toBeCloseTo(0, 6)
      expect(read('core.powerMw')).toBeCloseTo(3400, 6)
      expect(read('sgA.heatTransferMw')).toBeCloseTo(steamGeneratorHeat / loopCount, 4)
      expect(read('sgA.tubeMetalTemperatureC')).toBeCloseTo(initialMetalTemperature, 6)
      expect(read('vessel.primaryCoolantInventoryKg')).toBeCloseTo(initialInventory, 6)
      expect(runtime.readVariable('safetyBusA.energized' as VariablePath)).toBe(true)
      for (let step = 1; step < 600; step++) runtime.tick(100)
      // Normal CVCS heat exchange is a small transient, not a 15–50% collapse.
      expect(read('turbine.electricMw')).toBeGreaterThan(ratedElectric * 0.97)
      expect(read('turbine.electricMw')).toBeLessThanOrEqual(ratedElectric + 1)
      // The loops hold the inventory they started with: charging matches letdown.
      expect(read('vessel.primaryCoolantInventoryKg') / initialInventory).toBeCloseTo(1, 3)
      // The operating point initializes real state; it must never clamp power. The trip breakers drop the rods.
      runtime.writeCommand({ type: 'setVariable', path: 'reactorTripBreakerA.closed' as VariablePath, value: false })
      runtime.writeCommand({ type: 'setVariable', path: 'reactorTripBreakerB.closed' as VariablePath, value: false })
      runtime.writeCommand({ type: 'setVariable', path: 'core.rodInsertionFraction' as VariablePath, value: 1 })
      for (let step = 0; step < 150; step++) runtime.tick(100)
      expect(read('core.powerMw')).toBeLessThan(340)
    })
  }

  test('sparse explicit overrides merge with point defaults and are validated', () => {
    const definition = createPwrReferencePlantDefinition({
      id: 'test:custom',
      parameterOverrides: { core: { ratedPowerMw: 3000 }, turbine: { initialLoadFraction: 0.7 } },
    })
    const runtime = createProcessPlantRuntime({ system: compileProcessPlant(definition) })
    expect(runtime.readVariable('core.powerMw' as VariablePath)).toBe(3000)
    expect(runtime.readVariable('turbine.loadFraction' as VariablePath)).toBe(0.7)
    expect(() => compileProcessPlant(createPwrReferencePlantDefinition({ id: 'bad', parameterOverrides: { core: { initialPowerFraction: 2 } } }))).toThrow()
    expect(() => compileProcessPlant(createPwrReferencePlantDefinition({ id: 'bad', parameterOverrides: { missing: {} } }))).toThrow('unknown component')
    expect(processPlantDefinitionCatalog().operatingPoints[0]?.description).toContain('100%')
  })

  test('full-power sizing supplies every shared-source consumer while explicit undersizing remains a real constraint', () => {
    const definition = createPwrReferencePlantDefinition({ id: 'test:shared-water' })
    const system = compileProcessPlant(definition)
    const source = system.graph.components.find(component => component.id === 'ultimateHeatSink')!
    const capacity = Number((source.parameters as Record<string, unknown>).maxOutletFlowKgPerS)
    const runtime = createProcessPlantRuntime({ system })
    runtime.tick(5_000)
    const outlets = system.graph.links.filter(link => link.fromComponentIndex === source.index && link.kind === 'fluidFlow')
    expect(new Set(outlets.map(link => String(link.service)))).toEqual(new Set(['coolingWater', 'serviceWater']))
    let total = 0
    for (const outlet of outlets) {
      const pump = system.graph.components[outlet.toComponentIndex]!
      const delivered = Number(runtime.readVariable(`${outlet.id}.flowKgPerS` as VariablePath))
      expect(delivered).toBeGreaterThan(0)
      // At an unconstrained source, the small service-water branches may not
      // steal an equal share from the much larger condenser cooling branch.
      expect(delivered).toBeCloseTo(Number(runtime.readVariable(`${pump.id}.flowKgPerS` as VariablePath)), 6)
      total += delivered
    }
    expect(total).toBeLessThanOrEqual(capacity)
    const limitedSystem = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'test:undersized-water',
      parameterOverrides: { ultimateHeatSink: { maxOutletFlowKgPerS: 500 } },
    }))
    const limited = createProcessPlantRuntime({ system: limitedSystem })
    limited.tick(5_000)
    const delivered = outlets.reduce((sum, outlet) => sum + Number(limited.readVariable(`${outlet.id}.flowKgPerS` as VariablePath)), 0)
    expect(delivered).toBeLessThanOrEqual(500)
    expect((limitedSystem.graph.components.find(component => component.id === source.id)!.parameters as Record<string, unknown>).maxOutletFlowKgPerS).toBe(500)
    expect(Number(limited.readVariable('condenser.coolingWaterFlowKgPerS' as VariablePath)))
      .toBeLessThan(Number(runtime.readVariable('condenser.coolingWaterFlowKgPerS' as VariablePath)))
  })

  test('restore retains actual progressed state instead of reapplying the operating point', () => {
    const system = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'test:restore' }))
    const runtime = createProcessPlantRuntime({ system })
    runtime.tick(1000)
    const checkpoint = runtime.checkpoint()
    const restored = createProcessPlantRuntime({ system, restoredCheckpoint: checkpoint })
    expect(restored.snapshot()).toEqual(runtime.snapshot())
  })

  // This executes 6,000 real solver steps; the shared CI runner can take more
  // than Bun's five-second default. It is a correctness test, not a CPU benchmark.
  test('full-power balance stays bounded through ten minutes without forcing output', () => {
    const runtime = createProcessPlantRuntime({ system: compileProcessPlant(createPwrReferencePlantDefinition({ id: 'test:steady' })) })
    const ratedElectric = Number(runtime.readVariable('turbine.electricMw' as VariablePath))
    const initialInventory = Number(runtime.readVariable('vessel.primaryCoolantInventoryKg' as VariablePath))
    for (let step = 0; step < 6000; step++) {
      runtime.tick(100)
      if (step % 600 === 599) {
        expect(Number(runtime.readVariable('turbine.electricMw' as VariablePath))).toBeGreaterThan(ratedElectric * 0.97)
        expect(Number(runtime.readVariable('turbine.electricMw' as VariablePath))).toBeLessThanOrEqual(ratedElectric + 1)
        expect(Number(runtime.readVariable('vessel.primaryCoolantInventoryKg' as VariablePath)) / initialInventory).toBeCloseTo(1, 3)
      }
    }
  }, PLANT_HANG_GUARD_MS)
})
