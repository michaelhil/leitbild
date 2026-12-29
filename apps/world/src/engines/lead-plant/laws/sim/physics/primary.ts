import { z } from 'zod'
import { units } from '../../plant/graph.ts'
import { valueOf } from '../../plant/values.ts'
import { airCooling, moveDamper, type AirCooling } from './air-path.ts'
import { hoursToWalls, mostHours } from './between-walls.ts'
import { gasMpa, gasSchema, sealsGPerS, startGas, stepGas, tankPa } from './cover-gas.ts'
import { eight, inletInUse, leadHeatCapacity, leadHeatKw, type FromLead, type FromSteam, type HeatBook, type Orders, type Readings } from './contract.ts'
import { coreLeadKj, coreLeadKjPerK, coreSchema, decayKw, fuelKj, fullInletC, hottestCladdingC, hottestWarmerK, reactorKw, startCore, stepCore } from './core.ts'
import { carryHeat, circuitKj, circuitKjPerK, circuitSchema, drivePerS, gapLevelM, gapM3, leadPlaces, levelsM, pumpKw, settled, startCircuit, stepCircuit, throughCrack, type Circuit, type PumpTask } from './lead-circuit.ts'
import { heatersKj, heatersSchema, heatersTakeKw, startHeaters, switchHeaters, warmHeaters } from './lead-heaters.ts'
import { coreLossTimes, hottestKgPerS } from './core-slag.ts'
import { goalG, mostG, oxygenInOxide, oxygenSchema, sensorsApart, sensorsPercent, shownPercent, startOxygen, stepOxygen } from './lead-oxygen.ts'
import { bankIn, insertion, rodsSchema, startRods, stepRods } from './rods.ts'
import { heldSchema, holdReading, onHold, silentPaths, type Four, type Held } from './thermometers.ts'

// The lead side: core, rods, lead circuit and the air that cools the vessel. This file joins them: what each is asked to
// do, the order in a step, the heat account, and what can be read. The laws are beside it, one file for each part.
// The gas over the lead is so light that its heat is left out of the account.

export const primarySchema = z.object({
  core: coreSchema, rods: rodsSchema, lead: circuitSchema, heaters: heatersSchema, gas: gasSchema, oxygen: oxygenSchema,
  /** The coldest surface that lead touches, for what oxygen it can hold. */
  coldestSurfaceC: z.number(),
  /** What the two thermometers at the core outlet, A and B, show beyond the lead's temperature. */
  outletOffC: z.tuple([z.number(), z.number()]),
  /** The same for the two before the core: at its inlet, and at the bottom of the pool. */
  inletOffC: z.tuple([z.number(), z.number()]),
  /** What the controllers go by where one of these four gives no reading, or has only just given one again. */
  held: z.tuple([heldSchema, heldSchema, heldSchema, heldSchema]),
  /** Position of the air dampers: 0 shut, 1 open. */
  damper: z.number().min(0).max(1),
  /** They were asked to move and have not moved since: until they do, nobody may think that they can. */
  dampersStand: z.boolean(),
  /** Whether anything drives them but a person's hand. */
  dampersPowered: z.boolean(),
  /** The mean lead temperature, followed slowly: how far it lags tells how fast the lead cools. */
  followingC: z.number(),
  /** The lead that leaves the core, followed the same way. */
  followingOutletC: z.number(),
  /** What the lead got and gave in the last step, kW: to the water, and all together. */
  toWaterKw: z.number(), heatSumKw: z.number(),
  /** For so long the lead has kept more than a tenth of the heat it was given. */
  warmsS: z.number().nonnegative(),
  /** Hours until the lead is too cold or too hot if nobody changes a setting, and until the springs open the air dampers; and the seconds until they are reckoned anew. */
  walls: z.object({ toColdH: z.number().nonnegative(), toHotH: z.number().nonnegative(), heldToColdH: z.number().nonnegative(), heldToHotH: z.number().nonnegative(), toSpringsH: z.number().nonnegative(), againS: z.number(), restsOn: z.string() }).strict(),
}).strict()
export type PrimaryState = z.infer<typeof primarySchema>

const meanLeadC = ({ core, lead }: Pick<PrimaryState, 'core' | 'lead'>): number => (coreLeadKj(core) + circuitKj(lead)) / (coreLeadKjPerK + circuitKjPerK(lead))
const airOf = ({ lead, damper }: PrimaryState): AirCooling => airCooling((lead.coldC + lead.upperC) / 2, damper, valueOf('outsideAirC'))

