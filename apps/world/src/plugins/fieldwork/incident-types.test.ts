import { describe, expect, test } from 'bun:test'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'
import { fieldworkCommandIds, fieldworkQueryIds } from './capabilities.ts'
import { fieldworkConfigSchema } from '../../engines/dispatch/laws/config-validation.ts'
import { advance, at, config, configOf, engineScene, newTask, newUnit, refusalOf, run, runAll, send, start, taskOf } from './fixtures/engine-harness.ts'
import { engineSceneWith, lonLat, openScene, taskItem, unitItem } from './fixtures/scene-harness.ts'
import { emptyEngineState, type EngineState } from '../../engines/dispatch/laws/engine/model.ts'
import { fieldworkRuntimeId } from '../../engines/dispatch/laws/ids.ts'
import { proposePackage } from '../../engines/dispatch/laws/recommend.ts'
import { refusalCode } from '../../engines/dispatch/laws/refusal.ts'
import type { PackageAnswer, Situation } from '../../engines/dispatch/laws/situation/schema.ts'
import { fieldworkPluginView } from './ui-plugin.ts'
import { openViewer } from '../../engines/dispatch/laws/viewer.ts'

/**
 * `incidentTypes`, a condition of the scene: the types a person at the desk
 * may give a call, each with the units the scene proposes for it. A call has
 * no type until one is picked; the record keeps every change. The package is
 * a proposal the desk can send in one step, never what the call needs.
 */

const incidentTypes = [
  { id: 'small', label: 'Small', package: [{ type: 'guard', count: 1 }] },
  { id: 'large', label: 'Large', package: [{ type: 'guard', count: 2 }, { type: 'hauler', count: 1 }] },
]
const types = engineScene.arranged.types!
/** Notes take every unit (`extra-units`), so a package may be sent to one whatever it needs. */
const open = { types: { ...types, note: { ...types.note!, set: { ...types.note!.set, 'extra-units': true } } } }
const typed = { conditions: { ...engineScene.arranged.conditions, incidentTypes }, ...open }
const parts = {
  ...unitItem('g1', 'guard', lonLat(0.03)), ...unitItem('g2', 'guard', lonLat(0.001)), ...unitItem('g3', 'guard', lonLat(0.002)), ...unitItem('h1', 'hauler', lonLat(0)),
  ...taskItem('n1', 'note', lonLat(0.004)), ...taskItem('n2', 'note', lonLat(0.008)),
}
const scene = engineSceneWith(parts, typed)
const untypedScene = engineSceneWith(parts, open)
const made = configOf(scene)
const direct = createDirectRoutingAdapter()
const setType = (type: string, taskId = 'n1') => ({ kind: 'incident.set' as const, taskId, type })
const packageFor = (state: EngineState, taskId = 'n1'): Promise<PackageAnswer> => proposePackage({ state, viewer: openViewer, taskId, routing: direct })
/** Three guards, the first far off, and a hauler; two notes. */
const field = async (): Promise<EngineState> => runAll(emptyEngineState({ config: made, sides: [], timeMs: start }), [
  newUnit('g1', 'guard', at(0.03)), newUnit('g2', 'guard', at(0.001)), newUnit('g3', 'guard', at(0.002)), newUnit('h1', 'hauler', at(0)),
  newTask('n1', 'note', at(0.004)), newTask('n2', 'note', at(0.008)),
])
const { presentObject } = fieldworkPluginView.presentation

