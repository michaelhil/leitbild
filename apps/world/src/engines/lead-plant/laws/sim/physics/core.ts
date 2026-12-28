import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'
import { leadHeatCapacity } from './contract.ts'
import { decaySchema, decayShare, startDecay, stepDecay } from './decay-heat.ts'

// The core: one point for the neutrons, and two channels for the heat, the average assembly and the hottest one. Each
// channel has ten cells along the flow, and each cell its fuel in two halves, its cladding and its lead. The inlet
// throttles give each assembly lead in step with its power, so the hottest one has more of both.
// The laws are written once and take a core's data; ours stand in `ourCore`, and a test gives them a published core's.
// Slag at the inlets takes lead from it.
// Left out: which assembly it is, melting fuel, and the slow change of the fuel over months.

const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const
const temperatures = z.array(z.number()).length(cells.length)
const channelSchema = z.object({ innerFuelC: temperatures, outerFuelC: temperatures, claddingC: temperatures, leadC: temperatures }).strict()
export type Channel = z.infer<typeof channelSchema>
export const coreSchema = z.object({
  /** Neutron power, as a share of full power. */
  neutrons: z.number().nonnegative(),
  /** How fast that rises, as the counters follow it: a share of itself each second. */
  risePerS: z.number(),
  /** The eight groups that send out delayed neutrons, each as a share of what it holds at full power. */
  precursors: z.array(z.number().nonnegative()).length(8),
  decay: decaySchema,
  /** The plate that carries the assemblies: it takes the temperature of the inlet slowly, and spreads the core. */
  plateC: z.number(),
  /** All assemblies together; its heat is in the lead side's account. */
  average: channelSchema,
  /** As if all assemblies were the hottest one: only its temperatures count. */
  hottest: channelSchema,
}).strict()
export type CoreState = z.infer<typeof coreSchema>

/** Length of the fuel in our rods, m. */
export const heatedM = 1.3

/** All that makes one core differ from another. */
export interface CoreData {
  readonly fullKw: number
  readonly kgPerS: number
  /** Of the lead entering at full power. */
  readonly inletC: number
  /** Years at full power before the start: they fill the stores of decay heat. */
  readonly yearsBefore: number
  /** Delayed neutrons in all. */
  readonly delayedPcm: number
  /** Time from one generation of neutrons to the next, s; it is not felt below prompt critical. */
  readonly generationS: number
  /** pcm for a change of the fuel's absolute temperature by the factor e; per kelvin: the fuel's length, the lead, the plate that carries the assemblies. */
  readonly feedback: { readonly doppler: number; readonly fuelLength: number; readonly lead: number; readonly plate: number }
  /** How slowly that plate follows the inlet, s. */
  readonly plateS: number
  readonly rods: { readonly count: number; readonly heatedM: number; readonly diameterM: number; readonly spacingM: number; readonly pelletRadiusM: number; readonly claddingInsideM: number }
  /** Conductance between pellet and cladding, W/m²K; without end where they touch. */
  readonly gapWPerM2K: number
  readonly fuelKg: number
  readonly claddingKjPerK: number
  readonly leadKg: number
  /** Power and flow of the hottest assembly against the average one. */
  readonly hottestShare: number
}

/** Our core: one set for a mixed oxide core, own choice between published ones (plant/values.ts names them). */
const ourCore: CoreData = {
  fullKw: valueOf('thermalPowerMw') * 1_000, kgPerS: valueOf('leadFlowKgPerS'),
  inletC: valueOf('coreOutletC') - valueOf('thermalPowerMw') * 1_000 / (valueOf('leadFlowKgPerS') * leadHeatCapacity),
  yearsBefore: 4, delayedPcm: 680, generationS: 4e-7,
  feedback: { doppler: -500, fuelLength: -0.2, lead: -0.3, plate: -0.45 },
  // Own judgement.
  plateS: 100,
  // 84 assemblies of 169 rods of 14 mm at 16 mm spacing; the gap is that of fresh rods.
  rods: { count: 84 * 169, heatedM, diameterM: 0.014, spacingM: 0.016, pelletRadiusM: 0.0063, claddingInsideM: 0.0064 }, gapWPerM2K: 4_000,
  // Fuel and cladding hold 9 MJ/K together (own reckoning); the lead is what the pools and the legs leave of the whole.
  fuelKg: 24_000, claddingKjPerK: 9_000 - 24_000 * 0.31, leadKg: 50_000,
  hottestShare: 1.5,
}

const mean = (numbers: ReadonlyArray<number>): number => numbers.reduce((sum, one) => sum + one, 0) / numbers.length
export const meanFuelC = (channel: Channel): number => (mean(channel.innerFuelC) + mean(channel.outerFuelC)) / 2

