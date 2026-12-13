import { describe, expect, test } from 'bun:test'
import { cases, referencePlant, targets, telemetryVariables } from '../scripts/process-plant/pwr-credibility.ts'

// The app shows a stored report of the hand-run credibility check (bun run process-plant:credibility, about two
// minutes). It must be the report of this model and these targets. Once the check stopped at a renamed valve, and the
// app showed the old report for three months.
const report = await Bun.file(new URL('../docs/assets/process-plant-pwr-credibility-summary.json', import.meta.url)).json()
const plant = referencePlant()

describe('the stored credibility report', () => {
  test('was made with this model; if not, run: bun run process-plant:credibility', () => {
    expect(report.modelDigest).toBe(plant.modelDigest)
  })

  test('judges today\'s targets by today\'s limits, and misses no gate', () => {
    expect(report.results.map((result: any) => [result.targetId, result.severity, result.acceptable])).toEqual(targets.map(target => [target.id, target.severity, target.acceptable]))
    expect(report.results.filter((result: any) => result.severity === 'gate' && !result.passed)).toEqual([])
  })

  test('reads and starts from variables the Plant has', () => {
    const known = new Set(plant.graph.variables.map(variable => String(variable.path)))
    const asked = [...telemetryVariables, ...cases.flatMap(entry => Object.keys(entry.initialState ?? {}))]
    expect(asked.filter(path => !known.has(path))).toEqual([])
  })
})
