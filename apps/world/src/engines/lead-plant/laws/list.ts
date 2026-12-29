import { heldWords, hoursWords, mixesForH, mixesWords, noneInSight, ordinaryWords } from './between.ts'
import { numberText } from '../../../core/observation/model.ts'
import { evaluateCondition, operatingMode, type PlantInstance, type VariablePath } from './plant-kit.ts'
import { afterTripProcedures, celsius, dampersGoodForH, dampersHoldFromH, heatersAgainstAir, leadStates, partTooHotAlarm, type LeadState } from './plant/after-trip.ts'
import { fillsWords, lfrControls, named, whoSet, type NumberControl } from './model.ts'
import { units } from './plant/graph.ts'
import { valueOf } from './plant/values.ts'

// The list of a shut-down unit: how it stands, fact by fact, each read from the plant at that second. It asks for nothing
// and promises nothing. What to do stands in one procedure, the one that fits (procedureNow).

export interface Fact { readonly text: string; /** Nothing to look at. */ readonly good: boolean }
type Read = (path: string) => number

/** From the trip on, and after its reset until the rods are drawn out: what matters then is the lead, no longer the output. */
export const isShutDown = ({ runtime }: PlantInstance): boolean => runtime.readVariable('CORE.shutDown' as VariablePath) === true
/** From there until the lead is as good as hot. */
export const isStarting = ({ runtime }: Pick<PlantInstance, 'runtime'>): boolean => runtime.readVariable('CORE.starting' as VariablePath) === true
/** For whoever works at it, it goes on until a person asks for a load: until then the last trip's stands. */
export const startGoesOn = (plant: PlantInstance): boolean => isStarting(plant) || !isShutDown(plant) && plant.runtime.readVariable('TG.loadSetByTrip' as VariablePath) === true
/** The low-range counter has not come to its end yet. */
export const counts = ({ runtime }: Pick<PlantInstance, 'runtime'>): boolean => Number(runtime.readVariable('CORE.sourceRange' as VariablePath)) < 1e6
/** How the lead stands once the reactor is shut down (plant/after-trip.ts): the mode the unit is in. */
export const leadState = ({ plant, runtime }: PlantInstance): LeadState | undefined => {
  const mode = operatingMode({ system: plant, runtime, modes: plant.automation.operatingModes })
  return Object.values(leadStates).find(({ id }) => id === mode?.id)
}
/** Whether part of the core has ever got too little lead: whatever tripped the reactor then, and also after a reset, what kept the lead from it may still be there. */
export const partWasTooHot = ({ protection }: { readonly protection: NonNullable<PlantInstance['protection']> }): boolean => (protection.snapshot().rules.find(({ ruleId }) => ruleId === partTooHotAlarm)?.firedCount ?? 0) > 0

const power = (read: Read): Fact => {
  const dead = (['A', 'B'] as const).filter(bus => read(`BUS${bus}.energized`) !== 1)
  return { text: dead.length === 0 ? 'Both buses have power.' : dead.length > 1 ? 'No bus has power.' : `Bus ${dead[0]} has no power.`, good: dead.length === 0 }
}
/** A pump that stands beside a broken tube has been stopped for good: it is named, and is as it has to be. */
const pumps = (read: Read): Fact => {
  const stand = units.filter(unit => read(`LP${unit}.driven`) !== 1), beside = stand.filter(unit => read(`SG${unit}.tubeBreak`) === 1), stuck = stand.filter(unit => read(`LP${unit}.stuck`) === 1 && !beside.includes(unit)), others = stand.filter(unit => !beside.includes(unit) && !stuck.includes(unit)), many = (some: ReadonlyArray<number>): string => some.length > 1 ? 'pumps' : 'pump'
  const off = `${beside.length === 0 ? '' : ` Lead ${many(beside)} ${named(beside)} ${beside.length > 1 ? 'stand' : 'stands'} beside a broken tube.`}${stuck.length === 0 ? '' : ` Lead ${many(stuck)} ${named(stuck)} ${stuck.length > 1 ? 'have' : 'has'} seized and cannot be started.`}`
  const text = stand.length === 0 ? 'All lead pumps run.' : stand.length === units.length ? 'No lead pump runs.' : others.length === 0 ? 'All other lead pumps run.' : `Lead ${many(others)} ${named(others)} ${others.length > 1 ? 'stand' : 'stands'}.`
  return { text: `${text}${off}`, good: others.length === 0 && stuck.length === 0 }
}
/** What can be wrong with one steam generator so that it has to stay isolated: the reading that its own alarm watches. */
const isolatedFor = [['tubeBreak', 'a broken tube'], ['stuckBehindSecond', 'a stuck feedwater valve'], ['safetyValveStuck', 'a stuck safety valve']] as const
/**
 * Which steam generators are isolated, and why, as far as an alarm that stands says it. One without such a reason is worth a
 * look, whoever isolated it: it takes no heat, and nothing puts it back. After a search for a small leak that is the one
 * that leaks: the plant does not know it, only the crew does.
 */
