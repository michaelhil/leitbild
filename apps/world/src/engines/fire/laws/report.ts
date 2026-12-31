// What somebody who stands at a fire says of it: three fixed words, read off the truth by one small rule. The map shows these words and
// nothing else of a fire; the heat release the rule looks at never leaves the plugin but in its recording.
import type { Burning, Stage } from './law/burning.ts'

export const SMOKE = ['none', 'light', 'heavy', 'black'] as const
export const FLAMES = ['none', 'one opening', 'several', 'through the roof', 'whole'] as const
/** A word for each stage of the law, and the one for a call where nothing burns. */
export const REPORTED_STAGES = ['growing', 'falling', 'held', 'flared', 'out', 'burnt', 'nothing found'] as const
export type Smoke = typeof SMOKE[number]
export type Flames = typeof FLAMES[number]
export type ReportedStage = typeof REPORTED_STAGES[number]

export const STAGE_WORD: Readonly<Record<Stage, ReportedStage>> = { growing: 'growing', falling: 'falling', held: 'held', flared: 'flared', out: 'out', 'burnt out': 'burnt' }

export interface ReportRow {
  /** The row fits a fire in this stage, */
  readonly stage?: Stage
  /** or, with no stage, one whose heat release is below this, kW. A row with neither fits every fire. */
  readonly belowKW?: number
  readonly smoke: Smoke
  readonly flames: Flames
}

/** The rule: the first row that fits. The steps of heat release are ours: about a bin, a room, a car, a house well alight, and all of it. */
export const REPORT_RULE: ReadonlyArray<ReportRow> = [
  { stage: 'out', smoke: 'none', flames: 'none' },
  { stage: 'burnt out', smoke: 'light', flames: 'none' },
  { stage: 'held', smoke: 'light', flames: 'none' },
  { belowKW: 50, smoke: 'light', flames: 'none' },
  { belowKW: 500, smoke: 'light', flames: 'one opening' },
  { belowKW: 4_500, smoke: 'heavy', flames: 'one opening' },
  { belowKW: 15_000, smoke: 'black', flames: 'several' },
  { belowKW: 30_000, smoke: 'black', flames: 'through the roof' },
  { smoke: 'black', flames: 'whole' },
]

export interface Seen { readonly smoke: Smoke; readonly flames: Flames; readonly stage: ReportedStage }

/** What is seen of a burning thing as it stands. */
export const seenOf = (burning: Pick<Burning, 'stage' | 'nowKW'>): Seen => {
  const row = REPORT_RULE.find(({ stage, belowKW }) => stage !== undefined ? stage === burning.stage : belowKW === undefined || burning.nowKW < belowKW)
  if (row === undefined) throw new Error('The rule of reports has no row for this fire')
  return { smoke: row.smoke, flames: row.flames, stage: STAGE_WORD[burning.stage] }
}

/** What is seen where nothing burns. */
export const SEEN_NOTHING: Seen = { smoke: 'none', flames: 'none', stage: 'nothing found' }

/** Whether a report is the last of its call: the fire is over, or there was none. */
export const saysOver = (stage: ReportedStage): boolean => stage === 'out' || stage === 'burnt' || stage === 'nothing found'
