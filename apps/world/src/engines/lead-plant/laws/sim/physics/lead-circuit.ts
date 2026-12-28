import { z } from 'zod'
import { units } from '../../plant/graph.ts'
import { valueOf } from '../../plant/values.ts'
import { eight, leadHeatCapacity, leadHeatKw, type Eight } from './contract.ts'

// The lead circuit: core, hot pool, eight legs with a steam generator and a pump each, cold pool, bottom of the vessel, and
// the lead that stands above the pump outlets, which nothing pushes: hot steel warms it, so it stays on top.
// First its flow: nine streams and two free levels, solved together, each free to turn round. Then its heat: every
// volume is mixed, holds its lead and the steel in it, and is solved in the order the lead meets it.
// The lead inside the generators belongs to the steam side. Left out: finer layers in the pools.
// Last, a vessel that leaks: lead that runs out through a crack and stands between the vessel and its guard vessel.
// Lead enters a steam generator over an edge at the top of its tubes: a hot pool that stands low over that edge lets in
// less than fast pumps draw, and under it none. That is part of the flow.

/** Of lead at this temperature, kg/m³ (lead handbook, table 2.19.1). */
export const leadDensity = (celsius: number): number => 11_441 - lighterPerK * (celsius + 273.15)
const lighterPerK = 1.2795, gravity = 9.81
/** What a column of lead this high pulls up with, Pa, when it is so much warmer than the one beside it. */
export const columnPa = (warmerK: number, metres: number): number => gravity * lighterPerK * warmerK * metres

const eightNumbers = z.array(z.number()).length(8)
export const circuitSchema = z.object({
  /** Lead pumps: speed, and the speed asked of each now, as shares of full speed; whether a motor drives it. */
  speeds: z.array(z.number().nonnegative()).length(8), asked: z.array(z.number().min(0).max(1)).length(8), driven: z.array(z.boolean()).length(8),
  /** Flows, kg/s: up through the core, and from each generator to its pump; below zero the other way. */
  coreKgPerS: z.number(), legKgPerS: eightNumbers,
  hotKg: z.number().positive(), coldKg: z.number().positive(),
  hotC: z.number(), legC: eightNumbers, coldC: z.number(), bottomC: z.number(),
  /** The lead above the pump outlets. It takes and gives what the levels ask for; the rest of the cold pool stays as it is. */
  upperKg: z.number().positive(), upperC: z.number(),
  /** Lead that has run out through a crack of the vessel and stands between it and the guard vessel. It is as warm as the standing lead behind the wall, and its heat is counted with that. */
  gapKg: z.number().nonnegative(),
  /** The share of each steam generator's tubes that stands in lead, as the last step's flow left it: all of them, unless less lead comes over the edge of its inlet than its pump draws. */
  covered: z.array(z.number().min(0).max(1)).length(8),
}).strict()
export type Circuit = z.infer<typeof circuitSchema>

// --- Pumps

/**
 * Head and torque of a pump in every direction of flow and turning, every 7.5 degrees of the angle whose tangent is flow
 * share over speed share: 45 degrees is the rated point, 90 a standing wheel with lead flowing forwards, 270 with lead
 * flowing backwards. The classic curves for specific speed 147, written down from memory (wiki, systems/lead-pumps.md);
 * nobody has compared them with the textbook table yet.
 */