const steamGenerators = (read: Read): Fact => {
  const off = units.filter(unit => read(`SG${unit}.isolated`) === 1), stuckOpen = units.filter(unit => read(`SG${unit}.steamValveStuck`) === 1), shutting = units.filter(unit => read(`SG${unit}.isolate`) === 1 && !off.includes(unit) && !stuckOpen.includes(unit))
  const why = (unit: number): string => isolatedFor.filter(([path]) => read(`SG${unit}.${path}`) === 1).map(([, words]) => words).join(' and ')
  const others = off.filter(unit => why(unit) === ''), many = (some: ReadonlyArray<number>): string => some.length === units.length ? 'All eight steam generators are' : some.length > 1 ? `Steam generators ${named(some)} are` : `Steam generator ${named(some)} is`
  const said = [
    ...(others.length === 0 ? [] : [`${many(others)} isolated, and no alarm that stands names a fault in ${others.length > 1 ? 'them' : 'it'}.`]),
    ...off.filter(unit => !others.includes(unit)).map(unit => `Steam generator ${unit} is isolated because of ${why(unit)}.`),
    ...(shutting.length === 0 ? [] : [`${many(shutting)} being isolated.`]),
    // Told to isolate, with a steam valve that does not shut: its feedwater is shut, and it stays on the steam header.
    ...stuckOpen.map(unit => `Steam generator ${unit} is not isolated: its steam valve does not shut.`),
  ]
  const filling = units.filter(unit => read(`SG${unit}.filling`) === 1)
  return { text: [...(said.length === 0 ? ['All steam generators are in service.'] : said), ...(filling.length === 0 ? [] : [fillsWords(filling)])].join(' '), good: others.length === 0 && stuckOpen.length === 0 }
}
/** Cold in one place and too hot in the pool: both are said. */
const lead = (read: Read, state: LeadState): Fact => ({ text: (state === leadStates.freezing || state === leadStates.cold) && read('COLD.temperature') > valueOf('hotStandbyAlarmC') ? `${state.meaning} ${leadStates.tooHot.meaning}` : state.meaning, good: state.good })
/** How long the lead has until it reaches a limit, if nobody changes a setting: what the page "Between hot and frozen" explains. A limit in sight is worth a look, however far. */
const hours = (read: Read, shutDownForH: number): Fact => {
  const limits = `${Math.round(valueOf('coldLeadAlarmC'))} and ${celsius('hotStandbyAlarmC')}`, cold = read('COLD.hoursToCold'), hot = read('COLD.hoursToHot'), nearer = Math.min(cold, hot)
  const past = [...(read('COLD.coldestLead') < valueOf('coldLeadAlarmC') ? [`The coldest lead is past the cold limit (${celsius('coldLeadAlarmC')}).`] : []), ...(read('COLD.hottestLead') > valueOf('hotStandbyAlarmC') ? [`The hottest lead outside the hot pool is past the hot limit (${celsius('hotStandbyAlarmC')}).${shutDownForH < mixesForH ? ` ${ordinaryWords}` : ''}`] : [])]
  if (past.length > 0) return { text: past.join(' '), good: false }
  if (shutDownForH < mixesForH) return { text: mixesWords, good: true }
  // Dampers held nearly shut would let the lead get too hot: whoever reads that no limit is near has to know that open ones were reckoned with.
  const springs = read('DMP.hoursToSprings') > 0 && read('DMP.hoursToSprings') < noneInSight && read('DMP.positionDemand') < 100 ? ` That counts on springs opening the air dampers fully when the batteries are empty. ${heldWords(read)}` : ''
  if (nearer >= noneInSight) return { text: `With all settings as they are, the lead is reckoned to stay between its limits, ${limits}, for four days.${springs}`, good: true }
  return { text: `With all settings as they are, the lead is reckoned to get too ${cold < hot ? `cold (${celsius('coldLeadAlarmC')})` : `hot (${celsius('hotStandbyAlarmC')})`} ${hoursWords(nearer)}.${springs}`, good: false }
}
/** The fuel: whether every part of the core gets enough lead. Once a part got too little, slow pumps let it get hot again. */
const fuel = (read: Read, partWasTooHot: boolean): Fact => {
  const over = `${valueOf('spreadAlarmK')} °C above the mean`, spread = read('CORE.outletSpread') > valueOf('spreadAlarmK'), cladding = read('CORE.claddingTemperature') >= valueOf('claddingAlarmC'), outlet = read('CORE.measuredAtOutlet') === 1 && read('CORE.outletTemperature') >= valueOf('outletTripC')
  const driven = units.filter(unit => read(`LP${unit}.driven`) === 1), fast = driven.length > 0 && driven.every(unit => read(`LP${unit}.speed`) >= 0.95 * valueOf('leadPumpSpeedRpm'))
  const said = [
    ...(spread ? [`Part of the core is more than ${over}.`] : []), ...(cladding ? [`The hottest cladding is at ${celsius('claddingAlarmC')} or more.`] : []), ...(outlet ? [`The lead leaves the core at ${celsius('outletTripC')} or more.`] : []),
    ...(!spread && partWasTooHot && !fast ? [`Part of the core was more than ${over} before, and no lead pump, or not every one, is at full speed.`] : []),
  ]
  return said.length > 0 ? { text: said.join(' '), good: false } : { text: `No part of the core is more than ${over}.`, good: true }
}
const dampers = lfrControls.find((control): control is NumberControl => control.path === 'DMP.positionDemand')!
/**
 * What is wrong with where the dampers go; undefined where nothing is. A limit counts within the hours the procedure asks
 * for, or once it is passed and the lead still goes the wrong way: decay heat falls, so nearly every setting gets too cold some
 * day. While the hours are not known yet, nothing is said of them.
 */
