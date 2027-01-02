import { z } from 'zod'
import { units } from '../../plant/graph.ts'
import { missingSteamKgPerS, valueOf } from '../../plant/values.ts'
import { eight, inletInUse, inletOnHold, leadHeatKw, shareForLoad, type FromLead, type FromSteam, type HeatBook, type Orders, type Readings } from './contract.ts'
import {
  busLoadsKw, busesLive, condensateMostKgPerS, dampersDrivenS, dieselKw, dieselSpeed, electricalSchema, feedMostKgPerS, feedPumpsDry, fromGridKw, meanSpeed, running, seaKgPerS, secondWanted, startElectrical, stepElectrical,
} from './electrical.ts'
import {
  bypassFlow, condenserPa, condensateShaftKw, cycleKj, cycleSchema, feedShaftKw, fullSteam, fullTurbine, guessCycle, headerH, headerKgPerMpa, hotwellFullKg, lineDrainFlow, seaWarmedC, stepCycle, tankLeastKg, tankLevel, tankMpa,
  topSteamFlow, turbineFlow, turbineFullPosition, toHeatersKgPerS, waterInLine, type Cycle,
} from './steam-cycle.ts'
import {
  coldestTubeC, finish, finishFitting, fullFeedKgPerS, fullLeadKgPerS, frozenLossPa, wayShut, generatorKj, generatorSchema, guessGenerator, inletLoss, isDry, outletLoss, prepare, steamC, type Coming, type Finished, type Prepared,
} from './steam-generator.ts'
import { boilingAt, boilingC, boilingMpa, waterAt, waterOfTemperature } from './steam-properties.ts'

// The steam side: eight steam generators with the lead inside them, turbine, condenser, feedwater and electrical supply,
// and the controllers that hold them. In a step the controllers move the valves by what stood before; then the header and
// the eight generators find their pressures together, each generator telling how much steam it gives and how that falls
// with pressure; then every part books what came and went.

const share = z.number().min(0).max(1)
const unitSchema = z.object({
  generator: generatorSchema,
  /** Feedwater asked of its valve, as a share of full flow; whether it comes back to dry tubes, and so slowly. */
  feedShare: z.number().min(0), refills: z.boolean(),
  feedValve: share, steamValve: share, safetyOpen: z.boolean(),
  /** Since the order to isolate it. */
  isolatedS: z.number().nonnegative(),
  /** Since its steam valve was told to shut: counted no further than it takes to tell that the valve sticks. */
  steamToldS: z.number().nonnegative(),
  /** Its feedwater is stopped, since its lead leaves too cold after a trip. */
  tooCold: z.boolean(),
  /** Its feedwater valve is not where its controller wants it. */
  valveLagsS: z.number().nonnegative(),
  /** Hole in one of its tubes, mm². */
  holeMm2: z.number().nonnegative(),
  /** What the last step carried, for its readings. */
  shown: z.object({ leadKgPerS: z.number(), leavingC: z.number(), feedKgPerS: z.number(), steamKgPerS: z.number(), heatKw: z.number(), meanV: z.number().positive(), leakKgPerS: z.number().nonnegative() }).strict(),
}).strict()
type Unit = z.infer<typeof unitSchema>

export const steamSchema = z.object({
  units: z.array(unitSchema).length(8),
  cycle: cycleSchema,
  valves: z.object({ turbine: share, /** The steady part of the turbine valves' order. */ turbineSteady: share, /** How far the turbine valves may open: 1 unless the turbine is off the grid, or takes up load after it came back. */ turbineMost: share, bypass: share, bypassSteady: share, /** Opening the bypass still owes to a turbine trip. */ bypassQuick: share, /** Shut by a bad vacuum. */ bypassBlocked: z.boolean(), top: share, topTrimKgPerS: z.number() }).strict(),
  feed: z.object({ loadShare: z.number().nonnegative(), /** Added to the share, so that the output is the load asked for. */ loadTrim: z.number(), trim: z.number(), afterTrip: z.boolean(), coolToC: z.number(), coolSteadyKw: z.number() }).strict(),
  turbine: z.object({ rpm: z.number().nonnegative(), tripped: z.boolean() }).strict(),
  electrical: electricalSchema,
  /** Since a safety valve last blew, s: counted no further than the time its alarm stands. */
  safetyQuietS: z.number().nonnegative(),
  /** Make-up water: what its tank still holds, whether its pump runs, what it brought in the last step, and whether water runs into the tank from outside. */
  makeUp: z.object({ kg: z.number().nonnegative(), runs: z.boolean(), kgPerS: z.number().nonnegative(), fills: z.boolean() }).strict(),
  shown: z.object({
    headerKgPerS: z.number(), turbineKgPerS: z.number(), bypassKgPerS: z.number(), topKgPerS: z.number(), feedKgPerS: z.number(), feedPumpMpa: z.number(),
    condensateKgPerS: z.number(), exhaustKgPerS: z.number(), grossKw: z.number(), seaKw: z.number(), loadsKw: z.array(z.number()).length(2),
  }).strict(),
}).strict()
export type SteamState = z.infer<typeof steamSchema>

/** Which buses have power, as the last step left them. */
export const busesOf = (state: SteamState): FromSteam['buses'] => busesLive(state.electrical)

/** The coldest tube surface of a generator. */
const tubeC = ({ generator, shown }: Unit, cycle: Cycle): number => coldestTubeC(generator, shown.leadKgPerS, shown.feedKgPerS, cycle.pipe.at(-1)!)
/** Steam that all broken tubes let into the lead, as the last step left it. */
const leakOf = (state: SteamState): number => sum(state.units.map(unit => unit.shown.leakKgPerS))
/** Without its turbine the plant runs back to half load. It may make more again once the turbine is back on the grid and has taken up the steam that is there. */
const mostLoadOf = ({ turbine, valves }: SteamState): number => turbine.tripped || turbine.rpm < valueOf('turbineSpeedRpm') || valves.turbineMost < 1 ? valueOf('loadWithoutTurbinePercent') / 100 : 1
/** What lead frozen on the tubes takes from the lead pumps, as the last step left it. */
export const frozenPaOf = (state: SteamState): FromSteam['frozenPa'] => eight(index => frozenLossPa(state.units[index]!.generator))

const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x))
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)
/** Moves towards a target, so much a second at most. */
const towards = (now: number, target: number, upPerS: number, downPerS: number, seconds: number): number => now + clamp(target - now, -downPerS * seconds, upPerS * seconds)

// Feedwater. Own settings, beside those in values.ts: the load is followed by 5 % a minute; the trim moves by 0.2 % for
// each kelvin at once and by as much again every 100 s; what the output is off by is put right over ten minutes; the feedwater runs back in 5 s.
const loadPerS = 0.05 / 60, trimPerK = 0.002, trimS = 100, trimMost = 0.1, loadTrimS = 600, loadTrimMost = 0.05, runbackS = 5, runbackPerS = 0.05
const leastLeadShare = 0.15, noFeedBelowC = 370
/** All that is as warm as the lead holds about 270 MJ/K. A kelvin above the wanted course asks for 0.8 MW more, and by as much again every 25 minutes. */
const poolKjPerK = 270_000, coolKwPerK = 800, coolS = 1_500
/** Until a start ends the feedwater goes no higher than this share. */
const startMost = 0.35

