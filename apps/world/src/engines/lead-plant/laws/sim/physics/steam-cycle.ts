import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'
import { boilingAt, boilingC, boilingMpa, boilingMpaOfWater, enthalpyOfEntropy, waterAt, waterOfTemperature } from './steam-properties.ts'

// Everything the steam and the water pass outside the steam generators: header, turbine, condenser, heaters, deaerator,
// top heater and the pipe back. Each part holds heat, and hands on heat and mass as the last step left it; what one
// gives the next takes, so the sum closes. The turbine itself holds nothing: it is worked out anew in each step.

const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x))
const pair = z.array(z.number()).length(2)

export const cycleSchema = z.object({
  /** Steam in the header and its pipes: mass, heat and the pressure that follows from both. */
  header: z.object({ kg: z.number().positive(), kj: z.number(), mpa: z.number().positive() }).strict(),
  /** Water leaving each heater, °C, the colder first. */
  lowHeaters: pair, highHeaters: pair,
  /** Top heater: feedwater along its tubes, and the condensing steam outside them, °C. */
  topCells: z.array(z.number()).length(5), topShellC: z.number(),
  /** Feedwater along the pipe to the steam generators, °C. */
  pipe: z.array(z.number()).length(20),
  /** Deaerator: a tank of boiling water, kg and kJ/kg. */
  tankKg: z.number().positive(), tankH: z.number(),
  condenserC: z.number(), hotwellKg: z.number().positive(),
}).strict()
export type Cycle = z.infer<typeof cycleSchema>

export const fullSteam = valueOf('steamFlowKgPerS'), fullTurbine = fullSteam - valueOf('topHeaterSteamKgPerS')
const headerSetMpa = valueOf('steamPressureMpa')

// Header. Own layout: a main line of 60 m and 220 mm bore, a header of 12 m and 400 mm, eight branches of 15 m and
// 100 mm: 4.7 m³, and 0.3 m³ in the lines to the bypass and the top heater. It holds steam for 3 s.
const headerM3 = 5
export const headerOf = (mpa: number, h: number): Cycle['header'] => { const kg = headerM3 / waterAt(mpa, h).v; return { kg, kj: kg * h - headerM3 * mpa * 1_000, mpa } }
export const headerH = ({ kg, kj, mpa }: Cycle['header']): number => (kj + headerM3 * mpa * 1_000) / kg
/** The pressure at which this mass with this heat fills the header. */
const headerMpaOf = (kg: number, kj: number, guess: number): number => {
  const misses = (mpa: number): number => kg * waterAt(mpa, (kj + headerM3 * mpa * 1_000) / kg).v - headerM3
  let one = guess, atOne = misses(one), other = guess * 1.001, atOther = misses(other)
  for (let n = 0; n < 40 && Math.abs(atOther) > 1e-10; n++) {
    const next = clamp(other - atOther * (other - one) / (atOther - atOne), other * 0.8, Math.min(20.5, other * 1.25))
    if (next === other) break
    one = other; atOne = atOther; other = next; atOther = misses(other)
  }
  return other
}
/** Kilograms of steam the header takes for each MPa it rises, if it takes no heat meanwhile. */
export const headerKgPerMpa = (header: Cycle['header']): number => {
  const h = headerH(header), v = waterAt(header.mpa, h).v, rise = 0.05
  return headerM3 * (1 / waterAt(header.mpa + rise, h + v * rise * 1_000).v - 1 / v) / rise
}

