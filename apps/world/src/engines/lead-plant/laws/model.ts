import { z } from 'zod'
import type { OperationalObject } from '../../../core/model/index.ts'

// What an LFR-01 unit's object carries, and the names the page and the server share. The page loads this file, so it
// imports nothing of the plant's runtime.

export const lfrPluginId = 'lfr-1'
export const lfrCategoryId = 'lfr-1-plants'
export const lfrStatusId = 'world.lfr-1.status'
export const lfrControlWriteId = 'world.lfr-1.control.write'

export const lfrTripResetId = 'world.lfr-1.trip.reset'
export const lfrEventId = 'world.lfr-1.event.cause'
export const lfrOperationsLogId = 'world.lfr-1.operations.log'
/** What an instructor let happen. For persons only, as causing it is. */
export const lfrEventsLogId = 'world.lfr-1.events.log'
export const lfrLogSheetId = 'world.lfr-1.log-sheet.read'
export const lfrSignalsReadId = 'world.lfr-1.signals.read'

interface Control {
  readonly path: string
  readonly label: string
  /** The parts of the picture whose faceplates offer it. */
  readonly at: ReadonlyArray<string>
}
/** Pressed once; the plant lets it go by itself. */
export interface PressControl extends Control { readonly form: 'press'; /** It trips something, so a slip of the hand must not set it off. */ readonly trips: boolean; /** What the plant loses by it, where that is not simply taken back: said before it is pressed a second time. */ readonly loses?: string; /** It sends people out into the plant: the reading of the minutes they still need. */ readonly left?: string }
/** Stays as it is put, with the word for each of its two positions. */
export interface SwitchControl extends Control { readonly form: 'switch'; readonly on: string; readonly off: string; /** Where the second word reads first, as A before B. */ readonly offFirst?: true }
/** A number asked for, between the limits its signal declares (tests/lfr-1-plugin.test.ts holds them equal). */
export interface NumberControl extends Control { readonly form: 'number'; readonly min: number; readonly max: number; readonly step: number; readonly unit: string; /** The switch of the controller that sets it while automatic. */ readonly automatic?: string; /** Said beside it. */ readonly note?: string; /** Why no less than the least is taken, and what to do instead. */ readonly whyNotLess?: string; /** A slider stops at whole numbers and at this one. */ readonly full?: number
  /** Where not only a person sets it: the signals that say who did, a person last, the latest that can have done it first. */ readonly setBy?: ReadonlyArray<{ readonly path: string; readonly who: string }> }
/** How a person is named among those who set a number. */
export const aPerson = 'by a person'
export type LfrControl = PressControl | SwitchControl | NumberControl

const percent = { form: 'number', min: 0, max: 100, step: 1, unit: '%' } as const
const byHand = { form: 'switch', on: 'Automatic', off: 'By hand' } as const
const lanes = (['A', 'B', 'C', 'D'] as const).flatMap((pair, index) => [index * 2 + 1, index * 2 + 2].map(unit => ({ pair, unit })))
/**
 * Parts whose 3D model is a whole building, by the shared component that shows it, each as the drawing names it. Their cards open it with the building's name
 * beside the machine's own (ui/ElementActions.svelte): under "Turbine" alone a hall with the machines of three units says nothing of which one is meant.
 */
export const lfrInBuildings: ReadonlyArray<{ readonly component: string; readonly building: string; readonly parts: Readonly<Record<string, string>> }> = [
  { component: 'lead-plant-turbine-hall', building: 'turbine hall', parts: { TG: 'Turbine', COND: 'Condenser', DEA: 'Deaerator', FP: 'Feed pumps', HPH: 'HP heaters' } },
  { component: 'lead-plant-reactor-building', building: 'reactor building', parts: { BUSA: 'Bus A', BUSB: 'Bus B', BATA: 'Battery A', BATB: 'Battery B' } },
]
export const lfrBuildingOf = (id: string): { readonly component: string; readonly building: string; readonly name: string } | undefined =>
  lfrInBuildings.flatMap(({ component, building, parts }) => parts[id] === undefined ? [] : [{ component, building, name: parts[id] }])[0]