type Feed = SteamState['feed']
/** The course of all feedwater, as a share of full flow. By hand it is what is asked for. */
const askFeed = (state: SteamState, orders: Orders, given: FromLead, seconds: number): { readonly feed: Feed; readonly share: number } => {
  const { feed } = state, tripOrder = orders('CORE.tripOrder') === true
  // From a trip on the feedwater holds the lead, and follows no load. That lasts through a start until the lead leaves the core almost as hot as at power.
  const afterTrip = tripOrder || feed.afterTrip && (given.shutDown || given.coreOutletC < valueOf('coreOutletC') - valueOf('nearlyHotK')), begins = afterTrip && !feed.afterTrip
  const byHand = orders('FP.feedAutomatic') !== true, hand = Number(orders('FP.feedDemand')) / 100
  /**
   * Heat that a kilogram of feedwater takes up on its way to the header: it has boiled at the least. A header that was blown empty holds a little wet steam that is
   * colder than the feedwater, and going by that the feedwater would ask for none for ever, also once the pumps have water again.
   */
  const each = Math.max(headerH(state.cycle.header), boilingAt(state.cycle.header.mpa).steamH) - waterOfTemperature(17.5, Math.min(350, state.cycle.pipe.at(-1)!)).h
  if (afterTrip && !given.shutDown && !tripOrder) {
    // A start: the cold pool goes from standby to its temperature at power, in step with the lead that leaves the core. The feedwater takes what the reactor makes, and what the pool is off by.
    const standby = valueOf('standbyLeadC'), full = valueOf('coreInletC'), wantedC = standby + (full - standby) * clamp((given.coreOutletC - standby) / (valueOf('coreOutletC') - valueOf('nearlyHotK') - standby), 0, 1)
    const perS = valueOf('cooldownKPerH') / 3_600, coolToC = byHand ? given.coldPoolC : towards(feed.coolToC, wantedC, perS, perS, seconds), over = given.coldPoolC - coolToC
    const steady = byHand ? 0 : feed.coolSteadyKw, wanted = (given.reactorKw + coolKwPerK * over + steady) / each / fullSteam
    const coolSteadyKw = wanted < 0 && over < 0 || wanted > startMost && over > 0 ? steady : steady + coolKwPerK * over * seconds / coolS
    const asked = clamp(wanted, 0, startMost)
    return { feed: { loadShare: asked, loadTrim: 0, trim: 0, afterTrip, coolToC, coolSteadyKw }, share: byHand ? hand : asked }
  }
  if (afterTrip) {
    // While no water flows although it is asked for, as with all lead pumps lost, or while it is given by hand, the course waits
    // where the lead is. Else it would run ahead, and the lead be cooled far too fast once water flows again.
    const waits = begins || byHand || feed.loadShare > 0 && state.units.every(unit => unit.shown.feedKgPerS === 0)
    // Lead down by 30 K an hour to 400 °C, and held there: the heat made in the core, that of the course, and what the course is off by.
    const standby = valueOf('standbyLeadC'), perS = valueOf('cooldownKPerH') / 3_600
    const coolToC = Math.max(standby, (waits ? given.meanLeadC : feed.coolToC) - perS * seconds), over = given.meanLeadC - coolToC
    const steady = waits ? 0 : feed.coolSteadyKw, kw = given.decayKw + (coolToC > standby ? poolKjPerK * perS : 0) + coolKwPerK * over + steady
    const most = 0.2, wanted = kw / each / fullSteam
    const coolSteadyKw = wanted < 0 && over < 0 || wanted > most && over > 0 ? steady : steady + coolKwPerK * over * seconds / coolS
    const asked = clamp(wanted, 0, most)
    return { feed: { loadShare: asked, loadTrim: 0, trim: 0, afterTrip, coolToC, coolSteadyKw }, share: byHand ? hand : asked }
  }
  // A turbine trip brings the feedwater to half load in ten seconds; every other change goes by the load's own pace.
  // Without its turbine there is no output to go by. Off the grid by hand is the same: it turns without load, and gives no steam to the heaters either.
  const without = state.turbine.tripped || orders('GCB.automatic') === false && !state.electrical.breakerClosed
  const trimmed = without ? 0 : feed.loadTrim
  const mostLoad = mostLoadOf(state), loadMw = Number(orders('TG.loadDemand')), goal = Math.min(mostLoad, Math.max(0, shareForLoad(loadMw) + trimmed)), loadShare = towards(feed.loadShare, goal, loadPerS, feed.loadShare > mostLoad ? runbackPerS : loadPerS, seconds)
  const over = inletInUse(given, orders) - valueOf('coreInletC'), leadShare = Math.max(0, sum(given.through.map(({ kgPerS }) => kgPerS)) / valueOf('leadFlowKgPerS'))
  const most = Math.min(leadShare, without ? valueOf('feedWithoutBleedPercent') / 100 : Infinity)
  const held = loadShare * (1 + feed.trim + trimPerK * over) >= most && over > 0
  // With the lead pumps by hand at more speed than the load needs, the lead warms by less in the core and comes back hotter than 420 °C, as it must. So the feedwater goes by the heat the load needs, and the temperature may only take some away, where the lead comes back colder.
  const pumpsFollow = orders('CORE.flowAutomatic') === true, trimUp = pumpsFollow ? trimMost : 0
  // Without a reading the correction by the lead's temperature stays as it is, and the feedwater goes on following the load: if it stood still, a change of load would leave heat and water apart.
  const trim = byHand ? 0 : clamp(feed.trim + (held || inletOnHold(given, orders) ? 0 : trimPerK * over * seconds / trimS), -trimMost, trimUp)
  const forLoad = pumpsFollow ? loadShare : loadShare * 1_000 * valueOf('thermalPowerMw') / fullSteam / each
  const wanted = forLoad * (1 + clamp(trim + trimPerK * over, -trimMost, trimUp))
  // Only once the load is reached, and never more than the lead can carry or the reactor can make. A turbine that still takes up load gives less than the steam there is, and that is no reason for more feedwater.
  const offMw = loadMw - state.shown.grossKw / 1_000, reached = !byHand && state.electrical.breakerClosed && state.valves.turbineMost >= 1 && Math.abs(goal - loadShare) < 0.005 && !(offMw > 0 && (wanted >= most || goal >= mostLoad))
  const loadTrim = reached ? clamp(trimmed + offMw / valueOf('grossPowerMw') * seconds / loadTrimS, -loadTrimMost, loadTrimMost) : trimmed
  return { feed: { loadShare, loadTrim, trim, afterTrip, coolToC: given.meanLeadC, coolSteadyKw: 0 }, share: byHand ? hand : Math.min(wanted, most) }
}