/** Full power, steady. */
export const startPrimary = (): PrimaryState => {
  const core = startCore(), rods = startRods(), state = { core, rods, heaters: startHeaters(), gas: startGas(valueOf('coreOutletC'), valueOf('standingLeadC')), oxygen: startOxygen(), coldestSurfaceC: valueOf('coreInletC'), outletOffC: [0, 0] as [number, number], inletOffC: [0, 0] as [number, number], held: [null, null, null, null] as [Held, Held, Held, Held], damper: 1, dampersStand: false, dampersPowered: true, followingC: 0, followingOutletC: valueOf('coreOutletC'), toWaterKw: 0, heatSumKw: 0, warmsS: 0, walls: { toColdH: mostHours, toHotH: mostHours, heldToColdH: mostHours, heldToHotH: mostHours, toSpringsH: mostHours, againS: 0, restsOn: '' } }
  const { heatKw } = airOf({ ...state, lead: startCircuit(fullInletC, 0) }), lead = startCircuit(fullInletC, heatKw)
  return { ...state, lead, followingC: meanLeadC({ core, lead }) }
}
/** What warms all lead together by one degree: none of it leaves the circuit, so it stays the same. */
export const leadStoreKjPerK = coreLeadKjPerK + circuitKjPerK(startPrimary().lead)

// --- Pumps: what each is asked for

/** Lead pumps that follow the load keep at least this speed (own setting), and change by this much a second: no quicker than the regulating rods can bring the power after them. */
const leastFollowing = 0.3, followingPerS = 0.005
const shareOf = (percent: unknown): number => Number(percent) / 100

const pumpTasks = (state: PrimaryState, orders: Orders, { buses, loadShare }: Pick<FromSteam, 'buses' | 'loadShare'>, seconds: number): PumpTask[] => {
  const automatic = orders('CORE.flowAutomatic') === true
  // After a trip the automatic pumps are slow, and stay so after its reset, until the rods can be drawn out again. By hand they obey: a core that slag has partly closed may need all the lead there is.
  const slowed = automatic && (orders('CORE.tripOrder') === true || state.rods.shutDown)
  const running = units.filter(unit => orders(`LP${unit}.run`) === true && orders(`SG${unit}.tubeBreak`) !== true), demand = (unit: number): number => shareOf(orders(`LP${unit}.speedDemand`))
  // The pumps that run make up for one that does not, as far as full speed allows: at full load they cannot.
  const load = Math.min(1, Math.max(leastFollowing, loadShare) * units.length / Math.max(1, running.length))
  return units.map((unit, index) => {
    // The pump of a unit with a broken tube stops with it: it would draw steam towards the core.
    const runs = orders(`LP${unit}.run`) === true && orders(`SG${unit}.tubeBreak`) !== true
    // A stopped pump is held against the speed of the others: that is what its leg lacks.
    const byHand = runs || running.length === 0 ? demand(unit) : running.reduce((sum, one) => sum + demand(one), 0) / running.length
    const wanted = slowed ? shareOf(valueOf('pumpsAfterTripPercent')) : automatic ? load : byHand
    const before = state.lead.asked[index]!, most = (automatic ? followingPerS : drivePerS) * seconds
    // A rotor that has seized takes its motor off by itself, before the protection has put the switch to "Stop".
    const seized = orders(`LP${unit}.seizes`) === true
    return { seized, driven: runs && buses[index % 2]! && !seized, asked: slowed ? wanted : before + Math.max(-most, Math.min(most, wanted - before)) }
  })
}

// --- The step

/** Lead oxide at the inlets of the core, kg. */
const coreSlagKg = ({ coreSlagG }: PrimaryState['oxygen']): number => coreSlagG / 1_000 / oxygenInOxide

/** First in a step: the pumps, how the lead flows, and what the heaters take. */
export const flowPrimary = (state: PrimaryState, orders: Orders, { buses, frozenPa, loadShare }: Pick<FromSteam, 'buses' | 'frozenPa' | 'loadShare'>, seconds: number): PrimaryState =>
  ({ ...state, lead: stepCircuit(state.lead, pumpTasks(state, orders, { buses, loadShare }, seconds), frozenPa, coreLossTimes(coreSlagKg(state.oxygen)), seconds), heaters: switchHeaters(state.heaters, {
    automatic: orders('VESSEL.heatersAutomatic') === true, asked: shareOf(orders('VESSEL.heaterDemand')), buses: [buses[0] && orders('VESSEL.heatersLost') !== true, buses[1]], ringC: state.lead.coldC, bottomC: state.lead.bottomC,
  }) })

