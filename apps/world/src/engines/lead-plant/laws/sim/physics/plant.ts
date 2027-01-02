import { pairs, units, unitsOf } from '../../plant/graph.ts'
import { repairs } from '../../plant/repairs.ts'
import { valueOf } from '../../plant/values.ts'
import type { HeatBook, Orders, Readings } from './contract.ts'
import { flowPrimary, giveLead, heatPrimary, readPrimary } from './primary.ts'
import type { PhysicsState } from './state.ts'
import { busesOf, frozenPaOf, readSteam, stepSteam } from './steam.ts'
import { doneIn, readWork, stepWork } from './work.ts'

// The unit's calculation: the order of its two halves in a step, and the readings that are only sums of theirs: the
// pairs a drawing shows, and what each line carries. Beside the two halves it counts the time of the people who were
// sent out into the plant (work.ts).

/** Orders as the unit starts: everything runs, every controller is automatic, nothing is asked of the protection. */
export const startingOrders: Readonly<Record<string, number | boolean>> = {
  'CORE.flowAutomatic': true, 'CORE.flowDemand': 100, 'CORE.rodsAutomatic': true, 'CORE.rodsFollowB': false, 'CORE.inletFromBottom': false, 'CORE.rodDemand': 60, 'RODS.draw': false, 'FP.feedAutomatic': true, 'FP.feedDemand': 100,
  'TG.trip': false, 'TG.tripOrder': false, 'TG.loadDemand': valueOf('grossPowerMw'), 'TG.loadSetByTrip': false, 'TG.loadSetByPerson': false, 'TOP.steamLost': false, 'COND.seaWaterLost': false, 'COND.makeUpAutomatic': true, 'COND.makeUpRun': false, 'COND.makeUpPumpFails': false, 'SP.aFails': false, 'SP.bFails': false, 'CP.oneFails': false, 'CP.twoFails': false,
  'DMP.positionDemand': 100, 'VESSEL.heatersAutomatic': true, 'VESSEL.heaterDemand': 100, 'VESSEL.argonLost': false, 'VESSEL.argonValveSticks': false, 'VESSEL.moistureDrifts': false, 'VESSEL.heatersLost': false, 'DMP.openedByHeat': false, 'DMP.openedBySprings': false, 'DMP.setByPerson': false, 'DMP.fallenShut': false, 'GRID.lost': false,
  'OX.dosersAutomatic': true, 'OX.doserDemand': 0, 'OX.hydrogen': false, 'OX.airLeak': false, 'CORE.slagLoosens': false, 'CORE.outletAReadsLow': false, 'CORE.outletBReadsHigh': false, 'CORE.inletReadsLow': false, 'COLD.bottomReadsHigh': false, 'CORE.outletASilent': false, 'CORE.outletBSilent': false, 'CORE.inletSilent': false, 'COLD.bottomSilent': false, 'COLD.vesselLeaks': false, 'OX.sensorDrifts': false, 'DGA.start': false, 'DGB.start': false, 'DGA.stop': false, 'DGB.stop': false, 'DGA.fails': false, 'DGB.fails': false, 'GCB.automatic': true, 'GCB.close': false, 'GCB.open': false,
  'PROT.manualTrip': false, 'CORE.tripOrder': false,
  ...Object.fromEntries(repairs.map(({ order }) => [order, false])),
  ...Object.fromEntries(units.flatMap(unit => [[`SG${unit}.isolate`, false], [`SG${unit}.feedValveSticks`, false], [`SG${unit}.steamValveSticks`, false], [`SG${unit}.staysOpen`, false], [`SG${unit}.safetyValveSticks`, false], [`SG${unit}.tubeLeaks`, false], [`SG${unit}.tubeBroken`, false], [`SG${unit}.tubeBreak`, false], [`LP${unit}.run`, true], [`LP${unit}.speedDemand`, 100], [`LP${unit}.seizes`, false]])),
}