/** An emptied unit fills with steam from the header through a small line of its own, as if its valve stood this far open: some 0.1 kg/s, some four minutes for 0.18 m³ of tubes and 0.08 m³ behind them. The valve waits until the two are within 5 bar. */
const fillingLine = 0.00043, filledMpa = 0.5
/** Isolated by a hand or by water in its steam, a unit's steam valve is told to shut so long after its feedwater. */
const steamShutsAfterS = 15
/** A steam valve that was told to shut and still stands open: one that sticks. A sound one is shut 2 s after it was told. */
const steamValveStuck = ({ steamValve, steamToldS }: Unit): boolean => steamValve > 0 && steamToldS >= valueOf('steamValveShutsS')
/** One generator's own steam valve, and whether it may have feedwater. */
const openUnit = (unit: Unit, headerMpa: number, isolate: boolean, atOnce: boolean, sticks: boolean, leadKgPerS: number, afterTrip: boolean, seconds: number): { readonly unit: Unit; readonly takes: boolean } => {
  const isolatedS = isolate ? unit.isolatedS + seconds : 0
  // The feedwater shuts first, the steam 15 s later: the water left in the tubes needs a way out. Back again, the steam opens first. With a broken tube both shut at once,
  // and so they do while the drains of the steam line stand open (our own choice): a line that carries water is no way out for a unit full of water, and its blowdown is.
  const shuts = atOnce && isolate || isolatedS >= steamShutsAfterS, fills = !shuts && unit.steamValve <= fillingLine && headerMpa - unit.generator.mpa > filledMpa
  // A steam valve that sticks stays where it is, whatever it is told: open, it leaves the unit on the steam header with its feedwater shut.
  const steamValve = sticks ? unit.steamValve : fills ? fillingLine : towards(unit.steamValve, shuts ? 0 : 1, 1 / 10, 1 / 2, seconds)
  const tooCold = afterTrip && unit.shown.leavingC < (unit.tooCold ? valueOf('coldLeadAlarmC') : noFeedBelowC)
  return { unit: { ...unit, steamValve, isolatedS, steamToldS: shuts ? Math.min(valueOf('steamValveShutsS'), unit.steamToldS + seconds) : 0, tooCold }, takes: !isolate && steamValve >= 1 && !tooCold && leadKgPerS >= leastLeadShare * fullLeadKgPerS }
}
const easesOverK = 20
/** The feedwater asked for goes to the generators that may have it, and to none more than its share of the lead. */
const shareFeed = (unit: Unit, takes: boolean, asked: number, leadKgPerS: number, afterTrip: boolean, seconds: number): Unit => {
  // After a trip one unit alone may be asked for more than its slow lead can warm: it takes less as its own lead gets cooler, or its feedwater would shut and open all the time.
  const warmEnough = afterTrip ? clamp((unit.shown.leavingC - valueOf('coldLeadAlarmC')) / easesOverK, 0, 1) : 1
  const wanted = takes ? Math.min(asked, leadKgPerS / fullLeadKgPerS * warmEnough) : 0, refills = wanted > unit.feedShare && (unit.refills || isDry(unit.generator))
  return { ...unit, refills, feedShare: towards(unit.feedShare, wanted, refills ? 1 / valueOf('refillS') : 1 / 20, unit.isolatedS > 0 ? 1 / 2 : 1 / runbackS, seconds) }
}

// Feedwater valves: 8 bar at full flow and 80 % open. The pumps' speed keeps the pressure before them 17 bar above that
// of the steam header, and never below 175 bar, so that the hot water does not boil in its pipe.
const feedValveFull = 0.8, feedValveLoss = 0.8 / fullFeedKgPerS ** 2, feedOverHeaderMpa = 1.7, feedLeastMpa = 17.5, feedMostMpa = 20.2
/** Lost between the pumps and the feedwater header at full flow, through heaters and pipes. */
const heatersLossMpa = valueOf('feedPumpOutletMpa') - valueOf('steamPressureMpa') - feedOverHeaderMpa
/** A valve that lagged before its unit was isolated sticks, and one that is not shut by now: a sound one takes some 3 s. */
const closesWithinS = 5
const sticksBehindSecond = ({ valveLagsS, isolatedS }: Unit): boolean => isolatedS > 0 && valveLagsS > 0 && (valveLagsS > isolatedS + 0.05 || valveLagsS >= closesWithinS)
/** A valve that sticks stays where it is. Isolating a unit shuts a second valve behind it, in 2 s. */
const feedValveOf = (unit: Unit, overMpa: number, sticks: boolean, seconds: number): { readonly feedValve: number; readonly valveLagsS: number; readonly feedKgPerS: number } => {
  const tubes = inletLoss(unit.shown.meanV), wanted = unit.feedShare * fullFeedKgPerS
  const left = wanted > 0 ? overMpa / wanted ** 2 - tubes : Infinity
  const target = wanted <= 0 ? 0 : left <= 0 ? 1 : Math.min(1, feedValveFull * Math.sqrt(feedValveLoss / left))
  const feedValve = sticks ? unit.feedValve : towards(unit.feedValve, target, 1 / 2, 1 / 2, seconds)
  return { feedValve, valveLagsS: Math.abs(target - feedValve) > 0.05 ? unit.valveLagsS + seconds : 0, feedKgPerS: feedValve <= 0 || unit.isolatedS >= 2 || overMpa <= 0 ? 0 : Math.sqrt(overMpa / (feedValveLoss * (feedValveFull / feedValve) ** 2 + tubes)) }
}

// A tube breaks (notes page "A steam generator tube breaks"). Steam blows out of its hot end as fast as sound lets it: 19 g/s
// for each mm² at 165 bar. A wholly broken tube also loses water from its cold end, through the small hole that steadies
// every tube's flow. A small hole is eaten wider by the steam: its area grows by a 300th each second.
const wholeTubeMm2 = Math.PI / 4 * 11 ** 2, leakKgPerSMm2 = 0.019, firstLeakMm2 = 1e-6 / leakKgPerSMm2
const brokenTubeWaterKgPerS = 0.5, leadBedMpa = 0.4
const growHole = (holeMm2: number, leaks: boolean, broken: boolean, seconds: number): number =>
  broken ? wholeTubeMm2 : holeMm2 > 0 ? Math.min(wholeTubeMm2, holeMm2 * (1 + seconds / valueOf('leakGrowthS'))) : leaks ? firstLeakMm2 : 0
/** Steam from the hot end; none once the unit is as empty as the lead around it presses. */
const leakSteam = (holeMm2: number, mpa: number): number => leakKgPerSMm2 * holeMm2 * Math.max(0, mpa - leadBedMpa) / (valueOf('steamPressureMpa') - leadBedMpa)
/** A unit isolated by hand and shut on both sides empties into the relief tank, down to what the lead around its tubes presses: shut alone it would stay full of steam, and go on leaking. */
const blowDown = (unit: Unit, byHand: boolean): number => !byHand || unit.steamValve > 0 ? 0 : valueOf('unitBlowdownKgPerS') * Math.max(0, unit.generator.mpa - leadBedMpa) / (valueOf('steamPressureMpa') - leadBedMpa)
/** Water from the cold end boils in the hole, at 146 bar if it comes at 340 °C, and that chokes it. */
const leakWater = (holeMm2: number, opened: boolean, feedMpa: number): number => holeMm2 < wholeTubeMm2 || !opened ? 0 : brokenTubeWaterKgPerS * Math.sqrt(Math.max(0, feedMpa - 14.6) / 2.8)