/** What the four thermometers show as long as they give a reading: core outlet A and B, and in the lead before the core, which is one and the same, the one at the core inlet and the one at the bottom of the pool. */
const showC = ({ core, lead, outletOffC, inletOffC }: PrimaryState): Four<number> => { const outletC = core.average.leadC.at(-1)!; return [outletC + outletOffC[0], outletC + outletOffC[1], lead.bottomC + inletOffC[0], lead.bottomC + inletOffC[1]] }
/** What a controller goes by of one of them. */
const goesByC = (state: PrimaryState, one: 0 | 1 | 2 | 3): number => state.held[one]?.heldC ?? showC(state)[one]
/** Which of them the rods go by: one at the outlet, one before the core. */
const outletOfRods = (orders: Orders): 0 | 1 => orders('CORE.rodsFollowB') === true ? 1 : 0
const inletOfRods = (orders: Orders): 2 | 3 => orders('CORE.inletFromBottom') === true ? 3 : 2
const rodsOnHold = (state: PrimaryState, orders: Orders): boolean => onHold(state.held[outletOfRods(orders)]) || onHold(state.held[inletOfRods(orders)])
/** What the steam side is given in this step. */
export const giveLead = (state: PrimaryState): FromLead => {
  const { core, lead } = state
  return {
    through: eight(index => ({ kgPerS: lead.legKgPerS[index]!, enteringC: lead.legKgPerS[index]! >= 0 ? lead.hotC : lead.legC[index]!, covered: lead.covered[index]! })),
    coreInletC: lead.bottomC, inletsShownC: [goesByC(state, 2), goesByC(state, 3)], inletsOnHold: [onHold(state.held[2]), onHold(state.held[3])], coreOutletC: core.average.leadC.at(-1)!, coldPoolC: lead.coldC, meanLeadC: meanLeadC(state), shutDown: state.rods.shutDown,
    reactorKw: reactorKw(core), decayKw: decayKw(core), leadPumpKw: eight(index => pumpKw(lead, index)), heaterKw: heatersTakeKw(state.heaters),
  }
}

/** Oxygen in air, by mass; and the error a dirty sensor takes on, which reads as a third of the oxygen there is. */
const oxygenOfAir = 0.232, driftMv = 35
/** The mean is followed over about five minutes. */
const followingS = 300, follow = (from: number, to: number, seconds: number): number => from + (to - from) * seconds / (followingS + seconds), changePerHour = (from: number, to: number): number => 3_600 * (to - from) / followingS
const storedKj = ({ core, lead, heaters }: PrimaryState): number => fuelKj(core) + coreLeadKj(core) + circuitKj(lead) + heatersKj(heaters)
const sum = (numbers: ReadonlyArray<number>): number => numbers.reduce((total, one) => total + one, 0)