// --- Neutrons

/** Shares and rates of the delayed groups, from a published lead-cooled oxide core: 716.8 pcm in all, brought to each core's own sum. */
const publishedGroupsPcm = [11.1, 98.2, 81.1, 140.2, 198.0, 99.4, 65.0, 23.8]
const groupShare = publishedGroupsPcm.map(pcm => pcm / publishedGroupsPcm.reduce((sum, one) => sum + one, 0))
const groupRatePerS = [0.0125, 0.0283, 0.0425, 0.133, 0.292, 0.666, 1.63, 3.55]
/** Neutrons that come without a chain, mostly from uranium-238, as a share of all at full power. Without them a reactor shut down for a day could never start again. */
const sourceShare = 1e-13

interface Chain { readonly neutrons: number; readonly precursors: number[] }
/** The nine equations of the neutrons over a small time, solved as one. */
const stepNeutrons = ({ delayedPcm, generationS }: CoreData, { neutrons, precursors }: Chain, pcm: number, seconds: number): Chain => {
  const quick = seconds / generationS * 1e-5
  let given = neutrons + seconds / generationS * sourceShare, kept = 1 + quick * (delayedPcm - pcm)
  groupRatePerS.forEach((rate, group) => {
    given += quick * delayedPcm * groupShare[group]! * precursors[group]! / (1 + rate * seconds)
    kept -= quick * delayedPcm * groupShare[group]! * rate * seconds / (1 + rate * seconds)
  })
  if (kept <= 0) throw new Error(`The reactivity of the core has reached ${Math.round(pcm)} pcm, and from about ${delayedPcm} pcm on its power would jump within a thousandth of a second. The calculation ends there`)
  const next = given / kept
  return { neutrons: next, precursors: precursors.map((held, group) => (held + groupRatePerS[group]! * seconds * next) / (1 + groupRatePerS[group]! * seconds)) }
}
/** With this much reactivity in, power grows so quickly that its steps are made smaller. */
const quickPcm = 200, quickStepS = 0.02
/** The counters need some seconds to tell a rise from chance. Own setting; chance itself is left out. */
const countersFollowS = 10

// --- Heat

/** Of ferritic steel at 500 to 600 °C, W/mK. */
const steelWPerMK = 22
/** Of oxide fuel, kJ/kgK (handbook, 600 to 900 °C). */
const fuelHeatCapacity = 0.31
/** Power along the rods is a cosine that would end this far outside the core: the lead around it sends neutrons back. */
const cosineEndM = 0.2
/** Conductivity of uranium dioxide at 95 % of full density, W/mK (Fink 2000). */
const fuelWPerMK = (celsius: number): number => {
  const t = (celsius + 273.15) / 1_000
  return 100 / (7.5408 + 17.692 * t + 3.6142 * t * t) + 6_400 / t ** 2.5 * Math.exp(-16.35 / t)
}

