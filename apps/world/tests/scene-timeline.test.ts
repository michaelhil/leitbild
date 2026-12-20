import { describe,expect,test } from 'bun:test'
import type { IsoTimestamp } from '../src/core/model/index.ts'
import { compiledSceneSchema } from '../src/core/model/index.ts'
import { dueSceneTimelineCues } from '../src/core/simulation-runs/timeline-runner.ts'
import { responseScene } from './fixtures/scenes.ts'

describe('scene timeline model', () => {
  test('validates timed scene cues and declarative actions', () => {
    const parsed = compiledSceneSchema.parse(responseScene)

    expect(parsed.packs).toEqual(['fixture', 'weather'])
    expect(parsed.initialObjects.some(object => object.id === 'task:charlie')).toBe(true)
    expect(parsed.timeline?.cues.map(cue => cue.id)).toContain('task-delta-created')
    expect(parsed.timeline?.cues.some(cue =>
      cue.actions.some(action => action.type === 'show_guidance'))).toBe(true)
    expect(parsed.timeline?.cues.some(cue =>
      cue.actions.some(action => action.type === 'invoke_capability' && action.capabilityId === 'world.fixture.create-item'))).toBe(true)
    expect(parsed.timeline?.cues.some(cue =>
      cue.actions.some(action => action.type === 'invoke_capability' && action.capabilityId === 'world.object.delete'))).toBe(true)
  })

  test('rejects duplicate scene timeline cue ids', () => {
    expect(() => compiledSceneSchema.parse({
      ...responseScene,
      timeline: {
        cues: [
          responseScene.timeline?.cues[0],
          responseScene.timeline?.cues[0],
        ],
      },
    })).toThrow('duplicate scene timeline cue id')
  })

  test('computes due timeline cues from scene start and fired cue ids', () => {
    const timeline = responseScene.timeline
    if (!timeline) throw new Error('scene missing timeline')
    const startedAt = '2026-01-01T09:00:00.000Z' as IsoTimestamp
    const dueAtThreeMinutes = dueSceneTimelineCues({
      timeline,
      state: {
        preparedId: responseScene.id,
        timeline: {
          startedAt,
          firedCueIds: ['scene-started'],
        },
      },
      nowMs: Date.parse(startedAt) + 180_000,
    })

    expect(dueAtThreeMinutes.map(cue => cue.id)).toEqual([
      'task-bravo-raised',
      'task-delta-created',
      'task-delta-raised',
    ])
  })
})
