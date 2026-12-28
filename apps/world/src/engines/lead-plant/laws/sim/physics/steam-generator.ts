import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'
import { leadHeatCapacity } from './contract.ts'
import { boilingC, found, newIsobar, onIsobar, setIsobar } from './steam-properties.ts'

// One steam generator: lead outside the tubes, water inside, the other way along. Ten cells of lead and of tube metal,
// and in each cell five places of the water, worked out one after the other from the feedwater inlet to the steam outlet.
//
// A step is taken in two goes. `prepare` marches along the water at the pressure as it stood and says how much steam
// would leave, and how much less for each MPa more. The steam header uses that of all eight to find its pressure, and so
// each unit's. `finish` marches again at the new pressure with the flow the header counted on. What the volume then
// disagrees by is kept as a few grams (`spareKg`) and put right in the next step, so no mass or heat is lost.
//
// The tube metal is what lead and water have in common: each sees it as the last step left it. It holds its warmth for
// about a second, ten steps, so nothing swings, and the heat one side gives is to the last digit what the other takes.
//
// Where the tube surface is colder than freezing lead, lead freezes on it, and melts again when it can: a layer on every
// tube of the cell, held at the freezing point where it meets the lead. It keeps heat back, and it narrows the gap the
// lead flows through until none passes. The heat freezing sets free goes into the tube.
//
// Laws and their sources (notes page "Steam generators", section 4): lead across tube rows, Nu = 4.03 + 0.228 Pe^0.67
// (mercury across 60 staggered tubes, 1961; our Pe of 91 is below its test range); heating and steam after Gnielinski,
// boiling after Jens and Lottes, both fitted there as resistances at full flow and scaled with flow^-0.8.

const cells = 10, places = 5
const waterPlaces = cells * places
/** Shares of the area from the water inlet on: fine where the water is cold, since that is where lead can freeze. */
const areaShares = [0.02, 0.03, 0.05, 0.07, 0.09, 0.12, 0.14, 0.15, 0.16, 0.17] as const
const area = valueOf('steamGeneratorAreaM2')
/** Lead between the tubes and their metal; water space of 80 tubes of 23.6 m, 11 mm inside. */
const leadKg = 7_400, metalKjPerK = 1_560 * 0.6
const waterM3 = Math.PI / 4 * 0.011 ** 2 * valueOf('steamGeneratorTubes') * valueOf('steamGeneratorTubeM')
/**
 * What each place of the water holds. The last one has the collectors and the pipe up to the steam valve as well. As a place of their own that nothing
 * heats, they broke the calculation where water runs back from the steam line: their steel is hot and boils it, as the metal of the last place does.
 */
const placeM3 = Array.from({ length: waterPlaces }, (_, k) => waterM3 * areaShares[Math.floor(k / places)]! / places + (k === waterPlaces - 1 ? valueOf('steamCollectorM3') : 0))
export const fullLeadKgPerS = valueOf('leadFlowKgPerS') / 8, fullFeedKgPerS = valueOf('steamFlowKgPerS') / 8
/** Resistances for each m² of tube outside, in m²K/W: half of the wall belongs to each side of the metal. */
const allowance = valueOf('steamGeneratorAllowance'), halfWall = 11.5e-5 / 2, heatingWater = 8.1e-5, boilingWater = 0.5e-5, driedOut = 10e-5
const leadFilm = (kgPerS: number): number => 1 / (4_420 + 5_140 * (Math.abs(kgPerS) / fullLeadKgPerS) ** 0.67)
/** Steam, by its temperature, at full flow. */
const steamFilm = (t: number): number =>
  t < 355 ? 8.8e-5 : t < 370 ? 8.8e-5 + (t - 355) * (3.7e-5 / 15) : t < 400 ? 12.5e-5 + (t - 370) * (4.5e-5 / 30)
    : t < 450 ? 17e-5 + (t - 400) * (4.1e-5 / 50) : t < 530 ? 21.1e-5 + (t - 450) * (3e-5 / 80) : 24.1e-5
/** How the inside resistance grows as the flow falls. Below 1 % of full flow it grows no further: still steam conducts. */
const flowFactor = (kgPerS: number): number => Math.max(0.01, Math.abs(kgPerS) / fullFeedKgPerS) ** -0.8
/**
 * Water to boiling, boiling, drying out between 50 and 70 % steam, steam: each blends into the next, since a sharp edge
 * makes the flow jump. Boiling begins at the wall some 12 K before all of the water boils. Begun at 6 K, one place near
 * the inlet went to and fro between water and boiling, and the output at 20 MW swung by 0.4 MW.
 */