const dampersWrong = (read: Read, goesTo: number, shutDownForH: number): string | undefined => {
  if (shutDownForH < mixesForH) return undefined
  const cold = read('COLD.hoursToCold'), hot = read('COLD.hoursToHot'), gains = read('COLD.heatSum'), tooCold = read('COLD.coldestLead') < valueOf('coldLeadAlarmC'), tooHot = read('COLD.hottestLead') > valueOf('hotStandbyAlarmC')
  if (tooCold && goesTo > 0 && gains < 0) return 'With that the lead, too cold already, loses more heat than it gets.'
  if (tooHot && goesTo < 100 && gains > 0) return 'With that the lead, too hot already, gets more heat than it loses.'
  if (tooCold || tooHot || Math.min(cold, hot) >= dampersGoodForH || (cold < hot ? goesTo === 0 : goesTo === 100)) return undefined
  return `With that the lead is reckoned to get too ${cold < hot ? `cold (${celsius('coldLeadAlarmC')})` : `hot (${celsius('hotStandbyAlarmC')})`} in less than ${dampersGoodForH} hours.`
}
const air = ({ plant, runtime }: Pick<PlantInstance, 'plant' | 'runtime'>, read: Read, shutDownForH: number): Fact => {
  const heaters = Math.round(read('VESSEL.heaterPower')), lags = read('DMP.stuck') === 1, against = evaluateCondition({ system: plant, runtime, condition: heatersAgainstAir }).matches
  // Wound by hand they need up to ten minutes. The hours are reckoned for where they go.
  const stands = Math.round(read('DMP.position')), goesTo = Math.round(read('DMP.positionDemand')), under = Math.abs(goesTo - stands) > 2, wrong = dampersWrong(read, lags ? stands : goesTo, shutDownForH)
  const who = whoSet(dampers, Object.fromEntries(dampers.setBy!.map(({ path }) => [path, read(path) === 1])))!
  return { text: `The air dampers are ${stands} % open${lags ? ` and do not follow: they were set to ${goesTo} % ${who}` : under ? `, on their way to ${goesTo} %` : ''}.${wrong === undefined ? '' : ` ${wrong}`} The lead heaters are ${heaters > 0 ? `on, with ${heaters} kW` : 'off'}.`, good: !lags && !against && wrong === undefined }
}
/** Why a trip cannot be taken back any more; undefined while it can. */
export const staysShut = (read: Read): string | undefined => {
  const broken = units.filter(unit => read(`SG${unit}.tubeBreak`) === 1)
  return broken.length > 0 ? `a tube of steam generator ${named(broken)} is broken` : read('RT.discOneBurst') === 1 || read('RT.discTwoBurst') === 1 ? 'a bursting disc is open and cannot be shut'
    : read('COLD.leadBetweenWalls') === 1 ? 'lead stands between the walls of the vessel, which leaks' : undefined
}
const trip = (read: Read): Fact => {
  const stays = staysShut(read)
  return stays !== undefined ? { text: `The unit stays shut down: ${stays}.`, good: true } : read('CORE.tripOrder') === 1 ? { text: 'The trip stands.', good: false } : { text: 'The trip is reset, and the shutdown rods stay in until they are drawn out.', good: true }
}
/** How a shut-down unit stands, in the order of the procedure after a trip. */
export const factsNow = (instance: Pick<PlantInstance, 'plant' | 'runtime'>, state: LeadState, partWasTooHot: boolean, shutDownForH: number): ReadonlyArray<Fact> => {
  const read: Read = path => Number(instance.runtime.readVariable(path as VariablePath)), rodsIn = read('CORE.rodsIn') === 1
  const limit = hours(read, shutDownForH)
  return [
    { text: rodsIn ? 'Both banks of shutdown rods are in.' : 'A bank of shutdown rods is not in.', good: rodsIn },
    power(read), pumps(read), steamGenerators(read), lead(read, state), limit, fuel(read, partWasTooHot), air(instance, read, shutDownForH), trip(read),
  ]
}