/** Everything a person works on the unit, in the order it is shown. */
export const lfrControls: ReadonlyArray<LfrControl> = [
  { path: 'PROT.manualTrip', label: 'Reactor trip', at: ['CORE'], form: 'press', trips: true, loses: 'What power the reactor makes is gone at once, and the turbine stops with it. To get it back takes the reset of the trip and a whole start.' },
  { path: 'TG.trip', label: 'Turbine trip', at: ['TG'], form: 'press', trips: true, loses: 'What the turbine gives is gone at once, and a reactor that is on runs back to half power. The trip is to be reset, and the turbine to run up again, before it gives anything.' },
  { path: 'TG.loadDemand', label: 'Load asked for', at: ['TG'], form: 'number', min: 5, max: 57.8, step: 0.1, unit: 'MW', full: 57.8, note: 'Full load is 57.8 MW at the generator. The least is 5 MW.', whyNotLess: 'The least load is 5 MW, or no water would cool the reactor: to stop the unit, go to 5 MW, then trip the reactor by hand', setBy: [{ path: 'TG.loadSetByTrip', who: 'by the last reactor trip' }, { path: 'TG.loadSetByPerson', who: aPerson }] },
  { path: 'CORE.rodsAutomatic', label: 'Regulating rods', at: ['CORE'], ...byHand },
  { path: 'CORE.rodsFollowB', label: 'Regulating rods follow', at: ['CORE'], form: 'switch', on: 'Thermometer B', off: 'Thermometer A', offFirst: true },
  { path: 'CORE.inletFromBottom', label: 'Core inlet taken from', at: ['CORE'], form: 'switch', on: 'Bottom of the pool', off: 'Core inlet', offFirst: true },
  { path: 'CORE.rodDemand', label: 'Rods withdrawn, asked for', at: ['CORE'], ...percent, automatic: 'CORE.rodsAutomatic', note: 'In a start the reactor is critical near 50 %: go there in steps.' },
  { path: 'RODS.draw', label: 'Shutdown rods', at: ['CORE'], form: 'switch', on: 'Draw out', off: 'Hold', offFirst: true },
  { path: 'FP.feedAutomatic', label: 'Feedwater', at: ['FP'], ...byHand },
  { path: 'FP.feedDemand', label: 'Feedwater asked for', at: ['FP'], ...percent, automatic: 'FP.feedAutomatic' },
  // Make-up water (sim/physics/steam.ts): on automatic its pump goes by the condensate level; by hand a person starts and stops it.
  { path: 'COND.makeUpAutomatic', label: 'Make-up pump', at: ['COND'], ...byHand },
  { path: 'COND.makeUpRun', label: 'Make-up pump, by hand', at: ['COND'], form: 'switch', on: 'Run', off: 'Stop' },
  { path: 'CORE.flowAutomatic', label: 'Speed of all lead pumps', at: lanes.map(({ unit }) => `LP${unit}`), ...byHand },
  { path: 'CORE.flowDemand', label: 'Speed asked for, all lead pumps', at: lanes.map(({ unit }) => `LP${unit}`), ...percent, automatic: 'CORE.flowAutomatic', note: 'Sets all eight at once.' },
  ...lanes.flatMap(({ unit }): ReadonlyArray<LfrControl> => [
    { path: `LP${unit}.run`, label: `Lead pump ${unit}`, at: [`LP${unit}`], form: 'switch', on: 'Run', off: 'Stop' },
    { path: `LP${unit}.speedDemand`, label: `Speed of lead pump ${unit}`, at: [`LP${unit}`], ...percent, automatic: 'CORE.flowAutomatic' },
  ]),
  ...lanes.map(({ pair, unit }): LfrControl => ({ path: `SG${unit}.isolate`, label: `Steam generator ${unit}`, at: [`SG${pair}`], form: 'switch', on: 'Isolated', off: 'In service' })),
  { path: 'DMP.positionDemand', label: 'Air dampers open', at: ['DMP'], ...percent, setBy: [{ path: 'DMP.openedBySprings', who: 'by the springs' }, { path: 'DMP.openedByHeat', who: 'by heat' }, { path: 'DMP.setByPerson', who: aPerson }] },
  { path: 'VESSEL.heatersAutomatic', label: 'Lead heaters', at: ['VESSEL'], ...byHand },
  { path: 'VESSEL.heaterDemand', label: 'Heating asked for', at: ['VESSEL'], ...percent, automatic: 'VESSEL.heatersAutomatic', note: 'They stay off above 420 °C.' },
  { path: 'OX.dosersAutomatic', label: 'Oxygen dosers', at: ['OX'], ...byHand },
  { path: 'OX.doserDemand', label: 'Oxygen dosing asked for', at: ['OX'], ...percent, automatic: 'OX.dosersAutomatic' },
  { path: 'OX.hydrogen', label: 'Hydrogen through the lead', at: ['OX'], form: 'switch', on: 'On', off: 'Off' },
  { path: 'DGA.start', label: 'Start diesel A', at: ['DGA'], form: 'press', trips: false },
  { path: 'DGB.start', label: 'Start diesel B', at: ['DGB'], form: 'press', trips: false },
  // Only while the grid carries its bus; the refusal says so.
  { path: 'DGA.stop', label: 'Stop diesel A', at: ['DGA'], form: 'press', trips: false },
  { path: 'DGB.stop', label: 'Stop diesel B', at: ['DGB'], form: 'press', trips: false },
  // Automatic, it closes in the moment the turbine is at its speed, as it always did. By hand a person closes it, at that speed and onto a grid that is there, and may open it.
  { path: 'GCB.automatic', label: 'Generator breaker', at: ['GCB'], ...byHand },
  { path: 'GCB.close', label: 'Close the generator breaker', at: ['GCB'], form: 'press', trips: false },
  // It takes the turbine off the grid, and the plant runs back to half load.
  { path: 'GCB.open', label: 'Open the generator breaker', at: ['GCB'], form: 'press', trips: true, loses: 'What the unit gives the grid is gone at once, and a reactor that is on runs back to half power. The breaker is to be closed again, with the turbine at full speed, before the unit gives anything.' },
  // People sent out into the plant (plant/repairs.ts): each takes its time, and the part says how many minutes are left. A faceplate's button has one line for these words.
  { path: 'VESSEL.mendArgonSupply', label: 'Have the argon supply mended', at: ['VESSEL'], form: 'press', trips: false, left: 'VESSEL.minutesToArgonSupply' },
  { path: 'VESSEL.changeBottles', label: 'Have the argon bottles changed', at: ['VESSEL'], form: 'press', trips: false, left: 'VESSEL.minutesToBottles' },
  { path: 'VESSEL.changeMoistureMeter', label: 'Have the moisture meter changed', at: ['VESSEL'], form: 'press', trips: false, left: 'VESSEL.minutesToMoistureMeter' },
  // One order for all eight: the card of each pair offers it, and that of the main steam.
  { path: 'HDR.freeSteamValve', label: 'Have the stuck steam valve shut by hand', at: ['HDR', 'SGA', 'SGB', 'SGC', 'SGD'], form: 'press', trips: false, left: 'HDR.minutesToSteamValve' },
  { path: 'OX.mendSeal', label: 'Have the leaking seal mended', at: ['OX'], form: 'press', trips: false, left: 'OX.minutesToSeal' },
  { path: 'OX.changeSensor', label: 'Have the wrong oxygen sensor changed', at: ['OX'], form: 'press', trips: false, left: 'OX.minutesToSensor' },
  { path: 'COND.clearIntake', label: 'Have the sea water intake cleared', at: ['COND', 'SP'], form: 'press', trips: false, left: 'COND.minutesToIntake' },
  { path: 'SP.mendPump', label: 'Have the sea pump that stands mended', at: ['SP', 'COND'], form: 'press', trips: false, left: 'SP.minutesToPump' },
  { path: 'CP.mendPump', label: 'Have the condensate pump that stands mended', at: ['CP', 'COND'], form: 'press', trips: false, left: 'CP.minutesToPump' },
  { path: 'COND.mendMakeUpPump', label: 'Have the make-up pump mended', at: ['COND'], form: 'press', trips: false, left: 'COND.minutesToMakeUpPump' },
  { path: 'COND.fillMakeUpTank', label: 'Have the make-up tank filled', at: ['COND'], form: 'press', trips: false, left: 'COND.minutesToMakeUpWater' },
  { path: 'CORE.changeOutletThermometer', label: 'Have an outlet thermometer changed', at: ['CORE'], form: 'press', trips: false, left: 'CORE.minutesToOutletThermometer' },
  { path: 'CORE.changeInletThermometer', label: 'Have the inlet or pool thermometer changed', at: ['CORE'], form: 'press', trips: false, left: 'CORE.minutesToInletThermometer' },
]
/** What shows the reset of a standing trip: the parts the trip stopped. */
export const lfrResetAt: ReadonlyArray<string> = ['CORE', 'TG']