const insideFilm = (x: number, t: number, factor: number): number =>
  x < -0.1 ? heatingWater * factor
    : x < 0 ? boilingWater + (heatingWater * factor - boilingWater) * -x / 0.1
      : x < 0.5 ? boilingWater
        : x < 0.7 ? boilingWater + (driedOut * factor - boilingWater) * (x - 0.5) / 0.2
          : x < 1 ? (driedOut + (8.8e-5 - driedOut) * (x - 0.7) / 0.3) * factor
            : steamFilm(t) * factor

// Frozen lead. The lead of a cell stands round its tubes, so a layer that holds a share of it has a radius of its own.
const freezingC = valueOf('leadFreezingC'), meltingKj = valueOf('leadMeltingKjPerKg')
const tubeM = 0.008, gapM = valueOf('tubeSpacingMm') / 1_000 - 2 * tubeM
/** Radius up to which the lead round one tube reaches, squared: the lead of the unit, shared out along all its tubes. */
const leadReach2 = tubeM ** 2 + leadKg / 10_550 / (Math.PI * valueOf('steamGeneratorTubes') * valueOf('steamGeneratorTubeM'))
const layerRadius = (frozenShare: number): number => Math.sqrt(tubeM ** 2 + frozenShare * (leadReach2 - tubeM ** 2))
/** How a layer holds heat back, m²K/W on the tube's own surface. */
const layerResistance = (frozenShare: number): number => tubeM * Math.log(layerRadius(frozenShare) / tubeM) / valueOf('frozenLeadConductivity')
/** What is left of the gap between two tubes. A last sliver stays, so that a shut unit lets through next to nothing and not nothing. */
const gapOpen = (frozenShare: number): number => Math.max(0.002, 1 - 2 * (layerRadius(frozenShare) - tubeM) / gapM)
/** Loss of the lead across the tube rows at full flow, Pa (notes page, section 3). It grows with the square of the speed in the gap. */
const rowsPa = 130
/**
 * The outermost turn of the spirals holds the first three cells side by side, a tenth of the tubes' length: where one is
 * shut, the lead goes round it. Every cell after them is a whole turn or more, and all the lead has to pass it.
 */
const turns: ReadonlyArray<readonly number[]> = [[0, 1, 2], ...Array.from({ length: cells - 3 }, (_, k) => [k + 3])]
const openBeside = (frozenKg: ReadonlyArray<number>): ReadonlyArray<number> => turns.flatMap(turn => {
  const whole = turn.reduce((sum, k) => sum + areaShares[k]!, 0), open = turn.reduce((sum, k) => sum + areaShares[k]! * gapOpen(frozenKg[k]! / (leadKg * areaShares[k]!)), 0) / whole
  return turn.map(() => open)
})
const allOpen = openBeside(new Array<number>(cells).fill(0))
/** For each cell, how much of its turn is open to the lead: 1 free. Hardly ever is any lead frozen, and this is asked three times a step. */
const turnsOpen = (frozenKg: ReadonlyArray<number>): ReadonlyArray<number> => frozenKg.some(kg => kg > 0) ? openBeside(frozenKg) : allOpen

export const generatorSchema = z.object({
  /** Lead and tube metal, °C, from the feedwater end on. */
  lead: z.array(z.number()).length(cells), metal: z.array(z.number()).length(cells),
  /** Lead frozen on the tubes of each cell, kg. */
  frozenKg: z.array(z.number().nonnegative()).length(cells),
  /** Enthalpy of the water and steam along the tubes, kJ/kg. */
  water: z.array(z.number()).length(waterPlaces),
  /** One pressure for the whole tube: that of its middle. */
  mpa: z.number().positive(),
  /** Mass in the last place beyond what its volume holds, put right in the next step. */
  spareKg: z.number(),
}).strict()
export type Generator = z.infer<typeof generatorSchema>
/** A first guess, from which the march to full power begins. */
export const guessGenerator = (): Generator => ({
  lead: areaShares.map((_, k) => 420 + 13 * k), metal: areaShares.map((_, k) => 390 + 14 * k), frozenKg: areaShares.map(() => 0),
  water: Array.from({ length: waterPlaces }, (_, k) => 1_600 + 1_750 * k / waterPlaces), mpa: 16.75, spareKg: 0,
})