/** One step, with each half's heat account of it. */
export const stepBooked = (state: PhysicsState, orders: Orders, seconds: number): { readonly state: PhysicsState; readonly books: { readonly primary: HeatBook; readonly steam: HeatBook } } => {
  const flowing = flowPrimary(state.primary, orders, { buses: busesOf(state.steam), frozenPa: frozenPaOf(state.steam), loadShare: state.steam.feed.loadShare }, seconds)
  const given = giveLead(flowing)
  const steam = stepSteam(state.steam, orders, given, seconds)
  const primary = heatPrimary(flowing, orders, given, steam.back, seconds)
  const work = stepWork(state.work, orders, seconds)
  // Full bottles are connected: that is all the work on them does. The argon has no part in the heat account.
  const done = doneIn(state.work, work)
  const withBottles = done.includes('argonBottles') ? { ...primary.state, gas: { ...primary.state.gas, storeKg: valueOf('argonStoreKg') } } : primary.state
  // The tank of make-up water is connected: from now on it fills by itself, until it is full (steam.ts).
  const withWater = done.includes('makeUpTank') ? { ...steam.state, makeUp: { ...steam.state.makeUp, fills: true } } : steam.state
  return { state: { primary: withBottles, steam: withWater, work }, books: { primary: primary.book, steam: steam.book } }
}
export const stepPlant = (state: PhysicsState, orders: Orders, seconds: number): PhysicsState => stepBooked(state, orders, seconds).state

/** Each pair's readings, by the readings of its two units: their sum, their mean, or the lower or higher of them. */
const ofPair: Readonly<Record<string, 'sum' | 'mean' | 'least' | 'most'>> = {
  'SG.heat': 'sum', 'SG.leadOutletTemperature': 'least', 'SG.coldestTubeTemperature': 'least', 'SG.frozenShut': 'most', 'SG.steamTemperature': 'mean', 'SG.steamFlow': 'sum', 'SG.leadFlow': 'sum', 'SG.tubesCovered': 'least',
  'FV.position': 'mean', 'FV.flow': 'sum', 'SV.position': 'mean', 'SV.flow': 'sum',
}
const unitReading: Readonly<Record<string, string>> = { 'SG.leadFlow': 'LP.flow', 'FV.position': 'SG.feedValvePosition', 'FV.flow': 'SG.feedFlow', 'SV.position': 'SG.steamValvePosition', 'SV.flow': 'SG.steamFlow' }
/** What each line carries: the flow of a part at one of its ends. */
const lineFlow: Readonly<Record<string, string>> = {
  'CORE-HOT': 'CORE.leadFlow', 'COLD-CORE': 'CORE.leadFlow', 'HDR-TCV': 'TCV.flow', 'TCV-TG': 'TCV.flow', 'TG-COND': 'TG.exhaustFlow', 'HDR-BYP': 'BYP.flow', 'BYP-COND': 'BYP.flow', 'HDR-TOP': 'TOP.steamFlow', 'TOP-HPH': 'TOP.drainToHeaters',
  'COND-CP': 'CP.flow', 'CP-LPH': 'CP.flow', 'LPH-DEA': 'CP.flow', 'DEA-FP': 'FP.flow', 'FP-HPH': 'FP.flow', 'HPH-TOP': 'FP.flow', 'TOP-FWH': 'FP.flow',
  'SEA-SP': 'SP.flow', 'SP-COND': 'SP.flow', 'COND-OUTFALL': 'SP.flow', 'AIR-DMP': 'DMP.flow', 'DMP-RVAC': 'DMP.flow', 'RVAC-STACK': 'DMP.flow',
  ...Object.fromEntries(pairs.flatMap(pair => [
    [`HOT-SG${pair}`, `SG${pair}.leadFlow`], ...unitsOf(pair).flatMap(unit => [[`SG${pair}-LP${unit}`, `LP${unit}.flow`], [`LP${unit}-COLD`, `LP${unit}.flow`]]),
    [`FWH-FV${pair}`, `FV${pair}.flow`], [`FV${pair}-SG${pair}`, `FV${pair}.flow`], [`SG${pair}-SV${pair}`, `SV${pair}.flow`], [`SV${pair}-HDR`, `SV${pair}.flow`],
  ])),
}
/** Whether a cable has power, by a reading that says so: yes itself, or more than nothing. With the breaker closed the generator's cable has the grid's voltage, also while it gives nothing. */
const cableLive: Readonly<Record<string, string>> = {
  'TG-GCB': 'GCB.closed', 'GCB-GRID': 'GCB.closed', 'GRID-BUSA': 'GRID.energized', 'GRID-BUSB': 'GRID.energized', 'DGA-BUSA': 'DGA.power', 'DGB-BUSB': 'DGB.power', 'BUSA-BATA': 'BUSA.energized', 'BUSB-BATB': 'BUSB.energized',
}
/** The two single readings a pair's reading is made of; none where the path is no pair's. */
const madeOf = (path: string): readonly string[] => {
  const match = /^(SG|FV|SV)([A-D])\.(.+)$/u.exec(path)
  if (match === null) return []
  const [part, reading] = (unitReading[`${match[1]}.${match[3]}`] ?? `${match[1]}.${match[3]}`).split('.') as [string, string]
  return unitsOf(match[2] as typeof pairs[number]).map(unit => `${part}${unit}.${reading}`)
}
/** Worked out once: a step reads them ten times a second. */
const pairReadings = Object.entries(ofPair).flatMap(([name, how]) => pairs.map(pair => {
  const [part, reading] = name.split('.') as [string, string], path = `${part}${pair}.${reading}`
  return { path, how, of: madeOf(path) as readonly [string, string] }
}))
const flowOfLines = Object.entries(lineFlow).map(([line, from]) => ({ path: `${line}.flowKgPerS`, from }))
const powerOfCables = Object.entries(cableLive).map(([cable, from]) => ({ path: `${cable}.energized`, from }))
const leadLeaving = units.map(unit => `SG${unit}.leadOutletTemperature`)