/** The instructor's window shows them in these groups, in this order. */
export const lfrEventGroups = {
  steam: 'Turbine, steam and feedwater',
  lead: 'Lead pumps and core',
  power: 'Electric power',
  heat: 'Lead heaters and air cooling',
  gas: 'Steam generator tubes and the gas over the lead',
  oxygen: 'Air and oxygen in the lead',
} as const
/** With a group it is something that goes wrong; `back` names the event that takes it back, which stands beside it and has no group of its own. */
export interface LfrEvent { readonly id: string; readonly label: string; readonly what: string; readonly group?: keyof typeof lfrEventGroups; readonly back?: string; /** What the plant loses for the rest of the session, where neither an event nor the crew brings it back. */ readonly loses?: string }
/** What an instructor lets happen to the unit, to see what it does: no operator's control, so it stands in the instructor's window alone. The trip and the pumps can be put right with the controls. */
export const lfrEvents = [
  { id: 'turbine-trip', label: 'Turbine trip', what: 'Its valves shut at once. The reactor runs back to half power by itself and stays on. Nothing takes this back: reset the trip, and the turbine runs up and takes its load again.', group: 'steam' },
  { id: 'top-heater-steam-lost', label: 'Heating steam lost', what: 'The top heater no longer warms the feedwater.', group: 'steam', back: 'top-heater-steam-back' },
  { id: 'top-heater-steam-back', label: 'Heating steam back', what: 'The top heater gets its steam again.' },
  { id: 'sea-water-lost', label: 'Sea water lost', what: 'The intake is blocked and both sea pumps stop. The condenser cannot take steam for long.', group: 'steam', back: 'sea-water-back' },
  { id: 'sea-water-back', label: 'Sea water back', what: 'The intake is clear and the sea pumps run again.' },
  { id: 'sea-pump-stops', label: 'Sea pump A stops', what: 'Its motor fails. Pump B runs on, and the condenser gets warmer. Both pumps always run: there is no third to start.', group: 'steam', back: 'sea-pump-runs' },
  { id: 'sea-pump-b-stops', label: 'Sea pump B stops', what: 'Its motor fails. Pump A runs on, and the condenser gets warmer. With both failed the condenser cannot take steam for long.', group: 'steam', back: 'sea-pump-runs' },
  { id: 'sea-pump-runs', label: 'Sea pumps run again', what: 'The motors of both are sound again, and each runs if its bus has power.' },
  { id: 'condensate-pump-stops', label: 'Condensate pump 1 stops', what: 'Its motor fails. Pump 2, which stands in reserve, starts by itself if bus B has power.', group: 'steam', back: 'condensate-pump-runs' },
  { id: 'condensate-pump-2-stops', label: 'Condensate pump 2 stops', what: 'Its motor fails. While it stands in reserve nothing shows it. When pump 1 stops too, no condensate flows.', group: 'steam', back: 'condensate-pump-runs' },
  { id: 'condensate-pump-runs', label: 'Condensate pumps can run again', what: 'The motors of both are sound again. Pump 1 runs if its bus has power. Pump 2 goes back to reserve once less than 38 kg/s flow: at full load both run on.' },
  { id: 'make-up-pump-fails', label: 'Make-up pump fails', what: 'Nothing shows it until the pump is wanted: when the plant has lost water and the condensate level is below 45 %, or when a person runs it by hand.', group: 'steam', back: 'make-up-pump-runs' },
  { id: 'make-up-pump-runs', label: 'Make-up pump can run again', what: 'It is sound again, and it runs when it is wanted.' },
  { id: 'feed-valve-sticks', label: 'Feedwater valve 1 sticks', what: 'It stays as far open as it is, whatever is asked of it.', group: 'steam', back: 'feed-valve-free' },
  { id: 'feed-valve-free', label: 'Feedwater valve 1 moves again', what: 'It goes where its controller wants it.' },
  { id: 'self-isolation-lost', label: 'Steam generator 1 cannot isolate itself', what: 'It no longer shuts itself off when water comes instead of steam. With a stuck feedwater valve and a trip, the crew then has about six minutes.', group: 'steam', back: 'self-isolation-back' },
  { id: 'self-isolation-back', label: 'Steam generator 1 isolates itself again', what: 'Its own protection works again.' },
  { id: 'safety-valve-sticks', label: 'Safety valve 1 sticks open', what: 'Steam generator 1 blows its steam into the air, and the plant loses water.', group: 'steam', back: 'safety-valve-shuts' },
  { id: 'safety-valve-shuts', label: 'Safety valve 1 shuts again', what: 'It opens and shuts by its pressure again.' },
  { id: 'lead-pump-stops', label: 'One lead pump stops', what: 'The first lead pump that runs loses its motor. The crew can start it again.', group: 'lead' },
  { id: 'lead-pump-seizes', label: 'A lead pump seizes', what: 'The rotor of the first lead pump that runs stands fast within a second, and its protection takes the motor off. Nobody can start it again: it stays so until a new session begins.', group: 'lead', loses: 'That lead pump is lost for the rest of the session.' },
  { id: 'all-lead-pumps-stop', label: 'All lead pumps stop', what: 'Lead then flows only by its own warmth. The crew can start them again.', group: 'lead' },
  { id: 'slag-loosens', label: 'Slag drifts to the core', what: 'Old lead oxide comes loose from the walls and closes the inlets of the core bit by bit. The mean outlet temperature hides it. It stays there until a new session begins.', group: 'lead', loses: 'The way for the lead that it closes in the core stays closed for the rest of the session.' },
  { id: 'vessel-leaks', label: 'The vessel leaks', what: 'Lead runs through a crack low in the vessel into the space between it and the guard vessel. Both pools fall by about 1 % of their gauges a minute at first, and stop after about an hour, when the lead outside stands as high as they do. A crack does not mend: it stays until a new session begins.', group: 'lead', loses: 'The lead that runs out does not come back, and the crack stays for the rest of the session.' },
  { id: 'outlet-a-low', label: 'Outlet thermometer A reads low', what: 'Of the two at the core outlet it shows 1 °C less with every minute, 30 °C at most. Rods that follow it make the lead too hot, by half of that.', group: 'lead', back: 'outlet-thermometer-changed' },
  { id: 'outlet-b-high', label: 'Outlet thermometer B reads high', what: 'Of the two at the core outlet it shows 1 °C more with every minute, 30 °C at most. Rods that follow A do not mind.', group: 'lead', back: 'outlet-thermometer-changed' },
  { id: 'outlet-thermometer-changed', label: 'Outlet thermometer changed', what: 'Both at the core outlet show what is there again.' },
  { id: 'core-inlet-low', label: 'Core inlet reads too low', what: 'At power only. It shows 1 °C less with every minute, 30 °C at most. Feedwater and rods go by it: the lead gets up to 15 °C too hot, and at full load the output falls.', group: 'lead', back: 'inlet-thermometer-changed' },
  { id: 'pool-bottom-high', label: 'Bottom of the pool reads too high', what: 'At power only. It shows 1 °C more with every minute, 30 °C at most. Nothing goes by it, unless a person chose it.', group: 'lead', back: 'inlet-thermometer-changed' },
  { id: 'inlet-thermometer-changed', label: 'Core inlet or pool thermometer changed', what: 'Core inlet and bottom of the pool show what is there again.' },
  { id: 'outlet-a-silent', label: 'Outlet thermometer A gives no reading', what: 'Rods that follow it stand still, and the trip by the core outlet rests on B alone.', group: 'lead', back: 'outlet-a-back' },
  { id: 'outlet-a-back', label: 'Outlet thermometer A reads again', what: 'After 10 seconds the rods go by it again.' },
  { id: 'outlet-b-silent', label: 'Outlet thermometer B gives no reading', what: 'With A silent too, the reactor trips after 60 seconds, unless one of them reads again before.', group: 'lead', back: 'outlet-b-back' },
  { id: 'outlet-b-back', label: 'Outlet thermometer B reads again', what: 'It counts for the trip at once.' },
  { id: 'core-inlet-silent', label: 'Core inlet gives no reading', what: 'Rods that go by it stand still, and the feedwater follows the load but no longer the lead.', group: 'lead', back: 'core-inlet-back' },
  { id: 'core-inlet-back', label: 'Core inlet reads again', what: 'After 10 seconds feedwater and rods go by it again.' },
  { id: 'pool-bottom-silent', label: 'Bottom of the pool gives no reading', what: 'Nothing goes by it, unless a person chose it.', group: 'lead', back: 'pool-bottom-back' },
  { id: 'pool-bottom-back', label: 'Bottom of the pool reads again', what: 'It shows what is there again.' },
  { id: 'grid-lost', label: 'Grid lost', what: 'The turbine trips. Both buses are dead until the diesels take them after 10 seconds, and the lead pumps that slow down meanwhile trip the reactor. With both diesels running beforehand the buses keep their power, and the reactor stays on at half power.', group: 'power', back: 'grid-back' },
  { id: 'grid-back', label: 'Grid back', what: 'It feeds both buses again. The diesels stop by themselves after 10 minutes, or by hand before. The turbine trip can be reset again.' },
  { id: 'all-power-lost', label: 'All power lost', what: 'The grid is lost and neither diesel runs. The batteries last four hours; then the air dampers can only be set by hand, on the spot.', group: 'power', back: 'diesels-back' },
  { id: 'diesels-back', label: 'Diesels can run again', what: 'Each starts by itself if its bus has no power.' },
  { id: 'heaters-lost', label: 'Half the lead heaters lost', what: 'The three rods on bus A get no current.', group: 'heat', back: 'heaters-back' },
  { id: 'heaters-back', label: 'Lead heaters back', what: 'All six rods get current again.' },
  { id: 'dampers-fall-shut', label: 'Air dampers fall shut', what: 'They stick there, and the air takes little heat from the vessel.', group: 'heat', back: 'dampers-free' },
  { id: 'dampers-free', label: 'Air dampers move again', what: 'They go where they are asked to be.' },
  { id: 'tube-leaks', label: 'A small tube leak begins', what: 'Steam from a tube gets into the lead, in any of the eight steam generators. The hole grows: about 50 minutes to a burst disc. No hand can mend it before a new session begins.', group: 'gas', loses: 'The steam generator whose tube it is is lost for the rest of the session.' },
  { id: 'tube-breaks', label: 'A tube breaks', what: 'A tube of steam generator 1 breaks right through. The first bursting disc opens within seconds, and the unit stays shut down until a new session begins.', group: 'gas', loses: 'Steam generator 1 is lost, and the unit stays shut down, for the rest of the session.' },
  { id: 'steam-valve-sticks', label: 'A steam valve sticks open', what: 'The steam valve of the steam generator whose tube leaks or is broken stays open, whatever it is told; with no such tube, that of steam generator 1. Isolated, that unit loses its feedwater but stays on the steam header: a leaking tube blows on for as long as the header has pressure. Only a valve that stands wide open sticks, and only one at a time. For "A tube breaks" press this one first: a few seconds after the break the valve has shut.', group: 'gas', back: 'steam-valve-free' },
  { id: 'steam-valve-free', label: 'The steam valve moves again', what: 'It goes where it is told: shut, if its steam generator is isolated.' },
  { id: 'moisture-meter-off', label: 'Moisture meter drifts', what: 'It shows 40 ppm more with every minute, though no steam gets into the gas.', group: 'gas', back: 'moisture-meter-changed' },
  { id: 'moisture-meter-changed', label: 'Moisture meter changed', what: 'It shows what is there again.' },
  { id: 'argon-valve-sticks', label: 'Argon valve sticks open', what: 'Argon flows in without end. The vent carries it off, and the bottles last about eleven hours.', group: 'gas', back: 'argon-valve-free' },
  { id: 'argon-valve-free', label: 'Argon valve moves again', what: 'It opens as far as the pressure asks.' },
  { id: 'argon-lost', label: 'Argon supply lost', what: 'Nothing holds up the pressure of the gas over the lead when it cools.', group: 'gas', back: 'argon-back' },
  { id: 'argon-back', label: 'Argon supply back', what: 'Argon flows again as the pressure asks for it.' },
  { id: 'air-gets-in', label: 'Air gets into the lead', what: 'A litre a minute at a seal. Nitrogen in the gas over the lead shows it within minutes; the oxygen in the lead reaches its alarm after about three hours.', group: 'oxygen', back: 'air-stops' },
  { id: 'air-stops', label: 'The seal is tight again', what: 'No more air gets into the lead.' },
  { id: 'oxygen-sensor-off', label: 'Oxygen sensor 1 reads low', what: 'It shows about a third of the oxygen there is.', group: 'oxygen', back: 'oxygen-sensor-changed' },
  { id: 'oxygen-sensor-changed', label: 'Oxygen sensor 1 changed', what: 'It shows what is there again.' },
] as const satisfies ReadonlyArray<LfrEvent>
export type LfrEventId = typeof lfrEvents[number]['id']

