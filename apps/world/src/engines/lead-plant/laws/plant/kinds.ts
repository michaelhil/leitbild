import { z } from 'zod'
import {
  aspect, defineComponent, fixedSemantics, variable,
  type ComponentDefinition, type ComponentKind, type ComponentSemantics, type ComponentVariableDescriptor, type PortDefinition, type ProcessQuantity, type ProcessUnit, type RatioMeasurand,
} from '../plant-kit.ts'
import { valueOf } from './values.ts'

// What LFR-01's equipment is: its connections, what can be read and worked on it, and what a drawing makes of it: its
// key values are those its symbol shows on the overview, the rest are in its detail. The
// calculation (sim/physics) gives every reading here its value and no other; an operator's command is read by it.

type Discipline = ComponentVariableDescriptor['discipline']
const reading = (path: string, label: string, quantity: ProcessQuantity, unit: ProcessUnit, discipline: Discipline, more: Partial<ComponentVariableDescriptor> = {}): ComponentVariableDescriptor =>
  variable({ path, label, quantity, unit, discipline, kind: 'derived', writable: false, publish: 'telemetry', ...more, })

/** Recorded, so that a display draws how it went. */
const kept = { kind: 'state' } as const
const temperature = (path: string, label: string, max = 900, more: Partial<ComponentVariableDescriptor> = {}) => reading(path, label, 'temperature', 'degC', 'thermal', { limits: { instrumentSpan: { min: 0, max } }, ...more })
const flow = (path: string, label: string, more: Partial<ComponentVariableDescriptor> = {}) => reading(path, label, 'flowRate', 'kg/s', 'hydraulic', more)
/**
 * What may turn round reads below zero then: lead through a stopped pump, and for moments steam from the header into a
 * generator that loses its heat, or heat from the sea into a condenser that has nothing to do. The range is wider than anything the calculation reaches before it ends by itself.
 */
export const bothWays = (full: number) => ({ hardRange: { min: -4 * full, max: 4 * full } })
const twoWayFlow = (path: string, label: string, fullKgPerS: number, more: Partial<ComponentVariableDescriptor> = {}) => reading(path, label, 'flowRate', 'kg/s', 'hydraulic', { limits: bothWays(fullKgPerS), ...more })
const allLead = valueOf('leadFlowKgPerS'), allSteam = valueOf('steamFlowKgPerS')
const pressure = (path: string, label: string, unit: 'MPa' | 'Pa' = 'MPa', more: Partial<ComponentVariableDescriptor> = {}) => reading(path, label, 'pressure', unit, 'hydraulic', more)
// A display writes megawatts without decimals, so what is a few megawatts or less is read in kilowatts.
const heat = (path: string, label: string, unit: 'MW' | 'kW' = 'MW') => reading(path, label, 'power', unit, 'thermal')
/** Of one part in so many of the plant. */
const heatToSteam = (parts: number) => reading('heat', 'Heat to the steam', 'power', 'MW', 'thermal', { limits: bothWays(valueOf('thermalPowerMw') / parts) })
const electric = (path: string, label: string, unit: 'MW' | 'kW' = 'MW') => reading(path, label, 'power', unit, 'electrical')
/** Heat that may go either way. */
const kilowatts = (path: string, label: string) => reading(path, label, 'power', 'kW', 'thermal', { limits: { hardRange: { min: -200_000, max: 200_000 } } })
const share = (path: string, label: string, measurand: RatioMeasurand) => reading(path, label, 'ratio', 'percent', 'hydraulic', { measurand })
const ofGoal = (path: string, label: string, more: Partial<ComponentVariableDescriptor> = {}) => reading(path, label, 'ratio', 'fraction', 'hydraulic', { measurand: 'level', limits: { hardRange: { min: 0, max: 1e6 } }, ...more })
const speed = (path: string, label: string) => reading(path, label, 'rotationalSpeed', 'rpm', 'hydraulic')
const state = (path: string, label: string) => reading(path, label, 'boolean', 'boolean', 'control', { kind: 'discrete' })
/** A pushbutton, a switch or a rule's order: on or off. */
const order = (path: string, label: string) => variable({ path, label, kind: 'control', discipline: 'control', writable: true, publish: 'telemetry', actuation: 'command', quantity: 'boolean', unit: 'boolean' })
/** What an instructor lets go wrong. No search shows it and no reading gives it, to a person or an AI agent: a crew finds it by what it does. */
const fault = (path: string, label: string) => variable({ path, label, kind: 'control', discipline: 'control', writable: true, publish: 'telemetry', actuation: 'faultInjection', quantity: 'boolean', unit: 'boolean' })
/** People sent out to a part (repairs.ts): the order that sends them, pressed once, and the minutes they still need. */
const sent = (path: string, label: string, left: string, until: string) => [order(path, label), reading(left, `Minutes until ${until}; 0: nobody is at it`, 'count', 'count', 'control')]
/** A number a person or a controller asks for. */
const demand = (path: string, label: string, quantity: ProcessQuantity, unit: ProcessUnit, range: { readonly min: number; readonly max: number }, measurand?: RatioMeasurand, discipline: Discipline = 'control') =>
  variable({ path, label, kind: 'control', discipline, writable: true, publish: 'telemetry', actuation: 'command', quantity, unit, limits: { hardRange: range }, ...(measurand === undefined ? {} : { measurand }) })