// Drains of the main steam line. Steam alone needs none here: the line holds no water in any run without a fault. Water comes
// down it when a steam generator whose feedwater no longer boils has not been isolated. A steam line has pots at its low points
// for that, with drains that open by the water standing in them. Our own choice (values.ts): they begin to open at one share of
// the line's volume in water, stand wide open at another, and then pass more than the feedwater pumps can bring. So the line
// cannot fill, whatever sticks. They take water and leave the steam: what boils in the line stays there. The water goes the way
// of the top heater's drain: to the deaerator, and from there on to the condenser what the deaerator cannot take, by its pressure.
// So it stays in the plant, and as hot as the deaerator: brought to the condenser alone it was as cold as the sea within twenty
// minutes, and a steam generator full of cold water is more than this calculation follows. While they stand open the top heater
// takes no steam (steam.ts), and a steam generator that is isolated shuts steam and feedwater together.
// Left out: what the water does to the pipes on its way (water hammer), and that a drain passes more the higher the line's pressure.
/** The share of the line's volume that is water: none while its steam is dry. */
export const waterInLine = (header: Cycle['header']): number => {
  const h = headerH(header), boiling = boilingAt(header.mpa)
  if (h >= boiling.steamH) return 0
  return h <= boiling.waterH ? 1 : Math.min(1, (boiling.steamH - h) / (boiling.steamH - boiling.waterH) * header.kg * boiling.waterV / headerM3)
}
const drainsOpenAt = valueOf('steamLineDrainsOpenPercent') / 100, drainsWideAt = valueOf('steamLineDrainsWidePercent') / 100
/** What the drains take from the line now, kg/s. */
export const lineDrainFlow = (header: Cycle['header']): number => {
  const water = waterInLine(header)
  return water <= drainsOpenAt ? 0 : valueOf('steamLineDrainKgPerS') * Math.min(1, (water - drainsOpenAt) / (drainsWideAt - drainsOpenAt))
}

// Valves. Turbine and bypass steam passes at the speed of sound, so its flow follows (pressure / m³ per kg)^0.5 before the valve.
const fullV = waterAt(headerSetMpa, waterAt(headerSetMpa, 3_378).h).v
const choked = (mpa: number, v: number): number => Math.sqrt(mpa / v / (headerSetMpa / fullV))
/** Turbine valves stand 85 % open at full load. */
export const turbineFullPosition = 0.85
export const turbineFlow = (position: number, mpa: number, v: number): number => fullTurbine * position / turbineFullPosition * choked(mpa, v)
export const bypassFlow = (position: number, mpa: number, v: number): number => valueOf('bypassShare') * fullSteam * position * choked(mpa, v)
/** Top heater steam valve: 22 kg/s at 5 bar drop and 50 kg/m³. No steam comes back out of the heater. */
const topValve = valueOf('topHeaterValveKgPerS') / Math.sqrt(50 * 0.5)
export const topSteamFlow = (position: number, mpa: number, v: number, shellMpa: number): number => {
  const drop = mpa - shellMpa, least = 0.01
  // Below 0.1 bar the root is so steep that the flow would swing: a straight line takes its place there.
  return drop <= 0 ? 0 : topValve * position * (drop > least ? Math.sqrt(drop / v) : drop / Math.sqrt(least * v))
}

// Turbine: four bleeds and a separator with a reheater at 8 bar, each stage at 82 % (own heat balance).
const efficiency = 0.82, generatorShare = 0.985, leakShare = 0.01
const bleedMpa = { high: 7.5, middle: 3, tank: 0.8, low: 0.109, lowest: 0.03 } as const
const reheatedC = 270
interface Expansion { readonly inletMpa: number; readonly at: Readonly<Record<keyof typeof bleedMpa, { readonly mpa: number; readonly h: number }>>; readonly dryness: number; readonly reheatedH: number; readonly exhaustH: number }
/** The steam's way through the turbine. Behind the valves every pressure follows the flow, down to that of the condenser, and none is above the header's. */
const expand = (share: number, h: number, headerMpa: number, condenserMpa: number): Expansion => {
  const stageMpa = (full: number): number => Math.hypot(full * share, condenserMpa)
  const to = (fromMpa: number, fromH: number, mpa: number): number => fromH - efficiency * (fromH - enthalpyOfEntropy(mpa, waterAt(fromMpa, fromH).s))
  const inletMpa = Math.min(headerMpa, stageMpa(headerSetMpa)), high = stageMpa(bleedMpa.high), middle = stageMpa(bleedMpa.middle), tank = stageMpa(bleedMpa.tank), low = stageMpa(bleedMpa.low), lowest = stageMpa(bleedMpa.lowest)
  const highH = to(inletMpa, h, high), middleH = to(high, highH, middle), tankH = to(middle, middleH, tank)
  const line = boilingAt(tank), dryness = clamp((tankH - line.waterH) / (line.steamH - line.waterH), 0, 1)
  const reheatedH = Math.max(tankH, enthalpyAtC(tank, reheatedC))
  const lowH = to(tank, reheatedH, low), lowestH = to(low, lowH, lowest)
  return { inletMpa, dryness, reheatedH, exhaustH: to(lowest, lowestH, condenserMpa), at: { high: { mpa: high, h: highH }, middle: { mpa: middle, h: middleH }, tank: { mpa: tank, h: tankH }, low: { mpa: low, h: lowH }, lowest: { mpa: lowest, h: lowestH } } }
}
/** Steam of a temperature: sought by halves, since the table runs by enthalpy. */
const enthalpyAtC = (mpa: number, t: number): number => {
  let low = boilingAt(mpa).steamH, high = low + 1_200
  for (let n = 0; n < 40 && high - low > 0.01; n++) { const middle = (low + high) / 2; if (waterAt(mpa, middle).t < t) low = middle; else high = middle }
  return (low + high) / 2
}

