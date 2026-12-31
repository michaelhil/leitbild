import type { Settings } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { fieldworkCommandIds, fieldworkQueryIds } from './capabilities.ts'
import { fieldworkConfigSchema } from '../../engines/dispatch/laws/config-validation.ts'
import { advance, at, config, configOf, engineScene, newTask, run, start, taskOf } from './fixtures/engine-harness.ts'
import { engineSceneWith, lonLat, openScene, operator, taskItem, unitItem } from './fixtures/scene-harness.ts'
import { emptyEngineState } from '../../engines/dispatch/laws/engine/model.ts'
import { fieldworkRuntimeId } from '../../engines/dispatch/laws/ids.ts'
import type { Situation } from '../../engines/dispatch/laws/situation/schema.ts'

/**
 * `scriptedAdvice`, a condition of the scene, with `advice` on a kind of
 * call: the desk suggests nothing itself and shows the scene's advice for a
 * call from so long after the call came in. The call's record keeps when the
 * scene said it, when the desk first showed it to a person, and what the
 * person then sent.
 */

const text = 'Send two guards'
const types = engineScene.arranged.types!
const kinds = (advice: Settings[string]) => ({ ...types, watch: { ...types.watch!, set: { ...types.watch!.set, advice } } })
const parts = {
  ...unitItem('g1', 'guard', lonLat(0)), ...unitItem('g2', 'guard', lonLat(0)), ...unitItem('g3', 'guard', lonLat(0)),
  ...taskItem('w1', 'watch', lonLat(0.004)), ...taskItem('n1', 'note', lonLat(0.006)),
}
const on = { ...engineScene.arranged.conditions, scriptedAdvice: true }
const advised = engineSceneWith(parts, { conditions: on, types: kinds({ text, after: 120, units: [{ type: 'guard', count: 2 }] }) })
const wordsOnly = engineSceneWith(parts, { conditions: on, types: kinds({ text, after: 0 }) })
const notShown = engineSceneWith(parts, { types: kinds({ text, after: 0, units: [{ type: 'guard', count: 2 }] }) })

const situationOf = async (open: Awaited<ReturnType<typeof openScene>>): Promise<Situation> => await open.query<Situation>(fieldworkQueryIds.situation, {})
const callOf = (situation: Situation, id: string) => situation.calls.find(call => call.id === id)!
const order = (unit: string) => ({ units: [unit], stops: [{ taskId: 'w1' }] })

