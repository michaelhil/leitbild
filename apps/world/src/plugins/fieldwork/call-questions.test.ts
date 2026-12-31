import { describe, expect, test } from 'bun:test'
import type { z } from 'zod'
import { fieldworkCommandIds, fieldworkQueryIds } from './capabilities.ts'
import type { configurationOutputSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { fieldworkConfigSchema } from '../../engines/dispatch/laws/config-validation.ts'
import { advance, at, config, configOf, engineScene, newTask, refusalOf, run, start, taskOf } from './fixtures/engine-harness.ts'
import { engineSceneWith, lonLat, openScene, taskItem, unitItem } from './fixtures/scene-harness.ts'
import { emptyEngineState } from '../../engines/dispatch/laws/engine/model.ts'
import { refusalCode } from '../../engines/dispatch/laws/refusal.ts'
import type { Situation } from '../../engines/dispatch/laws/situation/schema.ts'

type Configuration = z.output<typeof configurationOutputSchema>

/**
 * `questions`, a setting of a kind of call: a short list the person at the
 * desk may ask from, each once. The scene's answer shows on the call so long
 * after the asking. The call's record keeps who asked what and when, and
 * when the answer came.
 */

const questions = [
  { id: 'where', text: 'Where exactly?', answer: 'Behind the store', delay: 30 },
  { id: 'who', text: 'Who is there?', answer: 'Two people', delay: 0 },
]
const types = engineScene.arranged.types!
const scene = engineSceneWith(
  { ...unitItem('g1', 'guard', lonLat(0)), ...taskItem('n1', 'note', lonLat(0.004)), ...taskItem('w1', 'watch', lonLat(0.006)) },
  { types: { ...types, note: { ...types.note!, set: { ...types.note!.set, questions } } } },
)
const made = configOf(scene)
const ask = (question: string, taskId = 'n1') => ({ kind: 'question.ask' as const, taskId, question })
const iso = (ms: number): string => new Date(ms).toISOString()
const rowOf = async (open: Awaited<ReturnType<typeof openScene>>, id: string) =>
  (await open.query<Situation>(fieldworkQueryIds.situation, {})).calls.find(call => call.id === id)!

describe('Fieldwork questions on a call', () => {
  test('a scene states them on a kind of call, one to eight, each with its own id; no kind has any unless it says so', () => {
    expect(made.taskTemplates.find(template => template.id === 'note')!.questions).toEqual(questions)
    expect(config.taskTemplates.some(template => 'questions' in template)).toBe(false)
    const parsed = (list: ReadonlyArray<object>) => fieldworkConfigSchema.safeParse({ ...config, taskTemplates: config.taskTemplates.map(template => template.id === 'note' ? { ...template, questions: list } : template) })
    expect(parsed(questions).success).toBe(true)
    expect(parsed([]).success).toBe(false)
    expect(parsed(Array.from({ length: 9 }, (_, index) => ({ ...questions[0]!, id: `q${index}` }))).success).toBe(false)
    expect(parsed([{ id: 'where', text: 'Where exactly?', delay: 30 }]).success).toBe(false)
    expect(parsed([{ ...questions[0]!, delay: -1 }]).success).toBe(false)
    const repeated = parsed([questions[0]!, { ...questions[1]!, id: 'where' }])
    const note = config.taskTemplates.findIndex(template => template.id === 'note')
    expect(repeated.success ? [] : repeated.error.issues.map(issue => [refusalCode(issue.message), issue.path])).toEqual([['duplicate_id', ['taskTemplates', note, 'questions', 1, 'id']]])
  })

  test('a question is asked once; its answer comes so long after, to the second, however far the clock is moved at once', async () => {
    let state = await run(emptyEngineState({ config: made, sides: [], timeMs: start }), newTask('n1', 'note', at(0.004)))
    expect(taskOf(state, 'n1').asked).toBeUndefined()
    state = await advance(state, start + 60_000)
    state = await run(state, ask('where'))
    expect(taskOf(state, 'n1').asked).toEqual([{ question: 'where', askedAtMs: start + 60_000, dueMs: start + 90_000, by: 'Controller' }])
    expect(await refusalOf(state, ask('where'))).toEqual({ code: 'already_asked', reason: 'already_asked: That was already asked on N1' })
    expect(await refusalOf(state, ask('why'))).toEqual({ code: 'unknown_question', reason: 'unknown_question: N1 has no question "why"' })
    state = await advance(state, start + 89_000)
    expect(taskOf(state, 'n1').asked![0]!.answeredAtMs).toBeUndefined()
    state = await advance(state, start + 3_600_000)
    expect(taskOf(state, 'n1').asked).toEqual([{ question: 'where', askedAtMs: start + 60_000, dueMs: start + 90_000, answeredAtMs: start + 90_000, by: 'Controller' }])
    // One with no delay is answered as it is asked.
    state = await run(state, ask('who'))
    expect(taskOf(state, 'n1').asked![1]).toEqual({ question: 'who', askedAtMs: start + 3_600_000, dueMs: start + 3_600_000, answeredAtMs: start + 3_600_000, by: 'Controller' })
  })

  test('the configuration is read out as before where a scene states neither questions nor advice, and without the answers and the advice where it does', async () => {
    const configurationOf = async (written: typeof scene) => {
      const open = await openScene({ scene: written })
      const read = await open.query<Configuration>(fieldworkQueryIds.configuration, {})
      await open.close()
      return read.config
    }
    const plain = engineSceneWith({ ...taskItem('n1', 'note', lonLat(0.004)) })
    expect(await configurationOf(plain)).toEqual(configOf(plain))
    const advised = engineSceneWith({ ...taskItem('n1', 'note', lonLat(0.004)) }, { types: { ...types, note: { ...types.note!, set: { ...types.note!.set, questions, advice: { text: 'Send two guards', after: 0 } } } } })
    const note = (await configurationOf(advised)).taskTemplates.find(template => template.id === 'note')!
    expect(note.questions).toEqual([{ id: 'where', text: 'Where exactly?', delay: 30 }, { id: 'who', text: 'Who is there?', delay: 0 }])
    expect('advice' in note).toBe(false)
  })

  test('a kind of call without questions takes none, and neither does a closed call, whose open question stays unanswered', async () => {
    let state = await run(emptyEngineState({ config: made, sides: [], timeMs: start }), newTask('n1', 'note', at(0.004)))
    state = await run(state, newTask('w1', 'watch', at(0.006)))
    expect((await refusalOf(state, ask('where', 'w1'))).code).toBe('unknown_question')
    state = await run(state, ask('where'))
    state = await run(state, { kind: 'task.close', taskId: 'n1' })
    expect((await refusalOf(state, ask('who'))).code).toBe('task_closed')
    state = await advance(state, start + 600_000)
    expect(taskOf(state, 'n1').asked![0]!.answeredAtMs).toBeUndefined()
  })

  test('the desk lists a call\'s questions, asks one, and reads the answer with its scene time once it has come', async () => {
    const open = await openScene({ scene })
    const came = open.task('n1').createdAtMs
    expect((await rowOf(open, 'n1')).questions).toEqual([{ id: 'where', text: 'Where exactly?' }, { id: 'who', text: 'Who is there?' }])
    expect('questions' in await rowOf(open, 'w1')).toBe(false)

    open.forward(10_000)
    expect((await open.invoke(fieldworkCommandIds.ask, { taskId: 'n1', question: 'where' })).ok).toBe(true)
    expect(open.task('n1').asked).toMatchObject([{ question: 'where', askedAtMs: came + 10_000, dueMs: came + 40_000 }])
    expect((await rowOf(open, 'n1')).questions![0]).toEqual({ id: 'where', text: 'Where exactly?', askedAt: iso(came + 10_000) })
    expect(await open.refusal(fieldworkCommandIds.ask, { taskId: 'n1', question: 'where' })).toEqual({ code: 'already_asked', reason: 'already_asked: That was already asked on N1' })
    expect((await open.refusal(fieldworkCommandIds.ask, { taskId: 'w1', question: 'where' })).code).toBe('unknown_question')

    open.forward(30_000)
    await open.settle()
    expect(open.task('n1').asked).toMatchObject([{ question: 'where', answeredAtMs: came + 40_000 }])
    expect((await rowOf(open, 'n1')).questions).toEqual([
      { id: 'where', text: 'Where exactly?', askedAt: iso(came + 10_000), answer: { text: 'Behind the store', at: iso(came + 40_000) } },
      { id: 'who', text: 'Who is there?' },
    ])

    // What the desk can read of the other question says nothing of its answer: not the call's record, not the configuration.
    const read = JSON.stringify([open.scene.snapshot(), await open.query<Situation>(fieldworkQueryIds.situation, {}), await open.query<Configuration>(fieldworkQueryIds.configuration, {})])
    expect(read).toContain('Who is there?')
    expect(read).not.toContain('Two people')

    // A saved scene opens again with what was asked and answered.
    const restored = await openScene({ scene, restore: { snapshot: open.scene.snapshot(), runtimeState: open.runtimeState() } })
    expect(restored.task('n1').asked).toMatchObject([{ question: 'where', answeredAtMs: came + 40_000 }])
    await restored.close()
    await open.close()
  })
})