// Heaters and tanks: what they hold, kJ/K. Own sizes: a low-pressure heater 1.5 t of water and 4 t of steel, a
// high-pressure heater 0.6 t and 4 t; a cell of the top heater a fifth of 850 kg and 5.5 t; a cell of the pipe a
// twentieth of its water and of 8 t (notes page "Top heater").
const lowHeaterHolds = 1_500 * 4.2 + 4_000 * 0.48, highHeaterHolds = 600 * 4.7 + 4_000 * 0.52, topCellHolds = (850 * 5.7 + 5_500 * 0.6) / 5
const pipeCellHolds = (valueOf('feedPipeWaterKg') * 5.9 + 8_000 * 0.6) / 20
/** Of the steam space of the top heater: 600 kg of drain, 2.5 m³ of steam, 6 t of steel. */
const topShellHolds = 12_500
/** kW for each kelvin between condensing steam and leaving water: 4 K in the low, 3.5 K in the high-pressure heaters at full load. */
const lowHeaterPasses = 1_500, highHeaterPasses = 6_000
const topPasses = (kgPerS: number): number => valueOf('topHeaterCoefficient') * valueOf('topHeaterAreaM2') / 1_000 * (0.35 + 0.65 * (kgPerS / fullSteam) ** 0.6)
/** A cell's water leaves as warm as if it had been warmed all along the cell, not stirred: its end lies nearer to the steam. Three such lengths are as good as all. */
const alongCell = (passes: number, kgPerS: number, mpa: number, t: number): number => {
  const lengths = Math.min(3, passes / Math.max(1e-9, kgPerS * waterOfTemperature(mpa, t).perK))
  return passes * (Math.exp(lengths) - 1) / lengths
}
/** No bleed gives more than this at full flow, and less in proportion: the bore of its pipe. */
const bleedMostKgPerS = 16

