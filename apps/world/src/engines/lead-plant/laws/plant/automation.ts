import type { Condition } from '../plant-kit.ts'
import { afterTripProcedures, celsius, feeding, heatersAgainstAir, leadStateList, leadStates, partTooHot } from './after-trip.ts'
import { all, any, is, not, reads } from './conditions.ts'
import { pairs, units, unitsOf } from './graph.ts'
import { missingSteamKgPerS, valueOf } from './values.ts'

// Every alarm and trip of the unit, in one list: the calculation has no trip of its own. The list is judged after each
// step of 0.1 s, so the first cause is right to a step.

/** The gas over the lead is read in pascals, so that a display writes it in kPa: a hundredth of a bar counts there. */
const pa = (name: 'coverGasLowMpa' | 'coverGasVentMpa' | 'coverGasHighMpa' | 'coverGasTripMpa'): number => Math.round(valueOf(name) * 1e6)
const writes = (id: string, path: string, value = true) => ({ type: 'writeSignal', id, signal: { path }, value })
/** How long people need for a piece of work that the desk orders (repairs.ts), as an alarm says it. */
const takes = (name: 'argonSupplyMendedMin' | 'argonBottlesChangedMin' | 'sealMendedMin' | 'seaIntakeClearedMin' | 'pumpMendedMin' | 'makeUpPumpMendedMin' | 'steamValveFreedMin'): string => `It takes about ${valueOf(name)} minutes`

/** A cause that sends the shutdown rods in. It stays until a person resets the trip. */
const reactorTrip = (id: string, title: string, message: string, delayS: number, condition: Condition) => ({
  id: `trip-${id}`, label: title, ruleClass: 'protection', delayMs: delayS * 1_000, condition,
  effects: [{ type: 'trip.enter', id: 'reactor-trip', title, message: `${message} The shutdown rods go in.`, annunciator: { system: 'protection', firstOutGroup: 'reactor-trip', priority: 'urgent', role: 'cause' } }, writes('trip-order', 'CORE.tripOrder')],
})
/** A cause that shuts the turbine's valves. The alarm "Turbine tripped" says so once it has happened. */
const turbineTrip = (id: string, label: string, condition: Condition, delayS = 0) => ({ id: `turbine-${id}`, label, ruleClass: 'protection', delayMs: delayS * 1_000, condition, effects: [writes('turbine-trip-order', 'TG.tripOrder')] })
/** An alarm that goes when its reason goes. */
const alarm = (id: string, system: string, priority: 'medium' | 'high', title: string, message: string, delayS: number, condition: Condition, /** Where it is not simply that its reason is gone. */ over?: Condition) => ({
  id: `alarm-${id}`, label: title, ruleClass: 'alarm', delayMs: delayS * 1_000, condition, ...(over === undefined ? {} : { clearCondition: over }), latch: false, resetWhenClear: true,
  effects: [{ type: 'alarm.enter', id: 'alarm', title, message, annunciator: { system, priority } }],
})

/** Above a tenth of full power: below it the reactor stands no trip that protects it at power. */
const atPower = reads('CORE.neutronPower', '>', 10)
const tripped = is('CORE.tripOrder')
/** No water reaches the steam generators, whatever keeps it away. */
const noWater = reads('FWH.flow', '<', 0.5)
/** After a trip and through a start for as long as the reactor makes no heat to speak of. */
const noHeat = is('COLD.hoursReckoned')
/** The trip stands, or is reset and the rods are still in: the lead cools, and wants the same care. */
const shutDown = is('CORE.shutDown'), notShutDown = reads('CORE.shutDown', '==', false)
const pumpsSlow = units.map(unit => is(`LP${unit}.slow`))
/** The hot pool, in per cent of its gauge: fast lead pumps draw it down, and the steam generators take their lead from it. */
const levelLow = valueOf('leadLevelLowPercent'), levelVeryLow = valueOf('leadLevelVeryLowPercent')
/** What the lead pumps have to do when the hot pool is low: the same words in each alarm of it. */
const slowPumps = 'leave the lead pumps on automatic, which runs them slowly after a trip: the hot pool then stands about 35 cm higher'
/** Make-up water, as its alarms say it. */
const makeUp = { tank: valueOf('makeUpTankKg') / 1_000, pump: valueOf('makeUpPumpKgPerS'), start: valueOf('makeUpStartPercent'), stop: valueOf('makeUpStopPercent'), low: valueOf('makeUpLowPercent'), fills: valueOf('makeUpFillKgPerS'), fillsAfter: valueOf('makeUpFillBeginsMin') }
/** So many of one kind have one cause. */
export const manyFrom = 3
/** Every place whose lead is watched for freezing, with the words that name it. */
const coldPlaces: ReadonlyArray<{ readonly id: string; readonly path: string; readonly name: string; /** Its thermometer can fall silent: then its last number says nothing. */ readonly given?: Condition }> = [
  ...units.map(unit => ({ id: `leg-${unit}`, path: `SG${unit}.leadOutletTemperature`, name: `behind steam generator ${unit}` })),
  { id: 'pool', path: 'COLD.temperature', name: 'in the cold pool' },
  { id: 'bottom', path: 'COLD.bottomTemperature', name: 'at the bottom of the pool', given: is('COLD.measuredAtBottom') },
]

type Colour = 'green' | 'yellow' | 'orange' | 'red'
type Judged = { readonly status: Colour; readonly meaning: string }
type Tree = Judged | { readonly question: string; readonly basis: string; readonly condition: Condition; readonly yes: Tree; readonly no: Tree }
const status = (colour: Colour, meaning: string): Judged => ({ status: colour, meaning })
const own = 'Own criterion of this plant, no licensed procedure'
const ask = (question: string, condition: Condition, yes: Tree, no: Tree): Tree => ({ question, basis: own, condition, yes, no })
const safetyFunction = (id: string, label: string, shortLabel: string, tree: Tree) => ({ id, label, shortLabel, basis: own, tree })
const busesLive = (['A', 'B'] as const).map(bus => is(`BUS${bus}.energized`))