/** What the unit leads with at power, in this order. A display shows the first eight: the fuel cladding is one of them, for its limit is the nearest one that is real when the lead gets too hot. */
export const lfrLeadPaths: ReadonlyArray<string> = [
  'CORE.thermalPower', 'TG.electricPower', 'CORE.outletTemperature', 'CORE.claddingTemperature', 'CORE.inletTemperature', 'CORE.leadFlow', 'HDR.pressure', 'TOP.outletTemperature', 'COND.pressure', 'RVAC.heat',
]
/** And once it is shut down: how far the lead is from freezing, how fast it cools, and what makes and takes the heat. */
export const lfrShutdownLeadPaths: ReadonlyArray<string> = [
  'COLD.coldestLead', 'COLD.changePerHour', 'CORE.outletSpread', 'CORE.decayHeat', 'FP.flow', 'RVAC.heat', 'VESSEL.heaterPower', 'CORE.outletTemperature', 'CORE.leadFlow', 'HDR.pressure', 'TOP.outletTemperature',
]

/** And while it is started. The third place goes from the count, by which a person comes near critical, to the hottest cladding, once the counter stands at its end. */
const startLeads = (third: string): ReadonlyArray<string> => ['CORE.startupRate', 'CORE.wideRange', third, 'CORE.rodPosition', 'CORE.outletTemperature', 'CORE.outletChangePerHour', 'COLD.coldestLead', 'FP.flow']
export const lfrStartLeadPaths = { counting: startLeads('CORE.sourceRange'), warming: startLeads('CORE.claddingTemperature') }
/** And once the lead is hot, until a person asks for a load. */
export const lfrHotLeadPaths: ReadonlyArray<string> = ['TG.electricPower', 'TG.speed', 'CORE.claddingTemperature', 'CORE.rodPosition', 'CORE.outletTemperature', 'CORE.thermalPower', 'COLD.coldestLead', 'FP.flow']