const headCurve = [
  1.97, 1.76, 1.43, 1.09, 0.90, 0.73, 0.50, 0.22, -0.13, -0.48, -0.85, -1.22, -1.50, -2.12, -2.33, -2.29, -2.18, -2.04, -1.90, -1.74, -1.48, -1.04, -0.94, -0.99,
  -0.69, -0.53, -0.34, -0.13, 0, 0.08, 0.19, 0.35, 0.52, 0.76, 1.16, 1.68, 2.18, 2.49, 2.82, 2.99, 2.99, 2.86, 2.64, 2.45, 2.35, 2.25, 2.15, 2.10,
]
const torqueCurve = [
  1.49, 1.25, 0.96, 0.79, 0.72, 0.62, 0.50, 0.30, 0.06, -0.28, -0.65, -1.05, -1.56, -2.41, -2.75, -2.80, -2.74, -2.62, -2.44, -2.26, -2.04, -1.92, -1.88, -1.73,
  -1.42, -1.23, -0.93, -0.63, -0.47, -0.22, 0, 0.28, 0.53, 0.83, 1.22, 1.64, 2.08, 2.45, 2.69, 2.70, 2.64, 2.41, 2.11, 1.85, 1.67, 1.55, 1.52, 1.52,
]
const curveStep = Math.PI / 24
const onCurve = (curve: ReadonlyArray<number>, speed: number, flow: number): { readonly value: number; readonly slope: number } => {
  const place = ((Math.atan2(flow, speed) / curveStep) + 48) % 48, before = Math.floor(place) % 48, from = curve[before]!, to = curve[(before + 1) % 48]!
  return { value: from + (to - from) * (place - Math.floor(place)), slope: (to - from) / curveStep }
}
const ratedKgPerS = valueOf('leadFlowKgPerS') / 8, ratedDensity = leadDensity(valueOf('coreInletC'))
/** A pump's flow as a share of its rated volume. */
const volumeShare = (kgPerS: number, celsius: number): number => kgPerS / ratedKgPerS * ratedDensity / leadDensity(celsius)
/** Pressure a pump adds, Pa, and how it changes with the flow, Pa for each kg/s. */
export const pumpHead = (speed: number, kgPerS: number, celsius: number): { readonly pa: number; readonly slope: number } => {
  const flow = volumeShare(kgPerS, celsius), { value, slope } = onCurve(headCurve, speed, flow), scale = valueOf('leadPumpHeadPa') * leadDensity(celsius) / ratedDensity
  return { pa: scale * (speed * speed + flow * flow) * value, slope: scale * (2 * flow * value + speed * slope) * ratedDensity / leadDensity(celsius) / ratedKgPerS }
}
/** Torque of the lead on the wheel, as a share of rated torque. */
const pumpTorque = (speed: number, kgPerS: number, celsius: number): number => {
  const flow = volumeShare(kgPerS, celsius)
  return leadDensity(celsius) / ratedDensity * (speed * speed + flow * flow) * onCurve(torqueCurve, speed, flow).value
}
/**
 * What a motor gives its pump at this speed, kW. A pump without its motor takes nothing, and a drive takes nothing back
 * where the lead pushes a slow wheel along. Speeding up the flywheel is left out: up to 5 kW for the seconds it lasts.
 */
export const pumpKw = (circuit: Circuit, index: number): number =>
  circuit.driven[index]! ? valueOf('leadPumpPowerKw') * circuit.speeds[index]! * Math.max(0, pumpTorque(circuit.speeds[index]!, circuit.legKgPerS[index]!, circuit.legC[index]!)) : 0

/** A drive moves its pump by at most a tenth of full speed a second, and not up while the torque is above this share of rated. Own choice. */
export const drivePerS = 0.1
/** Down it goes slower: in 16 s from full speed to a fifth. The cold pool stands higher than the hot one by what the pumps give, and must sink while they still push, or its lead runs back through the generators. */
const slowingPerS = 0.05
const mostTorque = 1.85
const coastStepS = 0.02
/** A wheel without its motor, running down against the lead and its bearings. A one-way clutch: lead flowing backwards stops it, but does not turn it. Lead flowing forwards may, once it overcomes the bearings. */
const coast = (circuit: Circuit, index: number, seconds: number): number => {
  const parts = Math.ceil(seconds / coastStepS)
  let speed = circuit.speeds[index]!
  for (let part = 0; part < parts; part++) speed = Math.max(0, speed - (pumpTorque(speed, circuit.legKgPerS[index]!, circuit.legC[index]!) + valueOf('leadPumpDragShare')) / valueOf('leadPumpHalvingS') * seconds / parts)
  return speed
}
/**
 * A pump's speed after a step: toward the speed asked while driven. The drive cannot brake, so slowing down takes at least as long as running down: without its motor a pump falls faster, and the lead of all legs turns back for a second or two.
 * A rotor that has seized stands within a second from full speed, flywheel and all, and stays so: from then on its leg is that of a pump that stands.
 */
const stepSpeed = (circuit: Circuit, index: number, { driven, asked, seized }: PumpTask, seconds: number): number => {
  const speed = circuit.speeds[index]!
  if (seized) return Math.max(0, Math.min(coast(circuit, index, seconds), speed - seconds / valueOf('leadPumpSeizesS')))
  if (!driven) return coast(circuit, index, seconds)
  if (asked < speed) return Math.min(speed, Math.max(asked, speed - slowingPerS * seconds, coast(circuit, index, seconds)))
  const next = Math.min(asked, speed + drivePerS * seconds)
  return pumpTorque(next, circuit.legKgPerS[index]!, circuit.legC[index]!) > mostTorque ? speed : next
}

// --- Flow