/** What a channel does with heat and flow, both reckoned as if the whole core were like it. */
const channelLaws = ({ rods, gapWPerM2K, fuelKg, claddingKjPerK, leadKg }: CoreData) => {
  const cellShare = cells.map(cell => {
    const at = (edge: number): number => Math.sin(Math.PI * (edge / cells.length - 0.5) * rods.heatedM / (rods.heatedM + 2 * cosineEndM))
    return (at(cell + 1) - at(cell)) / (at(cells.length) - at(0))
  })
  const fuelKjPerK = fuelKg * fuelHeatCapacity, leadKjPerK = leadKg * leadHeatCapacity
  const cellRodM = rods.count * rods.heatedM / cells.length
  /** Free section between the rods: six-sided pattern. */
  const freeM2PerRod = Math.sqrt(3) / 2 * rods.spacingM ** 2 - Math.PI / 4 * rods.diameterM ** 2
  const wettedM = 4 * freeM2PerRod / (Math.PI * rods.diameterM)
  /** Half the cladding's wall, mK/W. */
  const halfWall = Math.log(rods.diameterM / 2 / rods.claddingInsideM) / (2 * Math.PI * steelWPerMK) / 2

  /**
   * From a rod to the lead, W/mK of rod for the whole range: Nu = 0.047 (1 - exp(-3.8 (x - 1))) (Pe^0.77 + 250), lead
   * handbook, equation 10.105, for spacings x from 1.1 and Pe from 30. Below that, in natural circulation, it is run on
   * towards its value without flow, where the lead only conducts.
   */
  const filmWPerMK = (kgPerS: number, leadC: number): number => {
    const conductivity = 9.2 + 0.011 * (leadC + 273.15)
    const peclet = Math.abs(kgPerS) / (rods.count * freeM2PerRod) * wettedM * leadHeatCapacity * 1_000 / conductivity
    const nusselt = 0.047 * (1 - Math.exp(-3.8 * (rods.spacingM / rods.diameterM - 1))) * (peclet ** 0.77 + 250)
    return nusselt * conductivity * Math.PI * rods.diameterM / wettedM
  }
  /** What passes from part to part of one cell, kW for each kelvin between them. */
  const conductances = (channel: Channel, cell: number, kgPerS: number): { readonly insideFuel: number; readonly toCladding: number; readonly toLead: number } => {
    const kw = cellRodM / 1_000
    return {
      insideFuel: kw * 4 * Math.PI * fuelWPerMK((channel.innerFuelC[cell]! + channel.outerFuelC[cell]!) / 2),
      toCladding: kw / (1 / (16 * Math.PI * fuelWPerMK(channel.outerFuelC[cell]!)) + 1 / (2 * Math.PI * rods.pelletRadiusM * gapWPerM2K) + halfWall),
      toLead: kw / (halfWall + 1 / filmWPerMK(kgPerS, channel.leadC[cell]!)),
    }
  }

  /** One step on. Each cell is solved as one, in the order the lead meets them; it leaves each as warm as the cell. */
  const step = (channel: Channel, fuelKw: number, kgPerS: number, enteringC: number, seconds: number): Channel => {
    const next: Channel = { innerFuelC: [], outerFuelC: [], claddingC: [], leadC: [] }
    const halfFuel = fuelKjPerK / cells.length / 2 / seconds, cladding = claddingKjPerK / cells.length / seconds, lead = leadKjPerK / cells.length / seconds
    const carried = Math.abs(kgPerS) * leadHeatCapacity
    let upstreamC = enteringC
    for (const place of cells) {
      const cell = kgPerS >= 0 ? place : cells.length - 1 - place
      const { insideFuel, toCladding, toLead } = conductances(channel, cell, kgPerS), halfKw = fuelKw * cellShare[cell]! / 2
      // From the middle of the rod outwards each unknown is put into the next line, then back again.
      const d1 = halfFuel + insideFuel, r1 = halfFuel * channel.innerFuelC[cell]! + halfKw
      const d2 = halfFuel + insideFuel + toCladding - insideFuel * insideFuel / d1, r2 = halfFuel * channel.outerFuelC[cell]! + halfKw + insideFuel * r1 / d1
      const d3 = cladding + toCladding + toLead - toCladding * toCladding / d2, r3 = cladding * channel.claddingC[cell]! + toCladding * r2 / d2
      const d4 = lead + toLead + carried - toLead * toLead / d3, r4 = lead * channel.leadC[cell]! + carried * upstreamC + toLead * r3 / d3
      const leadC = r4 / d4, claddingC = (r3 + toLead * leadC) / d3, outerC = (r2 + toCladding * claddingC) / d2
      next.leadC[cell] = leadC
      next.claddingC[cell] = claddingC
      next.outerFuelC[cell] = outerC
      next.innerFuelC[cell] = (r1 + insideFuel * outerC) / d1
      upstreamC = leadC
    }
    return next
  }

  /** In balance at this heat and flow, from the inlet up. The conductivities follow the temperatures, so it goes round until both agree. */
  const steady = (fuelKw: number, kgPerS: number, enteringC: number): Channel => {
    const level = (celsius: number): number[] => cells.map(() => celsius)
    let channel: Channel = { innerFuelC: level(700), outerFuelC: level(600), claddingC: level(500), leadC: level(500) }
    for (let round = 0; round < 60; round++) {
      let leadC = enteringC
      const next: Channel = { innerFuelC: [], outerFuelC: [], claddingC: [], leadC: [] }
      for (const cell of cells) {
        const { insideFuel, toCladding, toLead } = conductances(channel, cell, kgPerS), kw = fuelKw * cellShare[cell]!
        leadC += kw / (kgPerS * leadHeatCapacity)
        next.leadC.push(leadC)
        next.claddingC.push(leadC + kw / toLead)
        next.outerFuelC.push(next.claddingC[cell]! + kw / toCladding)
        next.innerFuelC.push(next.outerFuelC[cell]! + kw / 2 / insideFuel)
      }
      channel = next
    }
    return channel
  }
  return { step, steady, fuelKjPerK, leadKjPerK }
}

// --- The core

/** Lead beside the hottest rod warms by this much more than its assembly's mean. */
const insideSpread = 1.12
/** How much warmer the lead in the hottest assembly is than in the average one, over the heated length. */
export const hottestWarmerK = ({ hottest, average }: CoreState): number => mean(hottest.leadC) - mean(average.leadC)
/** Fuel that is whole: beyond this the cladding fails (own choice), and the channels no longer say how the core is cooled. */
const claddingEndC = 900
/** Hottest cladding anywhere: beside the hottest rod of the hottest assembly. */
export const hottestCladdingC = ({ hottest }: CoreState, inletC: number): number =>
  Math.max(...cells.map(cell => hottest.claddingC[cell]! + (insideSpread - 1) * Math.max(0, hottest.leadC[cell]! - inletC)))

