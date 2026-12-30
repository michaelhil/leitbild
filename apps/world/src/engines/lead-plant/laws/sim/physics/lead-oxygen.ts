import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'

// Oxygen in the lead, all of it in one sum: a trace keeps the thin skin on the steel whole, too much falls out as solid
// lead oxide, a slag that blocks narrow ways: some of it is caught at the inlets of the core (`core-slag.ts`). Lead holds the less, the colder it is, so the coldest surface sets the upper
// limit. Hours and days, not seconds. Left out: places with more or less oxygen, iron, how the skin grows, and slag
// that floats up. Air that comes in gives all its oxygen to the lead, which is the worst case.

const amount = z.number().nonnegative()
export const oxygenSchema = z.object({
  /** Dissolved in all lead, fallen out as slag, caught at the inlets of the core, still on the walls where it can come loose, and left in the two beds of lead oxide, g of oxygen. */
  dissolvedG: amount, slagG: amount, coreSlagG: amount, wallsG: amount, bedsG: amount,
  dosersOn: z.boolean(),
  /** What the lead at the sensors holds: it follows the dosers' lead by one turn of all lead. */
  passingG: amount,
  /** The error of each sensor, mV. */
  driftMv: z.array(z.number()).length(4),
  /** Since hydrogen last went through the lead, s; no more than the reading shows. */
  hydrogenOffS: amount,
}).strict()
export type LeadOxygen = z.infer<typeof oxygenSchema>

/** The hours it reads when hydrogen was sent through the lead longer ago, or never. */
const mostHydrogenOffS = 99 * 3_600

/** Of all lead: the goal in grams. */
export const goalG = valueOf('leadMassKg') * 1_000 * valueOf('oxygenGoalPercent') / 100
/** The most that lead of this temperature holds, g in all lead: log10 of the share in percent is 3.23 - 5,043/T (lead handbook, equation 4.1). */
export const mostG = (celsius: number): number => valueOf('leadMassKg') * 10 * 10 ** (3.23 - 5_043 / (celsius + 273.15))
/** Taken up by the steel at the goal, and what the page's balance gives the other ways, g/s. */
const steelGPerS = 1.1 * valueOf('steelOxygenGPerH') / 3_600, doserGPerS = valueOf('doserGPerH') / 3_600, hydrogenGPerS = valueOf('hydrogenRemovalGPerH') / 3_600
const fallsOutS = 3_600, goesBackS = 86_400
/** Of lead oxide, by mass. */
export const oxygenInOxide = 0.0717
/** Of the slag that goes round with the lead, the part the core catches at each turn. Own judgement: most of it floats up. */
const caughtEachTurn = 0.002
/** One factor of ten in the oxygen is 69 mV at 420 °C. */
const mvPerTen = 68.8

export const startOxygen = (): LeadOxygen => ({ dissolvedG: goalG, slagG: 0, coreSlagG: 0, wallsG: 1_000 * valueOf('wallSlagKg') * oxygenInOxide, bedsG: 1_000 * valueOf('doserBedsKg'), dosersOn: false, passingG: goalG, driftMv: [0, 0, 0, 0], hydrogenOffS: mostHydrogenOffS })

/** The four sensors as they show it, in percent of the goal: more oxygen gives less voltage. */
export const sensorsPercent = ({ passingG, driftMv }: LeadOxygen): number[] => driftMv.map(mv => 100 * passingG / goalG * 10 ** (-mv / mvPerTen))
/** The mean of the two middle ones: one sensor that is off does not move it far. */
export const shownPercent = (oxygen: LeadOxygen): number => { const sorted = sensorsPercent(oxygen).sort((a, b) => a - b); return (sorted[1]! + sorted[2]!) / 2 }
/** The two middle sensors differ by a factor of three: nobody knows which is right. */
const middleApart = (oxygen: LeadOxygen): boolean => { const sorted = sensorsPercent(oxygen).sort((a, b) => a - b); return sorted[2]! > 3 * sorted[1]! }
export const sensorsApart = (oxygen: LeadOxygen): boolean => { const sensors = sensorsPercent(oxygen); return Math.max(...sensors) > 3 * Math.min(...sensors) }

export interface OxygenTask {
  readonly automatic: boolean
  /** By hand: share of what both dosers give, 0 to 1. */ readonly asked: number
  readonly hydrogen: boolean
  /** Oxygen from air, g/s. */ readonly airGPerS: number
  readonly coldestSurfaceC: number; readonly coldestLeadC: number
  readonly coreKgPerS: number
  /** Lead that passes the slag caught at the inlets of the core: it is warmer than the coldest surface and dissolves some of it again. */ readonly coreInletC: number
  /** Slag comes loose from the walls and drifts to the core. */ readonly slagLoosens: boolean
  /** An error one sensor takes on. */ readonly driftMv: number
}
export const stepOxygen = (from: LeadOxygen, task: OxygenTask, seconds: number): LeadOxygen => {
  const { dissolvedG, slagG, coreSlagG, wallsG, bedsG } = from, seen = shownPercent(from)
  const mayDose = !middleApart(from) && task.coldestLeadC >= valueOf('coldLeadAlarmC')
  const dosersOn = bedsG > 0 && (task.automatic ? mayDose && (seen < 80 || from.dosersOn && seen < 120) : task.asked > 0)
  const most = mostG(task.coldestSurfaceC), room = 1 - Math.min(1, dissolvedG / mostG(420))
  const dose = dosersOn ? Math.min(bedsG / seconds, doserGPerS * valueOf('doserCount') * (task.automatic ? 1 : task.asked) * room) : 0
  const steel = steelGPerS * dissolvedG / (dissolvedG + 0.1 * goalG), gas = task.hydrogen ? hydrogenGPerS * dissolvedG / (dissolvedG + goalG) : 0
  const returning = (celsius: number): number => Math.max(0, 1 - dissolvedG / mostG(celsius)) / goesBackS
  const fallsOut = Math.max(0, dissolvedG - most) / fallsOutS, goesBack = slagG * returning(task.coldestSurfaceC), coreGoesBack = coreSlagG * returning(task.coreInletC)
  const turnS = valueOf('leadMassKg') / Math.max(100, Math.abs(task.coreKgPerS)), caught = task.coreKgPerS > 0 ? caughtEachTurn * slagG / turnS : 0
  const loosened = task.slagLoosens ? Math.min(wallsG / seconds, valueOf('slagLoosensKgPerH') * 1_000 * oxygenInOxide / 3_600) : 0
  const next = dissolvedG + seconds * (dose + task.airGPerS + goesBack + coreGoesBack - steel - gas - fallsOut)
  return {
    dissolvedG: next, slagG: slagG + seconds * (fallsOut - goesBack - caught), coreSlagG: coreSlagG + seconds * (caught + loosened - coreGoesBack), wallsG: wallsG - seconds * loosened, bedsG: bedsG - seconds * dose, dosersOn,
    passingG: from.passingG + (next - from.passingG) * seconds / (turnS + seconds), driftMv: [task.driftMv, ...from.driftMv.slice(1)],
    hydrogenOffS: task.hydrogen ? 0 : Math.min(mostHydrogenOffS, from.hydrogenOffS + seconds),
  }
}