/** Heights above the middle of the core, m: middle of the generators (own layout, 2.5 m, as in the family's small plant), the end of the pump wells, and the hot pool's level at full power. */
const generatorM = 2.5, wellEndM = 1.2, hotLevelM = 3.9
/** Free surfaces, m²: what core barrel, generators and pump wells leave of a vessel 6.0 m across. Own layout to scale. */
const hotM2 = 13, coldM2 = 13
/** Length over cross-section, 1/m: of the core with its inlet, and of a leg with its generator. Own reckoning. */
const coreInertia = 2.5, legInertia = 40
/** Pressure losses grow a little less than with the square of the flow, since friction does. */
export const lossPower = 1.9
/** Losses at full flow over that flow to its power. The core has its own; the leg takes what the pump and the columns of hot and cold lead leave: 0.60 bar and the 0.04 bar of their buoyancy, which its throttle holds. */
const coreLoss = valueOf('coreLossPa') / valueOf('leadFlowKgPerS') ** lossPower
const legLoss = (valueOf('leadPumpHeadPa') - valueOf('coreLossPa') + gravity * (ratedDensity - leadDensity(valueOf('coreOutletC'))) * generatorM) / ratedKgPerS ** lossPower
/** A leg's flow beyond this share of rated is off the pump's curves. */
const mostFlowShare = 1.5

const hotLevel = (kg: number, celsius: number): number => hotLevelM + (kg / leadDensity(celsius) - valueOf('hotPoolMassKg') / leadDensity(valueOf('coreOutletC'))) / hotM2
/** Of the cold pool, the bottom, the ring the pumps push into, and the ring above it are kept apart for heat. */
const bottomKg = 218_000, startUpperKg = valueOf('standingLeadKg'), startColdKg = valueOf('coldPoolMassKg') - bottomKg - startUpperKg
/** Its temperature at full power, from the steady balance of `upperKw`. */
const startUpperDensity = leadDensity(valueOf('standingLeadC'))
/** The cold pool stands higher by what the core takes at full flow. */
const startColdLevelM = wellEndM + (valueOf('coreLossPa') / gravity + leadDensity(valueOf('coreOutletC')) * hotLevelM - ratedDensity * wellEndM) / startUpperDensity
const coldLevel = ({ coldKg, coldC, upperKg, upperC }: Circuit): number => startColdLevelM + (coldKg / leadDensity(coldC) - startColdKg / ratedDensity + upperKg / leadDensity(upperC) - startUpperKg / startUpperDensity) / coldM2
export const levelsM = (circuit: Circuit): { readonly hot: number; readonly cold: number } => ({ hot: hotLevel(circuit.hotKg, circuit.hotC) - hotLevelM, cold: coldLevel(circuit) - startColdLevelM })

/**
 * The inlet of a steam generator. Lead runs in over the rounded upper edge of its shell, at the top of its tubes, and falls down its hollow
 * middle; from there it passes outwards between the tubes. As long as the hot pool stands well over that edge, the edge takes nothing. With
 * little lead over it, it passes what a rounded overflow edge passes, and no more; with none, nothing. A pump that draws more than that
 * draws down the lead inside its generator instead, and the tubes above that lead stand dry.
 * Reckoned by hand before it was run:
 *   Full flow is 922 kg/s, 0.089 m³/s of hot lead. An edge of 6.0 m passes 2.1 × 6.0 × depth^1.5: with the 4 cm at which the reactor trips
 *   0.101 m³/s, 113 % of full flow, and just the full flow with 3.7 cm. So nothing changes down to the trip, and a tight vessel, which
 *   never has less than 40 cm over the edges, is far from it.
 *   After a leak with the pumps left fast by hand the hot pool stays over the edges, where it fell 25 cm under them before this was law:
 *   20 minutes after the pumps were set fast the two pools hold 7.29 m together, so the cold pool stands at 3.80 m and 0.32 m over the hot
 *   one, where it stood 0.76 m over it for 7,270 kg/s. Losses go with the flow to the power of 1.9: 7,270 × (0.32 / 0.76)^(1/1.9) = 4,600 kg/s
 *   through the core, 62 % of full flow, and the eight edges pass that with 2.7 cm over them: the hot pool reads 49.3 %.
 *   A pump at full speed gives 1.19 of its rated head at that flow, 166 kPa, and its leg takes 26 kPa: 140 kPa hold the lead inside the
 *   generator 1.36 m under the cold pool, at 2.44 m. The tubes reach from 1.54 to 3.46 m: 47 % of them stand in lead.
 *   When the leak has ended and the lead has cooled, the cold pool stands at 3.66 m: 3,400 kg/s, 2.2 cm over the edges.
 * Left out: the lead that leaves a generator as it is drawn down, up to 7.4 t each, which would lift both pools by up to 2.7 cm for each
 * generator; a pump that draws gas once its generator and its well are empty; and lead that falls past dry tubes (tubesWetLeastPercent).
 */