export interface CoreInputs {
  /** Reactivity of the rods at the end of each equal part of the step. */
  readonly rodPcm: ReadonlyArray<number>
  /** Below zero: from the hot pool down. */
  readonly kgPerS: number
  /** Of the lead where it enters. */
  readonly enteringC: number
  /** Of the hottest assembly, as if the whole core were closed by slag like it. In a clean core the same as `kgPerS`. */
  readonly hottestKgPerS: number
}

/** The laws of the core with one core's data in them. */
export const coreOf = (data: CoreData) => {
  const channels = channelLaws(data), { fullKw, feedback, plateS, hottestShare } = data
  const startCore = (): CoreState => ({
    neutrons: 1, risePerS: 0, precursors: groupShare.map(() => 1), decay: startDecay(data.yearsBefore), plateC: data.inletC,
    average: channels.steady(fullKw, data.kgPerS, data.inletC), hottest: channels.steady(hottestShare * fullKw, hottestShare * data.kgPerS, data.inletC),
  })
  /** Where the feedbacks are nought: the start, at which the regulating rods hold the chain just going. */
  const reference = startCore()
  /** Decay heat is part of the full power: the rest comes at once with the fissions. */
  const promptShare = 1 - decayShare(reference.decay)

  /** Reactivity from temperatures, pcm: nought at full power. */
  const feedbackPcm = ({ average, plateC }: Pick<CoreState, 'average' | 'plateC'>): number => {
    const fuelC = meanFuelC(average), referenceC = meanFuelC(reference.average)
    return feedback.doppler * Math.log((fuelC + 273.15) / (referenceC + 273.15)) + feedback.fuelLength * (fuelC - referenceC)
      + feedback.lead * (mean(average.leadC) - mean(reference.average.leadC)) + feedback.plate * (plateC - reference.plateC)
  }
  /** Heat of the reactor now, kW: from the fissions and from the decay of what they left. */
  const reactorKw = (core: CoreState): number => fullKw * (core.neutrons * promptShare + decayShare(core.decay))

  /** One step on: neutrons with the temperatures before it, then the heat. */
  const stepCore = (core: CoreState, { rodPcm, kgPerS, enteringC, hottestKgPerS }: CoreInputs, seconds: number): CoreState => {
    const warmth = feedbackPcm(core)
    let chain: Chain = { neutrons: core.neutrons, precursors: core.precursors }
    for (const pcm of rodPcm) {
      const part = seconds / rodPcm.length, finer = pcm + warmth > quickPcm ? Math.ceil(part / quickStepS) : 1
      for (let turn = 0; turn < finer; turn++) chain = stepNeutrons(data, chain, pcm + warmth, part / finer)
    }
    const decay = stepDecay(core.decay, chain.neutrons, seconds), made = { ...core, ...chain, decay }, kw = reactorKw(made)
    const next: CoreState = {
      ...made, risePerS: (core.risePerS * countersFollowS + Math.log(chain.neutrons / core.neutrons)) / (countersFollowS + seconds), plateC: (core.plateC * plateS + enteringC * seconds) / (plateS + seconds),
      average: channels.step(core.average, kw, kgPerS, enteringC, seconds),
      hottest: channels.step(core.hottest, hottestShare * kw, hottestShare * hottestKgPerS, enteringC, seconds),
    }
    const claddingC = hottestCladdingC(next, enteringC)
    if (claddingC > claddingEndC) throw new Error(`The hottest cladding of the core has reached ${Math.round(claddingC)} °C. The calculation holds for whole fuel rods and ends at ${claddingEndC} °C`)
    return next
  }
  return {
    startCore, stepCore, feedbackPcm, reactorKw,
    decayKw: (core: CoreState): number => fullKw * decayShare(core.decay),
    /** Heat in fuel and cladding, counted from 0 °C, and in the core's lead. */
    fuelKj: ({ average }: CoreState): number => channels.fuelKjPerK * meanFuelC(average) + data.claddingKjPerK * mean(average.claddingC),
    coreLeadKj: ({ average }: CoreState): number => channels.leadKjPerK * mean(average.leadC),
    coreLeadKjPerK: channels.leadKjPerK,
  }
}

export const fullInletC = ourCore.inletC
export const { startCore, stepCore, feedbackPcm, reactorKw, decayKw, fuelKj, coreLeadKj, coreLeadKjPerK } = coreOf(ourCore)