/** Where the dampers are on their way to: fallen shut they go nowhere else, whatever is asked for. */
const dampersGoTo = (orders: Orders): number => orders('DMP.fallenShut') === true ? 0 : shareOf(orders('DMP.positionDemand'))
/** The hours to the walls are reckoned once a minute, and at once when what they rest on changes: power, lead pumps, automatic feedwater or heaters, or what is asked of the dampers, who need ten minutes at most to get there. With the reactor on there are none: at a start they end where it makes heat. */
const wallsAgainS = 60, makesNoHeat = 0.001
const wallsOf = (state: PrimaryState, orders: Orders, { holdsLead, buses, dampersDrivenS, feedKgPerS, frozenPa }: Pick<FromSteam, 'holdsLead' | 'buses' | 'dampersDrivenS' | 'feedKgPerS' | 'frozenPa'>, pumpKw: number, seconds: number): PrimaryState['walls'] => {
  const againS = state.walls.againS - seconds
  if (!state.rods.shutDown && !(holdsLead && state.core.neutrons < makesNoHeat)) return { toColdH: mostHours, toHotH: mostHours, heldToColdH: mostHours, heldToHotH: mostHours, toSpringsH: mostHours, againS: 0, restsOn: '' }
  const { lead, core, heaters } = state, damper = dampersGoTo(orders), meanC = meanLeadC(state), live = buses.filter((bus, index) => bus && (index === 1 || orders('VESSEL.heatersLost') !== true)).length
  const canFeed = buses.includes(true) && orders('FP.feedAutomatic') === true && units.some(unit => lead.driven[unit - 1] === true && orders(`SG${unit}.isolate`) !== true)
  const heatersCanKw = orders('VESSEL.heatersAutomatic') === true ? live * 500 * valueOf('leadHeaterMw') : 0, restsOn = `${canFeed} ${heatersCanKw} ${dampersDrivenS > 0} ${damper} ${lead.driven.filter(Boolean).length}`
  if (againS > 0 && restsOn === state.walls.restsOn) return { ...state.walls, againS }
  // Without power the feedwater that still runs out is gone within a minute.
  const springsOpenInS = dampersDrivenS > 0 && orders('DMP.fallenShut') !== true ? dampersDrivenS : Number.POSITIVE_INFINITY, waterKw = buses.includes(true) && feedKgPerS > 0 ? state.toWaterKw : 0
  // The lead is taken as it will lie, not as it lies now: after its pumps have stopped or started that takes an hour, and the coldest lead is then several degrees farther from the mean, or nearer to it.
  const airKw = airOf({ ...state, damper }).heatKw, surplusKw = meanC >= valueOf('standbyLeadC') ? Math.max(0, decayKw(core) + pumpKw - airKw) : 0
  const lies = settled(lead, { decayKw: decayKw(core), pumpKw, airKw, waterKw: canFeed ? surplusKw : waterKw, ringHeaterKw: heaters.ring.givesKw, bottomHeaterKw: heaters.bottom.givesKw }, frozenPa, coreLossTimes(coreSlagKg(state.oxygen))), itsMeanC = circuitKj(lies) / circuitKjPerK(lies)
  const ahead = {
    decay: core.decay, meanC, coldestOverMeanK: coldest(lies).celsius - itsMeanC, hottestOverMeanK: hottestHeld(lies) - itsMeanC, wallOverMeanK: (lies.coldC + lies.upperC) / 2 - itsMeanC, kjPerK: coreLeadKjPerK + circuitKjPerK(lead), damper, pumpKw,
    waterKw, heaterKw: heaters.ring.givesKw + heaters.bottom.givesKw, waterHolds: canFeed, heatersCanKw,
  }
  // Twice where springs will open the dampers: as they do it, and as it goes if a person winds them back at once to what is asked for now.
  const left = hoursToWalls({ ...ahead, springsOpenInS }), held = Number.isFinite(springsOpenInS) && damper < 1 ? hoursToWalls({ ...ahead, springsOpenInS: Number.POSITIVE_INFINITY }) : left
  return { ...left, heldToColdH: held.toColdH, heldToHotH: held.toHotH, toSpringsH: Math.min(mostHours, springsOpenInS / 3_600), againS: wallsAgainS, restsOn }
}

/** Of two thermometers in the same lead the one can read low and the other high. One that goes wrong does so slowly, and only so far; one that was changed is right again. */
const driftPair = ([low, high]: readonly [number, number], readsLow: boolean, readsHigh: boolean, seconds: number): [number, number] => {
  const most = valueOf('thermometerDriftMostC'), further = valueOf('thermometerDriftCPerMin') * seconds / 60
  return [readsLow ? Math.max(-most, low - further) : 0, readsHigh ? Math.min(most, high + further) : 0]
}

/** Decades a minute. */
const startupRate = ({ risePerS }: PrimaryState['core']): number => 60 * risePerS / Math.LN10
/** Below a tenth of full power nothing warms yet that would slow the rise, so the rods wait until it is slow enough. */
const risesTooFast = (core: PrimaryState['core']): boolean => core.neutrons < 0.1 && startupRate(core) > valueOf('startupRateBlock')