export const lfrProjectionSchema = z.object({
  state: z.enum(['starting', 'running', 'stopped']),
  tripped: z.boolean(),
  /** A trip stands, or its rods are still in after the reset. */
  shutDown: z.boolean(),
  /** From there on, while the rods are drawn out and the reactor warms the lead. */
  startingUp: z.boolean(),
  /** There are hours to look back on: from a trip until a person asks for a load. */
  hoursKept: z.boolean(),
  /** What brought the trip in first, while a trip stands. */
  firstCause: z.string().min(1).optional(),
  /** Beside it, the alarms that stood when that trip came, in one sentence: of a trip by hand nothing else says why. */
  stoodAtTrip: z.string().min(1).optional(),
  activeAlarms: z.number().int().nonnegative(),
  /** What each alarm that stands says and asks for, the urgent ones first, and the part of the drawing it is about. */
  asks: z.array(z.object({ title: z.string().min(1), text: z.string().min(1), at: z.string().min(1).optional(), urgent: z.boolean() }).strict()),
  /** What to show first, where there is room for one thing (list.ts). */
  first: z.object({ title: z.string().min(1).optional(), text: z.string().min(1) }).strict().optional(),
  /** Why it stands still, in words. */
  reason: z.string().min(1).optional(),
  /** While a trip stands: whether it can be reset, and if not, why, in words. */
  reset: z.object({ refused: z.string().min(1).optional() }).strict().optional(),
  /** The coldest lead and where, how all lead changes, and where it freezes: what a person must never lose sight of. */
  lead: z.string().min(1).optional(),
  /** The two thermometers at the core outlet and the reading that says which is right, in one line: beside the switch that chooses between them. */
  outlets: z.string().min(1).optional(),
  /** The same for the two thermometers in the lead before the core. */
  inlets: z.string().min(1).optional(),
  /** Which of the eight steam generators are in service, in one sentence: the picture draws them in pairs and shows no single one. */
  steamGenerators: z.string().min(1).optional(),
  /** Those that fill with steam now, just back in service: their cards say so (fillsWords). */
  filling: z.array(z.number().int()).optional(),
  /** While shut down or started: how it stands now, fact by fact, and whether each is as it should be. */
  facts: z.array(z.object({ text: z.string().min(1), good: z.boolean() }).strict()).optional(),
  /** The one procedure that says what to do now, if one fits. */
  procedure: z.object({ id: z.string().min(1), title: z.string().min(1) }).strict().optional(),
  /** What each switch and number of lfrControls is set to, and whether something else than a person set it. */
  orders: z.record(z.string().min(1), z.union([z.boolean(), z.number().finite()])),
  fields: z.array(z.object({ key: z.string().min(1), label: z.string().min(1), value: z.string().min(1) }).strict()),
}).strict()
export type LfrProjection = z.infer<typeof lfrProjectionSchema>
/** Where a unit can start: at full power, or three days after a trip by hand, with the reactor shut down and the lead held warm. */
export const lfrStarts = ['full-power', 'third-day'] as const
export type LfrStart = typeof lfrStarts[number]
export const lfrPluginDataSchema = z.object({ type: z.literal(lfrPluginId), /** Full power where it is not said. */ start: z.enum(lfrStarts).optional(), projection: lfrProjectionSchema }).strict()
export const startingProjection: LfrProjection = { state: 'starting', tripped: false, shutDown: false, startingUp: false, hoursKept: false, activeAlarms: 0, asks: [], orders: {}, fields: [] }

