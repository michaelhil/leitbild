import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'

// The argon between the lead and the lid, and where it goes when a steam generator tube breaks: two bursting discs, each
// with its pipe into one tank of water, which condenses the steam and lets the argon out through a filter. The gas is one
// room of one temperature. Left out: the first shock beside the break, blown lead, layers in the gas, water on cold walls.
// A tank whose water boils condenses no more: the steam that still comes blows off to the air by the same vent and filter, and
// its heat boils water away with it, down to the ends of the pipes. Gas that stands over what the lid holds blows out at its seals.

const amount = z.number().nonnegative()
export const gasSchema = z.object({
  /** In the gas space, mol. Of air that comes in the nitrogen stays; its oxygen goes into the lead, and what little else it has is left out. */
  argonMol: amount, steamMol: amount, hydrogenMol: amount, nitrogenMol: amount,
  gasC: z.number(), storeKg: amount,
  /** What the valves pass now, g/s of argon as rated. */
  supplyGPerS: amount, ventGPerS: amount,
  /** Through the discs to the relief tank, in the last step. */
  reliefKgPerS: amount,
  /** What came in from the room since the start, kg of air. */
  airKg: amount,
  /** What blew out at the seals of the lid since the start, into the room over it, kg of gas. */
  lidKg: amount,
  discsBurst: z.array(z.boolean()).length(2),
  /** What the monitors read, which follow the gas slowly. */
  moisturePpm: amount, hydrogenPpm: amount, nitrogenPpm: amount,
  /** What the moisture meter shows beyond that while it drifts. */
  moistureOffPpm: amount,
  tank: z.object({ waterKg: z.number().positive(), waterC: z.number(), gasMol: z.number().positive() }).strict(),
}).strict()
export type CoverGas = z.infer<typeof gasSchema>

const gasConstant = 8.314, kelvin = 273.15, argonG = 40, steamG = 18, nitrogenG = 28
/** Outside air, and the room above the lid. */
const roomPa = 101_300
/** The lead swells more than its vessel, and takes this much of the gas space for each kelvin of all lead, m³ (own reckoning, for 1,330 t). */
const lostM3PerK = 0.009
/**
 * The gas lies between the hot pool, the cold pool and the underside of the lid. That underside is the insulation: it gets its warmth from
 * the lead below, and lets a little through to the steel over it, so it stands a small share of the way from the lead to that steel.
 */
const gasLagS = 120, lidSteelC = 80, fullPowerSurfaceC = (valueOf('coreOutletC') + valueOf('standingLeadC')) / 2
const lidFollows = (valueOf('lidUndersideC') - lidSteelC) / (fullPowerSurfaceC - lidSteelC)
const gasTemperature = (hotC: number, coldC: number): number => 0.35 * hotC + 0.35 * coldC + 0.3 * (lidSteelC + lidFollows * ((hotC + coldC) / 2 - lidSteelC))

// Own settings. The supply opens below 1.03 bar and is wide open at 1.00; the vent opens above 1.07 and is wide open at 1.12.
const supplyFromPa = 103_000, supplyFullPa = 100_000, ventFromPa = 107_000, ventFullPa = 112_000
/** Clean argon pressed into the seals of pumps and rods, and what leaks through the lid to the room, mol/s and mol/s for each bar. */
const sealsMolPerS = 8.3e-4, lidLeakMolPerSBar = 0.02
/**
 * The other way the seals of the lid do not hold: gas that stands so far below the pressure outside lifts them, and air is drawn in, the faster the lower the gas stands.
 * So the gas never falls far under the air outside, whatever takes its room or cools it: with a vessel that leaks and no argon, by 0.064 bar.
 */