/** After a trip one procedure speaks for the lead, so that no two places ask for opposite things: the lead's alarms only point to it. */
const procedureSays = 'After a trip the procedure in the box "The unit now" says what to do.'
const againstCold = `At power, take less feedwater: ask for less load. ${procedureSays}`
/** What must hold whatever happened, each judged all the time by one short tree. The meaning says how it stands and no more. */
const safetyFunctions = [
  { ...safetyFunction('shutdown', 'Reactor shut down', 'SHUTDOWN', ask('Both banks of shutdown rods in', is('CORE.rodsIn'),
    status('green', 'Both banks are in: the reactor stays shut down, also when the lead gets cold.'),
    ask('Neutron power below 5 %', reads('CORE.neutronPower', '<', 5),
      status('yellow', 'A bank is not in. Neutron power is below 5 %, but with less margin, the more so in cold lead.'),
      status('red', 'A bank is not in, and neutron power is 5 % or more.')))),
    monitored: { when: shutDown, otherwise: 'Judged after a reactor trip. At power and in a start the reactor makes heat by design.' } },
  safetyFunction('fuel-cooling', 'Fuel cooled', 'FUEL COOL', ask('A thermometer at the core outlet gives a reading', is('CORE.measuredAtOutlet'), ask(`Lead leaving the core below ${celsius('outletTripC')}`, reads('CORE.outletTemperature', '<', valueOf('outletTripC')),
    ask(`Hottest cladding below ${celsius('claddingAlarmC')}`, reads('CORE.claddingTemperature', '<', valueOf('claddingAlarmC')),
      status('green', `The hottest cladding is below ${celsius('claddingAlarmC')}, and the lead leaves the core below ${celsius('outletTripC')}.`),
      ask('Reactor on', notShutDown,
        status('orange', 'The cladding is too hot for long operation. The alarm for it says what to do.'),
        status('orange', 'The cladding is too hot for long operation.'))),
    status('red', `The lead leaves the core at ${celsius('outletTripC')} or more.`)),
    ask(`Hottest cladding below ${celsius('claddingAlarmC')}`, reads('CORE.claddingTemperature', '<', valueOf('claddingAlarmC')),
      status('yellow', `No thermometer at the core outlet gives a reading. The hottest cladding is below ${celsius('claddingAlarmC')}.`),
      status('orange', 'No thermometer at the core outlet gives a reading. The cladding is too hot for long operation.')))),
  safetyFunction('heat-removal', 'Heat removed from the lead', 'HEAT OUT', ask('Lead in the cold pool below its limit after a trip', any(notShutDown, not(leadStates.tooHot.holds)),
    ask('Feedwater flows to the steam generators', feeding,
      status('green', 'Feedwater flows to the steam generators.'),
      ask('Lead cools', leadStates.cools.holds,
        status('green', `No feedwater flows. ${leadStates.cools.meaning}`),
        ask('Lead hardly warms or cools', leadStates.steady.holds,
          status('green', `No feedwater flows. ${leadStates.steady.meaning}`),
          ask(`Lead in the cold pool at ${Math.round(valueOf('standbyLeadC') + 10)} °C or less`, reads('COLD.temperature', '<=', valueOf('standbyLeadC') + 10),
            status('green', `${leadStates.warms.meaning} The lead in the cold pool is at ${Math.round(valueOf('standbyLeadC') + 10)} °C or less.`),
            status('yellow', leadStates.warms.meaning))))),
    status('orange', leadStates.tooHot.meaning))),
  safetyFunction('lead-liquid', 'Lead stays liquid', 'LEAD LIQ', ask(`Coldest lead above ${celsius('coldLeadActionC')} and coldest tube above ${celsius('coldTubeUrgentC')}`,
    not(leadStates.freezing.holds),
    ask(`Coldest lead above ${celsius('coldLeadAlarmC')}`, not(leadStates.cold.holds),
      ask(`After a trip, lead cools by less than ${valueOf('cooldownAlarmKPerH')} °C an hour`, any(notShutDown, not(leadStates.tooFast.holds), leadStates.tooHot.holds),
        ask(`After a trip, lead below ${Math.round(valueOf('standbyLeadC') - 10)} °C cools slowly or not at all`, any(notShutDown, not(leadStates.sinks.holds)),
          status('green', `The coldest lead is more than 50 °C above freezing (${celsius('leadFreezingC')}).`),
          status('yellow', leadStates.sinks.meaning)),
        status('yellow', leadStates.tooFast.meaning)),
      status('yellow', leadStates.cold.meaning)),
    status('red', leadStates.freezing.meaning))),
  safetyFunction('supply', 'Electrical supply', 'SUPPLY', ask('Bus A and bus B have power', all(...busesLive),
    status('green', 'Both buses have power.'),
    ask('One of the buses has power', any(...busesLive),
      status('orange', 'One bus has no power: its four lead pumps and its sea pump get none.'),
      status('red', 'No bus has power: no pump and no lead heater gets any.')))),
]

/**
 * Alarms that follow from another one, by the names of their rules: each with the alarms it can follow from, the likeliest
 * first. While a cause stands, what follows from it stands under it and not beside it (projection.ts).
 */
export const followsFrom: ReadonlyMap<string, ReadonlyArray<string>> = new Map<string, ReadonlyArray<string>>([
  ...units.flatMap((unit): ReadonlyArray<readonly [string, ReadonlyArray<string>]> => [
    [`alarm-pump-off-${unit}`, [`alarm-pump-stuck-${unit}`, `alarm-tube-broken-${unit}`, `alarm-bus-${unit % 2 === 1 ? 'a' : 'b'}`, 'alarm-pumps-off']],
    [`alarm-cold-leg-${unit}`, ['alarm-cold-legs']],
    [`alarm-feed-held-${unit}`, ['alarm-feeds-held']],
  ]),
  ...pairs.map(pair => pair.toLowerCase()).flatMap((pair): ReadonlyArray<readonly [string, ReadonlyArray<string>]> => [
    [`alarm-tube-cold-${pair}`, [`alarm-tube-frozen-${pair}`, `alarm-tube-freezing-${pair}`]], [`alarm-tube-freezing-${pair}`, [`alarm-tube-frozen-${pair}`]],
  ]),
  ['alarm-sea-pump-a', ['alarm-bus-a']], ['alarm-sea-pump-b', ['alarm-bus-b']],
  ['alarm-moisture', [...units.map(unit => `alarm-tube-broken-${unit}`), 'alarm-moisture-high']], ['alarm-moisture-high', units.map(unit => `alarm-tube-broken-${unit}`)],
  ['alarm-hot-soon', ['alarm-heating-up', 'alarm-pool-too-hot']], ['alarm-heating-up', ['alarm-pool-too-hot']],
  ['alarm-relief-tank-warm', ['alarm-relief-tank-boils', 'alarm-relief-tank-hot']], ['alarm-relief-tank-hot', ['alarm-relief-tank-boils']], ['alarm-feedwater-cold', ['alarm-feedwater-freezing']],
  ['alarm-safety-valve', units.map(unit => `alarm-safety-stuck-${unit}`)],
  ['alarm-deaerator-level', ['alarm-feed-pumps-dry']],
  ['alarm-outlet-a-silent', ['alarm-outlet-silent']], ['alarm-outlet-b-silent', ['alarm-outlet-silent']],
  ['alarm-level-low', ['alarm-lead-between-walls', 'alarm-level-very-low']], ['alarm-level-very-low', ['alarm-lead-between-walls']], ['alarm-gas-low', ['alarm-lead-between-walls']],
])

/** Alarms that hand over to another one while what they say goes on: gone back, they are not over as long as that one stands. */
export const handsOverTo: ReadonlyMap<string, string> = new Map([
  ...units.map(unit => [`alarm-feed-valve-${unit}`, `alarm-feed-second-${unit}`] as const),
  ['alarm-battery-a', 'alarm-battery-empty-a'], ['alarm-battery-b', 'alarm-battery-empty-b'], ['alarm-hot-soon', 'alarm-heating-up'], ['alarm-pool-too-hot', 'alarm-heating-up'],
])

/** When hydrogen in the gas does not tell a leaking tube: the gas cleaning burns off what was sent through the lead, and needs its time for it. The same words in both alarms of moisture. */
const afterHydrogen = `hydrogen was sent through the lead in the last ${valueOf('hydrogenSignBackH')} hours (the card Lead chemistry says how long ago that was): the gas cleaning needs that long to burn it off`
/** What to do about a leaking tube, in both alarms of moisture. They stand for hours after the leak is isolated, so they say first when nothing more is to be isolated. */
const oneAfterTheOther = (now: string): string => `If the moisture falls or stands still with a steam generator isolated, that one leaks: leave it isolated, and isolate no other. The moisture takes hours to fall, and this alarm stays as long. If the moisture still rises, isolate one steam generator after the other${now}, for 3 minutes each.`
/** The relief tank, in per cent of the tank: where its alarm comes, and where the ends of the pipes from the discs stand free. */
const tankLow = valueOf('reliefTankLowPercent'), tankPipesFree = Math.round(100 * (valueOf('reliefWaterM3') - valueOf('reliefWaterOverPipesM3')) / valueOf('reliefTankM3'))
/** The cold pool is too hot, and the dampers are asked to be less than open. */
const linkMelts = is('DMP.linkMelts')