/** What comes to a generator in one step. */
export interface Coming {
  readonly leadKgPerS: number; readonly leadC: number; readonly feedKgPerS: number; readonly feedH: number
  /** The share of the tubes that stands in lead: 1 but where the lead inside the generator is drawn down (lead-circuit.ts). */ readonly covered: number
  /** Of the steam in the header, for the case that some of it flows back. */ readonly headerH: number
  readonly seconds: number
}
export interface Prepared {
  readonly from: Generator; readonly coming: Coming
  /** Steam leaving if the pressure stayed, and how much less leaves for each MPa it rises. */
  readonly kgPerS: number; readonly perMpa: number
  readonly lead: readonly number[]; readonly frozenKg: readonly number[]; readonly leavingC: number; /** What reaches the metal of each cell. */ readonly leadKw: readonly number[]
  /** Mass in each place, and how well its heat passes from the metal, kW/K. */
  readonly kg: Float64Array; readonly passes: Float64Array
}

/**
 * The lead's march: it gives heat to the metal as the last step left it. Where the surface under it would be colder than
 * freezing lead, or a layer already stands there, the lead gives its heat to the face of that layer instead, and the
 * layer passes on what it can: what it passes beyond what it gets, it takes from freezing more lead.
 * The tubes lie flat, one over the other, so each of them is a whole way of the water: where the lead stands low inside the generator, the
 * upper tubes are dry along all their length, and every cell gives its heat over the covered share of its surface. Left out: that the
 * water of a dry tube leaves as it came, and mixes with the steam of the others; all tubes are taken as one.
 */
const marchLead = ({ lead, metal, frozenKg: before }: Generator, { leadKgPerS, leadC, covered, seconds }: Coming): Pick<Prepared, 'lead' | 'frozenKg' | 'leavingC' | 'leadKw'> => {
  const carries = Math.abs(leadKgPerS) * leadHeatCapacity
  const temperatures = [...lead], leadKw = new Array<number>(cells).fill(0), frozenKg = [...before], open = turnsOpen(before)
  let arriving = leadC
  for (let n = 0; n < cells; n++) {
    const k = leadKgPerS >= 0 ? cells - 1 - n : n, m2 = area * areaShares[k]! / 1_000 * covered, cellKg = leadKg * areaShares[k]!, holds = cellKg * leadHeatCapacity / seconds
    const share = before[k]! / cellKg, layer = layerResistance(share)
    /** The cell's lead after giving heat to something of this temperature through this resistance. */
    const meets = (resistance: number, otherC: number): { readonly t: number; readonly kw: number } => {
      const passes = m2 / resistance, t = (holds * lead[k]! + carries * arriving + passes * otherC) / (holds + carries + passes)
      return { t, kw: passes * (t - otherC) }
    }
    const outside = leadFilm(leadKgPerS / open[k]!) * tubeM / layerRadius(share) + allowance
    const bare = meets(outside + halfWall, metal[k]!)
    if (share === 0 && bare.t - bare.kw * outside / m2 >= freezingC) {
      temperatures[k] = bare.t; leadKw[k] = bare.kw; arriving = bare.t
      continue
    }
    if (share >= 1 && lead[k]! < freezingC) {
      // All of it is solid: it only cools and warms, and what would warm it past the freezing point melts some. The trickle that still finds a way past it leaves at the freezing point.
      const passes = m2 / (layer + halfWall), t = (holds * lead[k]! + carries * (arriving - freezingC) + passes * metal[k]!) / (holds + passes)
      const overKj = Math.max(0, t - freezingC) * holds * seconds
      frozenKg[k] = cellKg - Math.min(cellKg, overKj / meltingKj)
      temperatures[k] = t - (cellKg - frozenKg[k]!) * meltingKj / (holds * seconds); leadKw[k] = passes * (t - metal[k]!); arriving = freezingC
      continue
    }
    const face = meets(outside, freezingC), passed = m2 / (layer + halfWall) * (freezingC - metal[k]!)
    const wanted = before[k]! + (passed - face.kw) * seconds / meltingKj, frozen = Math.min(cellKg, Math.max(0, wanted)), freezingKw = (frozen - before[k]!) * meltingKj / seconds
    // With no lead left to freeze, the rest comes from the solid lead's own warmth.
    const cools = wanted > cellKg ? passed - face.kw - freezingKw : 0
    frozenKg[k] = frozen; temperatures[k] = face.t - cools / holds; leadKw[k] = face.kw + freezingKw + cools; arriving = face.t
  }
  return { lead: temperatures, frozenKg, leavingC: arriving, leadKw }
}