// Steam: turbine valves hold the header at 165 bar, the bypass opens above 168. Own settings, for a header that stores
// about 3 kg for each bar: turbine 3 % for each bar, bypass 10 %, and both 0.6 % a second for each bar until the pressure is back.
/** A safety valve that has opened shuts again 5 % lower, unless it sticks. It blows into the open air. */
const safetyShutsMpa = (100 - valueOf('safetyValveShutsPercent')) / 100 * valueOf('safetyValveMpa'), openAirMpa = 0.1
/** How long the alarm of the safety valves stands after the last blow, s. */
const safetyHoldsS = 60 * valueOf('safetyAlarmHoldsMin')
const safetyPasses = (mpa: number): number => 1.1 * fullFeedKgPerS * Math.max(0, mpa - openAirMpa) / (valueOf('safetyValveMpa') - openAirMpa)
const headerSetMpa = valueOf('steamPressureMpa'), bypassFromMpa = 16.8
const steadyPerBarS = 0.006, turbineValveS = 0.3, bypassS = 0.5
/** From standstill to full speed in ten minutes, while there is steam. */
const runUpRpmPerS = valueOf('turbineSpeedRpm') / (60 * valueOf('turbineRunUpMin'))
/** On its way up, and turning without load, the turbine's valves stand this far open: some 1.5 kg/s of steam. */
const noLoadPosition = 0.02
/** Back on the grid, the valves may open further by so much a second: 5 % of their opening at full load a minute. */
const loadingPerS = valueOf('turbineLoadingPercentPerMin') / 100 / 60 * turbineFullPosition
const moveValves = (state: SteamState, orders: Orders, turbineTripped: boolean, afterTrip: boolean, seconds: number): { readonly valves: SteamState['valves']; readonly turbine: SteamState['turbine'] } => {
  const { valves, cycle } = state, full = valueOf('turbineSpeedRpm'), overBar = (cycle.header.mpa - headerSetMpa) * 10
  // Tripped it coasts down in about half an hour. Free again, it runs up by itself once the reactor makes power, and then takes the grid.
  const slowing = (state.turbine.rpm / full) ** 2 * full / 300 + 0.5, mayRun = !turbineTripped && !afterTrip && cycle.header.mpa > valueOf('headerLowMpa')
  // With its breaker by hand the turbine is off the grid while the breaker is open, and from the step in which a person opens it. It then turns without load:
  // at its speed while it has steam, with its valves where they stand on the way up, and the bypass has the rest. On the grid, the grid holds its speed.
  const offGrid = orders('GCB.automatic') === false && (!state.electrical.breakerClosed || orders('GCB.open') === true)
  const rpm = turbineTripped ? Math.max(0, state.turbine.rpm - slowing * seconds) : state.turbine.rpm >= full && !offGrid ? full : mayRun ? Math.min(full, state.turbine.rpm + runUpRpmPerS * seconds) : Math.max(0, state.turbine.rpm - slowing * seconds)
  const holds = !turbineTripped && rpm >= full && !offGrid
  // Back on the grid the turbine takes up load at its own pace: its valves may open so far, and further with every second, while the bypass
  // keeps the rest of the steam. Once they hold the pressure with less than they may, the turbine has all the steam there is, and the limit is gone.
  const most = !holds ? noLoadPosition : valves.turbineMost >= 1 ? 1 : Math.min(1, valves.turbineMost + loadingPerS * seconds)
  const steady = clamp(valves.turbineSteady + steadyPerBarS * overBar * seconds, 0, most), wish = clamp(steady + 0.03 * overBar, 0, 1)
  const turbineWanted = holds ? Math.min(wish, most) : !turbineTripped && mayRun ? noLoadPosition : 0
  // A trip, or a breaker opened by hand, opens the bypass at once for the steam the turbine leaves, and gives it back to the pressure over the seconds in which the feedwater runs back.
  const left = valves.turbine / turbineFullPosition * fullTurbine / (valueOf('bypassShare') * fullSteam)
  const bypassQuick = turbineTripped && !state.turbine.tripped || offGrid && state.electrical.breakerClosed ? Math.min(1, left) : Math.max(0, valves.bypassQuick - seconds / 4)
  const vacuumPa = condenserPa(cycle), bypassBlocked = vacuumPa > (valves.bypassBlocked ? valueOf('condenserHighPa') : valueOf('condenserTripPa'))
  const aboveBar = (cycle.header.mpa - bypassFromMpa) * 10, bypassSteady = bypassBlocked ? 0 : clamp(valves.bypassSteady + steadyPerBarS * aboveBar * seconds, 0, 1)
  const bypassWanted = bypassBlocked ? 0 : clamp(Math.max(bypassQuick, bypassSteady + 0.1 * aboveBar), 0, 1)
  // Top heater: the steam its feedwater needs, by the heat balance, and a slow correction by the temperature it reaches. Its valve opens in 5 s; lost, it shuts in 2 s.
  // Its valve also shuts while water stands in the main steam line (our own choice): the heater's shell is built for steam, and the line's drains take the water.
  const feed = sum(state.units.map(unit => unit.shown.feedKgPerS)), short = valueOf('feedwaterC') - cycle.topCells.at(-1)!, lost = orders('TOP.steamLost') === true || lineDrainFlow(cycle.header) > 0
  const needed = feed * Math.max(0, waterOfTemperature(feedLeastMpa, valueOf('feedwaterC')).h - waterOfTemperature(feedLeastMpa, cycle.highHeaters[1]!).h) / 1_750
  const v = waterAt(cycle.header.mpa, headerH(cycle.header)).v, fullOpen = Math.max(0.1, topSteamFlow(1, cycle.header.mpa, v, boilingMpa(cycle.topShellC)))
  const topAsked = feed <= 0 ? 0 : (needed + valves.topTrimKgPerS + 0.5 * short) / fullOpen
  const topTrimKgPerS = lost || feed <= 0 || topAsked > 1 && short > 0 || topAsked < 0 && short < 0 ? valves.topTrimKgPerS : clamp(valves.topTrimKgPerS + 0.5 * short * seconds / 30, -5, 5)
  return {
    turbine: { rpm, tripped: turbineTripped },
    valves: {
      turbine: towards(valves.turbine, turbineWanted, 1, 1 / turbineValveS, seconds), turbineSteady: holds ? steady : 0, turbineMost: holds && wish < most ? 1 : most,
      bypass: towards(valves.bypass, bypassWanted, 1 / bypassS, 1 / bypassS, seconds), bypassSteady, bypassQuick, bypassBlocked,
      top: lost ? Math.max(0, valves.top - seconds / 2) : towards(valves.top, clamp(topAsked, 0, 1), 1 / 5, 1 / 5, seconds), topTrimKgPerS,
    },
  }
}

// Steam from the generators to the header. Safety valves: each passes its unit's full flow and a tenth more at 185 bar, and shuts at 95 % of that pressure.
const steamValveLoss = 0.03 / fullFeedKgPerS ** 2, straightLoss = 0.0005
interface Line { readonly prepared: Prepared; readonly safetyKgPerS: number; readonly safetySticks: boolean; /** Steam and water out of a broken tube. */ readonly leakKgPerS: number; readonly leakWaterKgPerS: number; /** Emptied into the relief tank. */ readonly blownKgPerS: number; /** MPa for each (kg/s)²; none while the steam valve is shut. */ readonly loss: number | undefined }
/** The flow one unit gives to a header of this pressure: its own pressure falls as more leaves, and what is left drives the flow. */
const lineFlow = ({ prepared: { from, kgPerS, perMpa }, safetyKgPerS, leakKgPerS, blownKgPerS, loss }: Line, headerMpa: number): number => {
  if (loss === undefined) return 0
  const drive = from.mpa + (kgPerS - safetyKgPerS - leakKgPerS - blownKgPerS) / perMpa - headerMpa, straight = straightLoss + 1 / perMpa
  return Math.sign(drive) * 2 * Math.abs(drive) / (straight + Math.sqrt(straight * straight + 4 * loss * Math.abs(drive)))
}
interface Outlets { readonly turbine: number; readonly bypass: number; readonly top: number }
/** The pressure at which header and generators agree at the end of the step. What the line's drains take is settled before, by the water that stood in it. */
const headerTogether = (cycle: Cycle, lines: readonly Line[], outlets: (mpa: number) => Outlets, drainKgPerS: number, seconds: number): number => {
  const from = cycle.header.mpa, holds = headerKgPerMpa(cycle.header)
  const over = (mpa: number): number => { const out = outlets(mpa); return holds * (mpa - from) - seconds * (sum(lines.map(line => lineFlow(line, mpa))) - out.turbine - out.bypass - out.top - drainKgPerS) }
  let low = from * 0.5, high = from * 1.5, mpa = from
  for (let n = 0; n < 50; n++) {
    const off = over(mpa)
    if (off > 0) high = mpa; else low = mpa
    const next = mpa - off * 1e-4 / (over(mpa + 1e-4) - off)
    const taken = next > low && next < high ? next : (low + high) / 2
    if (Math.abs(taken - mpa) < 1e-9) return taken
    mpa = taken
  }
  return mpa
}

