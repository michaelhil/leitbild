// The mode of a lead-cooled unit and its five safety functions, as the unit tells them in its variables: the plant judges, this file
// only lays out what it said, in its own words and in the colours its status has always had. Pure.
import type { Data, Named } from '@leitbild/scenario'
import { listIn } from './lead-read.ts'

/** How a safety function can stand, each with the word of it and a sign, so that no status is told by its colour alone. */
export const STATUSES = {
  green: { word: 'GREEN', sign: '●' }, yellow: { word: 'YELLOW', sign: '▲' }, orange: { word: 'ORANGE', sign: '◆' }, red: { word: 'RED', sign: '■' },
  unknown: { word: 'UNKNOWN', sign: '?' }, 'not-monitored': { word: 'NOT JUDGED', sign: '—' },
} as const
type Status = keyof typeof STATUSES
const isStatus = (status: unknown): status is Status => typeof status === 'string' && Object.hasOwn(STATUSES, status)

/** One safety function as a row of the panel. */
export type Judged = { readonly label: string; readonly status: Status; readonly word: string; readonly sign: string; readonly meaning: string }
export type SafetyNow = {
  /** What the unit is doing. Undefined: it says no mode. */
  readonly mode: string | undefined
  readonly functions: readonly Judged[]
  /** What the plant asks for first. */
  readonly first: string
}
export const NOTHING_FIRST = 'Nothing asks for a look now.'
/** What the unit tells now. A status that is not known here is unknown, and never good. Undefined: the unit tells neither its mode nor
 *  its safety functions, and then nothing is said for it. */
export const safetyIn = (unit: Named<Data> = {}): SafetyNow | undefined => {
  const mode = typeof unit.mode === 'string' ? unit.mode : undefined
  const functions = listIn<{ readonly label: string; readonly status: string; readonly meaning: string }>(unit['safety functions']).map(({ label, status, meaning }): Judged => {
    const known = isStatus(status) ? status : 'unknown'
    return { label, status: known, ...STATUSES[known], meaning }
  })
  return mode === undefined && functions.length === 0 ? undefined : { mode, functions, first: typeof unit.first === 'string' ? unit.first : NOTHING_FIRST }
}