/** Water runs through a part that is warmed by condensing steam of `steamC`; it leaves as the part stood. */
const warmed = (t: number, holds: number, kgPerS: number, arrivingH: number, passes: number, steamC: number, mpa: number, seconds: number): { readonly t: number; readonly leavingH: number; readonly kw: number } => {
  const leavingH = waterOfTemperature(mpa, t).h, kw = passes * (steamC - t)
  return { t: t + seconds * (kgPerS * (arrivingH - leavingH) + kw) / holds, leavingH, kw }
}
/** Steam that the bleeds to the two high-pressure heaters give at full load, kg/s (calculated by this file): there the stage pressures are the design's. */
const fullBleeds = { high: 8.54, middle: 6.44 } as const
/** A stage's pressure goes with the steam that flows on past it, so a bleed that takes more lowers its own pressure: by so many kelvin of boiling point for each kg/s. Without this the bleeds swing. */
const bleedCoolsPerKg = (mpa: number, full: number, share: number): number => {
  const usual = full * share, past = (fullTurbine - full) * share
  return share < 0.02 ? 0 : (boilingC(mpa * (1 + usual / past)) - boilingC(mpa)) / usual
}
/** A heater on a bleed: steam comes only while its pressure is above that of the heater, no more than its pipe passes, and no more than the turbine has left. */
const bleedHeater = (t: number, holds: number, passes: number, kgPerS: number, arrivingH: number, mpa: number, bleed: { readonly mpa: number; readonly h: number }, share: number, drain: { readonly kgPerS: number; readonly h: number }, seconds: number, full = 0, left = Infinity) => {
  // The drain from the heater before flashes in this one's shell. Where that alone is more than enough, the shell stands above the bleed.
  const water = waterOfTemperature(mpa, t), drainKw = Math.max(0, drain.kgPerS * (drain.h - water.h)), byDrainC = t + drainKw / (passes + drain.kgPerS * water.perK)
  // The bleed's boiling point if it gave no steam, and what is left of the pull once its own steam lowers it.
  const perKg = full > 0 ? bleedCoolsPerKg(bleed.mpa, full, share) : 0, emptyC = boilingC(bleed.mpa) + perKg * full * share, takesPerK = (passes + drain.kgPerS * water.perK) / (bleed.h - water.h)
  const bleedC = emptyC - perKg * Math.max(0, emptyC - Math.max(t, byDrainC)) * takesPerK / (1 + perKg * takesPerK), shellC = Math.max(t, byDrainC, bleedC), shellH = waterOfTemperature(20, Math.min(shellC, 360)).h
  const fromDrainKw = drain.kgPerS * (drain.h - shellH), most = Math.min(bleedMostKgPerS * share, left)
  const wantedKw = passes * (shellC - t) - fromDrainKw, steamKgPerS = byDrainC >= bleedC || t >= bleedC ? 0 : clamp(wantedKw / (bleed.h - shellH), 0, most)
  const kw = steamKgPerS > 0 ? fromDrainKw + steamKgPerS * (bleed.h - shellH) : Math.min(Math.max(0, fromDrainKw), passes * (shellC - t))
  const leavingKgPerS = drain.kgPerS + steamKgPerS
  return {
    t: t + seconds * (kgPerS * (arrivingH - water.h) + kw) / holds, leavingH: water.h, steamKgPerS,
    drain: { kgPerS: leavingKgPerS, h: leavingKgPerS > 0 ? (drain.kgPerS * drain.h + steamKgPerS * bleed.h - kw) / leavingKgPerS : 0 },
  }
}

// Condenser: 82 MW at 31 °C with 3,000 kg/s of sea water at 15 °C ask for 6.8 MW/K; its steel and tubes hold 20 MJ/K.
const condenserPasses = 6_800, condenserHolds = 20_000, waterKjPerKgK = 4.19, seaKjPerKgK = 4
export const hotwellFullKg = 40_000, tankM3 = 40
/** What the deaerator must keep, kg: below it the feedwater pumps find nothing to draw. */
export const tankLeastKg = 1_000
const seaKwOf = (condenserC: number, seaKgPerS: number): number => {
  if (seaKgPerS <= 0) return 0
  const carries = seaKgPerS * seaKjPerKgK
  return carries * (condenserC - valueOf('seaC')) * (1 - Math.exp(-condenserPasses * Math.sqrt(seaKgPerS / valueOf('seaFlowKgPerS')) / carries))
}
export const seaWarmedC = (seaKw: number, seaKgPerS: number): number => valueOf('seaC') + (seaKgPerS > 0 ? seaKw / (seaKgPerS * seaKjPerKgK) : 0)
export const condenserPa = ({ condenserC }: Cycle): number => boilingMpa(condenserC) * 1e6
export const tankMpa = ({ tankH }: Cycle): number => boilingMpaOfWater(tankH)
export const tankLevel = ({ tankKg, tankH }: Cycle): number => tankKg * boilingAt(boilingMpaOfWater(tankH)).waterV / tankM3
/** The deaerator is kept 60 % full. */
const tankSet = 0.6