/** Last in a step: heat made, given and brought back, with the numbers the steam side used. */
export const heatPrimary = (state: PrimaryState, orders: Orders, given: FromLead, back: FromSteam, seconds: number): { readonly state: PrimaryState; readonly book: HeatBook } => {
  const dampersPowered = back.dampersDrivenS > 0, asked = shareOf(orders('DMP.positionDemand')), damper = moveDamper(state.damper, dampersGoTo(orders), dampersPowered, seconds), airKw = airOf({ ...state, damper }).heatKw
  const { coreKgPerS } = state.lead
  const settlingC = coreKgPerS > 0 ? inletInUse(given, orders) + given.reactorKw / (coreKgPerS * leadHeatCapacity) : Number.POSITIVE_INFINITY
  const { rods, pcm } = stepRods(state.rods, {
    release: orders('CORE.tripOrder') === true, draw: orders('RODS.draw') === true, automatic: orders('CORE.rodsAutomatic') === true, onHold: rodsOnHold(state, orders), asked: shareOf(orders('CORE.rodDemand')), mayGoOut: 100 * state.core.neutrons < valueOf('rodBlockPercent'), risesTooFast: risesTooFast(state.core), holdsLead: back.holdsLead,
  }, { leadC: given.coreOutletC, shownC: goesByC(state, outletOfRods(orders)), settlingC, flowShare: coreKgPerS / valueOf('leadFlowKgPerS') }, seconds)
  const enteringKw = eight(index => leadHeatKw(given.through[index]!.kgPerS, given.through[index]!.enteringC))
  const heaters = warmHeaters(state.heaters, seconds)
  let core = state.core
  const carried = carryHeat(state.lead, {
    enteringKw, leavingKw: back.leavingKw, pumpKw: given.leadPumpKw, airKw, ringHeaterKw: heaters.ring.givesKw, bottomHeaterKw: heaters.bottom.givesKw,
    throughCore: enteringC => {
      core = stepCore(state.core, { rodPcm: pcm, kgPerS: coreKgPerS, enteringC, hottestKgPerS: hottestKgPerS(coreSlagKg(state.oxygen), coreKgPerS, hottestWarmerK(state.core)) }, seconds)
      return coreKgPerS >= 0 ? core.average.leadC.at(-1)! : core.average.leadC[0]!
    },
  }, seconds)
  // A vessel that leaks loses lead to the space outside its wall, where its heat is still counted: the account of the step stays as it is.
  const lead = orders('COLD.vesselLeaks') === true ? throughCrack(carried, seconds) : carried
  endWhereLeadFreezes(lead)
  const outletOffC = driftPair(state.outletOffC, orders('CORE.outletAReadsLow') === true, orders('CORE.outletBReadsHigh') === true, seconds), inletOffC = driftPair(state.inletOffC, orders('CORE.inletReadsLow') === true, orders('COLD.bottomReadsHigh') === true, seconds)
  const shown = showC(state), hold = (one: 0 | 1 | 2 | 3): Held => holdReading(state.held[one], orders(silentPaths[one]) === true, shown[one], seconds), held: PrimaryState['held'] = [hold(0), hold(1), hold(2), hold(3)]
  const moved = { ...state, core, rods, lead, heaters, outletOffC, inletOffC, held, gas: state.gas, oxygen: state.oxygen, coldestSurfaceC: Math.min(back.coldestTubeC, coldest(lead).celsius), damper, followingC: state.followingC }, meanC = meanLeadC(moved)
  const gas = stepGas(state.gas, { hotC: lead.hotC, coldC: lead.upperC, meanLeadC: meanC, leftM3: gapM3(lead), steamKgPerS: back.leakKgPerS, blownKgPerS: back.blownKgPerS, blownKw: back.blownKw, argonLost: orders('VESSEL.argonLost') === true, airLeak: orders('OX.airLeak') === true, hydrogen: orders('OX.hydrogen') === true, moistureDrifts: orders('VESSEL.moistureDrifts') === true, ...(orders('VESSEL.argonValveSticks') === true ? { supply: 1 } : {}) }, seconds)
  const oxygen = stepOxygen(state.oxygen, {
    automatic: orders('OX.dosersAutomatic') === true, asked: shareOf(orders('OX.doserDemand')), hydrogen: orders('OX.hydrogen') === true, driftMv: orders('OX.sensorDrifts') === true ? driftMv : 0,
    airGPerS: oxygenOfAir * 1_000 * (gas.airKg - state.gas.airKg) / seconds,
    coldestSurfaceC: moved.coldestSurfaceC, coldestLeadC: coldest(lead).celsius, coreKgPerS, coreInletC: given.coreInletC, slagLoosens: orders('CORE.slagLoosens') === true,
  }, seconds)
  const comes = Math.abs(asked - damper) < Math.abs(asked - state.damper), dampersStand = Math.abs(asked - damper) > 0.02 ? !comes : state.dampersStand && !comes
  // What the fuel gives the lead: the heat made in it, and what it gives off as it cools itself. After a trip that is more than the decay heat for some minutes.
  const fuelGivesKw = reactorKw(core) - (fuelKj(core) - fuelKj(state.core)) / seconds
  const pumpKw = sum(given.leadPumpKw), toWaterKw = sum(enteringKw) - sum(back.leavingKw), heatSumKw = fuelGivesKw + pumpKw + heaters.ring.givesKw + heaters.bottom.givesKw - toWaterKw - airKw
  const now = { ...moved, dampersStand, dampersPowered, gas, oxygen, followingC: follow(state.followingC, meanC, seconds), followingOutletC: follow(state.followingOutletC, core.average.leadC.at(-1)!, seconds), toWaterKw, heatSumKw, warmsS: heatSumKw > (reactorKw(core) + pumpKw + heaters.ring.givesKw + heaters.bottom.givesKw) / 10 ? state.warmsS + seconds : 0 }
  const next = { ...now, walls: wallsOf(now, orders, back, pumpKw, seconds) }
  endWhereSteamIsTooHot(next)
  return { state: next, book: { storedKj: storedKj(next), inKw: reactorKw(core) + sum(given.leadPumpKw) + sum(given.heaterKw) + sum(back.leavingKw), outKw: sum(enteringKw) + airKw } }
}