type Ports = Readonly<Record<string, PortDefinition>>
const into = (circuit: string, kind: PortDefinition['kind'] = 'hydraulicThermal'): PortDefinition => ({ kind, direction: 'in', circuit })
const outOf = (circuit: string, kind: PortDefinition['kind'] = 'hydraulicThermal'): PortDefinition => ({ kind, direction: 'out', circuit })
const through = (kind: PortDefinition['kind'] = 'hydraulicThermal'): Ports => ({ inlet: into('through', kind), outlet: outOf('through', kind) })
const wired: Ports = { inlet: into('through', 'electricalAc'), outlet: outOf('through', 'electricalAc') }

/** What a part is built to: its own numbers, which the calculation reads and the plant's identity covers. */
const dutySchema = z.record(z.string(), z.number().finite())

const kind = (id: string, label: string, ports: Ports, variables: ReadonlyArray<ComponentVariableDescriptor>, semantics: Partial<ComponentSemantics> = {}): ComponentDefinition =>
  defineComponent({ kind: id as ComponentKind, label, ports, parametersSchema: dutySchema, variables, semantics: fixedSemantics(semantics) })

const runs = aspect('running', { variable: 'speed', reading: 'aboveZero' })
const opens = aspect('position', { variable: 'position', reading: 'value' })
const live = aspect('energized', { variable: 'energized', reading: 'true' })