// Make-up water (values.ts): a tank of demineralised water and one pump into the condenser. On automatic the pump goes by the
// condensate level alone, whatever takes the water away: it starts below one level and stops at the usual one. By hand it runs
// while a person asks for it. It needs a bus with power and water in its tank, and it never fills the condenser to the top.
// People can connect the site's water to the tank (plant/repairs.ts): it then fills by itself, and stops when it is full.
type MakeUp = SteamState['makeUp']
/** Whether the pump is wanted and has all it needs: then it runs, unless it has failed. */
const makeUpWanted = ({ makeUp, cycle, electrical }: SteamState, orders: Orders): boolean => {
  const level = 100 * cycle.hotwellKg / hotwellFullKg
  const asked = orders('COND.makeUpAutomatic') === true ? level < valueOf(makeUp.runs ? 'makeUpStopPercent' : 'makeUpStartPercent') : orders('COND.makeUpRun') === true
  return asked && makeUp.kg > 0 && level < valueOf('makeUpHighPercent') && busesLive(electrical).includes(true)
}
const moveMakeUp = (state: SteamState, orders: Orders, seconds: number): MakeUp => {
  const { makeUp } = state, runs = makeUpWanted(state, orders) && orders('COND.makeUpPumpFails') !== true
  const kgPerS = runs ? Math.min(valueOf('makeUpPumpKgPerS'), makeUp.kg / seconds) : 0
  const filled = makeUp.kg + (makeUp.fills ? seconds * valueOf('makeUpFillKgPerS') : 0), fullKg = valueOf('makeUpTankKg')
  return { kg: Math.min(fullKg, Math.max(0, filled - seconds * kgPerS)), runs, kgPerS, fills: makeUp.fills && filled < fullKg }
}

/** Of steam as warm as the lead it bubbles through, at the pressure under the lid, kJ/kg. */
const steamInLeadH = (celsius: number): number => 2_490 + 1.98 * celsius