/** Heat the pumps leave in the water, kJ/kg, at 75 % efficiency. */
const pumpedH = (riseMpa: number, v: number): number => riseMpa * v * 1_000 / 0.75
const condensateRiseMpa = 1.5
export const condensateShaftKw = (kgPerS: number): number => kgPerS * pumpedH(condensateRiseMpa, 0.001005)
export const feedShaftKw = (cycle: Cycle, kgPerS: number, outletMpa: number): number => { const mpa = tankMpa(cycle); return kgPerS * pumpedH(outletMpa - mpa, boilingAt(mpa).waterV) }

/** What crosses the cycle's own edges in one step, all of it worked out before. */
export interface Through {
  /** From the eight generators: steam and what it carries. */ readonly steamKgPerS: number; readonly steamKw: number
  readonly turbineKgPerS: number; readonly bypassKgPerS: number; readonly topKgPerS: number
  readonly feedKgPerS: number; readonly feedMpa: number; readonly feedPumpMpa: number
  /** The most the condensate pumps can move now. */ readonly condensateMostKgPerS: number
  readonly seaKgPerS: number; readonly seconds: number
  /** Make-up water into the condenser, from its tank outside the cycle. */ readonly makeUpKgPerS: number
  /** Water that the drains of the main steam line take to the condenser. */ readonly drainKgPerS: number
}
export interface CycleStep {
  readonly cycle: Cycle; readonly turbineKw: number; readonly grossKw: number; readonly seaKw: number; readonly pumpKw: number
  readonly condensateKgPerS: number; readonly exhaustKgPerS: number
  /** The heat the make-up water brings, counted from 0 °C as the condensate's is. */ readonly makeUpKw: number
}

/** The top heater's drain goes to the high-pressure heaters while the turbine feeds these with bleed steam, else to the deaerator. */
const drainToHeaters = (share: number): number => clamp((share - 0.1) / 0.1, 0, 1)
/** What of it goes to the high-pressure heaters now; the rest goes to the deaerator. */
export const toHeatersKgPerS = (topKgPerS: number, turbineKgPerS: number): number => topKgPerS * drainToHeaters(turbineKgPerS / fullTurbine)
/** What the deaerator needs no more goes on to the condenser, by its pressure. */
const drainToCondenser = (mpa: number): number => clamp((mpa - 0.84) / 0.06, 0, 1)