const lidLiftsPa = 1_000 * valueOf('lidLiftsKpa'), lidLetsInMolPerSBar = valueOf('lidLetsInMolPerSBar')
export const sealsGPerS = sealsMolPerS * argonG
/** Air, by its parts: nitrogen in each mol, and grams in each. */
const airNitrogen = 0.78, airG = 29
/** What the event lets in at a seal: a litre of air a minute, as it is at 0 °C, which brings 18 g of oxygen an hour. */
const airLeakAtSealMolPerS = 7.45e-4
/** The gas goes round through filters, monitors, a hot bed that burns hydrogen to water, and a dryer: what the bed and the dryer see. */
const loopMolPerS = 0.124
/** What the bed takes of hydrogen, as the dryer takes steam: the water it makes of it goes with the rest into the dryer behind it. */
const burntMolPerS = loopMolPerS * valueOf('hydrogenBurntShare')
/** Steam that comes in all the time from seals and walls: 20 ppm in ordinary running. */
const backgroundMolPerS = 2.5e-6
/** What the lance bubbles through the lead: 10 m³ an hour of argon with 3 % of hydrogen. */
const lanceMolPerS = 0.124, lanceHydrogen = 0.03
/**
 * Of leaking steam, the share that becomes hydrogen on hot steel. Nobody knows it: own guess, and small, since lead soon stops reacting.
 * A little hydrogen comes all the time, as moisture does: so much that 5 ppm stand in ordinary running, whatever the vent and the bed take.
 */
const hydrogenShare = 0.01, usualHydrogenPpm = 5

const allMol = ({ argonMol, steamMol, hydrogenMol, nitrogenMol }: CoverGas): number => argonMol + steamMol + hydrogenMol + nitrogenMol
/** `leftM3` is the room that lead has left to the gas by running out of a vessel that leaks: none in a tight one. */
const pressurePa = (gas: CoverGas, meanLeadC: number, leftM3: number): number =>
  allMol(gas) * gasConstant * (gas.gasC + kelvin) / (valueOf('coverGasM3') - lostM3PerK * (meanLeadC - valueOf('fullPowerMeanLeadC')) + leftM3)
export const gasMpa = (gas: CoverGas, meanLeadC: number, leftM3 = 0): number => pressurePa(gas, meanLeadC, leftM3) / 1e6

// Discs, pipes and tank.
const discsPa = [valueOf('discOneMpa') * 1e6, valueOf('discTwoMpa') * 1e6] as const
const areaOf = (bore: number): number => Math.PI / 4 * bore ** 2
const pipeM2 = areaOf(valueOf('ventPipeM')), tankVentM2 = areaOf(valueOf('tankVentM'))
/** The flap that lets the tank's gas back, so that water does not climb the pipe. */
const flapM2 = areaOf(0.08)
/** The pipes end 0.6 m under the water the tank holds at the start. Water that boils away leaves less over them, down to none; more than at the start is left out. */
const fullWaterOverPipePa = 6_000, overPipesKg = 1_000 * valueOf('reliefWaterOverPipesM3'), pipeEndKg = 1_000 * valueOf('reliefWaterM3') - overPipesKg
const waterOverPipePa = ({ waterKg }: CoverGas['tank']): number => fullWaterOverPipePa * Math.min(1, Math.max(0, (waterKg - pipeEndKg) / overPipesKg))
/** The ends of the pipes stand free: what comes through them no longer passes through water. */
const pipesFree = ({ waterKg }: CoverGas['tank']): boolean => waterKg <= pipeEndKg
/** Gas through a pipe, kg/s: its loss is given in heads of its speed. */
const pipeKgPerS = (m2: number, heads: number, highPa: number, lowPa: number, kgPerMol: number, celsius: number): number =>
  highPa <= lowPa ? 0 : m2 * Math.sqrt((highPa ** 2 - lowPa ** 2) / (gasConstant / kgPerMol * (celsius + kelvin) * (heads + 2 * Math.log(highPa / lowPa))))
const tankGasM3 = (waterKg: number): number => valueOf('reliefTankM3') - waterKg / 1_000
export const tankPa = ({ waterKg, waterC, gasMol }: CoverGas['tank']): number => gasMol * gasConstant * (waterC + kelvin) / tankGasM3(waterKg)
/** Where the water of the tank boils, and whether it does: just under it, since the air of the room cools it a little in every step. */
const boilsC = valueOf('reliefTankBoilsC'), boils = ({ waterC }: CoverGas['tank']): boolean => waterC > boilsC - 0.01
/** What a kilogram of the tank's water takes to boil away once it is at boiling, kJ: steam of that temperature over water of that temperature, as the tank reckons both. */
const boilAwayKj = 2_501 + 1.9 * boilsC - 4.19 * boilsC
/**
 * Steam into the water of the tank, with the heat it gives as it condenses: the water warms, up to boiling and no further.
 * What heat is left then boils water away: more steam leaves the water than would have warmed it further, into the gas of the tank, whose vent lets it
 * out to the air. Hot steam through boiling water so takes water with it, until the ends of the pipes stand free. From then on as much leaves as comes:
 * the steam passes, and keeps the water at the ends of the pipes at boiling for as long as it comes.
 */
