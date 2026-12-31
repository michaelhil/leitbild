import { describe, expect, test } from 'bun:test'
import { fieldworkCommandIds, fieldworkQueryIds } from './capabilities.ts'
import { fieldworkConfigSchema } from '../../engines/dispatch/laws/config-validation.ts'
import { config, configOf, engineScene } from './fixtures/engine-harness.ts'
import { engineSceneWith, lonLat, openScene, taskItem, unitItem } from './fixtures/scene-harness.ts'
import type { Situation, UnitOptions } from '../../engines/dispatch/laws/situation/schema.ts'
import { fieldworkPluginView } from './ui-plugin.ts'

/**
 * `needsHidden`, a condition of the scene: the desk says nothing of what a
 * call needs or whether it is covered. The need still holds: orders are
 * judged by it and the record keeps it.
 */

const parts = {
  ...unitItem('g1', 'guard', lonLat(0)), ...unitItem('g2', 'guard', lonLat(0)), ...unitItem('g3', 'guard', lonLat(0)), ...unitItem('h1', 'hauler', lonLat(0)),
  ...taskItem('w1', 'watch', lonLat(0.004)), ...taskItem('w2', 'watch', lonLat(0.008)),
}
const hidden = engineSceneWith(parts, { conditions: { ...engineScene.arranged.conditions, needsHidden: true } })
const shown = engineSceneWith(parts)
const { presentObject } = fieldworkPluginView.presentation

describe('Fieldwork hidden needs', () => {
  test('a scene sets it as a condition, a yes or a no, and no scene has it unless it says so', () => {
    expect(configOf(hidden).needsHidden).toBe(true)
    expect('needsHidden' in config).toBe(false)
    expect(fieldworkConfigSchema.safeParse({ needsHidden: 'yes' }).success).toBe(false)
  })

  test('a refused order says only that the unit is not sent; the need still decides, and the record keeps it', async () => {
    const open = await openScene({ scene: hidden })
    expect(await open.refusal(fieldworkCommandIds.order, { units: ['h1'], stops: [{ taskId: 'w1' }] })).toEqual({ code: 'requirement_unmet', reason: 'requirement_unmet: H1 cannot be sent to W1' })
    expect((await open.invoke(fieldworkCommandIds.order, { units: ['g1', 'g2'], stops: [{ taskId: 'w1' }] })).ok).toBe(true)
    expect(await open.refusal(fieldworkCommandIds.order, { units: ['g3'], stops: [{ taskId: 'w1' }] })).toEqual({ code: 'requirement_covered', reason: 'requirement_covered: G3 cannot be sent to W1' })
    const options = await open.query<UnitOptions>(fieldworkQueryIds.unitOptions, { unitId: 'g3' })
    expect(options.refused.map(entry => [entry.label, entry.code, entry.text])).toEqual([['W1', 'requirement_covered', 'G3 cannot be sent to W1']])
    // The record keeps the need and its cover, and says that the desk hides them.
    expect(open.task('w1')).toMatchObject({ presentation: { needsHidden: true }, coverage: { requirements: [{ provides: 'guard', count: 2, enRoute: 2 }] } })
    const situation = await open.query<Situation>(fieldworkQueryIds.situation, {})
    expect(situation.features.needsHidden).toBe(true)
    expect(situation.calls.find(call => call.id === 'w1')!.needs).toHaveLength(1)
    await open.close()
  })

  test('a call that a unit\'s later stop will cover carries no warning of it for another unit, which it does where needs are shown', async () => {
    for (const [scene, warned] of [[shown, true], [hidden, false]] as const) {
      const open = await openScene({ scene })
      for (const id of ['g1', 'g2']) {
        expect((await open.invoke(fieldworkCommandIds.order, { units: [id], stops: [{ taskId: 'w1' }, { taskId: 'w2' }] })).ok).toBe(true)
      }
      const options = await open.query<UnitOptions>(fieldworkQueryIds.unitOptions, { unitId: 'g3' })
      const target = options.targets.find(entry => entry.label === 'W2')!
      expect('planned' in target).toBe(warned)
      await open.close()
    }
  })

  test('when a busy unit is free is not said: a unit that only stands by has no such time, so it would tell the needed one', async () => {
    for (const [scene, told] of [[shown, true], [hidden, false]] as const) {
      const open = await openScene({ scene })
      expect((await open.invoke(fieldworkCommandIds.order, { units: ['g1'], stops: [{ taskId: 'w1' }] })).ok).toBe(true)
      const { code, reason } = await open.refusal(fieldworkCommandIds.order, { units: ['g1'], stops: [{ taskId: 'w2' }] })
      expect([code, reason.includes('free in about')]).toEqual(['when_required', told])
      const options = await open.query<UnitOptions>(fieldworkQueryIds.unitOptions, { unitId: 'g1' })
      expect(options.busy).toMatchObject({ taskId: 'w1', freeInS: told ? expect.any(Number) : null })
      await open.close()
    }
  })

  test('the same refusals name the need where it is not hidden, and neither the record nor the situation says it is', async () => {
    const open = await openScene({ scene: shown })
    expect((await open.refusal(fieldworkCommandIds.order, { units: ['h1'], stops: [{ taskId: 'w1' }] })).reason).toBe('requirement_unmet: H1 provides nothing W1 needs')
    expect(open.task('w1').presentation).toEqual({ icon: 'eye', typeLabel: 'Watch' })
    expect('needsHidden' in (await open.query<Situation>(fieldworkQueryIds.situation, {})).features).toBe(false)
    await open.close()
  })

  test('the map shows a covered call as any open call where needs are hidden', async () => {
    const glanceOf = async (scene: typeof hidden) => {
      const open = await openScene({ scene })
      await open.invoke(fieldworkCommandIds.order, { units: ['g1', 'g2'], stops: [{ taskId: 'w1' }] })
      const objects = open.scene.snapshot().objects
      const presentation = presentObject(open.object('w1')!, { objects })
      await open.close()
      return { marker: presentation.mapMarker, glance: presentation.glance, pulse: presentation.status?.indicator }
    }
    expect(await glanceOf(shown)).toEqual({ marker: 'muted', glance: ['Watch', 'All needs covered'], pulse: undefined })
    expect(await glanceOf(hidden)).toEqual({ marker: undefined, glance: undefined, pulse: { shape: 'dot', pulse: true } })
  })
})