export const stepCycle = (from: Cycle, through: Through): CycleStep => {
  const { seconds, feedKgPerS: feed, feedMpa, turbineKgPerS, bypassKgPerS, topKgPerS } = through
  const steamH = headerH(from.header), condenserMpa = boilingMpa(from.condenserC), share = turbineKgPerS / fullTurbine
  const tank = boilingAt(tankMpa(from)), tankNowMpa = tankMpa(from)
  const stages = expand(share, steamH, from.header.mpa, condenserMpa), { at } = stages

  // Top heater, pipe, and the high-pressure heaters before them.
  const highOutH = waterOfTemperature(feedMpa, from.highHeaters[1]!).h, shellMpa = boilingMpa(from.topShellC), drainH = boilingAt(shellMpa).waterH
  const each = topPasses(feed) / from.topCells.length
  let arriving = highOutH, topKw = 0
  const topCells = from.topCells.map(t => { const cell = warmed(t, topCellHolds, feed, arriving, alongCell(each, feed, feedMpa, t), from.topShellC, feedMpa, seconds); arriving = cell.leavingH; topKw += cell.kw; return cell.t })
  const pipe = from.pipe.map(t => { const cell = warmed(t, pipeCellHolds, feed, arriving, 0, t, feedMpa, seconds); arriving = cell.leavingH; return cell.t })
  const topShellC = from.topShellC + seconds * (topKgPerS * (steamH - drainH) - topKw) / topShellHolds
  const toHeaters = toHeatersKgPerS(topKgPerS, turbineKgPerS), pastHeaters = topKgPerS - toHeaters
  const pumpedFeedH = from.tankH + (feed > 0 ? feedShaftKw(from, feed, through.feedPumpMpa) / feed : 0)
  const high = bleedHeater(from.highHeaters[1]!, highHeaterHolds, highHeaterPasses, feed, waterOfTemperature(feedMpa, from.highHeaters[0]!).h, feedMpa, at.high, share, { kgPerS: toHeaters, h: drainH }, seconds, fullBleeds.high)
  const middle = bleedHeater(from.highHeaters[0]!, highHeaterHolds, highHeaterPasses, feed, pumpedFeedH, feedMpa, at.middle, share, high.drain, seconds, fullBleeds.middle)

  // Steam to the deaerator, through a check valve; then separator, reheater and the low-pressure turbine.
  // 10 kg/s for 0.2 bar; this bleed too lowers its own pressure, by the share it takes of the steam that comes to it.
  const toTankStage = Math.max(1, turbineKgPerS - high.steamKgPerS - middle.steamKgPerS), tankPerMpa = 10 / 0.02
  const tankBleed = clamp(tankPerMpa * (at.tank.mpa - tankNowMpa) / (1 + tankPerMpa * at.tank.mpa / toTankStage), 0, Math.min(10, bleedMostKgPerS * share))
  const tankLine = boilingAt(at.tank.mpa), inletWaterH = boilingAt(stages.inletMpa).waterH, dry = stages.dryness
  const separatedH = dry < 1 ? tankLine.steamH : at.tank.h, eachKg = (stages.reheatedH - separatedH) / Math.max(1, steamH - inletWaterH)
  const beforeSeparator = (turbineKgPerS - high.steamKgPerS - middle.steamKgPerS - tankBleed), lowSteam = dry * beforeSeparator / (1 + eachKg * dry), reheating = eachKg * lowSteam
  const separated = (beforeSeparator - reheating) * (1 - dry), highSteam = turbineKgPerS - reheating

  // Condensate and the low-pressure heaters. The drains of the steam line take its water as it stands there, boiling, and bring it the way of the top heater's drain.
  const lineDrain = through.drainKgPerS, lineDrainKw = lineDrain > 0 ? lineDrain * Math.min(steamH, boilingAt(from.header.mpa).waterH) : 0
  const drains = { kgPerS: middle.drain.kgPerS + pastHeaters + lineDrain, kw: middle.drain.kgPerS * middle.drain.h + pastHeaters * drainH + lineDrainKw }, over = drainToCondenser(tankNowMpa)
  const intoTank = drains.kgPerS * (1 - over) + separated + reheating + tankBleed
  const level = tankSet - tankLevel(from)
  const condensate = from.hotwellKg < 1_000 ? 0 : clamp(feed - intoTank + 200 * level, 0, through.condensateMostKgPerS)
  const condensateH = waterKjPerKgK * from.condenserC + condensateShaftKw(1), none = { kgPerS: 0, h: 0 }
  // The steam comes to the bleed of the upper one first. At low load cold condensate would draw more than the turbine has.
  const low = bleedHeater(from.lowHeaters[1]!, lowHeaterHolds, lowHeaterPasses, condensate, waterOfTemperature(condensateRiseMpa, from.lowHeaters[0]!).h, condensateRiseMpa, at.low, share, none, seconds, 0, lowSteam)
  const lowest = bleedHeater(from.lowHeaters[0]!, lowHeaterHolds, lowHeaterPasses, condensate, condensateH, condensateRiseMpa, at.lowest, share, none, seconds, 0, lowSteam - low.steamKgPerS)
  const exhaust = lowSteam - low.steamKgPerS - lowest.steamKgPerS

  // Work: what the steam has lost on its way, stage by stage.
  const turbineKw = highSteam * (steamH - at.high.h) + (highSteam - high.steamKgPerS) * (at.high.h - at.middle.h) + (highSteam - high.steamKgPerS - middle.steamKgPerS) * (at.middle.h - at.tank.h)
    + lowSteam * (stages.reheatedH - at.low.h) + (lowSteam - low.steamKgPerS) * (at.low.h - at.lowest.h) + exhaust * (at.lowest.h - stages.exhaustH)

  // Tanks.
  const intoTankKw = drains.kw * (1 - over) + separated * tankLine.waterH + reheating * inletWaterH + tankBleed * at.tank.h + condensate * low.leavingH
  // It cannot run empty: the feedwater pumps stop at a tenth of its level (electrical.ts), and never draw more than it holds (steam.ts).
  const tankKg = from.tankKg + seconds * (intoTank + condensate - feed)
  const tankH = (from.tankKg * from.tankH + seconds * (intoTankKw - feed * from.tankH)) / tankKg
  const seaKw = seaKwOf(from.condenserC, through.seaKgPerS)
  const intoCondenser = exhaust + low.steamKgPerS + lowest.steamKgPerS + bypassKgPerS + drains.kgPerS * over
  const intoCondenserKw = exhaust * stages.exhaustH + low.drain.kgPerS * low.drain.h + lowest.drain.kgPerS * lowest.drain.h + bypassKgPerS * steamH + drains.kw * over
  // Make-up water comes into the condenser, where its air is drawn off with the rest.
  const makeUpKw = through.makeUpKgPerS * waterKjPerKgK * valueOf('makeUpC')
  const hotwellKg = from.hotwellKg + seconds * (intoCondenser - condensate) + seconds * through.makeUpKgPerS
  const condenserC = ((condenserHolds + waterKjPerKgK * from.hotwellKg) * from.condenserC + seconds * (intoCondenserKw - condensate * waterKjPerKgK * from.condenserC - seaKw) + seconds * makeUpKw) / (condenserHolds + waterKjPerKgK * hotwellKg)

  const leaving = turbineKgPerS + bypassKgPerS + topKgPerS, kg = from.header.kg + seconds * (through.steamKgPerS - leaving - lineDrain), kj = from.header.kj + seconds * (through.steamKw - leaving * steamH - lineDrainKw)
  return {
    cycle: {
      header: { kg, kj, mpa: headerMpaOf(kg, kj, from.header.mpa) }, lowHeaters: [lowest.t, low.t], highHeaters: [middle.t, high.t],
      topCells, topShellC, pipe, tankKg, tankH, condenserC, hotwellKg,
    },
    turbineKw, grossKw: turbineKw * generatorShare * (1 - leakShare), seaKw, pumpKw: feed * (pumpedFeedH - from.tankH) + condensateShaftKw(condensate),
    condensateKgPerS: condensate, exhaustKgPerS: exhaust, makeUpKw,
  }
}