/** How far frozen lead shuts the way of the lead between the tubes, at the turn where it is narrowest: 0 free, 1 shut. */
export const wayShut = ({ frozenKg }: Generator): number => 1 - Math.min(...turnsOpen(frozenKg))
/** What the narrowed gaps take beyond the free ones at full lead flow, Pa. */
export const frozenLossPa = ({ frozenKg }: Generator): number => turnsOpen(frozenKg).reduce((sum, open, k) => sum + rowsPa * areaShares[k]! * (open ** -2 - 1), 0)

/** Finds h where kg x h + kjPerK x T(h) = kj, on one isobar. The left side only grows with h, so there is one answer. */
const settle = (line: ReturnType<typeof newIsobar>, kg: number, kjPerK: number, kj: number, guess: number): number => {
  let h = guess, low = -Infinity, high = Infinity
  for (let n = 0; n < 60; n++) {
    onIsobar(line, h)
    const over = kg * h + kjPerK * found.t - kj
    if (over > 0) high = h; else low = h
    let next = h - over / (kg + kjPerK * found.perH)
    if (next >= found.fromH && next <= found.toH) { onIsobar(line, next); return next }
    if (!(next > low && next < high)) next = (low + high) / 2
    // Never past the end of the piece in one go: the next piece has its own slope.
    h = next > h ? Math.max(Math.min(next, found.toH + 1), h) : Math.min(Math.max(next, found.fromH - 1), h)
    if (high - low < 1e-9) return h
  }
  throw new Error('The water in a steam generator found no state that fits its heat')
}

const line = newIsobar(), above = newIsobar()
const probeMpa = 0.05
/**
 * What a unit that is all water still takes up for each MPa, kg. The steam table is too coarse to tell that for water alone: it gives now a little
 * more, now a little less than nothing, and a unit with nothing to give has no pressure that fits. Steam, and water that boils, give ten times as much and more.
 */
const leastPerMpa = valueOf('waterGivesKgPerM3Mpa') * (waterM3 + valueOf('steamCollectorM3'))

/** One place of the water. `flow` and `heat` are what comes over its edge from the place before, and then what goes over the next. */
const passing = { kgPerS: 0, kw: 0, h: 0, kgNow: 0, toWaterKw: 0 }
const place = (kg: number, h: number, passes: number, metalC: number, m3: number, riseMpa: number, seconds: number, nextH: number, leavingKgPerS: number | undefined): void => {
  const arriving = passing.kgPerS, held = kg * h + seconds * passing.kw + m3 * riseMpa * 1_000 + seconds * passes * metalC
  // What flows back out of the next place, if any: nothing in ordinary running.
  let back = leavingKgPerS === undefined ? Math.max(0, -arriving) : Math.max(0, -leavingKgPerS), leaving = leavingKgPerS ?? 0, now = h
  for (let n = 0; n < 12; n++) {
    const through = Math.max(kg * 0.01, kg + seconds * (arriving + back))
    now = settle(line, through, seconds * passes, held + seconds * back * nextH, now)
    if (leavingKgPerS !== undefined) break
    leaving = arriving - (m3 / found.v - kg) / seconds
    const again = Math.max(0, -leaving)
    if (Math.abs(again - back) < 1e-8) break
    back = again
  }
  const toWaterKw = passes * (metalC - found.t), kgNow = leavingKgPerS === undefined ? m3 / found.v : kg + seconds * (arriving - leaving)
  // The heat that leaves is worked out from the balance itself, so the balance closes whatever the search above left over.
  passing.kw += toWaterKw + (kg * h + m3 * riseMpa * 1_000 - kgNow * now) / seconds
  passing.kgPerS = leaving; passing.h = now; passing.kgNow = kgNow; passing.toWaterKw = toWaterKw
}

/**
 * How well heat passes depends on the state the water ends in, and that state on how well heat passes. Where a trickle
 * boils dry within one place, taking it from the last step made the steam flow jump up and down, so the two are sought
 * together: `settleWith` ends the place with one value and says which value that end asks for. It is left with the answer.
 */
const agree = (first: number, settleWith: (kwPerK: number) => number): number => {
  let low = first, atLow = settleWith(low) - low
  if (Math.abs(atLow) <= 0.002 * low) return low
  let high = low + atLow, atHigh = settleWith(high) - high
  for (let n = 0; n < 12 && Math.abs(atHigh) > 0.002 * high; n++) {
    const next = atLow * atHigh < 0 ? low + (high - low) * Math.max(0.1, Math.min(0.9, atLow / (atLow - atHigh))) : high + atHigh
    const atNext = settleWith(next) - next
    if (atNext * atHigh < 0) { low = high; atLow = atHigh }
    high = next; atHigh = atNext
  }
  return high
}

