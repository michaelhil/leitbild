import { describe, expect, test } from 'bun:test'
import { STAGES, type Stage } from './law/burning.ts'
import { FLAMES, REPORT_RULE, REPORTED_STAGES, saysOver, seenOf, SMOKE, STAGE_WORD, SEEN_NOTHING } from './report.ts'

describe('what is said of a fire is read off the truth by one table', () => {
  // The rule, row by row: a fire that fits the row and no row before it, and the words it gets.
  const rows: ReadonlyArray<readonly [Stage, number, string, string, string]> = [
    ['out', 0, 'none', 'none', 'out'],
    ['burnt out', 0, 'light', 'none', 'burnt'],
    ['held', 0, 'light', 'none', 'held'],
    ['growing', 49, 'light', 'none', 'growing'],
    ['growing', 499, 'light', 'one opening', 'growing'],
    ['falling', 4_499, 'heavy', 'one opening', 'falling'],
    ['flared', 14_999, 'black', 'several', 'flared'],
    ['growing', 29_999, 'black', 'through the roof', 'growing'],
    ['growing', 40_000, 'black', 'whole', 'growing'],
  ]
  test('each row of the rule gives its words', () => {
    expect(rows.length).toBe(REPORT_RULE.length)
    rows.forEach(([stage, nowKW, smoke, flames, word], k) => {
      expect(seenOf({ stage, nowKW })).toEqual({ smoke, flames, stage: word } as never)
      expect({ smoke: REPORT_RULE[k]!.smoke, flames: REPORT_RULE[k]!.flames }).toEqual({ smoke, flames } as never)
    })
  })

  test('a step of heat release begins at its number', () => {
    expect(seenOf({ stage: 'growing', nowKW: 50 }).flames).toBe('one opening')
    expect(seenOf({ stage: 'growing', nowKW: 500 }).smoke).toBe('heavy')
    expect(seenOf({ stage: 'growing', nowKW: 4_500 }).flames).toBe('several')
    expect(seenOf({ stage: 'growing', nowKW: 15_000 }).flames).toBe('through the roof')
    expect(seenOf({ stage: 'growing', nowKW: 30_000 }).flames).toBe('whole')
  })

  test('the steps rise, the last row fits every fire, and every word is used', () => {
    const steps = REPORT_RULE.flatMap(row => row.belowKW === undefined ? [] : [row.belowKW])
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
    expect(REPORT_RULE.at(-1)).toEqual({ smoke: 'black', flames: 'whole' })
    expect(new Set(REPORT_RULE.map(row => row.smoke))).toEqual(new Set(SMOKE))
    expect(new Set(REPORT_RULE.map(row => row.flames))).toEqual(new Set(FLAMES))
    // A fire that is held, out or burnt out is told by its stage whatever its last heat release was.
    for (const stage of ['held', 'out', 'burnt out'] as const) expect(seenOf({ stage, nowKW: 20_000 }).flames).toBe('none')
  })

  test('every stage of the law has one word, and a report is words only', () => {
    expect(Object.keys(STAGE_WORD)).toEqual([...STAGES])
    // The one word more is for a call where nothing burns.
    expect(new Set([...Object.values(STAGE_WORD), SEEN_NOTHING.stage])).toEqual(new Set(REPORTED_STAGES))
    for (const word of REPORTED_STAGES) expect(word).toMatch(/^[a-z ]+$/)
    for (const stage of STAGES) for (const nowKW of [0, 10, 300, 4_000, 12_000, 25_000, 60_000]) {
      const seen = seenOf({ stage, nowKW })
      expect(Object.keys(seen)).toEqual(['smoke', 'flames', 'stage'])
      expect(JSON.stringify(seen)).not.toMatch(/\d/)
    }
    expect(REPORTED_STAGES.filter(saysOver)).toEqual(['out', 'burnt', 'nothing found'])
  })
})