/** Who set a number, where it is not always a person: "by heat", "by a person", or nobody since the session began. */
export const whoSet = ({ setBy }: NumberControl, orders: Readonly<Record<string, unknown>>): string | undefined => setBy === undefined ? undefined : setBy.find(({ path }) => orders[path] === true)?.who ?? 'when the session began'

/** The projection of an LFR-01 unit's object; null for any other object. */
export const lfrProjectionOf = (object: OperationalObject): LfrProjection | null => {
  if (object.pluginId !== lfrPluginId) return null
  const parsed = lfrPluginDataSchema.safeParse(object.pluginData)
  return parsed.success ? parsed.data.projection : null
}

/** "1", "1 and 3", "1, 3 and 5". */
export const named = (numbers: ReadonlyArray<number>): string => numbers.length < 2 ? numbers.join('') : `${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)}`
/**
 * What a steam generator does that was just put back in service: for minutes nothing else on the page shows that the order
 * was taken. The same words on its card, in the box and in the list. Seen in 21 cases, at power and up to ten hours after a
 * trip: 157 to 366 seconds, the longest with the others in service hours after a trip.
 */
export const fillsWords = (some: ReadonlyArray<number>): string => some.length === 1
  ? `Steam generator ${some[0]} fills with steam first. That takes 3 to 6 minutes, and no water flows to it until then.`
  : `${some.length === 8 ? 'All eight steam generators' : `Steam generators ${named(some)}`} fill with steam first. That takes 3 to 6 minutes, and no water flows to them until then.`

/** How many things of the unit are worth a look now: after a trip and in a start those of its list, at power the alarms that ask for something. */
export const toLookAt = ({ facts, asks }: LfrProjection): number => facts === undefined ? asks.length : facts.filter(({ good }) => !good).length
/** The heading of that list, the same wherever it stands. */
export const unitNowHeading = (projection: LfrProjection): string => { const left = toLookAt(projection); return left === 0 ? 'The unit now' : `The unit now: ${left} to look at` }

/** What the unit is doing, in a word or two. */
export const lfrStatusLabel = (projection: LfrProjection): string =>
  projection.state === 'stopped' ? 'Stopped' : projection.state === 'starting' ? 'Starting' : projection.tripped ? 'Tripped' : projection.startingUp ? 'Starting up' : projection.shutDown ? 'Shut down' : projection.activeAlarms > 0 ? 'Alarm active' : 'Running'