/** First go: at the pressure as it stood. */
export const prepare = (from: Generator, coming: Coming): Prepared => {
  const { water, metal, mpa, spareKg } = from, { seconds, feedKgPerS, feedH, headerH } = coming
  const kg = new Float64Array(waterPlaces), passes = new Float64Array(waterPlaces)
  setIsobar(line, mpa); setIsobar(above, mpa + probeMpa)
  let perMpa = 0, factor = 1
  passing.kgPerS = feedKgPerS; passing.kw = feedKgPerS * feedH
  for (let k = 0; k < waterPlaces; k++) {
    const cell = Math.floor(k / places), share = areaShares[cell]! / places, m3 = placeM3[k]!, h = water[k]!
    if (k % places === 0) factor = flowFactor(passing.kgPerS)
    onIsobar(line, h)
    kg[k] = m3 / found.v + (k === waterPlaces - 1 ? spareKg : 0)
    const arriving = passing.kgPerS, arrivingKw = passing.kw, m2 = area * share / 1_000
    const passesNow = (): number => m2 / (insideFilm(found.x, found.t, factor) + halfWall)
    const settleWith = (kwPerK: number): number => {
      passing.kgPerS = arriving; passing.kw = arrivingKw
      place(kg[k]!, h, kwPerK, metal[cell]!, m3, 0, seconds, water[k + 1] ?? headerH, undefined)
      return passesNow()
    }
    passes[k] = agree(passesNow(), settleWith)
    // The same place at a little more pressure: pressed together, it is warmer, takes less heat from the metal and holds more.
    const v = found.v, t = found.t, through = Math.max(kg[k]! * 0.01, kg[k]! + seconds * Math.max(0, arriving)), pressed = passing.h + m3 * probeMpa * 1_000 / through
    onIsobar(above, pressed)
    onIsobar(above, pressed - seconds * passes[k]! * (found.t - t) / through)
    perMpa += (m3 / found.v - m3 / v) / probeMpa / seconds
  }
  return { from, coming, kgPerS: passing.kgPerS, perMpa: Math.max(perMpa, leastPerMpa / seconds), ...marchLead(from, coming), kg, passes }
}

export interface Finished { readonly unit: Generator; /** What the leaving steam carries. */ readonly steamKw: number; readonly toWaterKw: number; /** Mean m³/kg along the tubes. */ readonly meanV: number }
/** Second go: at the new pressure, with the steam flow the header counted on. */
export const finish = ({ from, coming, lead, frozenKg, leadKw, kg, passes }: Prepared, mpa: number, steamKgPerS: number): Finished => {
  const { seconds, feedKgPerS, feedH, headerH } = coming, rise = mpa - from.mpa
  const water = new Array<number>(waterPlaces).fill(0), metal = [...from.metal]
  setIsobar(line, mpa)
  let toWaterKw = 0, meanV = 0, spareKg = 0
  passing.kgPerS = feedKgPerS; passing.kw = feedKgPerS * feedH
  for (let cell = 0, k = 0; cell < cells; cell++) {
    const share = areaShares[cell]! / places
    let kw = 0
    for (let n = 0; n < places; n++, k++) {
      const last = k === waterPlaces - 1, m3 = placeM3[k]!
      place(kg[k]!, from.water[k]!, passes[k]!, from.metal[cell]!, m3, rise, seconds, from.water[k + 1] ?? headerH, last ? steamKgPerS : undefined)
      water[k] = passing.h; kw += passing.toWaterKw; meanV += share * found.v
      if (last) spareKg = passing.kgNow - m3 / found.v
    }
    metal[cell] = from.metal[cell]! + seconds * (leadKw[cell]! - kw) / (metalKjPerK * areaShares[cell]!)
    toWaterKw += kw
  }
  return { unit: { lead: [...lead], metal, frozenKg: [...frozenKg], water, mpa, spareKg }, steamKw: passing.kw, toWaterKw, meanV }
}

/** What the last place may hold beyond its volume at the end of a step, kg: about a hundredth of what is in it. */
const sparesKg = 0.05
/**
 * The second go, until the pressure fits the mass. The pressure that comes in was reckoned on a straight line; where a
 * safety valve lifts, water boils by itself all along the tubes and holds the pressure up better than that line says.
 */