const edgeM = valueOf('steamGeneratorTubesTopM'), coilM = valueOf('steamGeneratorTubes') * valueOf('tubeSpacingMm') / 1_000
const edgeM3PerS = valueOf('inletEdgeFlow') * valueOf('generatorInletEdgeM'), leastCovered = valueOf('tubesWetLeastPercent') / 100
/** What comes over the edge of one generator with the hot pool as it stands, kg/s. */
const overEdge = ({ hotKg, hotC }: Circuit): number => leadDensity(hotC) * edgeM3PerS * Math.max(0, hotLevel(hotKg, hotC) - edgeM) ** 1.5

/** What the columns of lead push with, Pa: up through the core, and down through a generator and its leg. Lead that runs backwards through a generator leaves it over the edge of its inlet, however low the hot pool stands. */
const columnsPa = (circuit: Circuit, index?: number): number => {
  const hot = leadDensity(circuit.hotC), hotM = hotLevel(circuit.hotKg, circuit.hotC), overWells = leadDensity(circuit.upperC) * (coldLevel(circuit) - wellEndM)
  return index === undefined ? gravity * (leadDensity(circuit.coldC) * wellEndM + overWells - hot * hotM)
    : gravity * (hot * (Math.max(hotM, edgeM) - generatorM) + leadDensity(circuit.legC[index]!) * (generatorM - wellEndM) - overWells)
}

/**
 * The nine flows after a step, with the levels they lead to; undefined where none is found that agrees with all. Newton's method; the levels join the streams, and are taken out of the equations first.
 * `mostKgPerS` is what the edge of a generator's inlet passes. A leg that would take more is held at that, and the others are sought anew with it: `covered` then says how much of
 * its tubes the lead inside the generator still reaches. It is taken with the hot pool as it stood before the step of 0.1 s: in one such step the lead over the edges goes a quarter of the way to where it settles, at most, so nothing swings.
 */
const stepFlows = (circuit: Circuit, speeds: ReadonlyArray<number>, frozenPa: ReadonlyArray<number>, coreLossTimes: number, seconds: number, mostKgPerS: number): { readonly core: number; readonly legs: number[]; readonly covered: number[] } | undefined => {
  const lossOfCore = coreLoss * coreLossTimes, corePush = columnsPa(circuit), legPush = units.map((_unit, index) => columnsPa(circuit, index))
  const levelPa = gravity * seconds * (1 / hotM2 + 1 / coldM2), inertia = { core: coreInertia / seconds, leg: legInertia / seconds }
  /** What a leg's flow is off by, Pa, and how that grows with the flow. */
  const lineOf = (flow: number, index: number, back: number): { readonly miss: number; readonly slope: number } => {
    const pump = pumpHead(speeds[index]!, flow, circuit.legC[index]!), loss = legLoss + frozenPa[index]! / ratedKgPerS ** lossPower
    return {
      miss: inertia.leg * (flow - circuit.legKgPerS[index]!) + loss * flow * Math.abs(flow) ** (lossPower - 1) - legPush[index]! - pump.pa + back,
      slope: inertia.leg + lossPower * loss * Math.abs(flow) ** (lossPower - 1) - pump.slope,
    }
  }
  const held = units.map(() => false)
  const seek = (): { readonly core: number; readonly legs: number[]; readonly back: number } | undefined => {
    let core = circuit.coreKgPerS
    const legs = circuit.legKgPerS.map((flow, index) => held[index]! ? mostKgPerS : flow)
    for (let round = 0; round < 40; round++) {
      const intoCold = legs.reduce((sum, flow) => sum + flow, 0) - core, back = levelPa * intoCold
      const coreSlope = inertia.core + lossPower * lossOfCore * Math.abs(core) ** (lossPower - 1)
      const coreMiss = inertia.core * (core - circuit.coreKgPerS) + lossOfCore * core * Math.abs(core) ** (lossPower - 1) - corePush - back
      const lines = legs.map((flow, index) => held[index]! ? undefined : lineOf(flow, index, back))
      const change = (coreMiss / coreSlope - lines.reduce((sum, line) => line === undefined ? sum : sum + line.miss / line.slope, 0)) / (1 + levelPa * (1 / coreSlope + lines.reduce((sum, line) => line === undefined ? sum : sum + 1 / line.slope, 0)))
      let furthest = Math.abs((coreMiss - levelPa * change) / coreSlope)
      core -= (coreMiss - levelPa * change) / coreSlope
      lines.forEach((line, index) => {
        if (line === undefined) return
        const move = (line.miss + levelPa * change) / line.slope
        legs[index]! -= move
        furthest = Math.max(furthest, Math.abs(move))
      })
      if (furthest < 1e-7) return { core, legs, back: levelPa * (legs.reduce((sum, flow) => sum + flow, 0) - core) }
    }
    return undefined
  }
  // Each round holds at least one leg more, so nine are enough.
  for (let round = 0; round <= units.length; round++) {
    const found = seek()
    if (found === undefined) return undefined
    const more = found.legs.map((flow, index) => !held[index]! && flow > mostKgPerS)
    if (!more.includes(true)) {
      // What a held leg is off by is what the lead inside its generator stands lower than the hot pool, or than the edge where the pool stands under it.
      const hot = leadDensity(circuit.hotC), fromM = Math.max(hotLevel(circuit.hotKg, circuit.hotC), edgeM)
      const covered = found.legs.map((flow, index) => held[index]! ? Math.min(1, Math.max(leastCovered, (fromM + lineOf(flow, index, found.back).miss / (gravity * hot) - (edgeM - coilM)) / coilM)) : 1)
      return { core: found.core, legs: found.legs, covered }
    }
    more.forEach((over, index) => { if (over) held[index] = true })
  }
  return undefined
}