/** Second in a step: takes the lead through the generators and gives back the heat it still carries when it leaves. */
export const stepSteam = (state: SteamState, orders: Orders, given: FromLead, seconds: number): { readonly state: SteamState; readonly back: FromSteam; readonly book: HeatBook } => {
  const { cycle, electrical } = state, { feed, share: feedShare } = askFeed(state, orders, given, seconds)
  const { valves, turbine } = moveValves(state, orders, orders('TG.tripOrder') === true, feed.afterTrip, seconds)

  // Feedwater: valves by what is asked, all of it no more than the pumps can move.
  const feedMpa = clamp(cycle.header.mpa + feedOverHeaderMpa, feedLeastMpa, feedMostMpa)
  const broken = units.map(unit => orders(`SG${unit}.tubeBreak`) === true)
  const drainKgPerS = lineDrainFlow(cycle.header)
  const may = state.units.map((unit, index) => openUnit(unit, cycle.header.mpa, broken[index]! || orders(`SG${index + 1}.isolate`) === true, broken[index]! || drainKgPerS > 0, orders(`SG${index + 1}.steamValveSticks`) === true, given.through[index]!.kgPerS, feed.afterTrip, seconds)), taking = may.filter(({ takes }) => takes).length
  const asking = may.map(({ unit, takes }, index) => shareFeed(unit, takes, feedShare * 8 / Math.max(1, taking), given.through[index]!.kgPerS, feed.afterTrip, seconds))
  const opened = asking.map((unit, index) => feedValveOf(unit, feedMpa - unit.generator.mpa, orders(`SG${index + 1}.feedValveSticks`) === true, seconds))
  const holesMm2 = asking.map((unit, index) => growHole(unit.holeMm2, orders(`SG${index + 1}.tubeLeaks`) === true, orders(`SG${index + 1}.tubeBroken`) === true, seconds))
  const leakingWater = opened.map((valve, index) => leakWater(holesMm2[index]!, valve.feedKgPerS > 0, feedMpa))
  const wantedKgPerS = sum(opened.map(({ feedKgPerS }) => feedKgPerS)) + sum(leakingWater), feedMost = Math.min(feedMostKgPerS(electrical), Math.max(0, cycle.tankKg - tankLeastKg) / seconds), pumped = Math.min(1, feedMost / Math.max(1e-9, wantedKgPerS)), feedKgPerS = wantedKgPerS * pumped
  const feedH = waterOfTemperature(feedMpa, cycle.pipe.at(-1)!).h, feedPumpMpa = feedMpa + heatersLossMpa * (feedKgPerS / fullSteam) ** 2

  // Generators and header.
  const steamH = headerH(cycle.header), v = waterAt(cycle.header.mpa, steamH).v
  const lines = asking.map((unit, index): Line => {
    const coming: Coming = { leadKgPerS: given.through[index]!.kgPerS, leadC: given.through[index]!.enteringC, covered: given.through[index]!.covered, feedKgPerS: opened[index]!.feedKgPerS * pumped, feedH, headerH: steamH, seconds }
    const loss = outletLoss(unit.shown.meanV), safetyMpa = unit.generator.mpa - loss * unit.shown.steamKgPerS ** 2, sticks = orders(`SG${index + 1}.safetyValveSticks`) === true, open = sticks || safetyMpa >= (unit.safetyOpen ? safetyShutsMpa : valueOf('safetyValveMpa'))
    return { prepared: prepare(unit.generator, coming), leakKgPerS: leakSteam(holesMm2[index]!, unit.generator.mpa), leakWaterKgPerS: leakingWater[index]! * pumped, blownKgPerS: blowDown(unit, orders(`SG${index + 1}.isolate`) === true && !broken[index]!), safetySticks: sticks, safetyKgPerS: open ? safetyPasses(safetyMpa) : 0, loss: unit.steamValve > 0 ? loss + steamValveLoss / unit.steamValve ** 2 : undefined }
  })
  const shellMpa = boilingMpa(cycle.topShellC)
  const outlets = (mpa: number): Outlets => {
    const lighter = v * cycle.header.mpa / mpa
    return { turbine: turbineFlow(valves.turbine, mpa, lighter), bypass: bypassFlow(valves.bypass, mpa, lighter), top: topSteamFlow(valves.top, mpa, lighter, shellMpa) }
  }
  const headerMpa = headerTogether(cycle, lines, outlets, drainKgPerS, seconds), out = outlets(headerMpa)
  const done = lines.map((line, index): { readonly finished: Finished; readonly steamKgPerS: number; readonly safetyKgPerS: number; readonly safetyKw: number; readonly leakKw: number; readonly blownKw: number } => {
    const { prepared } = line, steamKgPerS = lineFlow(line, headerMpa), lostKgPerS = line.leakKgPerS + line.blownKgPerS, endsAt = (safetyKgPerS: number): number => prepared.from.mpa + (prepared.kgPerS - steamKgPerS - lostKgPerS - safetyKgPerS) / prepared.perMpa, mpa = endsAt(line.safetyKgPerS)
    if (!(mpa <= 20)) throw new Error(`Steam generator ${index + 1} passed 200 bar: its steam has no way out, and the calculation ends where its tubes are no longer known to hold`)
    // A pressure that is fitted moves up to twice as far as the header reckoned with. For the seconds of a safety valve that is no matter; through one that stays open with its steam line, the unit would swing to and fro in every step.
    const fits = line.loss === undefined ? line.safetyKgPerS + lostKgPerS > 0 : line.safetyKgPerS > 0 && !line.safetySticks
    const after = (safetyKgPerS: number): Finished => (fits ? finishFitting : finish)(prepared, endsAt(safetyKgPerS), steamKgPerS + lostKgPerS + safetyKgPerS)
    // A unit that is shut in and blows out through a stuck valve is empty within seconds: what leaves goes by the pressure at the end of the step, not at its start.
    const shutIn = line.safetySticks && line.loss === undefined, eachMpa = safetyPasses(1 + openAirMpa)
    let safetyKgPerS = shutIn ? Math.max(0, eachMpa * (endsAt(0) - openAirMpa) / (1 + eachMpa / prepared.perMpa)) : line.safetyKgPerS, finished = after(safetyKgPerS)
    // Its valve is made for full power. A unit that is shut in it would empty far below where it shuts within one step, so there it closes on its way.
    if (safetyKgPerS > 0 && !line.safetySticks && line.loss === undefined && finished.unit.mpa < safetyShutsMpa) {
      let most = safetyKgPerS
      safetyKgPerS = 0
      for (let n = 0; n < 8; n++) if (after((safetyKgPerS + most) / 2).unit.mpa < safetyShutsMpa) most = (safetyKgPerS + most) / 2; else safetyKgPerS = (safetyKgPerS + most) / 2
      finished = after(safetyKgPerS)
    }
    return { finished, steamKgPerS, safetyKgPerS, safetyKw: safetyKgPerS * finished.unit.water.at(-1)!, leakKw: line.leakKgPerS * finished.unit.water.at(-1)!, blownKw: line.blownKgPerS * finished.unit.water.at(-1)! }
  })

  // The rest of the circuit, and the electrical supply.
  const steamKgPerS = sum(done.map(unit => unit.steamKgPerS)), seaFlow = seaKgPerS(electrical), safetyKw = sum(done.map(unit => unit.safetyKw)), leakKw = sum(done.map(unit => unit.leakKw)), blownKw = sum(done.map(unit => unit.blownKw))
  const makeUp = moveMakeUp(state, orders, seconds)
  const round = stepCycle(cycle, {
    steamKgPerS, steamKw: sum(done.map(unit => unit.finished.steamKw)) - safetyKw - leakKw - blownKw, turbineKgPerS: out.turbine, bypassKgPerS: out.bypass, topKgPerS: out.top,
    feedKgPerS, feedMpa, feedPumpMpa, condensateMostKgPerS: condensateMostKgPerS(electrical), seaKgPerS: seaFlow, seconds, makeUpKgPerS: makeUp.kgPerS, drainKgPerS,
  })
  if (round.cycle.header.mpa > 20) throw new Error('The main steam header passed 200 bar, and the calculation ends there')
  const grossKw = electrical.breakerClosed ? round.grossKw : 0
  const supply = stepElectrical(electrical, { startDiesel: [orders('DGA.start') === true, orders('DGB.start') === true], stopDiesel: [orders('DGA.stop') === true, orders('DGB.stop') === true], breaker: { byHand: orders('GCB.automatic') === false, close: orders('GCB.close') === true, open: orders('GCB.open') === true }, dieselFails: [orders('DGA.fails') === true, orders('DGB.fails') === true], turbineReady: !turbine.tripped && turbine.rpm >= valueOf('turbineSpeedRpm'), gridLost: orders('GRID.lost') === true, tankLevel: tankLevel(round.cycle), condensateKgPerS: round.condensateKgPerS, seaWaterLost: orders('COND.seaWaterLost') === true, seaPumpFails: [orders('SP.aFails') === true, orders('SP.bFails') === true], condensatePumpFails: [orders('CP.oneFails') === true, orders('CP.twoFails') === true], seconds })
  const loadsKw = busLoadsKw(supply, { feedKw: feedShaftKw(cycle, feedKgPerS, feedPumpMpa), condensateKw: condensateShaftKw(round.condensateKgPerS), leadPumpKw: given.leadPumpKw, heaterKw: given.heaterKw })

  const next: SteamState = {
    units: asking.map((unit, index): Unit => {
      const { finished, steamKgPerS: steam, safetyKgPerS } = done[index]!, { prepared } = lines[index]!
      return {
        ...unit, generator: finished.unit, feedValve: opened[index]!.feedValve, valveLagsS: opened[index]!.valveLagsS, safetyOpen: safetyKgPerS > 0, holeMm2: holesMm2[index]!,
        shown: { leadKgPerS: given.through[index]!.kgPerS, leavingC: prepared.leavingC, feedKgPerS: prepared.coming.feedKgPerS + lines[index]!.leakWaterKgPerS, steamKgPerS: steam, heatKw: finished.toWaterKw, meanV: finished.meanV, leakKgPerS: lines[index]!.leakKgPerS + lines[index]!.leakWaterKgPerS },
      }
    }),
    cycle: round.cycle, valves, feed, turbine, electrical: supply, makeUp,
    safetyQuietS: done.some(({ safetyKgPerS }) => safetyKgPerS > 0) ? 0 : Math.min(safetyHoldsS, state.safetyQuietS + seconds),
    shown: {
      headerKgPerS: steamKgPerS, turbineKgPerS: out.turbine, bypassKgPerS: out.bypass, topKgPerS: out.top, feedKgPerS, feedPumpMpa,
      condensateKgPerS: round.condensateKgPerS, exhaustKgPerS: round.exhaustKgPerS, grossKw, seaKw: round.seaKw, loadsKw: [...loadsKw],
    },
  }
  // Water from a broken tube becomes steam in the lead, which gives the heat for it on its way out of the generator.
  const boiledKw = lines.map(({ leakWaterKgPerS, prepared }) => leakWaterKgPerS * (steamInLeadH(prepared.leavingC) - feedH))
  const leavingKw = eight(index => leadHeatKw(given.through[index]!.kgPerS, lines[index]!.prepared.leavingC) - boiledKw[index]!)
  return {
    state: next, back: { leavingKw, buses: busesOf(next), dampersDrivenS: dampersDrivenS(next.electrical), feedKgPerS, frozenPa: frozenPaOf(next), loadShare: next.feed.loadShare, holdsLead: next.feed.afterTrip, leakKgPerS: leakOf(next), blownKgPerS: sum(lines.map(line => line.blownKgPerS)), blownKw, coldestTubeC: Math.min(...next.units.map(unit => tubeC(unit, next.cycle))) },
    book: {
      storedKj: sum(next.units.map(unit => generatorKj(unit.generator))) + cycleKj(next.cycle),
      // Lead, the work of the feedwater and condensate pumps, and what make-up water brings; against lead, sea, generator output, what turbine and generator lose, safety valves, and what leaks or is emptied into the tank.
      inKw: sum(given.through.map(({ kgPerS, enteringC }) => leadHeatKw(kgPerS, enteringC))) + round.pumpKw + round.makeUpKw,
      outKw: sum(leavingKw) + round.seaKw + grossKw + (round.turbineKw - grossKw) + safetyKw + leakKw + blownKw + sum(boiledKw) + feedH * sum(lines.map(line => line.leakWaterKgPerS)),
    },
  }
}