const coldest = (lead: Circuit) => leadPlaces(lead).reduce((one, other) => other.celsius < one.celsius ? other : one)
/** The hottest of the cold pool, its lead above the pump outlets and the lead behind the steam generators: what must stay below the limit after a trip. The hot pool is left out: it is hotter by what the core gives. */
const hottestHeld = (lead: Circuit): number => Math.max(lead.coldC, lead.bottomC, lead.upperC, ...lead.legC)
const endWhereSteamIsTooHot = ({ lead, warmsS }: PrimaryState): void => {
  if (lead.hotC <= valueOf('modelEndHotC')) return
  const hours = Math.round(warmsS / 3_600)
  throw new Error(`The lead in the hot pool has reached ${Math.round(lead.hotC)} °C${hours < 1 ? '' : `: for ${hours} ${hours === 1 ? 'hour' : 'hours'} more heat has gone into the lead than left it`}. The steam table ends at 700 °C, and the calculation ends here. A real crew has to cool the lead long before that`)
}
const endWhereLeadFreezes = (lead: Circuit): void => {
  const { place, celsius } = coldest(lead)
  if (celsius < valueOf('modelEndColdC')) throw new Error(`The lead ${place} has cooled to ${celsius.toFixed(1)} °C and freezes. The calculation follows lead that freezes on tubes, but not a pool or a pipe of it, and ends here`)
}

// --- Readings

/** The low-range counters: counts a second they would give at full power, and where they are switched off to save them. Own choice: about ten a second from the source alone, as in water plants. */
const countsAtFullPower = 3e12, countersEndAt = 1e6
/** Level gauges reach 1 m up and down from their middle; at full power the pools stand at 70 and 75 %. */
const gaugeM = 2, hotGauge = 70, coldGauge = 75

/** Feedwater and regulating rods on automatic go by one of the two; by hand neither does. */
const usesInlet = (orders: Orders): boolean => orders('FP.feedAutomatic') === true || orders('CORE.rodsAutomatic') === true

