// "Hot or frozen": how the lead of a shut-down unit stands between its two limits, in the words the plant's own page has
// (laws/between.ts). This file only gives those words what they read: the readings of the parts as variables tell them, a
// temperature in degrees Celsius again, and the unit's log sheet as hours ago. Pure.
import { timeInWords, type Data, type Definition } from '@leitbild/scenario'
import { betweenPaths, howGoodWords, limitAtWords, lookBackWords, nearerLimit, springsWords, type Between } from '../laws/between.ts'
import { valueOf } from '../laws/plant/values.ts'
import { listIn, numberIn, placeOf, type Parts } from './lead-read.ts'

/** The two limits of lead after a trip, and where it freezes, in degrees Celsius. */
export const coldC = valueOf('coldLeadAlarmC'), hotC = valueOf('hotStandbyAlarmC'), freezesC = valueOf('leadFreezingC')
export const limitsWords = `After a trip, keep the coldest lead above ${coldC} °C and the hottest outside the hot pool below ${hotC} °C. Lead freezes at ${Math.round(freezesC)} °C.`
const KELVIN = 273.15

/** What the words read, by the paths of the plant's model: a variable in kelvin as degrees Celsius, yes and no as 1 and 0. Or the
 *  readings that are not seen from here, or of which the definition is not known yet: then nothing is said, and never a guess. */
export const betweenIn = (parts: Parts, definitions: ReadonlyMap<string, Definition>): { readonly now: Between } | { readonly missing: readonly string[] } => {
  const now: { [path: string]: number } = {}, missing: string[] = []
  for (const path of betweenPaths) {
    const { part, variable } = placeOf(path), held = parts.get(part), says = definitions.get(held?.of ?? '')?.variables?.[variable], reads = held?.variables?.[variable]
    if (says === undefined || (typeof reads !== 'number' && typeof reads !== 'boolean')) missing.push(path)
    else now[path] = typeof reads === 'boolean' ? Number(reads) : says.unit === 'K' ? +(reads - KELVIN).toFixed(2) : reads
  }
  return missing.length > 0 ? { missing } : { now: now as Between }
}

/** An hour of the log sheet as the page shows it: how long ago it began. What a line does not say is not there, and is no 0. */
export type Hour = {
  readonly hoursAgo: number | undefined; readonly coldestC: number | undefined; readonly hottestC: number | undefined; readonly damperPercent: number | undefined
  readonly decayKw: number | undefined; readonly waterKw: number | undefined; readonly airKw: number | undefined; readonly heaterKw: number | undefined
}
/** The hours since the shutdown, the latest first. `sheet` is the unit's variable, with the second of the session each hour began at;
 *  `time` is the session's time now. */
export const hoursIn = (sheet: Data | undefined, time: number): readonly Hour[] => listIn<{ readonly [name: string]: unknown }>(sheet).map((line): Hour => {
  const began = numberIn(line.time)
  return {
    hoursAgo: began === undefined ? undefined : Math.max(0, (time - began) / 3_600), coldestC: numberIn(line.coldestC), hottestC: numberIn(line.hottestC), damperPercent: numberIn(line.damperPercent),
    decayKw: numberIn(line.decayKw), waterKw: numberIn(line.waterKw), airKw: numberIn(line.airKw), heaterKw: numberIn(line.heaterKw),
  }
}).reverse()
type Looked = { readonly hoursAgo: number; readonly coldestC: number; readonly hottestC: number }
const looked = (hour: Hour): hour is Hour & Looked => hour.hoursAgo !== undefined && hour.coldestC !== undefined && hour.hottestC !== undefined

/** A whole number, or a dash where there is none. */
export const DASH = '–'
export const whole = (value: number | undefined): string => (value === undefined ? DASH : String(Math.round(value)))
export const kwWords = (kw: number): string => `${kw > 0 ? '+' : ''}${whole(kw)} kW`

export type BetweenWords = {
  /** Which limit comes first if nobody does anything, and when. */
  readonly says: string
  /** At which time of the session that is. Empty where no limit is in sight. */
  readonly limitAt: string
  /** How good the hours are, and what the reckoning takes to change by itself: empty where there is nothing to say. */
  readonly howGood: string; readonly springs: string
  readonly stands: string
  /** What heats and cools the lead now, each part in whole kW, what is left of the sum, and the sum: a person can add them up. */
  readonly rows: readonly (readonly [name: string, kw: number])[]
  /** How cold and how hot the lead was lately, by the hours that say both. Not there: no hour is kept. */
  readonly lookBack: string | undefined
}
/** The time so many hours from now, down to ten minutes: the hours are reckoned, and no second of them is true. */
const timeAhead = (hours: number, time: number, date?: string): string => timeInWords(Math.floor((time + hours * 3_600) / 600) * 600, date, time).replace(/:\d\d$/u, '')
export const betweenWords = (now: Between, hours: readonly Hour[], time: number, date?: string): BetweenWords => {
  const back = hours.filter(looked)
  // What the reactor makes besides: a little for minutes after a trip, and most of it in a start.
  const madeKw = Math.round(1_000 * now['CORE.thermalPower'] - now['CORE.decayHeat']), together = Math.round(now['COLD.heatSum'])
  const parts = [
    ...(madeKw === 0 ? [] : [['Reactor, besides its decay heat', madeKw] as const]), ['Decay heat', Math.round(now['CORE.decayHeat'])], ['Lead heaters', Math.round(now['VESSEL.heaterPower'])],
    ['Water', Math.round(-now['COLD.heatToWater'])], ['Outside air', Math.round(-now['RVAC.heat'])],
  ] as const
  return {
    says: nearerLimit(now, coldC, hotC, back.at(-1)?.hoursAgo ?? 0), limitAt: limitAtWords(now, back.at(-1)?.hoursAgo ?? 0, hours => timeAhead(hours, time, date)), howGood: howGoodWords(now), springs: springsWords(now),
    stands: `Coldest lead ${whole(now['COLD.coldestLead'])} °C, hottest outside the hot pool ${whole(now['COLD.hottestLead'])} °C, where it has mixed. The hot pool over the core stands at ${whole(now['HOT.temperature'])} °C. Air dampers ${whole(now['DMP.position'])} % open.`,
    rows: [...parts, ['Lead pumps, and heat from the fuel and the heater rods as they cool', together - parts.reduce((sum, [, kw]) => sum + kw, 0)], ['Together', together]],
    lookBack: back.length === 0 ? undefined : lookBackWords(now, back, coldC, hotC),
  }
}