describe('Fieldwork incident types', () => {
  test('a scene states them as a condition, each with its own id and a package of declared unit types; no scene has any unless it says so', () => {
    expect(made.incidentTypes).toEqual(incidentTypes)
    expect('incidentTypes' in config).toBe(false)
    const issues = (list: ReadonlyArray<object>) => {
      const parsed = fieldworkConfigSchema.safeParse({ ...config, incidentTypes: list })
      return parsed.success ? [] : parsed.error.issues.map(issue => JSON.stringify([issue.code === 'custom' ? refusalCode(issue.message) : issue.code, issue.path])).sort()
    }
    expect(issues(incidentTypes)).toEqual([])
    expect(issues([])).toHaveLength(1)
    expect(issues([{ id: 'small', label: 'Small', package: [] }])).toHaveLength(1)
    expect(issues([{ id: 'small', label: 'Small' }])).toHaveLength(1)
    // One order names at most ten units, and a package is sent as one.
    expect(fieldworkConfigSchema.safeParse({ ...config, incidentTypes: [{ id: 'huge', label: 'Huge', package: [{ type: 'guard', count: 6 }, { type: 'hauler', count: 5 }] }] }).success).toBe(false)
    expect(issues([incidentTypes[0]!, { ...incidentTypes[1]!, id: 'small' }])).toEqual(['["duplicate_id",["incidentTypes",1,"id"]]'])
    expect(issues([{ id: 'odd', label: 'Odd', package: [{ type: 'guard', count: 1 }, { type: 'glider', count: 1 }, { type: 'guard', count: 2 }] }]))
      .toEqual(['["duplicate_id",["incidentTypes",0,"package",2,"type"]]', '["unknown_unit_type",["incidentTypes",0,"package",1,"type"]]'])
  })

  test('a call has no type until a person gives it one; every change is kept with the old and the new type', async () => {
    let state = await field()
    expect(taskOf(state, 'n1').incident).toBeUndefined()
    expect(taskOf(state, 'n1').presentation).toEqual({ icon: 'message-square', typeLabel: 'Note', untyped: true })
    state = await advance(state, start + 60_000)
    state = await run(state, setType('small'))
    expect(taskOf(state, 'n1').incident).toEqual({ type: 'small', changes: [{ atMs: start + 60_000, to: 'small', by: 'Controller' }] })
    expect(taskOf(state, 'n1').presentation).toEqual({ icon: 'message-square', typeLabel: 'Small' })
    // The same type again is no change.
    state = await advance(state, start + 90_000)
    state = await run(state, setType('small'))
    expect(taskOf(state, 'n1').incident!.changes).toHaveLength(1)
    state = await run(state, setType('large'))
    expect(taskOf(state, 'n1').incident).toEqual({ type: 'large', changes: [{ atMs: start + 60_000, to: 'small', by: 'Controller' }, { atMs: start + 90_000, from: 'small', to: 'large', by: 'Controller' }] })
    expect(taskOf(state, 'n1').presentation.typeLabel).toBe('Large')
    expect(await refusalOf(state, setType('huge'))).toEqual({ code: 'unknown_incident_type', reason: 'unknown_incident_type: Incident type "huge" is not declared' })
    state = await run(state, { kind: 'task.close', taskId: 'n1' })
    expect((await refusalOf(state, setType('small'))).code).toBe('task_closed')
    // The type changes nothing of what the call needs.
    expect(taskOf(state, 'n1').coverage.requirements).toEqual([])
  })

  test('the package is picked from the nearest free units of each type, beyond those on the call, all or nothing', async () => {
    let state = await field()
    await expect(packageFor(state)).rejects.toThrow('no_incident_type: N1 has no incident type yet')
    state = await run(state, setType('large'))
    const first = await packageFor(state)
    expect(first).toMatchObject({ taskId: 'n1', type: { id: 'large', label: 'Large' }, order: { units: ['g3', 'g2', 'h1'], stops: [{ taskId: 'n1' }] }, refusal: null })
    expect(first.units.map(unit => unit.unitId)).toEqual(['g3', 'g2', 'h1'])
    // What is sent one by one counts: the package asks only for what is still missing.
    state = await run(state, send(['g2'], { taskId: 'n1' }))
    expect((await packageFor(state)).order).toEqual({ units: ['g3', 'h1'], stops: [{ taskId: 'n1' }] })
    state = await run(state, send(['g3', 'h1'], { taskId: 'n1' }))
    expect(await packageFor(state)).toMatchObject({ units: [], order: null, refusal: 'N1 already has the proposed units' })
    // The other call wants the same: one guard is left and no hauler, so nothing is sent and the answer names both.
    state = await run(state, setType('large', 'n2'))
    expect(await packageFor(state, 'n2')).toMatchObject({ units: [], order: null, refusal: 'Not free: 1 × Guard, 1 × Hauler' })
    state = await run(state, setType('small', 'n2'))
    expect((await packageFor(state, 'n2')).order).toEqual({ units: ['g1'], stops: [{ taskId: 'n2' }] })
  })

  test('a unit that holds the call as a later stop counts as sent, so the package asks for no other in its place', async () => {
    let state = await run(await field(), setType('small', 'n2'))
    state = await run(state, { kind: 'order', units: ['g2'], stops: [{ taskId: 'n1' }, { taskId: 'n2' }] })
    expect(await packageFor(state, 'n2')).toMatchObject({ order: null, refusal: 'N2 already has the proposed units' })
  })

  test('where the scene also hides what calls need, a package is sent whatever the call needs, and nothing said of it tells of the need', async () => {
    // Every kind of call takes extra units: a scene that hides needs and offers types is refused otherwise.
    const every = Object.fromEntries(Object.entries(types).map(([id, type]) => [id, config.taskTemplates.some(template => template.id === id) ? { ...type, set: { ...type.set, 'extra-units': true } } : type]))
    const desk = await openScene({ scene: engineSceneWith({ ...parts, ...taskItem('w1', 'watch', lonLat(0.005)) }, { types: every, conditions: { ...typed.conditions, needsHidden: true } }) })
    // The watch needs two guards: the small package sends fewer, the large one more than it needs and a type it does not.
    expect((await desk.invoke(fieldworkCommandIds.typeSet, { taskId: 'w1', type: 'small' })).ok).toBe(true)
    expect(desk.task('w1').presentation).toMatchObject({ typeLabel: 'Small', needsHidden: true })
    const small = await desk.query<PackageAnswer>(fieldworkQueryIds.package, { taskId: 'w1' })
    expect((await desk.invoke(fieldworkCommandIds.order, small.order)).ok).toBe(true)
    expect(await desk.query<PackageAnswer>(fieldworkQueryIds.package, { taskId: 'w1' })).toMatchObject({ order: null, refusal: 'W1 already has the proposed units' })
    expect((await desk.invoke(fieldworkCommandIds.typeSet, { taskId: 'w1', type: 'large' })).ok).toBe(true)
    const large = await desk.query<PackageAnswer>(fieldworkQueryIds.package, { taskId: 'w1' })
    expect(large.order!.units).toHaveLength(2)
    expect((await desk.invoke(fieldworkCommandIds.order, large.order)).ok).toBe(true)
    expect(desk.task('w1').coverage.requirements).toMatchObject([{ provides: 'guard', count: 2, enRoute: 2 }])
    await desk.close()
  })

  test('the desk reads the types, gives a call one, sends its package as one order, and the map shows no type until then', async () => {
    const desk = await openScene({ scene })
    const situation = async () => await desk.query<Situation>(fieldworkQueryIds.situation, {})
    expect((await situation()).features.incidentTypes).toEqual([
      { id: 'small', label: 'Small', package: [{ type: 'guard', label: 'Guard', count: 1 }] },
      { id: 'large', label: 'Large', package: [{ type: 'guard', label: 'Guard', count: 2 }, { type: 'hauler', label: 'Hauler', count: 1 }] },
    ])
    expect('incidentType' in (await situation()).calls.find(call => call.id === 'n1')!).toBe(false)
    const shown = () => presentObject(desk.object('n1')!, { objects: desk.scene.snapshot().objects }).summary
    expect(shown()).toBe('No type yet')

    expect((await desk.invoke(fieldworkCommandIds.typeSet, { taskId: 'n1', type: 'large' })).ok).toBe(true)
    expect((await situation()).calls.find(call => call.id === 'n1')!.incidentType).toBe('large')
    expect(shown()).toBe('Large')
    expect(await desk.refusal(fieldworkCommandIds.typeSet, { taskId: 'n1', type: 'huge' })).toEqual({ code: 'unknown_incident_type', reason: 'unknown_incident_type: Incident type "huge" is not declared' })

    const answer = await desk.query<PackageAnswer>(fieldworkQueryIds.package, { taskId: 'n1' })
    expect(answer.order).toEqual({ units: ['g3', 'g2', 'h1'], stops: [{ taskId: 'n1' }] })
    expect((await desk.invoke(fieldworkCommandIds.order, answer.order)).ok).toBe(true)
    expect(['g2', 'g3', 'h1'].map(id => desk.unit(id).taskId)).toEqual(['n1', 'n1', 'n1'])
    // The package is no need: the call's cover is as before.
    expect(desk.task('n1').coverage.requirements).toEqual([])

    // A saved scene opens again with the type and its changes.
    const checkpoint = await desk.scene.checkpointForCopy()
    const restored = await openScene({ scene, restore: { snapshot: checkpoint.snapshot, runtimeState: checkpoint.runtimeStates[fieldworkRuntimeId] } })
    expect(restored.task('n1').incident).toMatchObject({ type: 'large', changes: [{ to: 'large' }] })
    await restored.close()
    await desk.close()
  })

  test('a scene that states no incident types has none: calls show their kind, and no type can be given', async () => {
    const desk = await openScene({ scene: untypedScene })
    expect('incidentTypes' in (await desk.query<Situation>(fieldworkQueryIds.situation, {})).features).toBe(false)
    expect(desk.task('n1').presentation).toEqual({ icon: 'message-square', typeLabel: 'Note' })
    expect(presentObject(desk.object('n1')!, { objects: desk.scene.snapshot().objects }).summary).toBe('Note')
    expect((await desk.refusal(fieldworkCommandIds.typeSet, { taskId: 'n1', type: 'small' })).code).toBe('unknown_incident_type')
    await desk.close()
  })
})