const banks = [['RODS.bankAInsertion', 'gravity bank'], ['RODS.bankBInsertion', 'spring bank']] as const
/** How a unit stands that is being started, in the order in which a start goes. */
export const factsOfStart = ({ runtime }: Pick<PlantInstance, 'runtime'>): ReadonlyArray<Fact> => {
  const read: Read = path => Number(runtime.readVariable(path as VariablePath)), draws = read('RODS.draw') === 1, stopped = read('CORE.rodsStopped') === 1
  const inside = banks.filter(([path]) => read(path) > 0).map(([path, name]) => ({ name, outPercent: Math.floor(100 - read(path)) }))
  const outC = read('CORE.outletTemperature'), warmsKPerH = Math.round(read('CORE.outletChangePerHour')), tooFast = read('CORE.outletChangePerHour') > valueOf('outletWarmsAlarmKPerH'), rate = read('CORE.startupRate')
  // By hand nobody but the person holds the rise, and from 1 % power on also not the warming.
  const byHand = read('CORE.rodsAutomatic') !== 1, neutrons = read('CORE.wideRange'), late = neutrons >= 0.3, most = valueOf(late ? 'startupRateLate' : 'startupRateCareful'), tooQuick = byHand && rate > most, unheld = byHand && neutrons >= 1, hot = !isStarting({ runtime })
  return [
    { text: inside.length === 0 ? 'Both banks of shutdown rods are out.' : `${inside.map(({ name, outPercent }) => `The ${name} is ${outPercent} % out.`).join(' ')} ${draws ? 'The drives draw them out, one bank after the other.' : 'The drives hold them there.'}`, good: true },
    power(read), pumps(read), steamGenerators(read),
    { text: `The regulating rods are ${read('CORE.rodPosition').toFixed(1)} % withdrawn, ${read('CORE.rodsAutomatic') === 1 ? 'on automatic' : 'by hand'}.${stopped ? ' They were stopped, because the neutrons rose too fast.' : ''}${unheld ? ' So nothing but a hand holds the warming. From 1 % power on they can go on automatic.' : ''}`, good: !stopped && !unheld },
    { text: `${counts({ runtime }) ? `The low-range count is ${Math.round(read('CORE.sourceRange'))} a second. ` : ''}Neutron power is ${numberText(read('CORE.wideRange'), '%', undefined, true)} %. ${Math.abs(rate) < 0.01 ? 'It hardly changes.' : `It ${rate > 0 ? 'rises' : 'falls'} by ${Math.abs(rate).toFixed(2)} powers of ten a minute.`}${tooQuick ? ` ${late ? 'From 0.3 % power on the' : 'The'} limit of the procedure is ${most}.` : ''}`, good: !tooQuick },
    read('CORE.measuredAtOutlet') !== 1 ? { text: `No thermometer at the core outlet gives a reading. The coldest lead is at ${Math.round(read('COLD.coldestLead'))} °C.`, good: false }
      : { text: `Where it leaves the core, the lead is at ${Math.round(outC)} °C${Math.abs(warmsKPerH) < 1 ? '' : ` and ${warmsKPerH > 0 ? 'warms' : 'cools'} by ${Math.abs(warmsKPerH)} °C an hour`}. The coldest lead is at ${Math.round(read('COLD.coldestLead'))} °C.`, good: !tooFast && read('COLD.coldestLead') >= valueOf('coldLeadAlarmC') },
    ...(hot ? [{ text: `The turbine turns ${Math.round(read('TG.speed'))} times a minute. The generator gives ${numberText(read('TG.electricPower'), 'MW')} MW.`, good: true }] : []),
    read('FP.feedAutomatic') !== 1 ? { text: `The feedwater is by hand, at ${Math.round(read('FP.feedDemand'))} %. It does not follow the lead.`, good: false }
      : hot ? { text: `The lead is hot, and the feedwater follows the load asked for: ${numberText(read('TG.loadDemand'), 'MW')} MW. That load is from the last reactor trip. This list stays here until a person asks for a load.`, good: true }
      : { text: `The feedwater holds the lead until it leaves the core at ${Math.round(valueOf('coreOutletC') - valueOf('nearlyHotK'))} °C. Then it follows the load asked for: ${numberText(read('TG.loadDemand'), 'MW')} MW.`, good: true },
  ]
}

