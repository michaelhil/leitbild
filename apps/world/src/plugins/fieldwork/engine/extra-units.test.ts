import { describe, expect, test } from 'bun:test'
import { fieldworkConfigSchema } from '../../../engines/dispatch/laws/config-validation.ts'
import { advance, append, at, config, configOf, emptyState, engineScene, newTask, newUnit, refusalOf, run, runAll, send, start, taskOf, templates, types, unitOf } from '../fixtures/engine-harness.ts'
import { engineSceneWith, openScene, taskItem, unitItem, lonLat } from '../fixtures/scene-harness.ts'
import { fieldworkCommandIds, fieldworkQueryIds } from '../capabilities.ts'
import type { Situation, UnitOptions } from '../../../engines/dispatch/laws/situation/schema.ts'
import { freeInS } from '../../../engines/dispatch/laws/engine/estimates.ts'
import { emptyEngineState, type EngineState } from '../../../engines/dispatch/laws/engine/model.ts'
import { isStandingBy } from '../../../engines/dispatch/laws/engine/rules.ts'

/**
 * `extra-units`, a setting of a kind of call: units the call does not need
 * may be sent to it. Such a unit drives there and stands by, on task with no
 * end, until the call is closed or the unit is ordered elsewhere. It counts
 * towards nothing: coverage and the work of the needed units are as before.
 */

/** The engine fixture with every kind of call taking extra units. */
const extraConfig = fieldworkConfigSchema.parse({ ...config, taskTemplates: config.taskTemplates.map(template => ({ ...template, 'extra-units': true })) })
const emptyExtra = (): EngineState => emptyEngineState({ config: extraConfig, sides: [], timeMs: start })

/** Three units of the type the pair call needs two of, one of a type it does not need, a pair call and a call that needs nothing. */
const field = async (state: EngineState): Promise<EngineState> => runAll(state, [
  newUnit('g1', types.pairServer, at(0)),
  newUnit('g2', types.pairServer, at(0)),
  newUnit('g3', types.pairServer, at(0)),
  newUnit('h1', types.payloadServer, at(0)),
  newTask('pair', templates.pair, at(0.004)),
  newTask('other', templates.pair, at(0.008)),
  newTask('report', templates.report, at(0.006)),
])

const minutes = (count: number): number => start + count * 60_000