/** What each pump is to do in this step. */
export interface PumpTask { readonly driven: boolean; /** Share of full speed. */ readonly asked: number; /** Its rotor has seized: it stands, whatever its motor is asked. */ readonly seized: boolean }
/** The pumps and the flows one step on. The lead they carry is moved with its heat (`carryHeat`). `frozenPa` is what lead frozen on the tubes of each generator would take at full flow, `coreLossTimes` how much more pressure the core takes than a clean one. */
export const stepCircuit = (circuit: Circuit, tasks: ReadonlyArray<PumpTask>, frozenPa: ReadonlyArray<number>, coreLossTimes: number, seconds: number): Circuit => {
  const speeds = tasks.map((task, index) => stepSpeed(circuit, index, task, seconds))
  const flows = stepFlows(circuit, speeds, frozenPa, coreLossTimes, seconds, overEdge(circuit))
  if (flows === undefined) throw new Error('The calculation found no flow of lead that agrees with its pumps, levels and losses')
  const { core, legs, covered } = flows
  legs.forEach((flow, index) => {
    if (Math.abs(volumeShare(flow, circuit.legC[index]!)) > mostFlowShare) throw new Error(`The lead flow of steam generator ${index + 1} is ${Math.round(100 * flow / ratedKgPerS)} % of its full flow. The curves of its pump end at ${100 * mostFlowShare} %`)
  })
  return { ...circuit, speeds, asked: tasks.map(({ asked }) => asked), driven: tasks.map(({ driven }) => driven), coreKgPerS: core, legKgPerS: legs, covered }
}

// --- Heat

/** Steel that keeps the temperature of its lead, kJ/K, own reckoning; the generators' 7.4 t of lead each are the steam side's. */
const legKg = 125_000 / 8 - 7_400
const steel = { hot: 20_000, leg: 750, cold: 10_000, upper: 18_500, bottom: 11_500 }
const holds = { leg: legKg * leadHeatCapacity + steel.leg, bottom: bottomKg * leadHeatCapacity + steel.bottom }
const hotHolds = (kg: number): number => kg * leadHeatCapacity + steel.hot
const coldHolds = startColdKg * leadHeatCapacity + steel.cold
/** The standing lead, with the lead outside the wall that is as warm as it. */
const upperHolds = (kg: number): number => kg * leadHeatCapacity + steel.upper

/** Heat of all volumes but the core, counted from 0 °C, kJ, and what they hold for each kelvin. */
export const circuitKj = (circuit: Circuit): number => hotHolds(circuit.hotKg) * circuit.hotC + coldHolds * circuit.coldC + upperHolds(circuit.upperKg + circuit.gapKg) * circuit.upperC + holds.bottom * circuit.bottomC + holds.leg * circuit.legC.reduce((sum, one) => sum + one, 0)
export const circuitKjPerK = (circuit: Circuit): number => hotHolds(circuit.hotKg) + coldHolds + upperHolds(circuit.upperKg + circuit.gapKg) + holds.bottom + 8 * holds.leg

/** What warms the standing lead, own reckoning, kW/K: the core barrel, and the shell of each generator, whose lead is as warm as this mixture of hot pool and leg. */
const barrelToUpper = 7.1, shellToUpper = 33 / 8, shellHotShare = 0.59
/** Were the lead under it warmer, it would rise, and the two would mix in about this time. */
const overturnS = 60
/** Between the lead of a leg and the standing lead around its shell: 6.3 m² with 0.5 kW/m²K, own estimate. It keeps a leg whose lead stands still from cooling without end. */
const legToPool = valueOf('legToPoolKwPerK')