const condense = (tank: CoverGas['tank'], steamKg: number, kj: number): { readonly waterKg: number; readonly waterC: number; readonly passedMol: number } => {
  const waterKg = tank.waterKg + steamKg, waterC = tank.waterC + kj / (waterKg * 4.19)
  if (waterC <= boilsC) return { waterKg, waterC, passedMol: 0 }
  // The heat that all of it at boiling cannot hold leaves as steam of that temperature. No more water goes than stands over the ends of the pipes.
  const leavesKg = Math.min((kj - (boilsC - tank.waterC) * waterKg * 4.19) / boilAwayKj, waterKg - pipeEndKg)
  return { waterKg: waterKg - leavesKg, waterC: boilsC, passedMol: leavesKg * 1_000 / steamG }
}

/** Full power, steady. */
export const startGas = (hotC: number, coldC: number): CoverGas => {
  const gasC = gasTemperature(hotC, coldC), all = valueOf('coverGasMpa') * 1e6 * valueOf('coverGasM3') / (gasConstant * (gasC + kelvin)), waterKg = valueOf('reliefWaterM3') * 1_000, waterC = roomC
  return {
    argonMol: all * (1 - 25e-6), steamMol: all * 20e-6, hydrogenMol: all * usualHydrogenPpm * 1e-6, nitrogenMol: 0, gasC, storeKg: valueOf('argonStoreKg'), supplyGPerS: 0, ventGPerS: 0, reliefKgPerS: 0, airKg: 0,
    lidKg: 0, discsBurst: [false, false], moistureOffPpm: 0, moisturePpm: 20, hydrogenPpm: usualHydrogenPpm, nitrogenPpm: 0, tank: { waterKg, waterC, gasMol: roomPa * tankGasM3(waterKg) / (gasConstant * (waterC + kelvin)) },
  }
}

export interface GasTask {
  readonly hotC: number; readonly coldC: number; readonly meanLeadC: number
  /** The room that lead has left to the gas by running out of a vessel that leaks, m³. A tight vessel gives none. */
  readonly leftM3?: number
  /** Steam from broken tubes. */
  readonly steamKgPerS: number
  readonly argonLost: boolean
  /** A seal sucks in air from the room. */ readonly airLeak: boolean
  /** Steam from units that are emptied straight into the tank, and its heat. */
  readonly blownKgPerS: number; readonly blownKw: number
  /** Argon with a little hydrogen bubbles through the hot lead, to take oxygen out. */
  readonly hydrogen: boolean
  readonly moistureDrifts: boolean
  /** Where the supply and the vent stand, 0 to 1, if not where the pressure puts them: a valve that sticks. */
  readonly supply?: number; readonly vent?: number
}

/** The gas of the tank is steam: its water boils, or what comes passes over it. */
const steams = (tank: CoverGas['tank']): boolean => boils(tank) || pipesFree(tank)
/**
 * What leaves the tank by its vent and filter to the room in so many seconds, mol: never more than half of what would level the two pressures.
 * It is reckoned as argon. While the water boils, or the ends of the pipes stand free, it is steam, which is lighter and passes the faster.
 */
const blownOff = (tank: CoverGas['tank'], seconds: number): number => {
  const inTankPa = tankPa(tank), kgPerMol = (steams(tank) ? steamG : argonG) / 1_000
  return Math.min(pipeKgPerS(tankVentM2, 10, inTankPa, roomPa, kgPerMol, tank.waterC) / kgPerMol * seconds, 0.5 * Math.max(0, inTankPa - roomPa) * (tank.gasMol / inTankPa))
}

