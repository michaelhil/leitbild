import { expect, test } from 'bun:test'
import { projectTimelineProgress } from '../src/core/model/timeline-progress.ts'
import { sceneTimelineProgressStateSchema } from '../src/core/model/compiled-scene.ts'
import { dueSceneTimelineCues } from '../src/core/simulation-runs/timeline-runner.ts'

test('journal interrupted after dispatch preserves uncertainty and never readmits the cue', () => {
  const admission = projectTimelineProgress(undefined, { type: 'scene.cue.started', cueId: 'once', actionCount: 3, at: '2026-01-01T00:00:00Z' })
  const dispatched = projectTimelineProgress(admission, { type: 'scene.cue.action', cueId: 'once', actionIndex: 0, outcome: 'unknown' })
  const retained = sceneTimelineProgressStateSchema.parse(JSON.parse(JSON.stringify(dispatched)))
  expect(retained.executions?.[0]).toEqual({ cueId: 'once', status: 'admitted', actions: ['unknown', 'not_attempted', 'not_attempted'] })
  expect(() => projectTimelineProgress(retained, { type: 'scene.cue.finished', cueId: 'once', outcome: 'complete' })).toThrow('every action accepted')
  expect(dueSceneTimelineCues({ timeline: { cues: [{ id: 'once', at: { kind: 'after_scene_start', seconds: 0 }, actions: [] }] }, state: { preparedId: 'example', timeline: retained }, nowMs: Date.parse('2026-01-01T01:00:00Z') })).toEqual([])
  // Current timeline-only retained artifacts retain their original shape; no invented success ledger.
  expect(sceneTimelineProgressStateSchema.parse({ startedAt: '2026-01-01T00:00:00Z', firedCueIds: ['old'] }).executions).toBeUndefined()
})