/** Of the heat the air takes, the bottom of the vessel gives this share, the ring of cold lead above it the rest. Own estimate. */
const airFromBottom = 0.15, airFromUpper = 0.425

export interface HeatTask {
  /** What the steam side was given and what it gave back, kW, with the numbers of this step. */
  readonly enteringKw: Eight<number>; readonly leavingKw: Eight<number>
  readonly pumpKw: Eight<number>; readonly airKw: number
  /** From the lead heaters. */
  readonly ringHeaterKw: number; readonly bottomHeaterKw: number
  /** The core at this flow: lead of this temperature enters, lead of the temperature it returns leaves. */
  readonly throughCore: (enteringC: number) => number
}
/** All volumes one step on, each mixed and implicit in itself, in the order of the flow: what one gives is what the next gets. */
export const carryHeat = (circuit: Circuit, task: HeatTask, seconds: number): Circuit => {
  const { coreKgPerS: core, legKgPerS: legs } = circuit
  /** A mixed volume: its heat before, what comes in, and what leaves with its new temperature. */
  const mixed = (heldKj: number, inKw: number, outKgPerS: number, holdsAfter: number): number => (heldKj + seconds * inKw) / (holdsAfter + seconds * outKgPerS * leadHeatCapacity)
  const allLegs = legs.reduce((sum, flow) => sum + flow, 0), backwards = legs.reduce((sum, flow) => sum + Math.max(0, -flow), 0)
  const rises = allLegs - core, hotKg = circuit.hotKg - seconds * rises, upperKg = circuit.upperKg + seconds * rises, { gapKg } = circuit

  const barrelKw = barrelToUpper * (circuit.hotC - circuit.upperC)
  const generatorsKw = circuit.legC.map(celsius => shellToUpper * (shellHotShare * circuit.hotC + (1 - shellHotShare) * celsius - circuit.upperC)), allGeneratorsKw = generatorsKw.reduce((sum, kw) => sum + kw, 0)
  const fromPoolKw = circuit.legC.map(celsius => legToPool * (circuit.upperC - celsius)), throughShellKw = fromPoolKw.map((kw, index) => kw - (1 - shellHotShare) * generatorsKw[index]!)
  const upperKw = barrelKw + allGeneratorsKw - fromPoolKw.reduce((sum, kw) => sum + kw, 0) - airFromUpper * task.airKw
  const legC = legs.map((flow, index) => flow >= 0 ? mixed(holds.leg * circuit.legC[index]!, throughShellKw[index]! + task.leavingKw[index]! + task.pumpKw[index]!, flow, holds.leg) : circuit.legC[index]!)
  const fromLegs = legs.reduce((sum, flow, index) => flow >= 0 ? sum + leadHeatKw(flow, legC[index]!) : sum, 0)
  // Lead entered the generators from the hot pool with the temperature it had before the step, and came back out of them where it ran backwards.
  const hotIn = legs.reduce((sum, flow, index) => flow >= 0 ? sum - task.enteringKw[index]! : sum + task.leavingKw[index]!, 0) - barrelKw - shellHotShare * allGeneratorsKw, sinksKw = leadHeatKw(Math.max(0, -rises), circuit.upperC)
  const cold = (inKw: number, out: number): number => mixed(coldHolds * circuit.coldC, fromLegs + sinksKw + inKw + task.ringHeaterKw - (1 - airFromBottom - airFromUpper) * task.airKw, backwards + out + Math.max(0, rises), coldHolds)
  const hot = (inKw: number, out: number): number => mixed(hotHolds(circuit.hotKg) * circuit.hotC, hotIn + inKw, out, hotHolds(hotKg))
  const bottom = (inKw: number): number => mixed(holds.bottom * circuit.bottomC, inKw + task.bottomHeaterKw - airFromBottom * task.airKw, Math.abs(core), holds.bottom)

  let hotC: number, coldC: number, bottomC: number
  if (core >= 0) {
    coldC = cold(0, core)
    bottomC = bottom(leadHeatKw(core, coldC))
    hotC = hot(leadHeatKw(core, task.throughCore(bottomC)), 0)
  } else {
    hotC = hot(0, -core)
    bottomC = bottom(leadHeatKw(core, task.throughCore(hotC)))
    coldC = cold(leadHeatKw(core, bottomC), 0)
  }
  let upperC = mixed(upperHolds(circuit.upperKg + gapKg) * circuit.upperC, upperKw + leadHeatKw(Math.max(0, rises), coldC) - sinksKw, 0, upperHolds(upperKg + gapKg))
  const leftTheRingC = coldC
  if (coldC > upperC) {
    const holdsUp = upperHolds(upperKg + gapKg), kj = (coldC - upperC) * coldHolds * holdsUp / (coldHolds + holdsUp) * seconds / (overturnS + seconds)
    coldC -= kj / coldHolds; upperC += kj / holdsUp
  }
  return {
    ...circuit, hotKg, upperKg, hotC, coldC, upperC, bottomC,
    legC: legC.map((celsius, index) => legs[index]! >= 0 ? celsius : mixed(holds.leg * celsius, throughShellKw[index]! + leadHeatKw(legs[index]!, leftTheRingC) + task.pumpKw[index]! - task.enteringKw[index]!, 0, holds.leg)),
  }
}