/** The discs open and the gas runs to the tank: quick, so in small steps. */
const relieve = (gas: CoverGas, meanLeadC: number, leftM3: number, seconds: number): CoverGas => {
  const parts = 5, s = seconds / parts
  let now = gas
  for (let part = 0; part < parts; part++) {
    const { argonMol, steamMol, hydrogenMol, nitrogenMol, gasC, tank } = now, all = allMol(now), pa = pressurePa(now, meanLeadC, leftM3), inTankPa = tankPa(tank), open = now.discsBurst.filter(Boolean).length
    const kgPerMol = (argonMol * argonG + steamMol * steamG + hydrogenMol * 2 + nitrogenMol * nitrogenG) / all / 1_000
    // Never more than what would level the two pressures: a pipe does not pump.
    const levels = (overPa: number, molPerPa: number): number => 0.5 * Math.max(0, overPa) * molPerPa
    const molPerPa = all / pa, tankMolPerPa = tank.gasMol / inTankPa
    const overPipePa = waterOverPipePa(tank), out = Math.min(open * pipeKgPerS(pipeM2, 6, pa, inTankPa + overPipePa, kgPerMol, gasC) / kgPerMol * s, levels(pa - inTankPa - overPipePa, molPerPa))
    const back = Math.min(open * pipeKgPerS(flapM2, 3, inTankPa, pa, argonG / 1_000, tank.waterC) / (argonG / 1_000) * s, levels(inTankPa - pa, Math.min(molPerPa, tankMolPerPa)))
    const away = blownOff(tank, s)
    // The room's air comes back in the same way.
    const inward = Math.min(pipeKgPerS(tankVentM2, 10, roomPa, inTankPa, argonG / 1_000, tank.waterC) / (argonG / 1_000) * s, levels(roomPa - inTankPa, tankMolPerPa))
    const share = 1 - out / all, steamKg = steamMol * (1 - share) * steamG / 1_000, dryMol = (argonMol + hydrogenMol + nitrogenMol) * (1 - share)
    // Steam condenses in the water and warms it; argon only cools down to it.
    const kj = steamKg * (2_501 + 1.9 * gasC - 4.19 * tank.waterC) + dryMol * 0.0208 * (gasC - tank.waterC), { waterKg, waterC, passedMol } = condense(tank, steamKg, kj)
    now = {
      ...now, reliefKgPerS: now.reliefKgPerS + out * kgPerMol / seconds, argonMol: argonMol * share + back, steamMol: steamMol * share, hydrogenMol: hydrogenMol * share, nitrogenMol: nitrogenMol * share,
      tank: { waterKg, waterC, gasMol: tank.gasMol + dryMol + passedMol + inward - back - away },
    }
  }
  return now
}

/** The tank has no cooling but the air of the room, which is as warm as its water was at the start. */
const roomC = 25
const cooled = (tank: CoverGas['tank'], seconds: number): CoverGas['tank'] => ({ ...tank, waterC: tank.waterC + (roomC - tank.waterC) * valueOf('reliefTankLossKwPerK') * seconds / (tank.waterKg * 4.19) })
/** Steam from an emptied unit condenses in the tank. */
const emptied = (tank: CoverGas['tank'], { blownKgPerS, blownKw }: GasTask, seconds: number): CoverGas['tank'] => {
  if (blownKgPerS <= 0) return tank
  const { waterKg, waterC, passedMol } = condense(tank, blownKgPerS * seconds, (blownKw - blownKgPerS * 4.19 * tank.waterC) * seconds)
  return { waterKg, waterC, gasMol: tank.gasMol + passedMol }
}

