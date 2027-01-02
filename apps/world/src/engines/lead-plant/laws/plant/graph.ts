import { component, connect, plantGraph, type PlantGraphSpec } from '../plant-kit.ts'
import { bothWays, lfrKinds } from './kinds.ts'
import { valueOf } from './values.ts'

// LFR-01 as a drawing shows it: one closed lead circuit, one closed water circuit, the sea, the air and the electrical
// supply. Eight steam generators and eight lead pumps are calculated one by one. Eight lanes cannot be drawn: the
// generators and their valves have a part for each pair, which the drawing shows; the two pumps of a pair stand side
// by side in the lead's way, and the drawing folds them into one symbol that counts those that run.

export const lfrGraphId = 'lfr-1.plant'
/** The step of the calculation; the rules are judged after each. */
export const stepMs = 100

export const pairs = ['A', 'B', 'C', 'D'] as const
export type Pair = typeof pairs[number]
/** The two units of a pair: 1 and 2 in A, up to 7 and 8 in D. */
export const unitsOf = (pair: Pair): readonly [number, number] => [pairs.indexOf(pair) * 2 + 1, pairs.indexOf(pair) * 2 + 2]
export const units = [1, 2, 3, 4, 5, 6, 7, 8] as const

const named = (shortLabel: string, more: Readonly<Record<string, unknown>> = {}) => ({ presentation: { shortLabel, ...more } })
const inPair = (pair: Pair, shortLabel: string, ordinal = pairs.indexOf(pair) + 1) => ({ loopId: pair, ordinal, presentation: { shortLabel } })
/** Whether a thermometer gives a reading: the first words are the reason an agent and a procedure get, the second stand beside the dash on a display. */
const measured = (on: string) => ({ on, off: 'no reading' })
const momentary = (shortLabel: string, ...paths: string[]) => named(shortLabel, { momentary: paths })

type Medium = 'lead' | 'water' | 'steam' | 'air' | 'generic'
const pipe = (id: string, from: string, to: string, medium: Medium, service: string, label: string, kgPerS: number, pair?: Pair) => connect(id, from, to, {
  connectionKind: 'fluidFlow', service, nominalFluid: medium, designPhase: medium === 'steam' ? 'steam' : medium === 'air' || medium === 'generic' ? 'gas' : 'liquid', solverModel: 'ownCalculation',
  physical: { nominalFlowKgPerS: kgPerS },
  ...(pair === undefined ? {} : { metadata: { loopId: pair } }),
  variables: [{ path: 'flowKgPerS' as never, label: `${label} flow`, kind: 'derived', discipline: 'hydraulic', writable: false, publish: 'telemetry', quantity: 'flowRate', unit: 'kg/s', initialValue: kgPerS, ...(medium === 'lead' || (medium === 'steam' && pair !== undefined) ? { limits: bothWays(kgPerS) } : {}) }],
})
const cable = (id: string, from: string, to: string) => connect(id, from, to, { connectionKind: 'electricalPower' })

const lead = valueOf('leadFlowKgPerS'), steam = valueOf('steamFlowKgPerS')
const quarterLead = lead / 4, quarterSteam = steam / 4
const heating = valueOf('topHeaterSteamKgPerS'), toTurbine = steam - heating
const condensate = valueOf('condensateFlowKgPerS'), air = valueOf('airFlowKgPerS'), dosed = valueOf('doserCount') * valueOf('doserLeadKgPerS')

/** Every reading and order of the unit is published: its displays, its recording and the rules see the same. What an instructor lets go wrong is marked as such, and kept from all of them but the rules. */
const published = (spec: Omit<Parameters<typeof plantGraph>[0], 'publishedVariables'>): PlantGraphSpec => plantGraph({ ...spec, publishedVariables: [
  ...spec.components.flatMap(({ id, kind }) => lfrKinds.get(kind)!.variables.map(({ path }) => `${id}.${path}`)),
  ...spec.connections.flatMap(({ id, variables }) => (variables ?? []).map(({ path }) => `${id}.${path}`)),
] })

