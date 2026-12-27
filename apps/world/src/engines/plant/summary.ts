// What a unit tells of itself as a whole: each variable of its four components that sum it up, read from the plant's own numbers.
import type { Data, Named } from '@leitbild/scenario'

type From = { number(path: string): number; yes(path: string): boolean; each(sort: string, local: string): readonly number[] }
const kelvin = (celsius: number): number => celsius + 273.15

export const SUMMARY: { readonly [definition: string]: { readonly [variable: string]: (from: From) => Data } } = {
  'plant/reactor': {
    power: from => from.number('core.totalThermalPowerMw'),
    tripped: from => !from.yes('reactorTripBreakerA.closedState') || !from.yes('reactorTripBreakerB.closedState'),
    pressure: from => from.number('pressurizer.pressureMPa'),
    level: from => from.number('pressurizer.levelPercent'),
    'average-temperature': from => kelvin(from.number('vessel.meanPrimaryCoolantTemperatureC')),
    subcooling: from => from.number('vessel.subcoolingMarginC'),
  },
  'plant/steam': {
    pressure: from => from.number('mainSteamHeader.mixedPressureMPa'),
    'lowest-level': from => Math.min(...from.each('steamGenerator', 'levelPercent')),
    feedwater: from => from.each('steamGenerator', 'feedwaterFlowKgPerS').reduce((sum, flow) => sum + flow, 0),
    'turbine-tripped': from => from.number('turbineStopValve.effectivePositionFraction') === 0,
    'electrical-power': from => from.number('turbine.electricMw'),
  },
  'plant/power': {
    'from-the-grid': from => from.yes('offsiteGrid.energized'),
    'safety-bus-a': from => from.yes('safetyBusA.energized'),
    'safety-bus-b': from => from.yes('safetyBusB.energized'),
    'diesel-a': from => from.yes('dieselGeneratorA.running'),
    'diesel-b': from => from.yes('dieselGeneratorB.running'),
  },
  'plant/safety': {
    'safety-injection': from => from.yes('safetyInjectionPumpA.runningState') || from.yes('safetyInjectionPumpB.runningState'),
    injected: from => from.number('vessel.safetyInjectionFlowKgPerS'),
    'containment-pressure': from => from.number('containment.pressureMPa'),
    'sump-level': from => from.number('containment.sumpLevelPercent'),
    'storage-tank-level': from => from.number('rwst.levelPercent'),
  },
}
export const summed = (definition: string, from: From): Named<Data> =>
  Object.fromEntries(Object.entries(SUMMARY[definition]!).map(([variable, read]) => { const x = read(from); return [variable, typeof x === 'number' ? +x.toPrecision(6) : x] }))