// --- A vessel that leaks

/**
 * A crack at the lowest ring of the vessel's wall lets lead out into the space between the vessel and its guard vessel: first into the
 * room under the bottom, then into a ring round the wall. It runs by the head of the cold pool, which stands at that wall, over the lead
 * outside, either way, and ends when both stand alike. Reckoned by hand before it was run, with the lead as at full power and the pumps
 * slow or stopped, so that pools and ring end alike, at z above the middle of the core:
 *   The pools stood at 3.90 and 4.63 m, 4.27 m in the mean, with 26 m² together: 26 × (4.27 - z) = 1.5 + 2.94 × (z + 1.7), so z = 3.61 m,
 *   and 3 cm less once the lead has cooled to 400 °C. Outside stand 17 m³ then, 178 t of 1,330 t.
 *   The hot pool reads 54 % and the cold pool 23 %, and 12 cm of lead are left over the tubes of the steam generators (3.46 m).
 *   With the pumps at full speed the cold pool would stay 0.73 m over the hot one, which would end at 3.21 m, 25 cm under the top of the
 *   tubes. It does not get there: under 3.50 m the edges of the generators' inlets pass less than fast pumps draw (see their reckoning above).
 *   At first a head of 6.33 m gives 11.1 m/s, through 0.6 × 13 cm² that is 8.7 l/s or 91 kg/s: both pools fall by 2.0 cm a minute, 1 % of
 *   a gauge. The room under the bottom is full after 3 minutes. Then the root of the head falls evenly, to nothing after 64 minutes more.
 * The lead outside is taken to be as warm as the standing lead behind the wall, and its heat is counted with it (upperHolds). Left out:
 * the gas of that space, which the lead pushes out; lead that freezes there; and that lead outside the wall carries heat to the guard
 * vessel better than radiation does, so that the air takes more: the law of the air path knows one wall.
 */
const crackM3PerSRootM = valueOf('crackFlowShare') * valueOf('vesselCrackCm2') / 1e4 * Math.sqrt(2 * gravity)
/** The lead outside the wall, m³: the room in the vessel that it has left to the gas. */
export const gapM3 = ({ gapKg, upperC }: Circuit): number => gapKg / leadDensity(upperC)
/** How high it stands over the lowest point of the vessel, m: not at all while the room under the bottom fills. */
export const gapLevelM = (circuit: Circuit): number => Math.max(0, gapM3(circuit) - valueOf('guardGapBottomM3')) / valueOf('guardGapM2')
/** The lead after it has run through the crack for a step. Never more than what levels the two: a crack does not pump. Back comes only what stands over the crack. */
export const throughCrack = (circuit: Circuit, seconds: number): Circuit => {
  const density = leadDensity(circuit.upperC), outsideM = gapLevelM(circuit), headM = coldLevel(circuit) + valueOf('vesselBottomM') - outsideM
  const levelsKg = Math.abs(headM) * density / (1 / coldM2 + 1 / valueOf('guardGapM2'))
  const kg = Math.max(-outsideM * valueOf('guardGapM2') * density, Math.sign(headM) * Math.min(levelsKg, seconds * density * crackM3PerSRootM * Math.sqrt(Math.abs(headM))))
  return { ...circuit, upperKg: circuit.upperKg - kg, gapKg: circuit.gapKg + kg }
}

