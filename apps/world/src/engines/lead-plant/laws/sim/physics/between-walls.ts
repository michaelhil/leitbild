import { valueOf } from '../../plant/values.ts'
import { airCooling } from './air-path.ts'
import { decayShare, stepDecay, type DecayStores } from './decay-heat.ts'

// How many hours are left until the lead is too cold or too hot, if nobody changes a setting: all lead as one lump, heated
// by the decay of what the core left, which goes on falling, and cooled by the air as its temperature has it. The places
// are taken to differ from the mean as they will once the lead has settled with its pumps as they are (lead-circuit.ts).

/** No wall within so many hours: farther ahead nobody should trust one lump. */
export const mostHours = 99
const stepS = 1_800

export interface Ahead {
  readonly decay: DecayStores
  readonly meanC: number
  /** How far the coldest lead, the hottest of the cold pool and the legs, and the lead behind the cooled wall will stand from the mean, K. */
  readonly coldestOverMeanK: number; readonly hottestOverMeanK: number; readonly wallOverMeanK: number
  readonly kjPerK: number
  readonly damper: number
  /** Heat of the lead pumps, kW. */
  readonly pumpKw: number
  /** When the springs open the dampers, seconds from now: the last battery is empty then. Never, where a bus has power, where they did so already and where the dampers are stuck. */
  readonly springsOpenInS: number
  /** What the feedwater takes and the heaters give now, kW: they stay so by hand. Water that is only left in the steam generators boils off within the hour, and does not count. */
  readonly waterKw: number; readonly heaterKw: number
  /** On automatic, with power: the feedwater takes whatever would lift the lead over where it is held, and the heaters give up to so much, kW, before it is too cold. */
  readonly waterHolds: boolean; readonly heatersCanKw: number
}
export interface Walls { readonly toColdH: number; readonly toHotH: number }

export const hoursToWalls = (ahead: Ahead): Walls => {
  const { kjPerK, pumpKw, waterKw, heaterKw, waterHolds, heatersCanKw } = ahead, coldC = valueOf('coldLeadAlarmC') - ahead.coldestOverMeanK, hotC = valueOf('hotStandbyAlarmC') - ahead.hottestOverMeanK
  let { decay, meanC } = ahead
  if (meanC <= coldC) return { toColdH: 0, toHotH: mostHours }
  if (meanC >= hotC) return { toColdH: mostHours, toHotH: 0 }
  for (let seconds = 0; seconds < mostHours * 3_600; seconds += stepS) {
    decay = stepDecay(decay, 0, stepS)
    const damper = seconds + stepS / 2 > ahead.springsOpenInS ? 1 : ahead.damper
    const alone = valueOf('thermalPowerMw') * 1_000 * decayShare(decay) + pumpKw - airCooling(meanC + ahead.wallOverMeanK, damper, valueOf('outsideAirC')).heatKw
    const held = waterHolds && meanC >= valueOf('standbyLeadC') ? Math.min(0, alone) : alone - (waterHolds ? 0 : waterKw)
    const kw = meanC + ahead.coldestOverMeanK < valueOf('heaterOnC') ? Math.max(held, Math.min(0, held + heatersCanKw)) : held
    const next = meanC + (kw + (heatersCanKw > 0 ? 0 : heaterKw)) * stepS / kjPerK, wallC = next <= coldC ? coldC : next >= hotC ? hotC : undefined
    if (wallC !== undefined) {
      const hours = (seconds + stepS * (wallC - meanC) / (next - meanC)) / 3_600
      return wallC === coldC ? { toColdH: hours, toHotH: mostHours } : { toColdH: mostHours, toHotH: hours }
    }
    meanC = next
  }
  return { toColdH: mostHours, toHotH: mostHours }
}