/** The one procedure for a unit that has been shut down for so many hours. Without power for days the dampers are the only control left; before that the procedure after a trip leads on, until the trip is reset and the lead stands where a start begins. */
export const procedureNow = (read: Read, shutDownForH: number, leadIsFit: boolean): typeof afterTripProcedures[keyof typeof afterTripProcedures] =>
  read('BUSA.energized') !== 1 && read('BUSB.energized') !== 1 ? shutDownForH >= dampersHoldFromH ? afterTripProcedures.noPower : afterTripProcedures.trip
    : read('CORE.starting') === 1 || read('CORE.tripOrder') !== 1 && leadIsFit ? afterTripProcedures.start : afterTripProcedures.trip

/** Of a unit at power: two lead pumps off trip the reactor, as the protection has it. So it is also when both buses are dead. */
export const tripIsDue = (read: Read): boolean => units.filter(unit => read(`LP${unit}.driven`) !== 1).length >= 2

export interface Ask { readonly title: string; readonly text: string; readonly urgent: boolean; /** Quicker than any fact of the list. */ readonly atOnce: boolean }
/** Where the fact about the steam generators stands, in both lists. */
const steamGeneratorsAt = 3
/**
 * What to show where there is room for one thing. After a trip: the rods, then an alarm that cannot wait, then the first
 * fact that is not as it should be, an urgent alarm before the trip that merely stands. Before that trip, and after all
 * else, a steam generator that is isolated: one that leaks a little stays so for days, and would hide what comes meanwhile.
 */
export const firstThing = (facts: ReadonlyArray<Fact> | undefined, asks: ReadonlyArray<Ask>): { readonly title?: string; readonly text: string } | undefined => {
  const alarm = (ask: Ask | undefined) => ask === undefined ? undefined : { title: ask.title, text: ask.text }
  if (facts === undefined) return alarm(asks[0])
  const off = (some: ReadonlyArray<Fact>) => { const fact = some.find(({ good }) => !good); return fact === undefined ? undefined : { text: fact.text } }
  return off(facts.slice(0, 1)) ?? alarm(asks.find(({ atOnce }) => atOnce)) ?? off(facts.slice(1, -1).filter(fact => fact !== facts[steamGeneratorsAt])) ?? alarm(asks.find(({ urgent }) => urgent)) ?? off(facts)
}