/** Heat held by all of it, kJ. */
export const cycleKj = ({ header, lowHeaters, highHeaters, topCells, topShellC, pipe, tankKg, tankH, condenserC, hotwellKg }: Cycle): number => {
  const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)
  return header.kj + lowHeaterHolds * sum(lowHeaters) + highHeaterHolds * sum(highHeaters) + topCellHolds * sum(topCells) + topShellHolds * topShellC + pipeCellHolds * sum(pipe)
    + tankKg * tankH + (condenserHolds + waterKjPerKgK * hotwellKg) * condenserC
}

/** A first guess at full load, from which the start is settled. */
export const guessCycle = (steamH: number): Cycle => {
  const tank = boilingAt(valueOf('deaeratorPressureMpa'))
  return {
    header: headerOf(headerSetMpa, steamH), lowHeaters: [65, valueOf('lowPressureHeaterOutletC')], highHeaters: [231, valueOf('topHeaterInletC')],
    topCells: [310, 324, 332, 337, 340], topShellC: 344.5, pipe: new Array<number>(20).fill(valueOf('feedwaterC')),
    tankKg: tankSet * tankM3 / tank.waterV, tankH: tank.waterH, condenserC: valueOf('condensateC'), hotwellKg: hotwellFullKg / 2,
  }
}