describe('Fieldwork extra units', () => {
  test('without the setting, a unit a call does not need is refused, and so is every unit for a call that needs none', async () => {
    const state = await field(emptyState())
    expect((await refusalOf(state, send(['h1'], { taskId: 'pair' }))).code).toBe('requirement_unmet')
    expect((await refusalOf(state, send(['g1', 'g2', 'g3'], { taskId: 'pair' }))).code).toBe('requirement_covered')
    expect((await refusalOf(state, send(['g1'], { taskId: 'report' }))).reason).toBe('requirement_unmet: G1 provides nothing REPORT needs')
  })

  test('a scene sets it on a kind of call, and it is a yes or a no', () => {
    const scene = { ...engineScene, arranged: { ...engineScene.arranged, types: { ...engineScene.arranged.types, [templates.pair]: { ...engineScene.arranged.types![templates.pair]!, set: { ...engineScene.arranged.types![templates.pair]!.set, 'extra-units': true } } } } }
    const read = configOf(scene)
    expect(read.taskTemplates.map(template => [template.id, template['extra-units']]).filter(([, extra]) => extra !== undefined)).toEqual([[templates.pair, true]])
    expect(config.taskTemplates.every(template => !('extra-units' in template))).toBe(true)
    expect(fieldworkConfigSchema.safeParse({ taskTemplates: [{ id: 'job', label: 'Job', icon: 'flag', 'extra-units': 'yes' }] }).success).toBe(false)
  })

  test('a unit of a type the call does not need is sent, stands by there and counts towards nothing', async () => {
    let state = await run(await field(emptyExtra()), send(['h1'], { taskId: 'pair' }))
    expect(unitOf(state, 'h1')).toMatchObject({ taskId: 'pair', phase: 'en-route' })
    state = await advance(state, minutes(30))
    const unit = unitOf(state, 'h1')
    expect(unit).toMatchObject({ taskId: 'pair', phase: 'on-task' })
    expect(unit.phaseDueMs).toBeUndefined()
    expect(isStandingBy(unit)).toBe(true)
    expect(freeInS(state, unit)).toBeUndefined()
    expect(taskOf(state, 'pair').closedAtMs).toBeUndefined()
    expect(taskOf(state, 'pair').coverage.requirements).toEqual([{ provides: 'guard', count: 2, enRoute: 0, onTask: 0, completed: 0 }])
    expect(taskOf(state, 'pair').served).toEqual({})
  })

  test('a call that needs nothing takes every unit, and each stays until the call is closed', async () => {
    let state = await run(await field(emptyExtra()), send(['g1', 'h1'], { taskId: 'report' }))
    state = await advance(state, minutes(600))
    expect(['g1', 'h1'].map(id => [unitOf(state, id).phase, unitOf(state, id).taskId, unitOf(state, id).phaseDueMs])).toEqual([['on-task', 'report', undefined], ['on-task', 'report', undefined]])
    expect(taskOf(state, 'report').closedAtMs).toBeUndefined()
    state = await run(state, { kind: 'task.close', taskId: 'report', reason: 'Done' })
    expect(['g1', 'h1'].map(id => [unitOf(state, id).phase, unitOf(state, id).taskId])).toEqual([['available', undefined], ['available', undefined]])
  })

  test('more units than the call needs: those needed work and finish as before, the one too many stands by until the call closes itself', async () => {
    let state = await run(await field(emptyExtra()), send(['g1', 'g2', 'g3'], { taskId: 'pair' }))
    // All three arrive together; the first two by id take the work.
    const arrival = unitOf(state, 'g1').leg!.durationMs
    state = await advance(state, start + Math.ceil(arrival) + 1_000)
    expect(['g1', 'g2', 'g3'].map(id => unitOf(state, id).phase)).toEqual(['on-task', 'on-task', 'on-task'])
    expect(['g1', 'g2', 'g3'].map(id => isStandingBy(unitOf(state, id)))).toEqual([false, false, true])
    expect(taskOf(state, 'pair').closedAtMs).toBeUndefined()
    state = await advance(state, minutes(30))
    expect(taskOf(state, 'pair')).toMatchObject({ served: { guard: 2 } })
    expect(taskOf(state, 'pair').closedAtMs).toBeDefined()
    expect(unitOf(state, 'g3').taskId).toBeUndefined()
  })

  test('a unit standing by is ordered elsewhere at once, and no work returns to the call it leaves', async () => {
    let state = await run(await field(emptyExtra()), send(['h1'], { taskId: 'report' }))
    state = await advance(state, minutes(30))
    state = await run(state, send(['h1'], { taskId: 'other' }, 'report'))
    expect(unitOf(state, 'h1')).toMatchObject({ taskId: 'other', lastAction: { verb: 'divert' } })
    expect(taskOf(state, 'report').alerts).toEqual([])
    // A unit that works on a call is still not taken off it after arrival.
    state = await run(state, send(['g1'], { taskId: 'pair' }))
    state = await advance(state, state.timeMs + Math.ceil(unitOf(state, 'g1').leg!.durationMs) + 1_000)
    expect(isStandingBy(unitOf(state, 'g1'))).toBe(false)
    expect((await refusalOf(state, send(['g1'], { taskId: 'other' }, 'pair'))).code).toBe('divert_after_arrival')
  })

  test('work that comes up is taken by a unit standing by: its time on task starts then', async () => {
    let state = await run(await field(emptyExtra()), send(['g1', 'g2', 'g3'], { taskId: 'pair' }))
    state = await advance(state, start + Math.ceil(unitOf(state, 'g1').leg!.durationMs) + 1_000)
    state = await run(state, { kind: 'recall', unitId: 'g1' })
    const taken = unitOf(state, 'g3')
    expect(isStandingBy(taken)).toBe(false)
    expect(taken.phaseDueMs).toBe(state.timeMs + 4_000)
    state = await advance(state, minutes(30))
    expect(taskOf(state, 'pair').closedAtMs).toBeDefined()
  })

  test('a stop behind a busy unit\'s plan is taken too', async () => {
    let state = await run(await field(emptyExtra()), send(['g1'], { taskId: 'pair' }))
    state = await run(state, append('g1', { taskId: 'report' }))
    expect(unitOf(state, 'g1').orders.map(step => step.state)).toEqual(['active', 'queued'])
  })
})

describe('Fieldwork extra units in a running scene', () => {
  const scene = engineSceneWith(
    { ...unitItem('h1', 'hauler', lonLat(0)), ...unitItem('g1', 'guard', lonLat(0)), ...taskItem('n1', 'note', lonLat(0.004)), ...taskItem('n2', 'note', lonLat(0.008)) },
    { types: { ...engineScene.arranged.types, note: { ...engineScene.arranged.types!.note!, set: { ...engineScene.arranged.types!.note!.set, 'extra-units': true } } } },
  )

  test('the desk sends a unit, sees it at the call with no end time, may send it on, and a saved scene opens again with it standing by', async () => {
    const open = await openScene({ scene })
    expect((await open.invoke(fieldworkCommandIds.order, { units: ['h1'], stops: [{ taskId: 'n1' }] })).ok).toBe(true)
    open.forward(3_600_000)
    await open.settle()
    expect(open.unit('h1')).toMatchObject({ phase: 'on-task', taskId: 'n1' })
    expect(open.unit('h1').phaseDueMs).toBeUndefined()
    const situation = await open.query<Situation>(fieldworkQueryIds.situation, {})
    expect(situation.units.find(unit => unit.id === 'h1')).toMatchObject({ phase: 'on-task', phaseDueInS: null })
    const options = await open.query<UnitOptions>(fieldworkQueryIds.unitOptions, { unitId: 'h1' })
    expect(options.busy).toMatchObject({ taskId: 'n1', freeInS: null })
    expect(options.targets.find(entry => 'taskId' in entry.target && entry.target.taskId === 'n2')).toMatchObject({ canReplace: true })

    const restored = await openScene({ scene, restore: { snapshot: open.scene.snapshot(), runtimeState: open.runtimeState() } })
    expect(restored.unit('h1')).toMatchObject({ phase: 'on-task', taskId: 'n1' })
    expect((await restored.invoke(fieldworkCommandIds.order, { units: ['h1'], stops: [{ taskId: 'n2' }], when: 'now', drops: 'n1' })).ok).toBe(true)
    expect(restored.unit('h1')).toMatchObject({ taskId: 'n2' })
    await restored.close()
    await open.close()
  })
})