describe('Fieldwork scripted advice', () => {
  test('a scene sets it as a condition and states the advice on a kind of call; no scene has either unless it says so', () => {
    const made = configOf(advised)
    expect(made.scriptedAdvice).toBe(true)
    expect(made.taskTemplates.find(template => template.id === 'watch')!.advice).toEqual({ text, after: 120, units: [{ type: 'guard', count: 2 }] })
    expect('scriptedAdvice' in config).toBe(false)
    expect(config.taskTemplates.some(template => 'advice' in template)).toBe(false)
    expect(fieldworkConfigSchema.safeParse({ ...config, scriptedAdvice: 'yes' }).success).toBe(false)
    const withAdvice = (advice: object) => fieldworkConfigSchema.safeParse({ ...config, taskTemplates: config.taskTemplates.map(template => ({ ...template, advice })) }).success
    expect(withAdvice({ text, after: 0 })).toBe(true)
    expect(withAdvice({ text: ' ', after: 0 })).toBe(false)
    expect(withAdvice({ text })).toBe(false)
    expect(withAdvice({ text, after: -1 })).toBe(false)
    expect(withAdvice({ text, after: 0, units: [] })).toBe(false)
    expect(withAdvice({ text, after: 0, units: [{ type: 'guard', count: 0 }] })).toBe(false)
  })

  test('the scene says the advice so long after the call came in, to the second, however far the clock is moved at once', async () => {
    const made = configOf(advised)
    let state = await run(emptyEngineState({ config: made, sides: [], timeMs: start }), newTask('w1', 'watch', at(0.004)))
    expect(taskOf(state, 'w1').advice).toBeUndefined()
    state = await advance(state, start + 119_000)
    expect(taskOf(state, 'w1').advice).toBeUndefined()
    state = await advance(state, start + 3_600_000)
    expect(taskOf(state, 'w1').advice).toEqual({ saidAtMs: start + 120_000 })
  })

  test('the desk reads it once said, reports the first time a person saw it, and the record says what was then sent', async () => {
    const open = await openScene({ scene: advised })
    const came = open.task('w1').createdAtMs
    expect((await situationOf(open)).features.scriptedAdvice).toBe(true)
    expect('advice' in callOf(await situationOf(open), 'w1')).toBe(false)
    expect(await open.refusal(fieldworkCommandIds.adviceShown, { taskId: 'w1' })).toEqual({ code: 'no_advice', reason: 'no_advice: W1 has no advice to show' })

    open.forward(120_000)
    await open.settle()
    expect(open.task('w1').advice).toEqual({ saidAtMs: came + 120_000 })
    expect(callOf(await situationOf(open), 'w1').advice).toEqual({ text, shown: false })
    // A kind of call without advice never has any.
    expect('advice' in callOf(await situationOf(open), 'n1')).toBe(false)
    expect((await open.refusal(fieldworkCommandIds.adviceShown, { taskId: 'n1' })).code).toBe('no_advice')

    open.forward(10_000)
    // Only the desk says what a person saw: an AI agent's word for it is refused.
    const agent = { ...operator, id: 'actor:agent' as typeof operator.id, role: 'ai_agent' as const }
    expect((await open.refusal(fieldworkCommandIds.adviceShown, { taskId: 'w1' }, agent)).code).toBe('command_not_accepted')
    expect((await open.invoke(fieldworkCommandIds.adviceShown, { taskId: 'w1' })).ok).toBe(true)
    expect(open.task('w1').advice).toEqual({ saidAtMs: came + 120_000, shownAtMs: came + 130_000 })
    expect(callOf(await situationOf(open), 'w1').advice).toEqual({ text, shown: true })
    // Shown again: the record keeps the first time.
    open.forward(5_000)
    expect((await open.invoke(fieldworkCommandIds.adviceShown, { taskId: 'w1' })).ok).toBe(true)
    expect(open.task('w1').advice).toEqual({ saidAtMs: came + 120_000, shownAtMs: came + 130_000 })

    // One of the two it proposes, then the other: the first order's time stays, the last says how it ended.
    expect((await open.invoke(fieldworkCommandIds.order, order('g1'))).ok).toBe(true)
    expect(open.task('w1').advice).toEqual({ saidAtMs: came + 120_000, shownAtMs: came + 130_000, orderedAtMs: came + 135_000, sent: { guard: 1 }, followed: false })
    open.forward(5_000)
    expect((await open.invoke(fieldworkCommandIds.order, order('g2'))).ok).toBe(true)
    expect(open.task('w1').advice).toEqual({ saidAtMs: came + 120_000, shownAtMs: came + 130_000, orderedAtMs: came + 135_000, sent: { guard: 2 }, followed: true })

    // A saved scene opens again with the record as it was.
    const checkpoint = await open.scene.checkpointForCopy()
    const restored = await openScene({ scene: advised, restore: { snapshot: checkpoint.snapshot, runtimeState: checkpoint.runtimeStates[fieldworkRuntimeId] } })
    expect(restored.task('w1').advice).toMatchObject({ shownAtMs: came + 130_000, followed: true })
    await restored.close()
    await open.close()
  })

  test('an order before the advice was shown is not held against it, and a closed call takes no report', async () => {
    const open = await openScene({ scene: advised })
    open.forward(120_000)
    await open.settle()
    expect((await open.invoke(fieldworkCommandIds.order, order('g1'))).ok).toBe(true)
    expect(open.task('w1').advice).toEqual({ saidAtMs: open.task('w1').createdAtMs + 120_000 })
    expect((await open.invoke(fieldworkCommandIds.taskClose, { taskId: 'w1' })).ok).toBe(true)
    expect((await open.refusal(fieldworkCommandIds.adviceShown, { taskId: 'w1' })).code).toBe('task_closed')
    await open.close()
  })

  test('advice that names no units is said as the call comes in, and the record says what was sent but not whether that follows it', async () => {
    const open = await openScene({ scene: wordsOnly })
    await open.settle()
    expect(callOf(await situationOf(open), 'w1').advice).toEqual({ text, shown: false })
    expect((await open.invoke(fieldworkCommandIds.adviceShown, { taskId: 'w1' })).ok).toBe(true)
    expect((await open.invoke(fieldworkCommandIds.order, order('g1'))).ok).toBe(true)
    const said = open.task('w1').advice!
    expect(said.sent).toEqual({ guard: 1 })
    expect('followed' in said).toBe(false)
    await open.close()
  })

  test('where the scene does not show scripted advice, none is said and the desk suggests as before', async () => {
    const open = await openScene({ scene: notShown })
    open.forward(600_000)
    await open.settle()
    expect(open.task('w1').advice).toBeUndefined()
    const situation = await situationOf(open)
    expect('scriptedAdvice' in situation.features).toBe(false)
    expect('advice' in callOf(situation, 'w1')).toBe(false)
    expect((await open.refusal(fieldworkCommandIds.adviceShown, { taskId: 'w1' })).code).toBe('no_advice')
    await open.close()
  })
})