/** What goes on warming and cooling the lead while it settles, kW. */
export interface Lasting { readonly decayKw: number; readonly pumpKw: number; readonly airKw: number; readonly waterKw: number; readonly ringHeaterKw: number; readonly bottomHeaterKw: number }
/** The hot pool, 51 MJ/K, follows a slow flow of 180 kg/s, 26 kW/K, in 33 minutes: after three times as long it is as hot as it gets. */
const settlesMinutes = 100
/**
 * How the lead will lie once it has settled with its pumps as they are asked to run now. Where they have stopped, only its own warmth
 * moves it: the hot pool gets some 20 K hotter than the bottom, and the coldest lead falls that much farther below the mean.
 * In steps of a minute: too coarse for the first of them, and what the lead comes to does not hang on those. Where so coarse a step
 * finds no flow, the lead is taken as far as it was followed: a figure for a page may be off, but does not end the unit.
 * A vessel that leaks is taken as it stands now: its levels go on falling, and where the lead comes to hangs little on them.
 * The edges of the generators' inlets are left out: a step of a minute is too coarse for them, and they hold back fast pumps only.
 */
export const settled = (circuit: Circuit, lasting: Lasting, frozenPa: ReadonlyArray<number>, coreLossTimes: number): Circuit => {
  const speeds = circuit.asked.map((asked, index) => circuit.driven[index]! ? asked : 0), stepS = 60
  let now = circuit
  for (let minute = 0; minute < settlesMinutes; minute++) {
    const flows = stepFlows(now, speeds, frozenPa, coreLossTimes, stepS, Number.POSITIVE_INFINITY)
    if (flows === undefined) return now
    const { core, legs } = flows, forwards = legs.reduce((sum, flow) => sum + Math.max(0, flow), 0), { hotC, legC } = now
    const enteringKw = eight(index => leadHeatKw(legs[index]!, legs[index]! >= 0 ? hotC : legC[index]!))
    now = carryHeat({ ...now, coreKgPerS: core, legKgPerS: legs }, {
      enteringKw, leavingKw: eight(index => enteringKw[index]! - (forwards > 0 ? lasting.waterKw * Math.max(0, legs[index]!) / forwards : 0)), pumpKw: eight(() => lasting.pumpKw / units.length),
      airKw: lasting.airKw, ringHeaterKw: lasting.ringHeaterKw, bottomHeaterKw: lasting.bottomHeaterKw,
      throughCore: enteringC => enteringC + lasting.decayKw / (Math.max(leastThroughCore, Math.abs(core)) * leadHeatCapacity),
    }, stepS)
  }
  return now
}
/** Lead that turns round in the core stands still for a moment, kg/s: its heat then goes nowhere in that minute. */
const leastThroughCore = 1

/** Every place whose lead is watched, with the words that name it. */
export const leadPlaces = (circuit: Circuit): ReadonlyArray<{ readonly place: string; readonly celsius: number }> => [
  ...units.map((unit, index) => ({ place: `behind steam generator ${unit}`, celsius: circuit.legC[index]! })),
  { place: 'in the cold pool', celsius: circuit.coldC }, { place: 'at the bottom of the pool', celsius: circuit.bottomC }, { place: 'above the pump outlets', celsius: circuit.upperC }, { place: 'in the hot pool', celsius: circuit.hotC },
]

// --- Start

/**
 * Full power, steady: each volume colder or warmer than the one before it by what the pumps, the air and the standing lead
 * do to it. Three rounds are plenty: each corrects by a kelvin what the round before had left.
 */
export const startCircuit = (inletC: number, airKw: number): Circuit => {
  const perKelvin = valueOf('leadFlowKgPerS') * leadHeatCapacity, coldC = inletC + airFromBottom * airKw / perKelvin, legC = coldC + (1 - airFromBottom - airFromUpper) * airKw / perKelvin
  let hotC: number = valueOf('coreOutletC'), upperC = hotC
  for (let round = 0; round < 3; round++) {
    const byHot = barrelToUpper + 8 * shellToUpper * shellHotShare, byLegs = 8 * (shellToUpper * (1 - shellHotShare) + legToPool)
    upperC = (byHot * hotC + byLegs * legC - airFromUpper * airKw) / (byHot + byLegs)
    hotC = valueOf('coreOutletC') - (barrelToUpper * (hotC - upperC) + 8 * shellToUpper * shellHotShare * (shellHotShare * hotC + (1 - shellHotShare) * legC - upperC)) / perKelvin
  }
  return {
    speeds: units.map(() => 1), asked: units.map(() => 1), driven: units.map(() => true),
    coreKgPerS: valueOf('leadFlowKgPerS'), legKgPerS: units.map(() => ratedKgPerS), hotKg: valueOf('hotPoolMassKg'), coldKg: startColdKg, upperKg: startUpperKg,
    hotC, legC: units.map(() => legC), coldC, bottomC: inletC, upperC, gapKg: 0, covered: units.map(() => 1),
  }
}