export const stepGas = (from: CoverGas, task: GasTask, seconds: number): CoverGas => {
  const leftM3 = task.leftM3 ?? 0, pa = pressurePa(from, task.meanLeadC, leftM3), all = allMol(from)
  const between = (low: number, high: number): number => Math.min(1, Math.max(0, (pa - low) / (high - low)))
  const supply = task.argonLost || from.storeKg <= 0 ? 0 : task.supply ?? 1 - between(supplyFullPa, supplyFromPa), vent = task.vent ?? between(ventFromPa, ventFullPa)
  const supplyMolPerS = supply * valueOf('argonSupplyGPerS') / argonG, ventMolPerS = vent * valueOf('argonVentGPerS') / argonG
  const overBar = (pa - roomPa) / 1e5, outMolPerS = ventMolPerS + lidLeakMolPerSBar * Math.max(0, overBar)
  // Drawn in where the seals of the lid lift: never more in a step than half of what would bring the gas back there. Of all air only the nitrogen stays in the gas.
  const liftedPa = Math.max(0, roomPa - lidLiftsPa - pa), drawnMolPerS = Math.min(lidLetsInMolPerSBar * liftedPa / 1e5, 0.5 * liftedPa * all / pa / airNitrogen / seconds)
  const airMolPerS = lidLeakMolPerSBar * Math.max(0, -overBar) + drawnMolPerS + (task.airLeak ? airLeakAtSealMolPerS : 0)
  // Each kind implicit in itself: what comes in, and its share of what goes out.
  const next = (mol: number, inMolPerS: number, driedMolPerS = 0): number => (mol + seconds * inMolPerS) / (1 + seconds * (outMolPerS + driedMolPerS) / all)
  const leakMolPerS = task.steamKgPerS * 1_000 / steamG
  const gasC = from.gasC + (gasTemperature(task.hotC, task.coldC) - from.gasC) * seconds / (gasLagS + seconds)
  const mixed: CoverGas = {
    ...from, reliefKgPerS: 0, gasC, argonMol: next(from.argonMol, supplyMolPerS + (task.argonLost ? 0 : sealsMolPerS) + (task.hydrogen ? lanceMolPerS * (1 - lanceHydrogen) : 0)), steamMol: next(from.steamMol, leakMolPerS * (1 - hydrogenShare) + backgroundMolPerS, loopMolPerS),
    hydrogenMol: next(from.hydrogenMol, leakMolPerS * hydrogenShare + (task.hydrogen ? lanceMolPerS * lanceHydrogen : 0) + (outMolPerS + burntMolPerS) * usualHydrogenPpm * 1e-6, burntMolPerS), nitrogenMol: next(from.nitrogenMol, airMolPerS * airNitrogen),
    storeKg: Math.max(0, from.storeKg - (supplyMolPerS + (task.argonLost ? 0 : sealsMolPerS)) * seconds * argonG / 1_000), airKg: from.airKg + airMolPerS * seconds * airG / 1_000,
    supplyGPerS: supplyMolPerS * argonG, ventGPerS: ventMolPerS * argonG,
  }
  const mixedPa = pressurePa(mixed, task.meanLeadC, leftM3), discsBurst = mixed.discsBurst.map((burst, disc) => burst || mixedPa > discsPa[disc]!)
  const vented = discsBurst.includes(true) ? relieve({ ...mixed, discsBurst }, task.meanLeadC, leftM3, seconds) : mixed, filled = emptied(vented.tank, task, seconds)
  // With the discs whole nothing moves the gas of the tank, until its water boils: then the steam of emptied units blows off too.
  const kept = { ...vented, tank: cooled(discsBurst.includes(true) || !steams(filled) ? filled : { ...filled, gasMol: filled.gasMol - blownOff(filled, seconds) }, seconds) }
  const gas = blownAtLid(kept, task.meanLeadC, leftM3, seconds)
  const mol = allMol(gas), follows = seconds / (valueOf('gasMonitorLagS') + seconds)
  return {
    ...gas,
    moistureOffPpm: task.moistureDrifts ? gas.moistureOffPpm + valueOf('moistureDriftPpmPerMin') * seconds / 60 : 0,
    moisturePpm: gas.moisturePpm + (1e6 * gas.steamMol / mol - gas.moisturePpm) * follows, hydrogenPpm: gas.hydrogenPpm + (1e6 * gas.hydrogenMol / mol - gas.hydrogenPpm) * follows,
    nitrogenPpm: gas.nitrogenPpm + (1e6 * gas.nitrogenMol / mol - gas.nitrogenPpm) * follows,
  }
}

/**
 * Over what the seals of the lid hold they lift outward, and gas blows into the room over the lid, the faster the higher it stands: never more in a step than
 * half of what would bring it back there. It takes every kind of the gas alike. Below that pressure the seals sit again.
 */
const lidHoldsPa = 1e6 * valueOf('lidHoldsMpa'), lidBlowsMolPerSBar = valueOf('lidBlowsMolPerSBar')
const blownAtLid = (gas: CoverGas, meanLeadC: number, leftM3: number, seconds: number): CoverGas => {
  const pa = pressurePa(gas, meanLeadC, leftM3), overPa = pa - lidHoldsPa
  if (overPa <= 0) return gas
  const { argonMol, steamMol, hydrogenMol, nitrogenMol } = gas, all = allMol(gas), out = Math.min(lidBlowsMolPerSBar * overPa / 1e5 * seconds, 0.5 * overPa * all / pa), share = 1 - out / all
  const kgPerMol = (argonMol * argonG + steamMol * steamG + hydrogenMol * 2 + nitrogenMol * nitrogenG) / all / 1_000
  return { ...gas, argonMol: argonMol * share, steamMol: steamMol * share, hydrogenMol: hydrogenMol * share, nitrogenMol: nitrogenMol * share, lidKg: gas.lidKg + out * kgPerMol }
}