// The start: full power, steady. One generator is marched for 200 s, since all eight are alike, then the circuit alone
// for an hour in steps of 0.4 s, and it is kept: working it out takes some ten milliseconds.
/** The lead comes to the generators a degree colder than it leaves the core: some of its heat goes through the walls of the hot pool. */
const settle = (hotLeadC: number): SteamState => {
  const feedMpa = headerSetMpa + feedOverHeaderMpa, feedH = waterOfTemperature(feedMpa, valueOf('feedwaterC')).h
  const coming = (headerSteamH: number): Coming => ({ leadKgPerS: fullLeadKgPerS, leadC: hotLeadC, covered: 1, feedKgPerS: fullFeedKgPerS, feedH, headerH: headerSteamH, seconds: 0.1 })
  let generator = guessGenerator(), steamH = 3_378, meanV = 0.0125, heatKw = 0, leavingC = valueOf('coreInletC')
  for (let n = 0; n < 2_000; n++) {
    const prepared = prepare(generator, coming(steamH)), mpa = headerSetMpa + (outletLoss(meanV) + steamValveLoss) * fullFeedKgPerS ** 2 + straightLoss * fullFeedKgPerS
    const done = finish(prepared, mpa, prepared.kgPerS - (mpa - generator.mpa) * prepared.perMpa)
    generator = done.unit; meanV = done.meanV; heatKw = done.toWaterKw; leavingC = prepared.leavingC; steamH = generator.water.at(-1)!
  }
  let cycle = guessCycle(steamH), topKgPerS = valueOf('topHeaterSteamKgPerS')
  const circuit = () => stepCycle(cycle, {
    steamKgPerS: fullSteam, steamKw: fullSteam * steamH, turbineKgPerS: fullSteam - topKgPerS, bypassKgPerS: 0, topKgPerS, feedKgPerS: fullSteam, feedMpa, feedPumpMpa: feedMpa + heatersLossMpa,
    condensateMostKgPerS: condensateMostKgPerS(startElectrical()), seaKgPerS: valueOf('seaFlowKgPerS'), seconds: 0.4, makeUpKgPerS: 0, drainKgPerS: 0,
  })
  let round = circuit()
  for (let n = 0; n < 9_000; n++) { cycle = round.cycle; topKgPerS += 0.01 * (valueOf('feedwaterC') - cycle.topCells.at(-1)!); round = circuit() }
  const v = waterAt(cycle.header.mpa, steamH).v, electrical = startElectrical(), feedPumpMpa = feedMpa + heatersLossMpa
  const topNeeds = fullSteam * (waterOfTemperature(feedLeastMpa, valueOf('feedwaterC')).h - waterOfTemperature(feedLeastMpa, cycle.highHeaters[1]!).h) / 1_750
  const unit: Unit = {
    generator, feedShare: 1, refills: false, feedValve: 1, steamValve: 1, safetyOpen: false, isolatedS: 0, steamToldS: 0, tooCold: false, valveLagsS: 0, holeMm2: 0,
    shown: { leadKgPerS: fullLeadKgPerS, leavingC, feedKgPerS: fullFeedKgPerS, steamKgPerS: fullFeedKgPerS, heatKw, meanV, leakKgPerS: 0 },
  }
  const turbine = (fullSteam - topKgPerS) / turbineFlow(1, headerSetMpa, v)
  return {
    units: units.map(() => ({ ...unit, feedValve: feedValveOf(unit, feedMpa - generator.mpa, false, 10).feedValve })), cycle,
    valves: { turbine, turbineSteady: turbine, turbineMost: 1, bypass: 0, bypassSteady: 0, bypassQuick: 0, bypassBlocked: false, top: topKgPerS / topSteamFlow(1, cycle.header.mpa, v, boilingMpa(cycle.topShellC)), topTrimKgPerS: topKgPerS - topNeeds },
    feed: { loadShare: 1, loadTrim: 0, trim: 0, afterTrip: false, coolToC: (valueOf('coreInletC') + valueOf('coreOutletC')) / 2, coolSteadyKw: 0 },
    turbine: { rpm: valueOf('turbineSpeedRpm'), tripped: false }, electrical,
    makeUp: { kg: valueOf('makeUpTankKg'), runs: false, kgPerS: 0, fills: false }, safetyQuietS: safetyHoldsS,
    shown: {
      headerKgPerS: fullSteam, turbineKgPerS: fullSteam - topKgPerS, bypassKgPerS: 0, topKgPerS, feedKgPerS: fullSteam, feedPumpMpa, condensateKgPerS: round.condensateKgPerS, exhaustKgPerS: round.exhaustKgPerS,
      grossKw: round.grossKw, seaKw: round.seaKw,
      loadsKw: [...busLoadsKw(electrical, { feedKw: feedShaftKw(cycle, fullSteam, feedPumpMpa), condensateKw: condensateShaftKw(round.condensateKgPerS), leadPumpKw: units.map(() => valueOf('leadPumpPowerKw')), heaterKw: [0, 0] })],
    },
  }
}
let settled: { readonly hotLeadC: number; readonly state: SteamState } | undefined
export const startSteam = (hotLeadC: number): SteamState => {
  if (settled?.hotLeadC !== hotLeadC) settled = { hotLeadC, state: settle(hotLeadC) }
  return structuredClone(settled.state)
}

/** The speed a pump needs for its rise and its flow: the rise grows with speed², and falls by a fifth from no flow to full flow. */
const feedPumpRpm = 4_500
const feedSpeed = (riseMpa: number, flowShare: number): number => {
  const fullRise = valueOf('feedPumpOutletMpa') - valueOf('deaeratorPressureMpa')
  return feedPumpRpm * Math.sqrt((Math.max(0, riseMpa) / fullRise + 0.25 * flowShare ** 2) / 1.25)
}

/** How far a valve's stem has travelled, in percent: its plug opens its area with the square of the travel, so that it can hold small flows. */
const travel = (areaShare: number): number => 100 * Math.sqrt(areaShare)

/**
 * What the steam meter of a generator shows beside its feedwater meter. Two real meters never agree to the last gram; within their error they are taken to agree, and the
 * feedwater's is the better one. Without this the two would name a tube that loses a milligram a second.
 */
const steamMeter = (feedKgPerS: number, steamKgPerS: number): number => Math.abs(feedKgPerS - steamKgPerS) > valueOf('flowMetersPercent') / 100 * Math.max(Math.abs(feedKgPerS), Math.abs(steamKgPerS)) ? steamKgPerS : feedKgPerS