export const lfrAutomation = {
  // The first that holds. After a trip the lead's temperature says where the plant stands.
  operatingModes: [
    // It goes on until a person asks for a load: a unit that has just become hot gives none yet.
    { id: 'starting', label: 'Starting up', condition: any(is('CORE.starting'), all(notShutDown, is('TG.loadSetByTrip'))) },
    { id: 'power', label: 'At power', condition: all(atPower, notShutDown) },
    // Hot lead, or rods put in by hand, can take a reactor that is on this far down: it is not shut down.
    { id: 'little-power', label: 'Reactor on, below 10 % power', shortLabel: 'On, below 10 %', condition: notShutDown },
    ...leadStateList.map(({ id, label, shortLabel, holds }) => ({ id, label, shortLabel, condition: holds })),
  ],
  safetyFunctions,
  annunciatorSystems: [
    { id: 'protection', label: 'Reactor protection', shortLabel: 'TRIP' },
    { id: 'lead', label: 'Lead circuit', shortLabel: 'LEAD' },
    { id: 'gas', label: 'Gas over the lead', shortLabel: 'GAS' },
    { id: 'steam', label: 'Water and steam', shortLabel: 'STEAM' },
    { id: 'electrical', label: 'Electrical supply', shortLabel: 'ELEC' },
  ],
  firstOutGroups: [{ id: 'reactor-trip', label: 'Reactor trip', shortLabel: 'RX TRIP', reactorTrip: true }],
  rules: [
    reactorTrip('manual', 'Manual reactor trip', 'A person has tripped the reactor.', 0, is('PROT.manualTrip')),
    reactorTrip('power', 'Reactor power high', 'Neutron power is above its limit.', 1, reads('CORE.neutronPower', '>', valueOf('powerTripPercent'))),
    reactorTrip('start-power', 'Too much power for a start', 'The lead pumps run slowly until the lead is hot, and neutron power is above its limit for that time.', 0, all(is('CORE.starting'), reads('CORE.neutronPower', '>', valueOf('startPowerTripPercent')))),
    // At a start nothing is warm enough yet to slow it: 680 pcm too much, and the power would jump.
    reactorTrip('rise', 'Neutrons rise too fast', 'Below a tenth of full power the neutrons rise faster than their limit.', 0, all(not(atPower), reads('CORE.startupRate', '>', valueOf('startupRateTrip')))),
    reactorTrip('outlet', 'Core outlet lead too hot', 'The lead leaving the core is above its limit, by the higher of its two thermometers.', 2, reads('CORE.outletTemperature', '>', valueOf('outletTripC'))),
    reactorTrip('pumps', 'Lead pumps slow', 'Two or more lead pumps run too slowly.', 1, { type: 'vote', required: 2, conditions: pumpsSlow }),
    reactorTrip('gas', 'Gas pressure high', 'Steam gets into the gas over the lead: a steam generator tube has broken.', 0, reads('VESSEL.coverGasPressure', '>', pa('coverGasTripMpa'))),
    // Without feedwater the lead comes back hot. The rods and the lead's own warmth would bring the power down within minutes; nobody waits for that.
    // It goes by the water and not by the pumps: with every steam generator isolated the pumps run, and nothing cools the lead either.
    reactorTrip('feedwater', 'Feedwater lost', 'No feedwater flows to the steam generators: nothing cools the lead.', 5, all(atPower, noWater)),
    // One thermometer left still protects the core. With none nothing looks at the lead that leaves it, but the rods stand still, so nothing has to happen within a second.
    reactorTrip('outlet-lost', 'Core outlet not measured', 'Neither thermometer at the core outlet gives a reading.', valueOf('outletLostTripS'), all(atPower, not(is('CORE.measuredAtOutlet')))),
    // The mean outlet hides it: one assembly gets too little lead while the rods hold the mean.
    reactorTrip('spread', 'Part of the core gets too little lead', `Lead leaves one assembly more than ${valueOf('spreadTripK')} °C above the mean.`, 5, reads('CORE.outletSpread', '>', valueOf('spreadTripK'))),
    // Only if the turbine went first: after a reactor trip it always follows.
    // Without its turbine the plant runs back to half load and stays on, but only while the condenser can take the steam.
    // Fast pumps hold the hot pool 73 cm under the cold one. The trip slows them, and the hot pool stands higher at once. A tight plant never reads less than 67 %.
    reactorTrip('level', 'Lead level too low', `The hot pool stands below ${levelVeryLow} % of its gauge: little lead is left over the tubes of the steam generators.`, 2, reads('HOT.level', '<', levelVeryLow)),
    reactorTrip('vacuum', 'Condenser vacuum lost', 'The turbine has tripped and the bypass is shut: the steam has no way out.', 0, all(atPower, reads('COND.pressure', '>', valueOf('condenserTripPa')), reads('CORE.tripOrder', '==', false))),

    // Feedwater that does not come back as steam names the unit. In quick changes the two differ in any unit, so the gas has to say it too.
    // A unit can lose steam for another reason that its own switches show: its safety valve stands open, or its feedwater valve does not
    // follow. With a tube broken elsewhere the gas would name such a unit too, so its loss does not count while another unit is sought (steam.ts).
    ...units.map(unit => ({
      id: `tube-broken-${unit}`, label: `Steam generator ${unit} isolated: a tube is broken`, ruleClass: 'protection', delayMs: 1_000,
      condition: all(reads(`SG${unit}.unexplainedLoss`, '>', missingSteamKgPerS), reads('VESSEL.coverGasPressure', '>', pa('coverGasHighMpa'))),
      // Both switches go with it, so that nobody reads "run" on a pump that stands, or "in service" on a unit that is shut off.
      effects: [writes('break-order', `SG${unit}.tubeBreak`), writes('pump-stops', `LP${unit}.run`, false), writes('isolates', `SG${unit}.isolate`)],
    })),

    // A rotor that stands fast: its motor protection takes the motor off, and the switch goes with it, so that nobody reads "run" on a pump that cannot.
    ...units.map(unit => ({ id: `pump-stuck-${unit}`, label: `Lead pump ${unit} taken off: its rotor is stuck`, ruleClass: 'protection', delayMs: 0, condition: is(`LP${unit}.stuck`), effects: [writes('pump-off', `LP${unit}.run`, false)] })),

    // Water in the steam line would reach the turbine and fill the header. Back in service with its valve still stuck, it does so again.
    ...units.map(unit => ({
      id: `water-isolates-${unit}`, latch: false, resetWhenClear: true, label: `Steam generator ${unit} isolated: water came, not steam`, ruleClass: 'protection', delayMs: 10_000,
      condition: all(is(`SG${unit}.waterForSteam`), reads(`SG${unit}.staysOpen`, '==', false)), effects: [writes('isolates', `SG${unit}.isolate`)],
    })),

    // Once, when the trip comes: automatic slows the pumps. A plain control and no protection, because what a standing protection
    // wrote nobody may change before the reset, and a core that slag has partly closed needs the pumps fast before that.
    { id: 'pumps-automatic', latch: false, resetWhenClear: true, label: 'Lead pumps on automatic after a reactor trip', ruleClass: 'normalControl', delayMs: 0, condition: tripped, effects: [writes('pumps-automatic', 'CORE.flowAutomatic')] },
    // Else the drives would draw both banks out again as soon as the trip is reset, and a start would end at full power by itself.
    { id: 'start-anew', latch: false, resetWhenClear: true, label: 'Shutdown rods held and load low after a reactor trip', ruleClass: 'normalControl', delayMs: 0, condition: tripped, effects: [writes('drives-hold', 'RODS.draw', false), { ...writes('load-low', 'TG.loadDemand'), value: valueOf('startLoadMw') }, writes('load-by-trip', 'TG.loadSetByTrip')] },

    // Shut dampers hold the lead warm on quiet days. Forgotten, they would let it heat without end, so they open by themselves, each time again: above that temperature nobody can hold them shut.
    { id: 'dampers-open', latch: false, resetWhenClear: true, label: 'Air dampers opened: lead too hot after a trip', ruleClass: 'protection', delayMs: 60_000, condition: linkMelts, effects: [{ ...writes('dampers-open', 'DMP.positionDemand'), value: 100 }, writes('by-heat', 'DMP.openedByHeat')] },

    // Once, when the last battery is empty: springs open them. A plain control: a person can wind them shut again, on the spot.
    { id: 'dampers-spring', latch: false, resetWhenClear: true, label: 'Air dampers opened by their springs: no power', ruleClass: 'normalControl', delayMs: 0, condition: is('DMP.byHand'), effects: [{ ...writes('dampers-spring', 'DMP.positionDemand'), value: 100 }, writes('by-springs', 'DMP.openedBySprings')] },

    turbineTrip('manual', 'Turbine tripped by hand', is('TG.trip')),
    turbineTrip('vacuum', 'Turbine trip: condenser vacuum lost', reads('COND.pressure', '>', valueOf('condenserTripPa'))),
    // Water would break its blades. No steam generator that isolates itself lets any into the line: this is for the one that did not.
    turbineTrip('line-water', 'Turbine trip: water in the steam line', reads('HDR.waterInLine', '>', valueOf('steamLineWaterPercent'))),
    // With nowhere to give its power it would run too fast at once.
    turbineTrip('grid', 'Turbine trip: grid lost', reads('GRID.energized', '==', false)),
    turbineTrip('reactor', 'Turbine trip after a reactor trip', tripped),
    // With the breaker closed and no steam the grid would turn it, which heats the blades: real sets trip on it.
    turbineTrip('no-power', 'Turbine trip: it gives no power', all(is('TG.onLine'), reads('TG.electricPower', '<', valueOf('turbineNoPowerMw'))), valueOf('turbineNoPowerS')),

    alarm('bank-a', 'protection', 'high', 'Gravity bank not in', 'The bank of heavy rods has not reached the bottom in time. Watch neutron power.', valueOf('shutdownRodFallS'), all(tripped, reads('RODS.heavyRodsIn', '==', false))),
    alarm('bank-b', 'protection', 'high', 'Spring bank not in', 'The bank of light rods has not reached the bottom in time. Watch neutron power.', valueOf('shutdownRodFallS'), all(tripped, reads('RODS.lightRodsIn', '==', false))),

    ...units.map(unit => alarm(`pump-off-${unit}`, 'lead', 'medium', `Lead pump ${unit} stopped`, `The motor of lead pump ${unit} is off. If its bus has power and no tube beside it is broken, start it again, on its card. At power a second pump lost trips the reactor.`, 1, reads(`LP${unit}.driven`, '==', false))),
    // Its stop within a second is what tells it from a pump whose motor is off: that one runs down for seven.
    ...units.map(unit => alarm(`pump-stuck-${unit}`, 'lead', 'high', `Lead pump ${unit} seized`, `The rotor of lead pump ${unit} stands fast. It stopped within a second, and its protection took the motor off. It cannot be started again: a start is refused. Lead runs backwards through its steam generator, which takes no heat, and the unit runs back to the lead flow that is left. A second pump lost trips the reactor at power: stop no other pump. Where a procedure asks to start the lead pumps, leave this one out.`, 0, is(`LP${unit}.stuck`))),
    alarm('pumps-off', 'lead', 'high', 'Lead pumps stopped', 'Three or more of the eight are off, though their buses have power. The list in the box "The unit now" names them. At power two slow pumps trip the reactor by themselves within seconds: if it does not trip, press "Reactor trip". Then start the pumps again, on their cards.', 1, reads('CORE.pumpsOff', '>=', manyFrom)),
    // One that was just started is up to speed before that.
    ...units.map((unit, index) => alarm(`pump-${unit}`, 'lead', 'medium', `Lead pump ${unit} slow`, `Lead pump ${unit} runs far below the speed asked for. A second slow pump trips the reactor.`, 10, all(pumpsSlow[index]!, is(`LP${unit}.driven`)))),
    // It comes by a reading, and only a reading says that it is over.
    ...coldPlaces.map(({ id, path, name, given }) => alarm(`cold-${id}`, 'lead', 'medium', `Lead cold ${name.replace('steam generator', 'SG')}`, `Lead ${name} is below ${celsius('coldLeadAlarmC')}, and it freezes at ${celsius('leadFreezingC')}. ${againstCold}`, 2,
      given === undefined ? reads(path, '<', valueOf('coldLeadAlarmC')) : all(given, reads(path, '<', valueOf('coldLeadAlarmC'))), given === undefined ? undefined : all(given, reads(path, '>=', valueOf('coldLeadAlarmC'))))),
    alarm('cold-legs', 'lead', 'medium', 'Lead cold behind the SGs', `Behind three or more steam generators lead is below ${celsius('coldLeadAlarmC')}, and it freezes at ${celsius('leadFreezingC')}. ${againstCold}`, 2, reads('COLD.coldLegs', '>=', manyFrom)),
    alarm('lead-action', 'lead', 'high', 'Lead near freezing', `${leadStates.freezing.meaning} The alarm for the place names it. ${againstCold}`, 1, leadStates.freezing.holds),
    ...units.map(unit => alarm(`feed-held-${unit}`, 'steam', 'medium', `Feed ${unit} held shut`, `The lead leaving steam generator ${unit} went below 370 °C, so its feedwater is held shut until that lead is above ${celsius('coldLeadAlarmC')}.`, 0, is(`SG${unit}.feedHeldShut`))),
    alarm('feeds-held', 'steam', 'medium', 'Feedwater held shut', `The lead leaving three or more steam generators went below 370 °C, so the feedwater of each is held shut until its lead is above ${celsius('coldLeadAlarmC')}.`, 0, reads('FWH.feedsHeld', '>=', manyFrom)),
    ...units.map(unit => alarm(`feed-valve-${unit}`, 'steam', 'high', `Feed valve ${unit} stuck`, `It is not where its controller wants it. After a trip its cold water can freeze the lead: isolate steam generator ${unit}, which shuts a second valve.`, 5, is(`SG${unit}.valveStuck`))),
    ...units.map(unit => alarm(`feed-second-${unit}`, 'steam', 'medium', `SG ${unit} off, valve stuck`, `Its feedwater valve does not shut. A second valve behind it holds the feedwater shut for as long as steam generator ${unit} is told to isolate: leave it so, and cool with the other seven.`, 0, is(`SG${unit}.stuckBehindSecond`))),
    ...units.map(unit => alarm(`water-${unit}`, 'steam', 'high', `SG ${unit} sends water`, `Water comes into the steam line from steam generator ${unit}. After 10 seconds it isolates itself. If it does not, isolate it by hand now.`, 2, is(`SG${unit}.waterForSteam`))),
    ...units.map(unit => alarm(`safety-stuck-${unit}`, 'steam', 'high', `SG ${unit} safety valve stuck`, `It should have shut. In service, the unit blows its steam into the air, and the plant loses water. Isolate steam generator ${unit}, if that is not done yet: it cuts its feedwater and ends the loss, unless its steam valve is stuck too: an alarm of its own says that. Then leave it so.`, 5, is(`SG${unit}.safetyValveStuck`))),    // By pair, as the drawing has them: each alarm names its place, and cold feedwater does not ring sixteen of them.
    ...pairs.flatMap(pair => {
      const tubes = `SG${pair}.coldestTubeTemperature`, which = unitsOf(pair).join(' or ')
      return [
        alarm(`tube-cold-${pair.toLowerCase()}`, 'lead', 'medium', `SG ${which} tubes cold`, `A tube in one of the two is below ${celsius('coldTubeAlarmC')}, and lead freezes on it at ${celsius('leadFreezingC')}. While feedwater flows to the colder of the two, isolate it.`, 1, reads(tubes, '<', valueOf('coldTubeAlarmC'))),
        alarm(`tube-freezing-${pair.toLowerCase()}`, 'lead', 'high', `SG ${which}: lead about to freeze`, `A tube in one of the two is below ${celsius('coldTubeUrgentC')}, and lead freezes on it at ${celsius('leadFreezingC')}. While feedwater flows to the colder of the two, isolate it now.`, 0, reads(tubes, '<', valueOf('coldTubeUrgentC'))),
        alarm(`tube-frozen-${pair.toLowerCase()}`, 'lead', 'high', `SG ${which}: lead frozen`, 'Cut its feedwater. If its lead pump runs, keep it running: hot lead melts it again. Shut wholly, it lets no lead through.', 0, reads(`SG${pair}.frozenShut`, '>', 2)),
      ]
    }),
    alarm('cooldown', 'lead', 'medium', 'Lead cools too fast', `${leadStates.tooFast.meaning} ${procedureSays}`, 60, all(noHeat, leadStates.tooFast.holds, not(leadStates.tooHot.holds))),
    // Hours before the limit itself, by the same reckoning as the page "Between hot and frozen". In the first minutes after a trip that reckoning jumps.
    alarm('hot-soon', 'lead', 'medium', 'Lead near hot limit', `With all settings as they are, lead outside the hot pool is reckoned to pass ${celsius('hotStandbyAlarmC')} in less than ${valueOf('limitNearH')} hours, or has passed it. The button "Hot or frozen" shows when and why. ${procedureSays}`, 300, is('COLD.nearHot')),
    alarm('cold-soon', 'lead', 'medium', 'Lead near cold limit', `With all settings as they are, the coldest lead is reckoned to fall below ${celsius('coldLeadAlarmC')} in less than ${valueOf('limitNearH')} hours, or is below it. The button "Hot or frozen" shows when and why. ${procedureSays}`, 300, is('COLD.nearCold')),
    // The hottest lead outside the hot pool, as on that page: the pool, where the link sits, is an hour behind it on the way up. In an ordinary trip the lead above the pump outlets is past the limit for up to three minutes.
    alarm('heating-up', 'lead', 'high', 'Lead too hot after the trip', `Lead outside the hot pool is above ${celsius('hotStandbyAlarmC')}. ${procedureSays}`, 300, all(noHeat, reads('COLD.hottestLead', '>', valueOf('hotStandbyAlarmC')))),
    // Some lead passes this limit in every trip, for minutes: behind the steam generators, longer behind one that is isolated. The whole pool does not, so here there is nothing to wait for.
    alarm('pool-too-hot', 'lead', 'high', 'Cold pool too hot after the trip', `The cold pool is above ${celsius('hotStandbyAlarmC')}: all of its lead, and not only some behind the steam generators. After a trip at low load that lasts up to two hours, while feedwater cools it. ${procedureSays}`, 10, all(noHeat, reads('COLD.temperature', '>', valueOf('hotStandbyAlarmC')))),
    // It says what the link did until a person sets a position that holds: below the limit. Dampers that are stuck no link opens: their own alarm speaks then.
    alarm('dampers-link', 'lead', 'medium', 'Heat opened dampers', `The cold pool was above ${celsius('hotStandbyAlarmC')} for a minute, and a link there let the air dampers go: springs open them fully, whatever was asked for. Above that temperature they open again each time, a minute after they are asked for less. Below it, a position set on their card holds.`, 0, all(is('DMP.openedByHeat'), reads('DMP.stuck', '==', false)), any(is('DMP.stuck'), all(not(leadStates.tooHot.holds), reads('DMP.openedByHeat', '==', false)))),
    alarm('heating-the-air', 'lead', 'medium', 'Lead heated with open dampers', 'The lead heaters are on, and the air dampers are more than 20 % open: the heaters work against the air cooling. Set the dampers to 0 %, on their card. In a start leave them open, and look why the lead gets cold.', 60, heatersAgainstAir),
    // Two alarms of a start.
    alarm('rods-stopped', 'protection', 'medium', 'Rods stopped, too fast', `The neutrons rose faster than ${valueOf('startupRateBlock')} powers of ten a minute, so the regulating rods stopped where they are. Draw them no further. Ask for 2 % less than they are withdrawn, and wait until they stand still. If the neutrons rise even then, the reactor is critical: go on with the step "Let the neutrons rise" of the procedure.`, 0, is('CORE.rodsStopped')),
    alarm('outlet-warms', 'lead', 'medium', 'Core outlet warms too fast', `In a start the lead that leaves the core may warm by about ${valueOf('cooldownKPerH')} °C an hour, and it warms by more than ${valueOf('outletWarmsAlarmKPerH')}. Put the regulating rods on automatic: they bring it back to that course by themselves. If that is refused, power is below 1 %: ask for 2 % less than they are withdrawn.`, 60,
      all(is('CORE.starting'), is('CORE.measuredAtOutlet'), reads('CORE.outletChangePerHour', '>', valueOf('outletWarmsAlarmKPerH'))),
      any(reads('CORE.starting', '==', false), all(is('CORE.measuredAtOutlet'), reads('CORE.outletChangePerHour', '<=', valueOf('outletWarmsAlarmKPerH'))))),
    alarm('outlets-differ', 'lead', 'medium', 'Core outlet: A and B differ', `The two thermometers at the core outlet are more than ${valueOf('thermometersDifferC')} °C apart, so one of them is wrong. At power the regulating rods follow one of the two, right or wrong. If that is the wrong one, the lead gets too hot or too cold by about half of its error. The card of the reactor says which one that is.`, 30, reads('CORE.outletsDiffer', '>', valueOf('thermometersDifferC'))),
    alarm('inlets-differ', 'lead', 'medium', 'Core inlet and pool bottom differ', `The thermometers at the core inlet and at the bottom of the pool stand in the same lead and are more than ${valueOf('thermometersDifferC')} °C apart, so one of them is wrong. Feedwater and regulating rods go by one of the two, right or wrong, and hold that one near ${celsius('coreInletC')}. So a reading near ${celsius('coreInletC')} proves nothing. The card of the reactor shows both beside the cold pool, where this lead comes from.`, 30, reads('CORE.inletsDiffer', '>', valueOf('thermometersDifferC'))),
    ...([['a', 'A', 'B'], ['b', 'B', 'A']] as const).map(([id, one, other]) => alarm(`outlet-${id}-silent`, 'lead', 'medium', `Core outlet ${one}: no reading`, `Thermometer ${one} at the core outlet gives no reading. The trip "Core outlet lead too hot" now rests on ${other} alone: compare ${other} with "By the assemblies", on the card of the reactor. Regulating rods that follow ${one} stand still: let them follow ${other}, there too.`, 2, not(is(`CORE.measuredAt${one}`)))),
    alarm('outlet-silent', 'lead', 'high', 'Core outlet: no reading', `Neither thermometer at the core outlet gives a reading, and the regulating rods stand still on automatic. Above 10 % power the reactor trips after ${valueOf('outletLostTripS')} seconds. What the lead does there now, only "By the assemblies" shows, on the card of the reactor.`, 0, not(is('CORE.measuredAtOutlet'))),
    alarm('inlet-silent', 'lead', 'medium', 'Core inlet: no reading', 'The thermometer at the core inlet gives no reading. On automatic, regulating rods that go by it stand still, and the feedwater follows the load but no longer the lead. Let both go by the bottom of the pool, on the card of the reactor. If that gives no reading either, leave the load as it is.', 2, not(is('CORE.measuredAtInlet'))),
    alarm('bottom-silent', 'lead', 'medium', 'Pool bottom: no reading', 'The thermometer at the bottom of the pool gives no reading. On automatic, regulating rods that go by it stand still, and the feedwater follows the load but no longer the lead. Let both go by the core inlet, on the card of the reactor. If that gives no reading either, leave the load as it is.', 2, not(is('COLD.measuredAtBottom'))),
    alarm('spread', 'lead', 'high', 'One part of the core too hot', `Its lead leaves more than ${valueOf('spreadAlarmK')} °C above the mean: something, most likely slag, keeps lead from it. At power, put the lead pumps by hand at full speed, on the card of any lead pump, and lower the load. Do not pull rods. If "Hottest over mean", in the detail of the reactor, goes on rising, all this only gains minutes: trip the reactor. A trip slows the pumps: after it, put those that run by hand at full speed again. Hydrogen, on the card Lead chemistry, clears slag in days.`, 10, partTooHot),
    alarm('cladding-hot', 'lead', 'high', 'Fuel cladding hot', `The hottest cladding is above ${celsius('claddingAlarmC')}, its limit for long operation. At power, start any lead pump that stands, put all of them by hand at full speed, and lower the load; trip the reactor if it goes on rising. ${procedureSays}`, 2, reads('CORE.claddingTemperature', '>', valueOf('claddingAlarmC'))),
    // A vessel that leaks. The detector between the walls tells it first; the levels of a tight plant move by the lead pumps alone, and never so far.
    alarm('lead-between-walls', 'lead', 'high', 'Lead between the vessel\'s walls', `The detector at the lowest point of the guard vessel stands in lead: the vessel leaks, and no hand can mend it. Trip the reactor, and ${slowPumps}. Both pools fall until the lead outside the wall stands as high as they do, after about an hour. The guard vessel is close enough to leave the tubes of the steam generators under lead then, as long as the lead pumps run slowly or stand. The gas over the lead gets the room the lead leaves: the argon supply opens, if it is not lost, and for about half an hour the gas pressure stands below its alarm all the same.`, 2, is('COLD.leadBetweenWalls')),
    alarm('level-low', 'lead', 'medium', 'Lead level low', `The hot pool stands below ${levelLow} % of its gauge. A tight vessel never reads so little, whatever its lead pumps do: look whether lead stands between the vessel's walls. If the reactor is on, trip it, and ${slowPumps}. Below ${levelVeryLow} % the reactor trips by itself.`, 5, reads('HOT.level', '<', levelLow)),
    alarm('level-very-low', 'lead', 'high', 'Lead level very low', `The hot pool stands below ${levelVeryLow} % of its gauge, and the reactor trips by that. The steam generators take their lead from above their tubes, and 4 cm are left over them. Fast lead pumps draw the hot pool down: ${slowPumps}, or stop them. If they stay fast, less lead comes over the edges of the steam generators than they draw, and the upper tubes stand dry: the alarm "SG tubes stand dry" then says so.`, 2, reads('HOT.level', '<', levelVeryLow)),
    // Only after a leak, and only with fast pumps: the hot pool of a tight vessel stands 40 cm or more over the edges of the steam generators, whatever its pumps do.
    alarm('tubes-dry', 'lead', 'high', 'SG tubes stand dry', `The lead pumps draw more lead than comes into the steam generators: the hot pool stands only a few centimetres over the edges of their inlets, at the top of their tubes. So the pumps have drawn down the lead inside the steam generators, and the tubes above it are dry and take no heat. "Tubes under lead", in the detail of each pair, says what share is left. Put the lead pumps on automatic, which runs them slowly after a trip, or slow or stop them by hand: within a minute the lead covers the tubes again. Not calculated: a pump that draws gas once its steam generator is empty.`, 2, reads('HOT.tubesCovered', '<', 100)),

    // What of it is shut and stopped is not promised here but read, each time it is told (said.ts).
    ...units.map(unit => alarm(`tube-broken-${unit}`, 'gas', 'high', `SG ${unit} tube broken`, 'The steam in the gas over the lead is from this tube. Cool with the other seven.', 0, is(`SG${unit}.tubeBreak`))),
    // The one thing that keeps a unit from being isolated: its feedwater has two valves in a row, its steam only one. Five seconds after the valve was told to shut, which takes a sound one two.
    ...units.map(unit => alarm(`steam-valve-${unit}`, 'steam', 'high', `SG ${unit} steam valve stuck`, `Steam generator ${unit} was told to isolate, and its steam valve does not shut. Its feedwater is shut, but it stays on the steam header. If one of its tubes leaks, steam from the other seven blows on through that tube into the gas over the lead, for as long as the header has pressure, and the plant loses that water. Isolating it does not end such a leak: a search for a leak cannot clear this unit. Have the valve freed and shut by hand, on the card Main steam or of its pair. ${takes('steamValveFreedMin')}. Leave the unit isolated meanwhile, and see that the make-up pump runs, on the card of the condenser.`, 0, is(`SG${unit}.steamValveStuck`))),
    alarm('gas-low', 'gas', 'medium', 'Gas pressure low', `From ${valueOf('lidLiftsKpa')} kPa below the pressure outside, at 99 kPa, the seals of the lid lift and air is drawn in, the faster the lower the gas stands: so the gas falls no further than about 10 kPa under the air outside. The nitrogen of that air shows in the gas, and its oxygen goes into the lead. Bring back the argon supply, or cool more slowly.`, 5, reads('VESSEL.coverGasPressure', '<', pa('coverGasLowMpa'))),
    alarm('gas-high', 'gas', 'high', 'Gas vent almost wide open', `If moisture and hydrogen are high too, it is steam from a tube, and at ${Math.round(1_000 * valueOf('coverGasTripMpa'))} kPa the reactor trips. If not, too much argon comes in: the vent just carries it off, and the bottles last about ${Math.floor(valueOf('argonStoreKg') / valueOf('argonSupplyGPerS') / 3.6)} hours.`, 2, reads('VESSEL.coverGasPressure', '>', pa('coverGasVentMpa'))),
    alarm('moisture', 'gas', 'medium', 'Moisture in the gas', `A tube leaks, or the meter is off. With more than 10 ppm of hydrogen it is a tube, unless ${afterHydrogen}. ${oneAfterTheOther('')} A healthy one takes about five minutes to come back.`, 5, reads('VESSEL.moisture', '>', valueOf('moistureAlarmPpm'))),
    alarm('moisture-high', 'gas', 'high', 'Much moisture in the gas', `With more than 10 ppm of hydrogen a tube leaks, unless ${afterHydrogen}. ${oneAfterTheOther(' now')} A leak that goes on trips the reactor, by the gas pressure, about half an hour after this alarm. With about 5 ppm of hydrogen the meter is off: have it changed, and isolate none.`, 5, reads('VESSEL.moisture', '>', valueOf('moistureUrgentPpm'))),
    alarm('disc', 'gas', 'high', 'Bursting disc open', 'The gas over the lead blew out to the relief tank. Steam follows it for as long as a tube leaks. A disc cannot be shut again: the unit stays shut down.', 0, any(is('RT.discOneBurst'), is('RT.discTwoBurst'))),
    // It says what happened, and stays: what went out is out. Only a relief tank under pressure brings the gas so high.
    alarm('lid-blew', 'gas', 'high', 'Gas blew out at the lid', `The gas over the lead stood above ${10 * valueOf('lidHoldsMpa')} bar. The seals of the lid lifted, and gas went into the room over the lid, unfiltered: "Gas blown out at the seals of the lid", on the card Heating and gas, says how much. Below that pressure the seals sit again. Only a relief tank under pressure brings the gas so high: one that boils while steam generators are emptied into it. While the alarm "Relief tank boils" stands, isolate one steam generator at a time, and wait a minute before the next. This alarm stays until the scene begins anew.`, 0, reads('VESSEL.gasLostAtLid', '>', 0)),
    alarm('relief-tank-warm', 'steam', 'medium', 'Relief tank warm', 'Steam has condensed in it. Each steam generator that is isolated warms it by about 2 °C, so a search through all eight can bring this alarm. Only the air of the room cools it, by about half a degree an hour. If it gets warmer while none is being isolated, see that the leaking steam generator is isolated.', 1, reads('RT.temperature', '>', valueOf('reliefTankHotC'))),
    alarm('relief-tank-hot', 'steam', 'high', 'Relief tank near boiling', 'It soon condenses no more steam. Isolate the leaking steam generator now.', 1, reads('RT.temperature', '>', valueOf('reliefTankLimitC'))),
    // A degree under it: the air of the room cools the water a little between two gusts of steam.
    alarm('relief-tank-boils', 'steam', 'high', 'Relief tank boils', `Its water is at ${valueOf('reliefTankBoilsC')} °C and condenses no more steam. Steam that still comes in blows off to the air, through the vent and filter of the tank. That takes pressure: the gas over the lead stands higher for it. Isolate the leaking steam generator now. If one of the alarms "SG 1 tube broken" to "SG 8 tube broken" stands, the plant has isolated that one by itself, and no more steam comes, unless its steam valve does not shut: an alarm of its own says that. Hot steam boils water away with it, and the level of the tank falls.`, 1, reads('RT.temperature', '>', valueOf('reliefTankBoilsC') - 1)),
    // Only hot steam through boiling water takes water away, so this comes after "Relief tank boils" and never without it. It stays: nothing fills the tank again.
    alarm('relief-tank-low', 'steam', 'high', 'Relief tank: water low', `Hot steam has boiled water away: a third of a kilogram for each kilogram that came. The tank stands below ${tankLow} %. At ${tankPipesFree} % the ends of the pipes from the discs stand free, and the level falls no further. From then on nothing washes or condenses what comes from the gas over the lead: it goes to the air through the filter of the tank alone. Nor does water hold the gas back any more: when little steam comes, or none, the argon supply blows on through the open pipe, about 20 kg an hour, and "Gas pressure low" comes though the supply is sound. Have the bottles changed in time, on the card Heating and gas. Nothing here fills the tank again. End the steam: see that the leaking steam generator is isolated and that its steam valve is shut.`, 1, reads('RT.level', '<', tankLow)),
    alarm('dampers', 'lead', 'medium', 'Air dampers stuck', 'They are not where they were asked to be. Shut, they let the air take little heat from the vessel: after a trip only feedwater then cools the lead.', 65, is('DMP.stuck')),
    alarm('heaters-lost', 'lead', 'medium', 'Half the lead heaters lost', 'The rods on bus A get no current. At power nothing needs them. After a trip the other half can hold the lead for months, while bus B has power and the air dampers are shut.', 2, is('VESSEL.heatersLost')),
    alarm('argon-lost', 'gas', 'medium', 'Argon supply lost', `Nothing holds up the gas pressure when the lead cools. At power there is time. After a trip the gas shrinks as the lead cools: once it stands ${valueOf('lidLiftsKpa')} kPa below the air outside, air is drawn in as fast as it shrinks. Have the supply mended, on the card Heating and gas. ${takes('argonSupplyMendedMin')}.`, 5, is('VESSEL.argonLost')),
    alarm('air-in-gas', 'gas', 'medium', 'Air gets into the gas', `Nitrogen in the gas over the lead comes only from air, and its oxygen goes into the lead. Drawn in by low gas pressure, that can be too much within the hour; from a seal that leaks, within hours. If the gas pressure is low, bring back the argon supply. If not, a seal leaks: stop dosing oxygen and send hydrogen through the lead. That slows it. Only a tight seal ends it: have it found and mended, on the card Lead chemistry. ${takes('sealMendedMin')}, and air gets in until then.`, 5, reads('VESSEL.nitrogen', '>', valueOf('airInGasAlarmPpm'))),
    alarm('argon-store', 'gas', 'medium', 'Little argon left', `When it is used up, nothing tops up the gas over the lead. Have the bottles changed, on the card Heating and gas. ${takes('argonBottlesChangedMin')}.`, 5, reads('VESSEL.argonStore', '<', 100)),

    alarm('oxygen-low', 'gas', 'medium', 'Too little oxygen in the lead', 'The skin that keeps lead off the steel is no longer sure to hold. Dose oxygen. There are days, not minutes.', 60, reads('OX.oxygen', '<', valueOf('oxygenLowPercent') / 100)),
    alarm('oxygen-high', 'gas', 'high', 'Too much oxygen in the lead', 'Lead oxide falls out where the lead is coldest, and slag can block the core. Find where air gets in, stop dosing, and send hydrogen through the lead.', 60, reads('OX.oxygen', '>', valueOf('oxygenHighPercent') / 100)),
    alarm('oxygen-sensors', 'gas', 'medium', 'Oxygen sensors disagree', 'One is off by a factor of three. If three agree, believe them and have the fourth changed, on the card Lead chemistry. Two against two: two places in the lead may truly differ.', 60, is('OX.sensorsApart')),
    alarm('slag', 'gas', 'high', 'Slag in the lead', 'Lead oxide has fallen out. The core can catch it: watch the hottest assembly and the flow resistance on the card of the reactor. Send hydrogen through the lead and keep the lead warm.', 60, reads('OX.slag', '>', 1)),

    // The load asked for follows at 5 % a minute, and the lead with it: only what stays behind for half a minute is worth a word.
    alarm('short-of-lead', 'lead', 'medium', 'Too little lead flow', 'It limits the output: the load asked for needs more lead than flows, so the feedwater is held back. Start any lead pump that stands, or ask for less load.', 30, is('TG.shortOfLead')),
    alarm('turbine', 'steam', 'medium', 'Turbine tripped', `Steam can go to the condenser by the bypass while that holds its vacuum. If the reactor is on, it stays on, at no more than half power: find the cause and reset the trip. The turbine then runs up, in ${valueOf('turbineRunUpMin')} minutes at most, goes on the grid at its full speed, and takes up load by ${valueOf('turbineLoadingPercentPerMin')} % a minute. Without steam it does not run up, and on the grid it trips by itself after half a minute without power. After a reactor trip the turbine stays off.`, 0, is('TG.tripped')),
    // Only with the breaker by hand: by itself it closes in the step in which the turbine reaches its speed.
    alarm('breaker-open', 'steam', 'medium', 'Turbine at speed, breaker open', `The turbine turns without load, and the bypass has the steam. The plant makes half its full load at most. The generator breaker is by hand. Close it, or put it on automatic: the turbine then takes up load by ${valueOf('turbineLoadingPercentPerMin')} % a minute.`, valueOf('breakerOpenAlarmS'), is('TG.waitsForBreaker')),
    // All eight isolated, each by a hand or by itself, or the feed pumps stopped, with a reactor below a tenth of its power: above it, it has tripped by then.
    // It begins with the reactor on. A trip alone does not end it: the decay heat goes on, and the outside air is too little for days.
    alarm('no-feedwater', 'steam', 'high', 'No steam generator takes heat', `No feedwater flows, and nothing but the outside air takes heat from the lead. Trip the reactor if it is on. Put no steam generator back in service before that: its water would take much heat at once from a reactor that makes little. ${procedureSays}`, 10,
      all(notShutDown, reads('CORE.starting', '==', false), noWater), any(reads('FWH.flow', '>=', 0.5), all(shutDown, not(leadStates.tooHot.holds)))),
    // The same with some water. How much flows for the power tells nothing: on the ordinary way to 5 MW it is too little for nine minutes, because the lead has to get warmer. Where the lead
    // ends up tells it. Water back at once would meet a reactor that has gone down by its own warmth, so the text asks for the trip first.
    alarm('little-heat', 'steam', 'medium', 'Steam generators take too little heat', `The lead in the cold pool, before the core, is above ${celsius('poolHotAtPowerC')}: the steam generators have taken too little heat. Trip the reactor, then find out why: feedwater by hand, or steam generators isolated.`, 60,
      all(notShutDown, not(noWater), reads('COLD.temperature', '>', valueOf('poolHotAtPowerC'))), any(shutDown, noWater, reads('COLD.temperature', '<', valueOf('poolHotAtPowerC') - 10))),
    alarm('header-low', 'steam', 'medium', 'Steam pressure low', 'At this pressure the top heater cannot hold the feedwater hot at full load. No control here sets the steam pressure: the turbine valves and the bypass hold it by themselves. Watch the feedwater, on the card of the top heater.', 5, reads('HDR.pressure', '<', valueOf('headerLowMpa'))),
    // Every turbine trip lifts the pressure for three seconds; only longer than that is worth an alarm.
    alarm('header-high', 'steam', 'high', 'Steam pressure high', 'The steam pressure nears the safety valves. Check the bypass.', 5, reads('HDR.pressure', '>', valueOf('headerHighMpa'))),
    // Steam that is shut in lifts the valves for a second, again and again, for hours. So the alarm stands from the first blow until none has come for some minutes: one alarm, not sixty an hour.
    alarm('safety-valve', 'steam', 'high', 'Safety valve open', `A steam generator blows steam through its safety valve, or one did in the last ${valueOf('safetyAlarmHoldsMin')} minutes. The valves open at ${Math.round(10 * valueOf('safetyValveMpa'))} bar and shut ${valueOf('safetyValveShutsPercent')} % lower, so with steam that has no other way out they blow for a second, rest, and blow again. The card of each steam generator shows whether its valve is open now. Each blow loses water. Find why the steam has no way out: the turbine bypass needs the condenser's vacuum, and that needs sea water.`, 0, is('HDR.safetyValveOpened')),
    // The steam generator's own alarm "SG n sends water" comes first and names it. This one says that the water has reached the line, and what the plant does about it.
    alarm('line-water', 'steam', 'high', 'Water in the steam line', `More than ${valueOf('steamLineWaterPercent')} % of the main steam line is water. Its drains have opened by themselves and take up to ${valueOf('steamLineDrainKgPerS')} kg/s, more than the feedwater pumps can bring, to the deaerator and on to the condenser: the line cannot fill. The turbine is tripped and the top heater's steam is shut; the trip cannot be reset while the water stands. The water comes from a steam generator whose feedwater does not boil and which has not isolated itself: its alarm "SG 1 sends water", or that of another, names it. Isolate that one by hand now, on its card. Its feedwater then shuts, and with it its steam unless that valve is stuck, and the drains empty the line within a minute. Do not wait: until then its water goes round and round, cools, and freezes the lead on its tubes. Not calculated: what the water does to the pipes on its way.`, 2, reads('HDR.waterInLine', '>', valueOf('steamLineWaterPercent'))),
    alarm('feedwater-cold', 'steam', 'medium', 'Feedwater getting cold', 'Feedwater leaves the top heater below its limit. Its card shows whether heating steam still flows. If none does, no control here brings it back. At full load no lead freezes on the tubes then; with less load the feedwater gets colder. An alarm of its own says when tubes get cold.', 2, reads('TOP.outletTemperature', '<', valueOf('coldFeedwaterAlarmC'))),
    alarm('feedwater-freezing', 'steam', 'high', 'Feedwater colder than freezing lead', 'It reaches the steam generators now. Cut it, on the card of the feed pumps.', 1, all(reads('FWH.temperature', '<', valueOf('coldFeedwaterUrgentC')), reads('FWH.flow', '>', 0.1))),
    ...(['A', 'B'] as const).map(pump => alarm(`sea-pump-${pump.toLowerCase()}`, 'steam', 'medium', `Sea pump ${pump} stopped`, `With one pump the condenser still takes the steam of full load, at a poorer vacuum and with less output. With none it takes steam for less than a minute: then the turbine and, at power, the reactor trip. Both pumps always run, so there is no other to start. If one stands while its bus has power, its motor has failed: have it mended, on the card of the sea pumps. ${takes('pumpMendedMin')}. If both stopped at once while their buses have power, the intake is blocked: have it cleared, on the card of the condenser or of the sea pumps. ${takes('seaIntakeClearedMin')}. If they stopped one after the other, both motors have failed: have them mended, both at once.`, 0, is(`SP.${pump.toLowerCase()}Stands`))),
    // The second pump starts by itself; the alarm says that the reserve is used up, and what follows if it did not start.
    alarm('condensate-pump', 'steam', 'medium', 'Condensate pump 1 stopped', `Its bus has power, so its motor has failed. Pump 2 starts by itself if bus B has power, and one pump is enough for full load: "Pumps running" on the card of the condensate pumps then reads 1. If it reads 0, no condensate reaches the deaerator, and the feedwater pumps stop when that is down to ${valueOf('feedPumpsStopPercent')} % of its level: get power to bus B, or have pump 2 mended with this one if it has failed too. Have pump 1 mended, on the card of the condensate pumps. ${takes('pumpMendedMin')}. Until then no pump stands in reserve. Afterwards both run until the load is below about nine tenths; then pump 2 stops by itself.`, 0, is('CP.oneStands')),
    // Ten seconds, so that it does not come for the few in which a pump that ran beside pump 1 comes to a stand and is wanted no more.
    alarm('condensate-pump-2', 'steam', 'medium', 'Condensate pump 2 does not run', `It is wanted, since pump 1 does not run or is not enough, and its bus has power: so its motor has failed. If "Pumps running" on the card of the condensate pumps reads 0, no condensate reaches the deaerator, and the feedwater pumps stop when that is down to ${valueOf('feedPumpsStopPercent')} % of its level; at power the reactor then trips. Have it mended, on the card of the condensate pumps. ${takes('pumpMendedMin')}, for one pump or for both.`, 10, is('CP.twoStands')),
    alarm('vacuum', 'steam', 'medium', 'Condenser vacuum poor', 'The condenser pressure rises. Check the sea water.', 5, reads('COND.pressure', '>', valueOf('condenserHighPa'))),
    // Water that the plant loses, in the order in which it shows: the make-up pump starts, the condenser falls all the same, the tank of make-up water runs low, the deaerator falls, and the feedwater pumps stop.
    alarm('make-up', 'steam', 'medium', 'Make-up pump runs', `It brings ${makeUp.pump} kg/s into the condenser from a tank of ${makeUp.tank} t. On automatic it starts by itself when the condensate level is below ${makeUp.start} %, and stops at ${makeUp.stop} %: the plant loses water. Find where it goes. A safety valve that stays open blows more than the pump brings: isolate its steam generator, which ends that loss. The card of the condenser shows what is left in the tank.`, 5, is('COND.makeUpRuns')),
    // It says itself that it is wanted and stands; a pump that nobody wants fails unseen.
    alarm('make-up-pump', 'steam', 'medium', 'Make-up pump does not run', `The condensate level or a person's hand asks for it, its tank holds water and a bus has power: so the pump has failed. Until it runs, nothing replaces the water the plant loses. Have it mended, on the card of the condenser. ${takes('makeUpPumpMendedMin')}. Meanwhile find where the water goes, and end the loss.`, 5, is('COND.makeUpStands')),
    alarm('make-up-low', 'steam', 'medium', 'Make-up water low', `The tank of make-up water holds less than ${makeUp.low} % of its ${makeUp.tank} t. When it is empty, nothing replaces the water the plant loses. Have it filled, on the card of the condenser: after about ${makeUp.fillsAfter} minutes ${makeUp.fills} kg/s run into it, half of what the pump takes. That gains time and does not end the loss: end it now. If it cannot be ended, trip the reactor by hand while feedwater still flows: after a trip the plant needs far less water.`, 5, reads('COND.makeUpLevel', '<', makeUp.low)),
    alarm('condensate-level', 'steam', 'medium', 'Condensate level low', `The plant loses more water than the make-up pump brings, or that pump does not run: it has failed, its switch stands by hand, its tank is empty, or no bus has power. Find where the water goes: a safety valve that stays open? When the condenser is empty, the deaerator falls, and at ${valueOf('feedPumpsStopPercent')} % of its level the feedwater pumps stop.`, 5, reads('COND.level', '<', valueOf('condensateLowPercent'))),
    alarm('deaerator-level', 'steam', 'medium', 'Deaerator level low', `The feedwater pumps draw from this tank. At ${valueOf('feedPumpsStopPercent')} % they stop, and at power the reactor trips. If the plant loses water, end the loss, and see that the make-up pump runs, on the card of the condenser.`, 5, reads('DEA.level', '<', valueOf('deaeratorLowPercent'))),
    alarm('feed-pumps-dry', 'steam', 'high', 'Feed pumps stopped: no water', `The deaerator stands below ${valueOf('feedPumpsStopPercent')} % of its level, and the feedwater pumps have stopped before they run dry. At power the reactor trips by "Feedwater lost". Until water is back, only the outside air cools the lead. Bring water back: end the loss, and see that the make-up pump runs, on the card of the condenser. At ${valueOf('feedPumpsBackPercent')} % the feedwater pumps start again by themselves.`, 0, is('FP.shortOfWater')),

    alarm('grid', 'electrical', 'high', 'Grid lost', 'The grid gives no power and takes none, so the turbine is shut. The buses have power only while their diesels run. The turbine trip cannot be reset until the grid is back.', 0, reads('GRID.energized', '==', false)),
    ...(['A', 'B'] as const).map(bus => alarm(`bus-${bus.toLowerCase()}`, 'electrical', 'high', `Bus ${bus} without power`, `Lead pumps ${bus === 'A' ? '1, 3, 5 and 7' : '2, 4, 6 and 8'} and sea pump ${bus} get no power from it. The card of diesel ${bus} shows whether its diesel runs.`, 0, reads(`BUS${bus}.energized`, '==', false))),
    ...(['A', 'B'] as const).map(bus => alarm(`diesel-${bus.toLowerCase()}`, 'electrical', 'high', `Diesel ${bus} does not run`, `Bus ${bus} is dead and its diesel stands. Press its start once. If it does not run then, its fault must be found at the machine. With both buses dead two days or more after a trip, the procedure "${afterTripProcedures.noPower.title}" says what to do.`, 3, is(`DG${bus}.stands`))),
    ...(['A', 'B'] as const).map(bus => alarm(`battery-${bus.toLowerCase()}`, 'electrical', 'medium', `Battery ${bus} low`, 'Less than an hour is left in it, and its bus has no power. When both batteries are empty, springs open the air dampers, unless they are stuck, and a person has to set them on the spot.', 5, all(reads(`BAT${bus}.charge`, '>', 0), reads(`BAT${bus}.charge`, '<', 25), reads(`BUS${bus}.energized`, '==', false)))),
    ...(['A', 'B'] as const).map(bus => alarm(`battery-empty-${bus.toLowerCase()}`, 'electrical', 'medium', `Battery ${bus} empty`, 'Nothing is left in it, and its bus has no power. A real control room would lose readings with it.', 0, all(reads(`BAT${bus}.charge`, '<=', 0), reads(`BUS${bus}.energized`, '==', false)))),
    alarm('dampers-by-hand', 'lead', 'medium', 'Dampers only by hand', 'Both batteries are empty, and no motor moves the air dampers. When that came, springs opened them once, unless they were stuck: their card shows where they stand. Ask for a position there, and a person on the spot winds them to it, in about 10 minutes for the full way.', 0, is('DMP.byHand')),
  ],
}