export const lfrKinds: ReadonlyMap<ComponentKind, ComponentDefinition> = new Map([
  // Lead circuit.
  kind('lfrCore', 'Reactor core', { inlet: into('lead'), outlet: outOf('lead') }, [
    heat('thermalPower', 'Reactor heat'),
    reading('neutronPower', 'Neutron power', 'power', 'percent', 'nuclear', { limits: { instrumentSpan: { min: 0, max: 150 } } }),
    // It stands at its end, a million, from a three-millionth of full power on.
    reading('sourceRange', 'Low-range neutron count rate', 'countRate', 'cps', 'nuclear', kept),
    // From the source to full power, written in powers of ten: between the counters and the power reading nothing else shows it.
    reading('wideRange', 'Neutron power, wide range', 'power', 'percent', 'nuclear', { ...kept, limits: { instrumentSpan: { min: 1e-10, max: 200 } } }),
    reading('startupRate', 'Start-up rate, tenfold a minute', 'startupRate', 'DPM', 'nuclear', { ...kept, limits: { instrumentSpan: { min: -1, max: 5 } } }),
    heat('decayHeat', 'Decay heat', 'kW'),
    temperature('inletTemperature', 'Core inlet lead temperature', 900, kept),
    /** With the thermometer at the bottom of the pool: two in one and the same lead. The cold pool, where that lead comes from, says which is right. */
    temperature('inletsDiffer', 'Core inlet and bottom of the pool, how far they differ', 900, kept), temperature('inletOffPool', 'Core inlet, how far from the cold pool', 900, kept),
    reading('outletChangePerHour', 'Core outlet lead, change in an hour at the rate of the last minutes', 'temperatureDelta', 'degC', 'thermal', kept),
    /** The higher of the two thermometers: protection goes by it, and so does the picture. */
    temperature('outletTemperature', 'Core outlet lead temperature, the higher of A and B', 900, kept),
    temperature('outletA', 'Core outlet A', 900, kept), temperature('outletB', 'Core outlet B', 900, kept),
    /** The mean of the assemblies' own thermometers: no controller follows it, and no fault of A or B touches it. */
    temperature('outletByAssemblies', 'Core outlet lead, by the assemblies', 900, kept),
    temperature('outletsDiffer', 'Core outlet, how far A and B differ', 900, kept),
    // So that nobody subtracts while time runs, and a check can tell the right one from the wrong one.
    temperature('outletAOff', 'Thermometer A, how far from the assemblies', 900, kept), temperature('outletBOff', 'Thermometer B, how far from the assemblies', 900, kept),
    temperature('claddingTemperature', 'Hottest cladding temperature', 1_300, kept),
    temperature('hottestOutlet', 'Lead leaving the hottest assembly', 1_300, kept), temperature('outletSpread', 'Hottest assembly above the mean outlet', 900, { ...kept, limits: { instrumentSpan: { min: -1, max: 900 } } }),
    ofGoal('flowResistance', 'Flow resistance of the core, 1 is clean', kept),
    twoWayFlow('leadFlow', 'Lead flow through the core', allLead, kept), reading('pumpsOff', 'Lead pumps stopped, though they have power', 'count', 'count', 'hydraulic'),
    // Rods, not a valve: at the ends of its travel a position reads SHUT and OPEN.
    share('rodPosition', 'Regulating rods withdrawn', 'insertion'),
    reading('rodsStillFor', 'Regulating rods, standing still for (at most an hour is counted)', 'time', 's', 'nuclear'),
    state('rodsIn', 'All shutdown rods in'),
    // From the trip on, and after its reset until a person draws the rods out: the one reading that says so to alarms, safety functions and display.
    state('shutDown', 'Shut down'),
    // Both together are the time after a trip. A start begins as a bank is drawn out, and ends when the lead is as good as hot.
    state('starting', 'Starting up'), state('rodsStopped', 'Regulating rods stopped: the neutrons rose too fast'),
    // What a procedure looks at to see that an order is carried out: a live check takes no switch's own setting as proof.
    // By hand the rods go by neither. On hold they are on automatic and stand still, because one of the readings they go by is missing.
    state('tripStands', 'Reactor trip stands'), state('rodsOnA', 'Regulating rods automatic, on thermometer A'), state('rodsOnB', 'Regulating rods automatic, on thermometer B'),
    state('inletInUse', 'Feedwater or rods automatic, by the core inlet'), state('rodsOnHold', 'Regulating rods automatic, on hold without a reading'),
    // Whether there is a reading at all: without it what follows from it measures nothing (meaningfulWhile, below).
    state('measuredAtA', 'Core outlet A gives a reading'), state('measuredAtB', 'Core outlet B gives a reading'), state('measuredAtOutlet', 'Core outlet gives a reading'), state('measuredAtBothOutlets', 'Core outlet A and B give a reading'),
    state('measuredAtInlet', 'Core inlet gives a reading'), state('measuredAtInletAndBottom', 'Core inlet and pool bottom give a reading'),
    // The trip orders the reactor itself, so that a display's trip line says what stopped it and when.
    order('tripOrder', 'Reactor trip order'),
    order('flowAutomatic', 'Lead pumps follow the load'), demand('flowDemand', 'Speed asked for, all lead pumps by hand', 'ratio', 'percent', { min: 0, max: 100 }, 'speed'),
    order('rodsAutomatic', 'Regulating rods automatic'), order('rodsFollowB', 'Regulating rods follow thermometer B'),
    order('inletFromBottom', 'Core inlet taken from the bottom of the pool'),
    demand('rodDemand', 'Regulating rods asked for', 'ratio', 'percent', { min: 0, max: 100 }, 'insertion'),
    fault('slagLoosens', 'Slag drifts to the core'), fault('outletAReadsLow', 'Outlet thermometer A reads low'), fault('outletBReadsHigh', 'Outlet thermometer B reads high'),
    fault('inletReadsLow', 'Core inlet thermometer reads low'),
    fault('outletASilent', 'Outlet thermometer A gives no reading'), fault('outletBSilent', 'Outlet thermometer B gives no reading'), fault('inletSilent', 'Core inlet thermometer gives no reading'),
    ...sent('changeOutletThermometer', 'Have the thermometer at the core outlet changed that reads wrong or not at all', 'minutesToOutletThermometer', 'the thermometer at the core outlet is changed'),
    ...sent('changeInletThermometer', 'Have the thermometer at the core inlet or at the bottom of the pool changed that reads wrong or not at all', 'minutesToInletThermometer', 'the thermometer before the core is changed'),
  ], {
    meaningfulWhile: [
      { flag: 'measuredAtA', variables: ['outletA', 'outletAOff'] }, { flag: 'measuredAtB', variables: ['outletB', 'outletBOff'] },
      { flag: 'measuredAtOutlet', variables: ['outletTemperature', 'outletChangePerHour'] }, { flag: 'measuredAtBothOutlets', variables: ['outletsDiffer'] },
      { flag: 'measuredAtInlet', variables: ['inletTemperature', 'inletOffPool'] }, { flag: 'measuredAtInletAndBottom', variables: ['inletsDiffer'] },
    ],
    keyValues: ['thermalPower', 'outletTemperature'],
    energy: [{ role: 'source', circuit: 'lead', rate: 'thermalPower' }],
    shutdownReadings: ['rodsIn'],
  }),
  /** Each bank by itself. That both are in is a reading of the core, which they shut down. */
  kind('lfrShutdownRods', 'Shutdown rods', {}, [
    share('bankAInsertion', 'Gravity bank inserted', 'insertion'), state('heavyRodsIn', 'Gravity bank fully in'),
    share('bankBInsertion', 'Spring bank inserted', 'insertion'), state('lightRodsIn', 'Spring bank fully in'),
    order('draw', 'Shutdown rods drawn out'),
  ], {}),
  kind('lfrPool', 'Lead pool', { inlet: into('lead'), outlet: outOf('lead'), argon: into('gas'), relief: outOf('gas') }, [
    temperature('temperature', 'Lead temperature'),
    share('level', 'Lead level', 'level'),
    // The steam generators take their lead from this pool, over an edge at the top of their tubes: the one that is worst off says how the pool does by them.
    share('tubesCovered', 'Steam generator tubes under lead, the least of the eight', 'coverage'),
  ], { aspects: [aspect('level', { variable: 'level', reading: 'value' })] }),
  kind('lfrColdPool', 'Cold lead pool', { inlet: into('lead'), outlet: outOf('lead'), toDosers: outOf('lead'), fromDosers: into('lead') }, [
    temperature('temperature', 'Lead temperature', 900, kept),
    share('level', 'Lead level', 'level'),
    // The vessel's wall stands in this pool, and the guard vessel hangs round it: what the space between the two tells is read here.
    state('leadBetweenWalls', 'Lead between the vessel\'s walls'), reading('gapLevel', 'Lead between the walls, over the vessel\'s lowest point', 'length', 'm', 'hydraulic'), fault('vesselLeaks', 'The vessel leaks'),
    temperature('bottomTemperature', 'Lead at the bottom of the pool', 900, kept), temperature('standingTemperature', 'Lead above the pump outlets'),
    temperature('bottomOffPool', 'Bottom of the pool, how far from the cold pool', 900, kept), state('bottomInUse', 'Feedwater or rods automatic, by the bottom of the pool'), fault('bottomReadsHigh', 'Thermometer at the bottom of the pool reads high'),
    state('measuredAtBottom', 'Pool bottom gives a reading'), fault('bottomSilent', 'Thermometer at the bottom of the pool gives no reading'),
    temperature('coldestLead', 'Coldest lead anywhere', 900, kept), reading('coldLegs', 'Steam generators with cold lead behind them', 'count', 'count', 'hydraulic'),
    reading('changePerHour', 'Change of all lead together in an hour, at the rate of the last minutes: minus is colder', 'temperatureDelta', 'degC', 'thermal', kept),
    temperature('hottestLead', 'Hottest lead outside the hot pool', 900, kept), kilowatts('heatToWater', 'Heat to the water'), kilowatts('heatSum', 'Heat the lead gains, minus loses'),
    reading('hoursToCold', 'Hours until lead is too cold, if nothing is changed; 99: none in sight', 'count', 'count', 'thermal'), reading('hoursToHot', 'Hours until lead is too hot, if nothing is changed; 99: none in sight', 'count', 'count', 'thermal'),
    reading('hoursToColdHeld', 'Hours until lead is too cold, if a person winds the dampers back after the springs; 99: none in sight', 'count', 'count', 'thermal'), reading('hoursToHotHeld', 'Hours until lead is too hot, if a person winds the dampers back after the springs; 99: none in sight', 'count', 'count', 'thermal'), state('hoursReckoned', 'Hours reckoned'), state('nearHot', 'Lead is too hot, or will be within hours if nothing is changed'), state('nearCold', 'Lead is too cold, or will be within hours if nothing is changed'),
  ], { keyValues: ['coldestLead'], aspects: [aspect('level', { variable: 'level', reading: 'value' })], meaningfulWhile: [{ flag: 'measuredAtBottom', variables: ['bottomTemperature', 'bottomOffPool'] }] }),
  kind('lfrSteamGeneratorPair', 'Steam generators', { leadInlet: into('lead'), leadOutlet: outOf('lead'), feedwaterInlet: into('water'), steamOutlet: outOf('water', 'steam') }, [
    heatToSteam(4),
    temperature('leadOutletTemperature', 'Coldest lead leaving', 900, kept),
    temperature('coldestTubeTemperature', 'Coldest tube surface', 900, kept),
    share('frozenShut', 'Lead side frozen shut', 'coverage'),
    share('tubesCovered', 'Tubes under lead, the lesser of the two', 'coverage'),
    twoWayFlow('leadFlow', 'Lead flow', allLead / 4),
    temperature('steamTemperature', 'Steam temperature'),
    twoWayFlow('steamFlow', 'Steam flow', allSteam / 4),
  ], { keyValues: ['leadOutletTemperature'], energy: [{ role: 'transfer', from: 'lead', to: 'water' }] }),
  kind('lfrSteamGenerator', 'Steam generator', {}, [
    heatToSteam(8),
    temperature('leadOutletTemperature', 'Lead leaving'),
    temperature('coldestTubeTemperature', 'Coldest tube surface'),
    share('frozenShut', 'Lead side frozen shut', 'coverage'),
    // All of them, unless fast lead pumps draw more than a low hot pool lets in: then the lead inside stands lower, and the tubes above it are dry.
    share('tubesCovered', 'Tubes under lead', 'coverage'),
    temperature('steamTemperature', 'Steam temperature'),
    pressure('pressure', 'Steam pressure'),
    flow('feedFlow', 'Feedwater flow'),
    twoWayFlow('steamFlow', 'Steam flow', allSteam / 8),
    share('feedValvePosition', 'Feedwater valve open', 'position'),
    share('steamValvePosition', 'Steam valve open', 'position'),
    state('safetyValveOpen', 'Safety valve open'),
    // Not the order but what came of it: no water in and no steam out.
    state('isolated', 'Isolated'),
    // Back in service it has steam from the header first, for minutes, and then its water.
    state('filling', 'Fills with steam before its water'),
    // Only what is shut is held shut: a valve that sticks lets water through, whatever it is told. Isolated, a second valve does its work.
    state('feedHeldShut', 'Held shut, lead too cold'),
    state('valveStuck', 'Valve does not follow'), state('stuckBehindSecond', 'Valve stuck, second one shut'), state('steamValveStuck', 'Steam valve does not shut'), state('waterForSteam', 'Water comes, not steam'), state('safetyValveStuck', 'Safety valve does not shut'),
    fault('staysOpen', 'Does not isolate itself'), fault('safetyValveSticks', 'Safety valve sticks open'),
    order('isolate', 'Isolate'), fault('feedValveSticks', 'Feedwater valve sticks'), fault('steamValveSticks', 'Steam valve sticks'),
    twoWayFlow('missingSteam', 'Water lost on the way', allSteam / 8), twoWayFlow('unexplainedLoss', 'Water lost, no valve shows why', allSteam / 8),
    // The last is the protection's order; its alarm's tag is made of its name: TUBE BREAK.
    fault('tubeLeaks', 'A tube leaks'), fault('tubeBroken', 'A tube is broken'), order('tubeBreak', 'Broken tube found'),
  ], { keyValues: ['leadOutletTemperature', 'steamTemperature', 'pressure', 'feedFlow', 'steamFlow'] }),
  kind('lfrLeadPump', 'Lead pump', { inlet: into('lead'), outlet: outOf('lead') }, [
    speed('speed', 'Speed'), twoWayFlow('flow', 'Lead flow', allLead / 8), state('driven', 'Motor on'), state('runsBackwards', `Lead runs backwards, by more than ${Math.round(valueOf('leadBackwardsPercent') / 100 * allLead / 8)} kg/s`),
    state('slow', 'Far below speed asked for'), state('stuck', 'Rotor stuck, motor taken off'), fault('seizes', 'The rotor seizes'), // In kilowatts a slow pump would read 0: a display writes those without decimals.
    share('motorLoad', `Motor load, of ${valueOf('leadPumpMotorKw')} kW`, 'load'),
    order('run', 'Run'), demand('speedDemand', 'Speed asked for', 'ratio', 'percent', { min: 0, max: 100 }, 'speed'),
  ], { keyValues: ['speed', 'flow'], aspects: [aspect('running', { variable: 'driven', reading: 'true' }, 'run')] }),

  // Water and steam.
  kind('lfrValve', 'Valve', through(), [share('position', 'Position', 'position'), flow('flow', 'Flow')], { function: 'modulating', aspects: [opens] }),
  kind('lfrSteamValve', 'Steam valve', through('steam'), [share('position', 'Position', 'position'), twoWayFlow('flow', 'Flow', allSteam)], { function: 'modulating', aspects: [opens] }),
  kind('lfrSteamHeader', 'Main steam header', { inletA: into('through', 'steam'), inletB: into('through', 'steam'), inletC: into('through', 'steam'), inletD: into('through', 'steam'), outlet: outOf('through', 'steam') }, [
    pressure('pressure', 'Steam pressure', 'MPa', kept), temperature('temperature', 'Steam temperature'), twoWayFlow('flow', 'Steam flow', allSteam),
    state('safetyValveOpened', `A safety valve open, or in the last ${valueOf('safetyAlarmHoldsMin')} minutes`),
    // Water that came down the line from a steam generator, and what the line's drains take of it to the condenser.
    share('waterInLine', 'Water in the steam line, of its volume', 'level'), flow('drainFlow', 'Drains of the steam line'),
    // One order for all eight steam valves: no two of them stick at once.
    ...sent('freeSteamValve', 'Have the steam valve that does not shut freed, and shut by hand', 'minutesToSteamValve', 'the steam valve is free and shut'),
  ], { keyValues: ['pressure'] }),
  kind('lfrTurbineGenerator', 'Turbine-generator', { steamInlet: into('steam', 'steam'), exhaust: outOf('steam', 'steam'), power: { kind: 'electricalAc', direction: 'out' } }, [
    electric('electricPower', 'Generator output'), speed('speed', 'Turbine speed'), flow('exhaustFlow', 'Exhaust steam flow'), state('tripped', 'Turbine tripped'), state('onLine', 'On line'),
    // Back on the grid it takes the steam that is there bit by bit, and the bypass keeps the rest.
    state('loading', 'Takes up load'),
    // Only with its breaker by hand: in automatic the breaker closes in the moment the turbine is at its speed.
    state('waitsForBreaker', 'At speed, breaker open'),
    state('shortOfLead', 'Too little lead for load'),
    order('trip', 'Turbine trip'), order('tripOrder', 'Turbine trip order'), demand('loadDemand', 'Load asked for', 'power', 'MW', { min: 5, max: valueOf('grossPowerMw') }, undefined, 'electrical'), order('loadSetByTrip', 'A reactor trip set the load asked for'), order('loadSetByPerson', 'A person set the load asked for'),
  ], { keyValues: ['electricPower'], energy: [{ role: 'sink', circuit: 'steam', rate: 'electricPower' }], aspects: [aspect('running', { variable: 'onLine', reading: 'true' })] }),
  kind('lfrCondenser', 'Condenser', { steamInlet: into('steam', 'steam'), condensateOutlet: outOf('steam'), seaInlet: into('sea'), seaOutlet: outOf('sea') }, [
    pressure('pressure', 'Condenser pressure', 'Pa', kept), share('level', 'Condensate level', 'level'), reading('heatToSea', 'Heat to the sea', 'power', 'MW', 'thermal', { limits: bothWays(valueOf('thermalPowerMw')) }),
    // Make-up water: a tank and a pump of its own, which bring into the condenser what the plant loses.
    share('makeUpLevel', 'Make-up water left in its tank', 'level'), flow('makeUpFlow', 'Make-up water flow'), state('makeUpRuns', 'Make-up pump runs'),
    // It is wanted, by the level or by a person, and has power and water, and still it stands. And whether people have connected water that fills the tank.
    state('makeUpStands', 'Make-up pump stands though it is wanted'), state('makeUpFills', 'Water runs into the make-up tank'),
    order('makeUpAutomatic', 'Make-up pump automatic'), order('makeUpRun', 'Make-up pump run, by hand'),
    fault('makeUpPumpFails', 'Make-up pump fails'), ...sent('mendMakeUpPump', 'Have the make-up pump mended', 'minutesToMakeUpPump', 'the make-up pump can run again'),
    ...sent('fillMakeUpTank', 'Have the make-up tank filled', 'minutesToMakeUpWater', 'water runs into the make-up tank'),
    fault('seaWaterLost', 'Sea water lost'), ...sent('clearIntake', 'Have the sea water intake cleared', 'minutesToIntake', 'the sea water intake is clear'),
  ], { keyValues: ['pressure'], energy: [{ role: 'transfer', from: 'steam', to: 'sea' }], aspects: [aspect('level', { variable: 'level', reading: 'value' })] }),
  // The two condensate pumps: the first runs, the second stands in reserve and starts by itself.
  kind('lfrPumps', 'Pumps', through(), [
    speed('speed', 'Mean speed'), flow('flow', 'Flow'), reading('running', 'Pumps running', 'count', 'count', 'hydraulic'), state('oneStands', 'Pump 1 stands though its bus has power'), state('twoStands', 'Pump 2 stands though it is wanted and its bus has power'),
    fault('oneFails', 'Condensate pump 1 fails'), fault('twoFails', 'Condensate pump 2 fails'), ...sent('mendPump', 'Have the condensate pump that stands mended', 'minutesToPump', 'the condensate pump can run again'),
  ], { aspects: [runs] }),
  kind('lfrSeaPumps', 'Sea pumps', through(), [speed('speed', 'Mean speed'), flow('flow', 'Flow'), reading('running', 'Pumps running', 'count', 'count', 'hydraulic'), state('aStands', 'Sea pump A stands'), state('bStands', 'Sea pump B stands'),
    fault('aFails', 'Sea pump A fails'), fault('bFails', 'Sea pump B fails'), ...sent('mendPump', 'Have the sea pump that stands mended', 'minutesToPump', 'the sea pump runs again'),
  ], { aspects: [runs] }),
  kind('lfrFeedPumps', 'Feedwater pumps', through(), [
    speed('speed', 'Mean speed'), flow('flow', 'Feedwater flow', kept), reading('running', 'Pumps running', 'count', 'count', 'hydraulic'),
    // The deaerator, from which they draw, stands too low: they are held off before they run dry.
    state('shortOfWater', 'Stopped: too little water to draw'),
    order('feedAutomatic', 'Feedwater automatic'), demand('feedDemand', 'Feedwater asked for', 'ratio', 'percent', { min: 0, max: 100 }, 'flow'),
  ], { aspects: [runs] }),
  // The top heater's condensed steam goes into the shell of the high-pressure heaters, and from there on by itself.
  kind('lfrHighPressureHeater', 'High-pressure heaters', { inlet: into('through'), outlet: outOf('through'), drain: into('heating') }, [temperature('outletTemperature', 'Water leaving', 400)], { keyValues: ['outletTemperature'] }),
  kind('lfrHeater', 'Feedwater heater', through(), [temperature('outletTemperature', 'Water leaving', 400)], { keyValues: ['outletTemperature'] }),
  kind('lfrTopHeater', 'Top heater', { waterInlet: into('water'), waterOutlet: outOf('water'), steamInlet: into('heating', 'steam'), drain: outOf('heating') }, [
    temperature('outletTemperature', 'Feedwater to the steam generators', 400, kept), flow('steamFlow', 'Heating steam flow'), flow('drainToHeaters', 'Part of its drain that goes to the high-pressure heaters'), share('steamValvePosition', 'Heating steam valve open', 'position'),
    pressure('shellPressure', 'Steam pressure in the heater'), fault('steamLost', 'Heating steam valve fails shut'),
  ], { keyValues: ['outletTemperature'], energy: [{ role: 'transfer', from: 'heating', to: 'water' }] }),
  kind('lfrDeaerator', 'Deaerator', through(), [
    temperature('temperature', 'Water temperature', 400), pressure('pressure', 'Pressure'), share('level', 'Level', 'level'),
  ], { aspects: [aspect('level', { variable: 'level', reading: 'value' })] }),
  kind('lfrFeedwaterHeader', 'Feedwater header', { inlet: into('through'), outletA: outOf('through'), outletB: outOf('through'), outletC: outOf('through'), outletD: outOf('through') }, [flow('flow', 'Flow'), temperature('temperature', 'Temperature', 400), reading('feedsHeld', 'Feedwater valves held shut', 'count', 'count', 'hydraulic')], { keyValues: ['temperature'] }),
  kind('lfrBoundary', 'Sea or air', { outlet: { kind: 'hydraulicThermal', direction: 'out' } }, [temperature('temperature', 'Temperature', 100)], { keyValues: ['temperature'] }),
  kind('lfrDischarge', 'Discharge', { inlet: { kind: 'hydraulicThermal', direction: 'in' } }, [temperature('temperature', 'Temperature leaving', 500)], { keyValues: ['temperature'] }),

  // Decay heat by air, heaters, cover gas.
  kind('lfrVesselCooling', 'Air cooling of the vessel', through(), [heat('heat', 'Heat to the air', 'kW'), temperature('vesselTemperature', 'Vessel wall temperature')], { keyValues: ['heat'] }),
  kind('lfrDampers', 'Air dampers', through(), [share('position', 'Position', 'position'), flow('flow', 'Air flow'), demand('positionDemand', 'Position asked for', 'ratio', 'percent', { min: 0, max: 100 }, 'position'), state('stuck', 'Dampers stuck'), state('byHand', 'Only to be wound by hand'), reading('hoursToSprings', 'Hours until the batteries are empty and the springs open the dampers; 0: they are empty, 99: not in sight', 'count', 'count', 'electrical'), state('linkMelts', 'Heat is about to open them'), order('openedByHeat', 'Heat opened them, and nobody has set them since'), order('openedBySprings', 'The springs opened them, and nobody has set them since'), order('setByPerson', 'A person has set them'), fault('fallenShut', 'Dampers fallen shut')], {
    function: 'modulating', aspects: [aspect('position', { variable: 'position', reading: 'value' }, 'positionDemand')],
  }),
  kind('lfrVesselAuxiliaries', 'Lead heating and cover gas', { argon: outOf('gas') }, [
    electric('heaterPower', 'Power to the lead heaters', 'kW'), heat('ringHeat', 'Heaters to the cold pool', 'kW'), heat('bottomHeat', 'Heaters to the bottom', 'kW'),
    order('heatersAutomatic', 'Lead heaters automatic'), demand('heaterDemand', 'Heating asked for', 'ratio', 'percent', { min: 0, max: 100 }, 'load'),
    pressure('coverGasPressure', 'Gas pressure over the lead', 'Pa', kept), temperature('gasTemperature', 'Gas temperature'),
    reading('moisture', 'Moisture in the gas', 'concentration', 'ppm', 'hydraulic', kept), reading('hydrogen', 'Hydrogen in the gas', 'concentration', 'ppm', 'hydraulic', kept), reading('nitrogen', 'Nitrogen in the gas, from air', 'concentration', 'ppm', 'hydraulic'),
    share('argonSupply', 'Argon supply open', 'position'), share('argonVent', 'Gas vent open', 'position'), reading('argonStore', 'Argon left in the bottles', 'mass', 'kg', 'hydraulic'),
    reading('gasLostAtLid', 'Gas blown out at the seals of the lid', 'mass', 'kg', 'hydraulic'),
    fault('argonLost', 'Argon supply lost'), fault('argonValveSticks', 'Argon valve sticks open'), fault('moistureDrifts', 'Moisture meter drifts'), fault('heatersLost', 'Heaters on bus A lost'),
    ...sent('mendArgonSupply', 'Have the argon supply mended', 'minutesToArgonSupply', 'the argon supply is mended'), ...sent('changeBottles', 'Have the argon bottles changed', 'minutesToBottles', 'full argon bottles are connected'),
    ...sent('changeMoistureMeter', 'Have the moisture meter changed', 'minutesToMoistureMeter', 'the moisture meter is changed'),
  ], { keyValues: ['heaterPower', 'coverGasPressure'] }),
  // Shares of the goal, which may be far over 1: grams in more than a thousand tonnes say nothing to anybody.
  kind('lfrLeadOxygen', 'Oxygen in the lead', { leadInlet: into('lead'), leadOutlet: outOf('lead') }, [
    ofGoal('oxygen', 'Oxygen in the lead, 1 is the goal', kept), ofGoal('shareOfLimit', 'Of the oxygen at which slag falls out'), ...[1, 2, 3, 4].map(one => ofGoal(`sensor${one}`, `Oxygen sensor ${one}`)), state('sensorsApart', 'Oxygen sensors disagree'),
    state('dosersOn', 'Oxygen dosers on'), reading('hoursSinceHydrogen', 'Hours since hydrogen last went through the lead; 0: it does now; 99: longer ago or never', 'count', 'count', 'hydraulic'), reading('oxideLeft', 'Lead oxide left in the dosers', 'mass', 'kg', 'hydraulic'), reading('slag', 'Loose slag in the lead', 'mass', 'kg', 'hydraulic'),
    order('dosersAutomatic', 'Oxygen dosers automatic'), demand('doserDemand', 'Oxygen dosing asked for', 'ratio', 'percent', { min: 0, max: 100 }, 'load'), order('hydrogen', 'Hydrogen through the lead'),
    fault('airLeak', 'Air gets into the lead'), fault('sensorDrifts', 'Oxygen sensor 1 is off'),
    ...sent('mendSeal', 'Have the seal found that lets air in, and mended', 'minutesToSeal', 'the seal is tight'), ...sent('changeSensor', 'Have the oxygen sensor changed that the other three disagree with', 'minutesToSensor', 'the oxygen sensor is changed'),
  ], { keyValues: [] }),
  kind('lfrReliefTank', 'Relief tank', { inlet: into('gas') }, [
    state('discOneBurst', 'First disc burst'), state('discTwoBurst', 'Second disc burst'), temperature('temperature', 'Water temperature', 300), share('level', 'Water level', 'level'), pressure('pressure', 'Tank pressure', 'Pa'),
  ], { keyValues: ['temperature'], aspects: [aspect('level', { variable: 'level', reading: 'value' })] }),

  // Electrical supply.
  kind('lfrBreaker', 'Breaker', wired, [state('closed', 'Closed'), order('automatic', 'Closes by itself'), order('close', 'Close'), order('open', 'Open')], { function: 'isolating', aspects: [aspect('position', { variable: 'closed', reading: 'closedWhileTrue' })] }),
  kind('lfrBus', 'Bus', { supply: into('through', 'electricalAc'), reserve: into('through', 'electricalAc'), outlet: outOf('through', 'electricalAc') }, [state('energized', 'Has power')], { aspects: [live] }),
  kind('lfrGrid', 'Grid', { outlet: { kind: 'electricalAc', direction: 'bidirectional' } }, [state('energized', 'Grid available'), fault('lost', 'Grid lost'), reading('netPower', 'To the grid, minus from it', 'power', 'MW', 'electrical', { limits: bothWays(valueOf('grossPowerMw')) }), electric('importPower', 'Power from the grid', 'kW')], { keyValues: ['netPower'], aspects: [live] }),
  kind('lfrDiesel', 'Diesel generator', { outlet: { kind: 'electricalAc', direction: 'out' } }, [speed('speed', 'Speed'), electric('power', 'Output', 'kW'), state('stands', 'Stands though its bus has no power'), order('start', 'Start'), order('stop', 'Stop'), fault('fails', 'Does not run')], { keyValues: ['power'], aspects: [runs] }),
  kind('lfrBattery', 'Battery', { supply: { kind: 'electricalAc', direction: 'in' } }, [share('charge', 'Charge', 'charge')], { keyValues: [] }),
  // What drops the shutdown rods: people and the rules write it, the calculation reads it.
  kind('lfrProtection', 'Reactor protection', {}, [order('manualTrip', 'Manual reactor trip')], {}),
].map(definition => [definition.kind, definition]))