export const finishFitting = (prepared: Prepared, mpa: number, steamKgPerS: number): Finished => {
  // A unit full of water that begins to boil gives far more than the straight line says: the pressure that comes in may lie below nothing. It starts no lower than half of what stood.
  let at = Math.max(mpa, prepared.from.mpa / 2), done = finish(prepared, at, steamKgPerS), kgPerMpa = prepared.perMpa * prepared.coming.seconds
  // Too much mass asks for more pressure, too little for less; no more than 5 bar are tried at once, and never a pressure below nothing.
  // In a unit that is almost empty the last place holds a few grams, and may be off by a tenth of those only.
  const mostOff = Math.min(sparesKg, 0.1 * prepared.kg.at(-1)!)
  // A unit full of boiling water holds its pressure almost still from below and lets it go freely upwards: a hundred kilograms for each MPa on one side, one on the other. Lines
  // drawn between the two only creep towards the answer, so after twelve tries the bracket is halved until it is found. What was left over grew step by step, and ended the calculation.
  let low = -Infinity, high = Infinity
  for (let n = 0; n < 40 && Math.abs(done.unit.spareKg) > mostOff; n++) {
    if (done.unit.spareKg > 0) low = at; else high = at
    const asked = at + Math.max(-0.5, -at / 2, Math.min(0.5, done.unit.spareKg / kgPerMpa)), next = asked > low && asked < high && !(n >= 12 && high - low < Infinity) ? asked : (low + high) / 2, tried = finish(prepared, next, steamKgPerS), slope = (done.unit.spareKg - tried.unit.spareKg) / (next - at)
    if (slope > 0) kgPerMpa = slope
    at = next; done = tried
  }
  return done
}

/** Heat held by lead, metal, water and steam, in kJ. Frozen lead counts with the warmth of the lead beside it, less what it gave as it froze. */
export const generatorKj = ({ lead, metal, frozenKg, water, mpa, spareKg }: Generator): number => {
  setIsobar(line, mpa)
  let kj = 0
  for (let k = 0; k < cells; k++) kj += areaShares[k]! * (leadKg * leadHeatCapacity * lead[k]! + metalKjPerK * metal[k]!) - meltingKj * frozenKg[k]!
  for (let k = 0; k < waterPlaces; k++) {
    const m3 = placeM3[k]!
    onIsobar(line, water[k]!)
    kj += (m3 / found.v + (k === waterPlaces - 1 ? spareKg : 0)) * water[k]! - m3 * mpa * 1_000
  }
  return kj
}
/** The steam at the outlet. */
export const steamC = ({ water, mpa }: Generator): number => { setIsobar(line, mpa); onIsobar(line, water[waterPlaces - 1]!); return found.t }
/** Whether no water is left: steam stands even where feedwater enters. */
export const isDry = ({ water, mpa }: Generator): boolean => { setIsobar(line, mpa); onIsobar(line, water[0]!); return found.x >= 1 }

/** The coldest tube surface: at the feedwater inlet, worked out with the feedwater as it arrives there. */
export const coldestTubeC = ({ lead, frozenKg, mpa }: Generator, leadKgPerS: number, feedKgPerS: number, feedC: number): number => {
  const share = frozenKg[0]! / (leadKg * areaShares[0]), warmC = share > 0 ? Math.min(freezingC, lead[0]!) : lead[0]!
  if (feedKgPerS <= 0) return warmC
  const outside = share > 0 ? layerResistance(share) : leadFilm(leadKgPerS) + allowance, inside = heatingWater * flowFactor(feedKgPerS) + 2 * halfWall
  return warmC - (warmC - Math.min(feedC, boilingC(mpa))) * outside / (outside + inside)
}

/** Pressure lost in the tubes, from the middle to each end, and in the inlet holes. */
const halfTubeMpa = valueOf('steamGeneratorTubeLossBar') / 20, holesMpa = valueOf('tubeOrificeBar') / 10
/** Mean m³/kg along the tubes at full load, at which the loss above is given (worked out by this file). */
const fullMeanV = 0.0125
/** MPa for each (kg/s)² from the middle of the tubes to the steam outlet. */
export const outletLoss = (meanV: number): number => halfTubeMpa * meanV / fullMeanV / fullFeedKgPerS ** 2
/** MPa for each (kg/s)² from the unit's inlet to the middle of the tubes. */
export const inletLoss = (meanV: number): number => outletLoss(meanV) + holesMpa / fullFeedKgPerS ** 2