export const readSteam = (state: SteamState, orders: Orders): Readings => {
  const { cycle, valves, turbine, electrical, shown } = state, buses = busesOf(state), loads = [shown.loadsKw[0]!, shown.loadsKw[1]!] as const
  // What the protection goes by when it seeks a broken tube (automation.ts). A unit whose own switches show where its steam or water
  // goes, through an open safety valve or past a feedwater valve that does not follow, is not sought while another unit is: one that
  // is named already, or that loses steam with nothing of its own to explain it. Alone, it is sought like any other.
  const byValve = state.units.map((unit, index) => unit.safetyOpen || orders(`SG${units[index]}.safetyValveSticks`) === true || unit.valveLagsS > 0 && unit.isolatedS === 0 || sticksBehindSecond(unit))
  const sought = state.units.map((unit, index) => orders(`SG${units[index]}.tubeBreak`) === true || !byValve[index]! && unit.shown.feedKgPerS - steamMeter(unit.shown.feedKgPerS, unit.shown.steamKgPerS) > missingSteamKgPerS)
  const steamH = headerH(cycle.header), pipeC = cycle.pipe.at(-1)!, feedPumps = running(electrical.feedPumps), sea = seaKgPerS(electrical)
  const leadShare = sum(state.units.map(unit => unit.shown.leadKgPerS)) / valueOf('leadFlowKgPerS'), onLine = electrical.breakerClosed && !turbine.tripped
  const surplusKw = shown.grossKw - fromGridKw(electrical, loads)
  return {
    'HDR.safetyValveOpened': state.safetyQuietS < safetyHoldsS || state.units.some((unit, index) => unit.safetyOpen || orders(`SG${units[index]}.safetyValveSticks`) === true),
    'HDR.pressure': cycle.header.mpa, 'HDR.temperature': waterAt(cycle.header.mpa, steamH).t, 'HDR.flow': shown.headerKgPerS,
    // Water in the main steam line, and what its drains take of it to the condenser now (steam-cycle.ts).
    'HDR.waterInLine': 100 * waterInLine(cycle.header), 'HDR.drainFlow': lineDrainFlow(cycle.header),
    'TCV.position': travel(valves.turbine), 'TCV.flow': shown.turbineKgPerS, 'BYP.position': travel(valves.bypass), 'BYP.flow': shown.bypassKgPerS,
    'TG.electricPower': shown.grossKw / 1_000, 'TG.exhaustFlow': shown.exhaustKgPerS, 'TG.speed': turbine.rpm, 'TG.tripped': turbine.tripped, 'TG.onLine': onLine, 'TG.loading': onLine && valves.turbineMost < 1, 'TG.waitsForBreaker': !turbine.tripped && turbine.rpm >= valueOf('turbineSpeedRpm') && !electrical.breakerClosed && electrical.gridLive,
    'TG.shortOfLead': onLine && orders('FP.feedAutomatic') === true && Math.min(state.feed.loadShare, shareForLoad(Number(orders('TG.loadDemand')))) > leadShare + 0.03,
    'COND.pressure': condenserPa(cycle), 'COND.level': 100 * cycle.hotwellKg / hotwellFullKg, 'COND.heatToSea': shown.seaKw / 1_000,
    'COND.makeUpLevel': 100 * state.makeUp.kg / valueOf('makeUpTankKg'), 'COND.makeUpFlow': state.makeUp.kgPerS, 'COND.makeUpRuns': state.makeUp.runs, 'COND.makeUpFills': state.makeUp.fills, 'COND.makeUpStands': orders('COND.makeUpPumpFails') === true && makeUpWanted(state, orders),
    'CP.speed': 1_480 * meanSpeed(electrical.condensatePumps), 'CP.flow': shown.condensateKgPerS, 'CP.running': running(electrical.condensatePumps), 'CP.oneStands': buses[0] === true && orders('CP.oneFails') === true,
    // In reserve it stands unseen: that it has failed shows only while it is wanted.
    'CP.twoStands': buses[1] === true && orders('CP.twoFails') === true && secondWanted(electrical, buses[0] === true && orders('CP.oneFails') !== true, shown.condensateKgPerS), 'LPH.outletTemperature': cycle.lowHeaters[1]!,
    'DEA.temperature': boilingC(tankMpa(cycle)), 'DEA.pressure': tankMpa(cycle), 'DEA.level': 100 * tankLevel(cycle),
    'FP.speed': feedPumps === 0 ? 0 : feedSpeed(shown.feedPumpMpa - tankMpa(cycle), shown.feedKgPerS / feedPumps / (fullSteam / 2)), 'FP.flow': shown.feedKgPerS, 'FP.running': feedPumps, 'FP.shortOfWater': feedPumpsDry(electrical, tankLevel(cycle)), 'HPH.outletTemperature': cycle.highHeaters[1]!,
    'TOP.outletTemperature': cycle.topCells.at(-1)!, 'TOP.steamFlow': shown.topKgPerS, 'TOP.drainToHeaters': toHeatersKgPerS(shown.topKgPerS, shown.turbineKgPerS), 'TOP.steamValvePosition': travel(valves.top), 'TOP.shellPressure': boilingMpa(cycle.topShellC),
    'FWH.flow': shown.feedKgPerS, 'FWH.temperature': pipeC,
    'SEA.temperature': valueOf('seaC'), 'SP.speed': 590 * meanSpeed(electrical.seaPumps), 'SP.flow': sea, 'SP.running': running(electrical.seaPumps), 'SP.aStands': !buses[0] || orders('COND.seaWaterLost') === true || orders('SP.aFails') === true, 'SP.bStands': !buses[1] || orders('COND.seaWaterLost') === true || orders('SP.bFails') === true, 'OUTFALL.temperature': seaWarmedC(shown.seaKw, sea),
    'GCB.closed': electrical.breakerClosed, 'GRID.energized': electrical.gridLive, 'GRID.netPower': surplusKw / 1_000, 'GRID.importPower': Math.max(0, -surplusKw),
    'BUSA.energized': buses[0], 'BUSB.energized': buses[1], 'DGA.stands': !buses[0] && !electrical.diesels[0]!.runs, 'DGB.stands': !buses[1] && !electrical.diesels[1]!.runs,
    'DGA.speed': dieselSpeed(electrical, 0), 'DGA.power': dieselKw(electrical, 0, loads), 'DGB.speed': dieselSpeed(electrical, 1), 'DGB.power': dieselKw(electrical, 1, loads),
    'BATA.charge': 100 * electrical.batteries[0]!, 'BATB.charge': 100 * electrical.batteries[1]!,
    ...Object.fromEntries(state.units.flatMap((unit, index) => {
      const { generator, shown: own } = unit, name = `SG${units[index]}`, metered = steamMeter(own.feedKgPerS, own.steamKgPerS), safetySticks = orders(`${name}.safetyValveSticks`) === true
      const laidToValve = byValve[index]! && sought.some((found, other) => found && other !== index)
      return [
        [`${name}.heat`, own.heatKw / 1_000], [`${name}.leadOutletTemperature`, own.leavingC], [`${name}.coldestTubeTemperature`, tubeC(unit, cycle)], [`${name}.frozenShut`, 100 * wayShut(generator)], [`${name}.isolated`, unit.isolatedS > 0 && own.feedKgPerS === 0 && unit.steamValve === 0], [`${name}.filling`, unit.isolatedS === 0 && unit.steamValve < 1 && orders(`${name}.tubeBreak`) !== true], [`${name}.feedHeldShut`, unit.tooCold && unit.feedValve < 0.01], [`${name}.valveStuck`, unit.valveLagsS > 0 && unit.isolatedS === 0], [`${name}.stuckBehindSecond`, sticksBehindSecond(unit)], [`${name}.steamValveStuck`, steamValveStuck(unit)],
        [`${name}.steamTemperature`, steamC(generator)], [`${name}.waterForSteam`, own.feedKgPerS > 0.2 && steamC(generator) < boilingC(generator.mpa) + valueOf('steamMarginK')], [`${name}.pressure`, generator.mpa - outletLoss(own.meanV) * own.steamKgPerS * Math.abs(own.steamKgPerS)], [`${name}.feedFlow`, own.feedKgPerS], [`${name}.missingSteam`, own.feedKgPerS - metered], [`${name}.unexplainedLoss`, laidToValve ? 0 : own.feedKgPerS - metered],
        [`${name}.steamFlow`, metered], [`${name}.feedValvePosition`, travel(unit.feedValve)], [`${name}.steamValvePosition`, 100 * unit.steamValve], [`${name}.safetyValveOpen`, unit.safetyOpen || safetySticks], [`${name}.safetyValveStuck`, (unit.safetyOpen || safetySticks) && generator.mpa < safetyShutsMpa - 0.3],
      ]
    })),
  }
}