export const lfrGraph = (): PlantGraphSpec => published({
  id: lfrGraphId,
  title: 'LFR-01 lead-cooled reactor plant',
  fixedStepMs: stepMs,
  components: [
    component('CORE', 'lfrCore', 'Reactor core', { thermalPowerMw: valueOf('thermalPowerMw') }, [], named('Reactor', { shortNames: { thermalPower: 'Reactor heat', outletTemperature: 'Core outlet, higher', inletTemperature: 'Core inlet', claddingTemperature: 'Hottest cladding', outletSpread: 'Hottest over mean', hottestOutlet: 'Hottest outlet', outletA: 'Core outlet A', outletB: 'Core outlet B', outletByAssemblies: 'By the assemblies', outletsDiffer: 'A and B differ by', outletAOff: 'A off by', outletBOff: 'B off by', flowResistance: 'Flow resistance', leadFlow: 'Lead flow', decayHeat: 'Decay heat', neutronPower: 'Neutron power', sourceRange: 'Low-range count', wideRange: 'Neutrons, wide', rodPosition: 'Rods withdrawn', rodsStillFor: 'Rods still for', startupRate: 'Start-up rate', outletChangePerHour: 'Outlet in an hour', minutesToOutletThermometer: 'Min to outlet changed', minutesToInletThermometer: 'Min to inlet changed' }, momentary: ['changeOutletThermometer', 'changeInletThermometer'], states: {
      measuredAtA: measured('Core outlet A gives a reading'), measuredAtB: measured('Core outlet B gives a reading'), measuredAtOutlet: measured('Core outlet gives a reading'), measuredAtBothOutlets: measured('Core outlet A and B give a reading'),
      measuredAtInlet: measured('Core inlet gives a reading'), measuredAtInletAndBottom: measured('Core inlet and bottom give a reading'),
    } })),
    component('RODS', 'lfrShutdownRods', 'Shutdown rods', { longestFallS: valueOf('shutdownRodFallS') }, [], named('Shutdown rods')),
    component('HOT', 'lfrPool', 'Hot lead pool', { massKg: valueOf('hotPoolMassKg') }, [], named('Hot pool')),
    component('COLD', 'lfrColdPool', 'Cold lead pool', { massKg: valueOf('coldPoolMassKg') }, [], named('Cold pool', { shortNames: { coldestLead: 'Coldest lead', bottomTemperature: 'Pool bottom', changePerHour: 'All lead, per hour', hottestLead: 'Hottest outside hot pool', heatToWater: 'Heat to water', heatSum: 'Heat gained', hoursToCold: 'Hours to too cold', hoursToHot: 'Hours to too hot', hoursToColdHeld: 'To too cold, held', hoursToHotHeld: 'To too hot, held' }, states: { measuredAtBottom: measured('Pool bottom gives a reading') } })),
    ...pairs.flatMap(pair => {
      const [first, second] = unitsOf(pair)
      return [
        component(`SG${pair}`, 'lfrSteamGeneratorPair', `Steam generators ${first} and ${second}`, {}, [], inPair(pair, `SG ${first}+${second}`)),
        component(`FV${pair}`, 'lfrValve', `Feedwater valves ${first} and ${second}`, {}, [], inPair(pair, `Feed ${first}+${second}`)),
        component(`SV${pair}`, 'lfrSteamValve', `Steam isolation valves ${first} and ${second}`, {}, [], inPair(pair, `Steam ${first}+${second}`)),
      ]
    }),
    ...units.flatMap(unit => [
      component(`SG${unit}`, 'lfrSteamGenerator', `Steam generator ${unit}`, { areaM2: valueOf('steamGeneratorAreaM2'), safetyValveMpa: valueOf('safetyValveMpa') }, [], named(`SG ${unit}`)),
      component(`LP${unit}`, 'lfrLeadPump', `Lead pump ${unit}`, { fullSpeedRpm: valueOf('leadPumpSpeedRpm'), halvingS: valueOf('leadPumpHalvingS') }, [], inPair(pairs[Math.floor((unit - 1) / 2)]!, `Lead pump ${unit}`, unit)),
    ]),
    component('HDR', 'lfrSteamHeader', 'Main steam header', {}, [], named('Main steam', { shortNames: { pressure: 'Steam pressure', minutesToSteamValve: 'Min to valve shut' }, momentary: ['freeSteamValve'] })),
    component('TCV', 'lfrSteamValve', 'Turbine control valves', {}, [], named('Turbine valves')),
    component('BYP', 'lfrSteamValve', 'Turbine bypass valves', { shareOfFullFlow: valueOf('bypassShare') }, [], named('Bypass')),
    component('TG', 'lfrTurbineGenerator', 'Turbine-generator', { grossPowerMw: valueOf('grossPowerMw'), fullSpeedRpm: valueOf('turbineSpeedRpm') }, [], named('Turbine', { momentary: ['trip'], states: { onLine: { on: 'ON LINE', off: 'OFF LINE' } }, shortNames: { electricPower: 'Turbine output' } })),
    component('COND', 'lfrCondenser', 'Condenser', { pressurePa: valueOf('condenserPressurePa') }, [], named('Condenser', { shortNames: { pressure: 'Condenser', minutesToIntake: 'Min to intake clear', makeUpLevel: 'Make-up tank', makeUpFlow: 'Make-up water', makeUpRuns: 'Make-up pump', makeUpFills: 'Tank fills', minutesToMakeUpPump: 'Min to make-up pump', minutesToMakeUpWater: 'Min to make-up water' }, momentary: ['clearIntake', 'mendMakeUpPump', 'fillMakeUpTank'] })),
    component('CP', 'lfrPumps', 'Condensate pumps', { count: 2 }, [], named('Condensate pumps', { shortNames: { minutesToPump: 'Min to pump mended' }, momentary: ['mendPump'] })),
    component('LPH', 'lfrHeater', 'Low-pressure heaters', {}, [], named('LP heaters')),
    component('DEA', 'lfrDeaerator', 'Deaerator', { pressureMpa: valueOf('deaeratorPressureMpa') }, [], named('Deaerator')),
    component('FP', 'lfrFeedPumps', 'Feedwater pumps', { count: 3 }, [], named('Feed pumps', { shortNames: { flow: 'Feedwater flow' } })),
    component('HPH', 'lfrHighPressureHeater', 'High-pressure heaters', {}, [], named('HP heaters')),
    component('TOP', 'lfrTopHeater', 'Top heater', { valveKgPerS: valueOf('topHeaterValveKgPerS') }, [], named('Top heater', { shortNames: { outletTemperature: 'Feedwater', steamFlow: 'Heating steam', drainToHeaters: 'Drain to HP heaters', steamValvePosition: 'Steam valve', shellPressure: 'Heater pressure' } })),
    component('FWH', 'lfrFeedwaterHeader', 'Feedwater header', {}, [], named('Feedwater')),
    component('SEA', 'lfrBoundary', 'Sea water intake', { temperatureC: valueOf('seaC') }, [], named('Sea')),
    component('SP', 'lfrSeaPumps', 'Sea water pumps', { count: 2 }, [], named('Sea pumps', { shortNames: { minutesToPump: 'Min to pump mended' }, momentary: ['mendPump'] })),
    component('OUTFALL', 'lfrDischarge', 'Sea water outfall', {}, [], named('Outfall')),
    component('AIR', 'lfrBoundary', 'Outside air', { temperatureC: valueOf('outsideAirC') }, [], named('Air')),
    component('DMP', 'lfrDampers', 'Air dampers', {}, [], named('Air dampers')),
    component('RVAC', 'lfrVesselCooling', 'Air cooling of the vessel', { mwAt420C: valueOf('airCoolingMwAt420C'), mwAt550C: valueOf('airCoolingMwAt550C') }, [], named('Vessel air cooling', { shortNames: { heat: 'Heat to the air', vesselTemperature: 'Vessel wall' } })),
    component('STACK', 'lfrDischarge', 'Air stack', {}, [], named('Stack')),
    component('VESSEL', 'lfrVesselAuxiliaries', 'Lead heating and cover gas', { heaterMw: valueOf('leadHeaterMw'), coverGasMpa: valueOf('coverGasMpa') }, [], named('Heating and gas', { shortNames: { heaterPower: 'Heaters', ringHeat: 'Heat to pool', bottomHeat: 'Heat to bottom', coverGasPressure: 'Gas pressure', gasTemperature: 'Gas', moisture: 'Moisture', hydrogen: 'Hydrogen', nitrogen: 'Nitrogen', argonSupply: 'Argon supply', argonVent: 'Gas vent', argonStore: 'Argon left', minutesToArgonSupply: 'Min to supply mended', minutesToBottles: 'Min to bottles changed', minutesToMoistureMeter: 'Min to meter changed' }, momentary: ['mendArgonSupply', 'changeBottles', 'changeMoistureMeter'] })),
    component('OX', 'lfrLeadOxygen', 'Oxygen in the lead', {}, [], named('Lead chemistry', { shortNames: { oxygen: 'Oxygen, goal is 1', shareOfLimit: 'Of slag limit', ...Object.fromEntries([1, 2, 3, 4].map(one => [`sensor${one}`, `Sensor ${one}`])), sensorsApart: 'Disagree', dosersOn: 'Dosers on', hoursSinceHydrogen: 'H since hydrogen', oxideLeft: 'Oxide left', slag: 'Loose slag', minutesToSeal: 'Min to seal mended', minutesToSensor: 'Min to sensor changed' }, momentary: ['mendSeal', 'changeSensor'] })),
    component('RT', 'lfrReliefTank', 'Relief tank of the vessel', { waterM3: valueOf('reliefWaterM3'), discOneMpa: valueOf('discOneMpa'), discTwoMpa: valueOf('discTwoMpa') }, [], named('Relief tank', { shortNames: { discOneBurst: 'Disc 1 burst', discTwoBurst: 'Disc 2 burst', temperature: 'Water', level: 'Level', pressure: 'Pressure' } })),
    component('GCB', 'lfrBreaker', 'Generator breaker', {}, [], momentary('Generator breaker', 'close', 'open')),
    component('GRID', 'lfrGrid', 'Grid connection', {}, [], named('Grid')),
    component('BUSA', 'lfrBus', 'Unit bus A', {}, [], named('Bus A')),
    component('BUSB', 'lfrBus', 'Unit bus B', {}, [], named('Bus B')),
    component('DGA', 'lfrDiesel', 'Diesel generator A', { ratedMw: valueOf('dieselMw') }, [], momentary('Diesel A', 'start', 'stop')),
    component('DGB', 'lfrDiesel', 'Diesel generator B', { ratedMw: valueOf('dieselMw') }, [], momentary('Diesel B', 'start', 'stop')),
    component('BATA', 'lfrBattery', 'Battery A', {}, [], named('Battery A')),
    component('BATB', 'lfrBattery', 'Battery B', {}, [], named('Battery B')),
    component('PROT', 'lfrProtection', 'Reactor protection', {}, [], momentary('Protection', 'manualTrip')),
  ],
  connections: [
    pipe('CORE-HOT', 'CORE.outlet', 'HOT.inlet', 'lead', 'lead', 'Lead leaving the core', lead),
    pipe('COLD-CORE', 'COLD.outlet', 'CORE.inlet', 'lead', 'lead', 'Lead entering the core', lead),
    ...pairs.flatMap(pair => [
      pipe(`HOT-SG${pair}`, 'HOT.outlet', `SG${pair}.leadInlet`, 'lead', 'lead', `Lead to steam generators ${pair}`, quarterLead, pair),
      ...unitsOf(pair).flatMap(unit => [
        pipe(`SG${pair}-LP${unit}`, `SG${pair}.leadOutlet`, `LP${unit}.inlet`, 'lead', 'lead', `Lead to pump ${unit}`, quarterLead / 2, pair),
        pipe(`LP${unit}-COLD`, `LP${unit}.outlet`, 'COLD.inlet', 'lead', 'lead', `Lead from pump ${unit}`, quarterLead / 2, pair),
      ]),
      pipe(`FWH-FV${pair}`, `FWH.outlet${pair}`, `FV${pair}.inlet`, 'water', 'feedwater', `Feedwater to valves ${pair}`, quarterSteam, pair),
      pipe(`FV${pair}-SG${pair}`, `FV${pair}.outlet`, `SG${pair}.feedwaterInlet`, 'water', 'feedwater', `Feedwater ${pair}`, quarterSteam, pair),
      pipe(`SG${pair}-SV${pair}`, `SG${pair}.steamOutlet`, `SV${pair}.inlet`, 'steam', 'steam', `Steam ${pair}`, quarterSteam, pair),
      pipe(`SV${pair}-HDR`, `SV${pair}.outlet`, `HDR.inlet${pair}`, 'steam', 'steam', `Steam from ${pair} to the header`, quarterSteam, pair),
    ]),
    pipe('HDR-TCV', 'HDR.outlet', 'TCV.inlet', 'steam', 'steam', 'Steam to the turbine valves', toTurbine),
    pipe('TCV-TG', 'TCV.outlet', 'TG.steamInlet', 'steam', 'steam', 'Steam to the turbine', toTurbine),
    pipe('TG-COND', 'TG.exhaust', 'COND.steamInlet', 'steam', 'steam', 'Turbine exhaust', condensate),
    pipe('HDR-BYP', 'HDR.outlet', 'BYP.inlet', 'steam', 'steam', 'Steam to the bypass', steam * valueOf('bypassShare')),
    pipe('BYP-COND', 'BYP.outlet', 'COND.steamInlet', 'steam', 'steam', 'Bypass steam', steam * valueOf('bypassShare')),
    pipe('HDR-TOP', 'HDR.outlet', 'TOP.steamInlet', 'steam', 'steam', 'Heating steam', heating),
    pipe('TOP-HPH', 'TOP.drain', 'HPH.drain', 'water', 'feedwater', 'Top heater drain', heating),
    pipe('COND-CP', 'COND.condensateOutlet', 'CP.inlet', 'water', 'feedwater', 'Condensate', condensate),
    pipe('CP-LPH', 'CP.outlet', 'LPH.inlet', 'water', 'feedwater', 'Condensate to the heaters', condensate),
    pipe('LPH-DEA', 'LPH.outlet', 'DEA.inlet', 'water', 'feedwater', 'Condensate to the deaerator', condensate),
    pipe('DEA-FP', 'DEA.outlet', 'FP.inlet', 'water', 'feedwater', 'Water to the feedwater pumps', steam),
    pipe('FP-HPH', 'FP.outlet', 'HPH.inlet', 'water', 'feedwater', 'Feedwater to the heaters', steam),
    pipe('HPH-TOP', 'HPH.outlet', 'TOP.waterInlet', 'water', 'feedwater', 'Feedwater to the top heater', steam),
    pipe('TOP-FWH', 'TOP.waterOutlet', 'FWH.inlet', 'water', 'feedwater', 'Hot feedwater', steam),
    pipe('SEA-SP', 'SEA.outlet', 'SP.inlet', 'water', 'seaWater', 'Sea water', valueOf('seaFlowKgPerS')),
    pipe('SP-COND', 'SP.outlet', 'COND.seaInlet', 'water', 'seaWater', 'Sea water to the condenser', valueOf('seaFlowKgPerS')),
    pipe('COND-OUTFALL', 'COND.seaOutlet', 'OUTFALL.inlet', 'water', 'seaWater', 'Sea water back', valueOf('seaFlowKgPerS')),
    // What keeps the lead and the gas over it in order. Argon is no fluid of the plant kit's own, so it goes by the general one.
    pipe('COLD-OX', 'COLD.toDosers', 'OX.leadInlet', 'lead', 'lead', 'Lead to the oxygen dosers', dosed),
    pipe('OX-COLD', 'OX.leadOutlet', 'COLD.fromDosers', 'lead', 'lead', 'Lead from the oxygen dosers', dosed),
    pipe('VESSEL-HOT', 'VESSEL.argon', 'HOT.argon', 'generic', 'argon', 'Argon to the vessel', valueOf('argonSupplyGPerS') / 1_000),
    pipe('HOT-RT', 'HOT.relief', 'RT.inlet', 'generic', 'argon', 'Gas to the relief tank', valueOf('unitBlowdownKgPerS')),
    pipe('AIR-DMP', 'AIR.outlet', 'DMP.inlet', 'air', 'air', 'Air to the dampers', air),
    pipe('DMP-RVAC', 'DMP.outlet', 'RVAC.inlet', 'air', 'air', 'Air to the vessel', air),
    pipe('RVAC-STACK', 'RVAC.outlet', 'STACK.inlet', 'air', 'air', 'Air to the stack', air),
    cable('TG-GCB', 'TG.power', 'GCB.inlet'),
    cable('GCB-GRID', 'GCB.outlet', 'GRID.outlet'),
    cable('GRID-BUSA', 'GRID.outlet', 'BUSA.supply'),
    cable('GRID-BUSB', 'GRID.outlet', 'BUSB.supply'),
    cable('DGA-BUSA', 'DGA.outlet', 'BUSA.reserve'),
    cable('DGB-BUSB', 'DGB.outlet', 'BUSB.reserve'),
    cable('BUSA-BATA', 'BUSA.outlet', 'BATA.supply'),
    cable('BUSB-BATB', 'BUSB.outlet', 'BATB.supply'),
  ],
})