export const readPrimary = (state: PrimaryState, orders: Orders): Readings => {
  const { core, rods, lead, heaters, gas, oxygen } = state, outletC = core.average.leadC.at(-1)!, air = airOf(state), levels = levelsM(lead), counts = core.neutrons * countsAtFullPower
  // Without a reading the last one stays in here, for the rules that read it; to whoever looks it is marked as measuring nothing (plant/kinds.ts). What follows from two is nought without both, so that no alarm calls the other one wrong.
  const shown = showC(state), readsOne = (one: 0 | 1 | 2 | 3): boolean => orders(silentPaths[one]) !== true, lastC = (one: 0 | 1 | 2 | 3): number => readsOne(one) ? shown[one] : goesByC(state, one)
  const [outletA, outletB, inlet, bottom] = [lastC(0), lastC(1), lastC(2), lastC(3)], [aReads, bReads, inletReads, bottomReads] = [readsOne(0), readsOne(1), readsOne(2), readsOne(3)], apart = (both: boolean, one: number, other: number): number => both ? Math.abs(one - other) : 0
  const gravityIn = bankIn(rods.gravity), springIn = bankIn(rods.spring)
  return {
    'CORE.thermalPower': reactorKw(core) / 1_000, 'CORE.neutronPower': 100 * core.neutrons, 'CORE.sourceRange': Math.min(countersEndAt, counts), 'CORE.decayHeat': decayKw(core),
    'CORE.inletTemperature': inlet, 'CORE.inletsDiffer': apart(inletReads && bottomReads, inlet, bottom), 'CORE.inletOffPool': apart(inletReads, inlet, lead.coldC), 'COLD.bottomOffPool': apart(bottomReads, bottom, lead.coldC), 'CORE.measuredAtInlet': inletReads, 'CORE.measuredAtInletAndBottom': inletReads && bottomReads, 'COLD.measuredAtBottom': bottomReads, 'CORE.inletInUse': usesInlet(orders) && orders('CORE.inletFromBottom') !== true, 'COLD.bottomInUse': usesInlet(orders) && orders('CORE.inletFromBottom') === true, 'CORE.outletTemperature': aReads === bReads ? Math.max(outletA, outletB) : aReads ? outletA : outletB, 'CORE.measuredAtA': aReads, 'CORE.measuredAtB': bReads, 'CORE.measuredAtOutlet': aReads || bReads, 'CORE.measuredAtBothOutlets': aReads && bReads, 'CORE.outletA': outletA, 'CORE.outletB': outletB, 'CORE.outletByAssemblies': outletC, 'CORE.outletsDiffer': apart(aReads && bReads, outletA, outletB), 'CORE.outletAOff': apart(aReads, outletA, outletC), 'CORE.outletBOff': apart(bReads, outletB, outletC), 'CORE.claddingTemperature': hottestCladdingC(core, lead.bottomC),
    'CORE.hottestOutlet': core.hottest.leadC.at(-1)!, // For some minutes after a trip the hottest assembly cools ahead of the rest: none is above the mean then.
    'CORE.outletSpread': Math.max(0, core.hottest.leadC.at(-1)! - core.average.leadC.at(-1)!), 'CORE.flowResistance': coreLossTimes(coreSlagKg(oxygen)),
    'CORE.leadFlow': lead.coreKgPerS, 'CORE.rodPosition': 25 * sum(rods.regulating),
    'CORE.wideRange': 100 * core.neutrons, 'CORE.startupRate': Math.min(5, Math.max(-1, startupRate(core))), 'CORE.rodsStopped': rods.stoppedAt > 0, 'CORE.rodsStillFor': rods.stillS, 'CORE.outletChangePerHour': changePerHour(state.followingOutletC, outletC), 'CORE.tripStands': orders('CORE.tripOrder') === true, 'CORE.rodsOnA': orders('CORE.rodsAutomatic') === true && orders('CORE.rodsFollowB') !== true, 'CORE.rodsOnB': orders('CORE.rodsAutomatic') === true && orders('CORE.rodsFollowB') === true, 'CORE.rodsOnHold': orders('CORE.rodsAutomatic') === true && !rods.shutDown && rodsOnHold(state, orders), 'CORE.rodsIn': gravityIn && springIn, 'RODS.bankAInsertion': 100 * insertion(rods.gravity), 'RODS.heavyRodsIn': gravityIn, 'RODS.bankBInsertion': 100 * insertion(rods.spring), 'RODS.lightRodsIn': springIn,
    'HOT.temperature': lead.hotC, 'HOT.level': hotGauge + 100 * levels.hot / gaugeM, 'HOT.tubesCovered': 100 * Math.min(...lead.covered), 'COLD.temperature': lead.coldC, 'COLD.level': coldGauge + 100 * levels.cold / gaugeM,
    'COLD.leadBetweenWalls': lead.gapKg > valueOf('leadInGapKg'), 'COLD.gapLevel': gapLevelM(lead),
    'COLD.bottomTemperature': bottom, 'COLD.standingTemperature': lead.upperC, 'COLD.coldestLead': coldest(lead).celsius, 'COLD.hottestLead': hottestHeld(lead), 'COLD.heatToWater': state.toWaterKw, 'COLD.heatSum': state.heatSumKw, 'COLD.hoursToCold': state.walls.toColdH, 'COLD.hoursToHot': state.walls.toHotH, 'COLD.hoursToColdHeld': state.walls.heldToColdH, 'COLD.hoursToHotHeld': state.walls.heldToHotH, 'COLD.hoursReckoned': state.walls.restsOn !== '', 'COLD.nearHot': state.walls.toHotH < valueOf('limitNearH'), 'COLD.nearCold': state.walls.toColdH < valueOf('limitNearH'), 'COLD.changePerHour': changePerHour(state.followingC, meanLeadC(state)),
    'AIR.temperature': valueOf('outsideAirC'), 'DMP.position': 100 * state.damper, 'DMP.stuck': state.dampersStand, 'DMP.byHand': !state.dampersPowered, 'DMP.linkMelts': state.walls.restsOn !== '' && lead.coldC > valueOf('hotStandbyAlarmC') && Number(orders('DMP.positionDemand')) < 100, 'DMP.hoursToSprings': state.dampersPowered ? state.walls.toSpringsH : 0, 'DMP.flow': air.airKgPerS, 'RVAC.heat': air.heatKw, 'RVAC.vesselTemperature': air.wallC + (lead.upperC - lead.coldC) / 2, 'STACK.temperature': air.leavingC,
    'VESSEL.heaterPower': sum(heatersTakeKw(heaters)), 'VESSEL.ringHeat': heaters.ring.givesKw, 'VESSEL.bottomHeat': heaters.bottom.givesKw, 'VESSEL.coverGasPressure': 1e6 * gasMpa(gas, meanLeadC(state), gapM3(lead)), 'VESSEL.gasTemperature': gas.gasC,
    'VESSEL.moisture': gas.moisturePpm + gas.moistureOffPpm, 'VESSEL.hydrogen': gas.hydrogenPpm, 'VESSEL.nitrogen': gas.nitrogenPpm, 'VESSEL.argonSupply': 100 * gas.supplyGPerS / valueOf('argonSupplyGPerS'), 'VESSEL.argonVent': 100 * gas.ventGPerS / valueOf('argonVentGPerS'), 'VESSEL.argonStore': gas.storeKg, 'VESSEL.gasLostAtLid': gas.lidKg,
    'OX.oxygen': shownPercent(oxygen) / 100, 'OX.shareOfLimit': shownPercent(oxygen) / 100 * goalG / mostG(state.coldestSurfaceC), 'OX.sensorsApart': sensorsApart(oxygen), 'OX.dosersOn': oxygen.dosersOn, 'OX.hoursSinceHydrogen': oxygen.hydrogenOffS / 3_600,
    'OX.oxideLeft': oxygen.bedsG / 1_000 / oxygenInOxide, 'OX.slag': oxygen.slagG / 1_000 / oxygenInOxide, ...Object.fromEntries(sensorsPercent(oxygen).map((percent, index) => [`OX.sensor${index + 1}`, percent / 100])),
    // Argon comes in at the seals all the time, and more where the pressure is low; lead goes through the dosers only while they are on.
    'VESSEL-HOT.flowKgPerS': (gas.supplyGPerS + (orders('VESSEL.argonLost') === true ? 0 : sealsGPerS)) / 1_000, 'HOT-RT.flowKgPerS': gas.reliefKgPerS,
    ...Object.fromEntries(['COLD-OX', 'OX-COLD'].map(line => [`${line}.flowKgPerS`, oxygen.dosersOn ? valueOf('doserCount') * valueOf('doserLeadKgPerS') : 0])),
    'RT.discOneBurst': gas.discsBurst[0]!, 'RT.discTwoBurst': gas.discsBurst[1]!, 'RT.temperature': gas.tank.waterC, 'RT.level': 100 * gas.tank.waterKg / 1_000 / valueOf('reliefTankM3'), 'RT.pressure': tankPa(gas.tank),
    ...Object.fromEntries(units.flatMap((unit, index) => {
      const speed = lead.speeds[index]!, kgPerS = lead.legKgPerS[index]!
      return [
        [`LP${unit}.speed`, speed * valueOf('leadPumpSpeedRpm')], [`LP${unit}.flow`, kgPerS], [`LP${unit}.driven`, lead.driven[index]!],
        [`LP${unit}.runsBackwards`, kgPerS < -shareOf(valueOf('leadBackwardsPercent')) * valueOf('leadFlowKgPerS') / 8], [`LP${unit}.slow`, speed < lead.asked[index]! * shareOf(valueOf('pumpSlowPercent'))],
        // What the motor protection tells: a rotor that stands though nothing else took its motor off.
        [`LP${unit}.stuck`, orders(`LP${unit}.seizes`) === true && speed === 0],
        [`LP${unit}.motorLoad`, 100 * pumpKw(lead, index) / valueOf('leadPumpMotorKw')], [`SG${unit}.tubesCovered`, 100 * lead.covered[index]!],
      ]
    })),
  }
}