export const readPlant = (state: PhysicsState, orders: Orders): Readings => {
  const read: Record<string, number | boolean> = Object.assign(readPrimary(state.primary, orders), readSteam(state.steam, orders), readWork(state.work))
  for (const { path, how, of } of pairReadings) {
    const first = read[of[0]] as number, second = read[of[1]] as number
    read[path] = how === 'sum' ? first + second : how === 'mean' ? (first + second) / 2 : how === 'least' ? Math.min(first, second) : Math.max(first, second)
  }
  // A start begins as the first bank leaves the bottom, and ends when the feedwater follows the load again. A trip ends it too.
  const afterTrip = state.steam.feed.afterTrip || state.primary.rods.shutDown, starting = afterTrip && orders('CORE.tripOrder') !== true && read['CORE.rodsIn'] !== true
  read['CORE.starting'] = starting
  read['CORE.shutDown'] = afterTrip && !starting
  // The lead side knows its volumes; the lead that leaves a generator is colder than the volume it runs into.
  read['COLD.coldestLead'] = Math.min(Number(read['COLD.coldestLead']), ...leadLeaving.map(path => Number(read[path])))
  // Counted here once, for the rules: three or more of one kind have one cause. A pump that has no power, or stands beside a broken tube, does not count.
  read['CORE.pumpsOff'] = units.filter(unit => read[`LP${unit}.driven`] === false && read[unit % 2 === 1 ? 'BUSA.energized' : 'BUSB.energized'] === true && orders(`SG${unit}.tubeBreak`) !== true).length
  read['COLD.coldLegs'] = leadLeaving.filter(path => Number(read[path]) < valueOf('coldLeadAlarmC')).length
  read['FWH.feedsHeld'] = units.filter(unit => read[`SG${unit}.feedHeldShut`] === true).length
  for (const { path, from } of flowOfLines) read[path] = read[from]!
  for (const { path, from } of powerOfCables) read[path] = typeof read[from] === 'number' ? read[from] > 0 : read[from] === true
  return read
}
