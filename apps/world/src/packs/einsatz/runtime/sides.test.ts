import { describe, expect, test } from 'bun:test'
import type { Role, Side, Thing } from '@shared/components'
import { ZodError } from 'zod'
import type { CommandId, ObjectAudience } from '../../../core/model/index.ts'
import { formGiven } from '../../../core/scenes/components.ts'
import { arrangementOf, storedSceneOf, type StoredScene } from '../../../core/scenes/stored.ts'
import { einsatzCommandIds as ids, einsatzQueryIds } from '../capabilities.ts'
import type { RecommendAnswer as Recommendation } from '../recommendation-schema.ts'
import { dispatchPacks, low, start, templates, types } from '../fixtures/engine-harness.ts'
import { groupThing } from '../fixtures/groups-run.ts'
import { compiledScene, engineSceneWith, isoAt, lonLat, openRun, screenOf, taskItem, unitItem, type OpenRun } from '../fixtures/run-harness.ts'
import { einsatzAdapterId, einsatzPackId, groupRoleId, standingOrderBy } from '../ids.ts'
import { refusalCode } from '../refusal.ts'
import { causedBy, type Commander } from './adapter.ts'

/**
 * Einsatz in role Runs, on a real Run: sides on items, creates and objects,
 * the commandable set and queues of each held role, refusals worded within
 * the caller's picture, the same-side invariant for every caller, command
 * ids kept to the caller's view, and the configuration's checks against the
 * Scenario's roles and sides.
 */

/** The two sides, without hostility. */
const sides: Readonly<Record<string, Side>> = {
  north: { label: 'North', colour: '#1565c0' },
  south: { label: 'South', colour: '#c62828' },
}
const roles: Readonly<Record<string, Role>> = {
  umpire: { label: 'Umpire', class: 'operator', sees: 'all' },
  control: { label: 'Control', class: 'controller', sees: 'all' },
}
/** Each group becomes the operator role commanding its units: North's ground and air crews, South's ground crew. */
const groups = {
  ...groupThing('north-ground', 'North ground', 'Ground', 'north'),
  ...groupThing('north-air', 'North air', 'Air', 'north'),
  ...groupThing('south-ground', 'South ground', 'Ground', 'south'),
}

/** A thing's side, and the group it answers to when it has one. */
const sided = (side: string, group?: string) => ({ side, ...(group === undefined ? {} : { group: { to: group } }) })
/**
 * A North and a South carrier of the same type, the South one nearer the
 * North task; a North flyer; a public and a North site; tasks of both sides.
 * North ground's selector names the public site's type, which a side role
 * still never commands.
 */
const items: Readonly<Record<string, Thing>> = {
  ...unitItem('n1', types.roadCarrier, lonLat(0), sided('north', 'north-ground')),
  ...unitItem('n2', types.directCarrier, lonLat(0), sided('north', 'north-air')),
  ...unitItem('s1', types.roadCarrier, lonLat(0.009), sided('south', 'south-ground')),
  ...unitItem('clinic', types.publicSite, lonLat(0.02)),
  ...unitItem('ncamp', types.sidedSite, lonLat(0.02, 0.001), sided('north', 'north-ground')),
  ...taskItem('tn', templates.load, lonLat(0.01), { [low]: 1 }, sided('north')),
  ...taskItem('ts', templates.load, lonLat(0.011), { [low]: 1 }, sided('south')),
  ...taskItem('rn', templates.report, lonLat(0.005), undefined, sided('north')),
}
/** The sided scene: its groups and things, its roles, and its sides, each hostile to the other. */
const sidedScene = (more: Readonly<Record<string, Thing>> = {}, events?: StoredScene['arranged']['events']): StoredScene => engineSceneWith({ ...groups, ...items, ...more }, {
  roles, sides: { north: { ...sides.north!, hostile: ['south'] }, south: { ...sides.south!, hostile: ['north'] } }, ...(events === undefined ? {} : { events }),
})
const scene = sidedScene()

const screens = {
  northGround: screenOf(scene, groupRoleId('north-ground')),
  northAir: screenOf(scene, groupRoleId('north-air')),
  crossed: screenOf(scene, groupRoleId('north-air'), groupRoleId('south-ground')),
  umpire: screenOf(scene, 'umpire'),
  control: screenOf(scene, 'control'),
}

const withRun = async (options: Parameters<typeof openRun>[0], body: (run: OpenRun) => Promise<void>): Promise<void> => {
  const run = await openRun(options)
  try { await body(run) } finally { await run.close() }
}
const withSidedRun = (body: (run: OpenRun) => Promise<void>) => withRun({ scene, paused: true }, body)

const send = (units: ReadonlyArray<string>, to: unknown) => ({ units, stops: [to] })
const recommendFor = (run: OpenRun, taskId: string, actor = screens.control) => run.query<Recommendation>(einsatzQueryIds.recommend, { taskId }, actor)
const queryRefusal = async (run: OpenRun, taskId: string, actor: Parameters<OpenRun['query']>[2]): Promise<string> => {
  try {
    await run.query<Recommendation>(einsatzQueryIds.recommend, { taskId }, actor)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`Expected recommend for ${taskId} to be refused`)
}
const listed = (recommendation: Recommendation): string[] => [...new Set([
  ...recommendation.proposal?.units.map(entry => entry.unitId) ?? [],
  ...recommendation.alternatives.flatMap(entry => entry.units.map(unit => unit.unitId)),
  ...recommendation.whyNot.map(entry => entry.unitId),
])].sort()

const compileIssues = async (refused: StoredScene): Promise<Array<{ readonly path: string; readonly code: unknown }>> => {
  try {
    await compiledScene(refused)
  } catch (error) {
    if (!(error instanceof ZodError)) throw error
    return error.issues.map(issue => ({ path: issue.path.join('.'), code: (issue as { readonly params?: { readonly code?: unknown } }).params?.code }))
  }
  throw new Error('Expected the scene to be refused')
}

describe('Einsatz sides', () => {
  test('an item names its side exactly when the Scenario declares sides, and a public type names none', async () => {
    const compile = (extra: Readonly<Record<string, Thing>>) => compiledScene(sidedScene(extra))
    await expect(compile(unitItem('x', types.roadCarrier, lonLat(0)))).rejects.toThrow('side_required: Name a side: north, south')
    await expect(compile(unitItem('x', types.roadCarrier, lonLat(0), sided('east')))).rejects.toThrow('side_not_declared: Side "east" is not declared')
    await expect(compile(taskItem('x', templates.load, lonLat(0), { [low]: 1 }, sided('east')))).rejects.toThrow('side_not_declared')
    await expect(compile(unitItem('x', types.publicSite, lonLat(0), sided('north')))).rejects.toThrow('public_takes_no_side')
  })

  test('every object carries its side as its audience, a public type\'s every side\'s, and a create names its side exactly when the Run declares sides', async () => {
    await withSidedRun(async run => {
      const audience = (id: string) => run.object(id)?.audience
      expect(['n1', 's1', 'clinic', 'ncamp', 'tn', 'ts'].map(audience)).toEqual([['north'], ['south'], 'public', ['north'], ['north'], ['south']])
      const create = { type: types.roadCarrier, at: { type: 'Point', coordinates: lonLat(0.001) }, label: 'Reserve' }
      expect((await run.refusal(ids.unitCreate, create, screens.control)).reason).toBe('side_required: Name a side: north, south')
      expect((await run.refusal(ids.unitCreate, { ...create, side: 'east' }, screens.control)).reason).toBe('side_not_declared: Side "east" is not declared')
      expect((await run.refusal(ids.taskCreate, { template: templates.load, at: create.at, loads: { [low]: 1 }, label: 'Late' }, screens.control)).code).toBe('side_required')
      expect(await run.invoke(ids.unitCreate, { ...create, side: 'south', group: 'south-ground' }, screens.control)).toMatchObject({ ok: true })
      expect(run.object('unit:1')).toMatchObject({ label: 'Reserve', audience: ['south'], packData: { side: 'south', lastAction: { verb: 'create', by: 'Control' } } })
    })
  })

  test('a Run without sides writes no audience; there only a controller commands, since groups make no roles', async () => {
    const unsided = engineSceneWith({ ...unitItem('n1', types.roadCarrier, lonLat(0)), ...unitItem('n2', types.directCarrier, lonLat(0)), ...taskItem('tn', templates.load, lonLat(0.01), { [low]: 1 }) }, { roles })
    await withRun({ scene: unsided, paused: true }, async run => {
      expect(run.object('n1')?.audience).toBeUndefined()
      expect((await run.refusal(ids.order, send(['n2'], { taskId: 'tn' }), screenOf(unsided, 'umpire'))).reason).toBe('unit_not_authorized: Umpire does not command N2, and no operator role does')
      expect(await run.invoke(ids.order, send(['n1'], { taskId: 'tn' }), screenOf(unsided, 'control'))).toMatchObject({ ok: true })
      expect(run.unit('n1').lastAction).toMatchObject({ verb: 'send', by: 'Control' })
    })
  })
})

describe('Einsatz group roles in a sided Run', () => {
  test('a side screen commands and asks only within its picture, and no refusal echoes what it cannot see', async () => {
    await withSidedRun(async run => {
      for (const input of [send(['s1'], { taskId: 'tn' }), send(['n1'], { taskId: 'ts' }), send(['n1'], { siteId: 's1' })]) {
        expect((await run.refusal(ids.order, input, screens.northGround)).reason).toBe('not_in_picture: Not in your picture')
      }
      expect((await run.refusal(ids.taskClose, { taskId: 'ts' }, screens.northGround)).reason).toBe('not_in_picture: Not in your picture')
      expect(await queryRefusal(run, 'ts', screens.northGround)).toBe('not_in_picture: Not in your picture')
      expect((await run.refusal(ids.order, send(['n2'], { taskId: 'tn' }), screens.northGround)).reason)
        .toBe('unit_not_authorized: North ground does not command N2. It belongs to North air: add that role to command it')
      expect((await run.refusal(ids.order, send(['n1'], { taskId: 'tn' }), screens.crossed)).reason)
        .toBe('unit_not_authorized: North air and South ground do not command N1. It belongs to North ground: add that role to command it')
      expect(await queryRefusal(run, 'rn', screens.northAir)).toBe('task_not_in_role_queue: RN is not in the queue of North air')
      expect(refusalCode(await queryRefusal(run, 'tn', screens.umpire))).toBe('task_not_in_role_queue')
      expect((await run.refusal(ids.unitCreate, { type: types.roadCarrier, side: 'north', at: { type: 'Point', coordinates: lonLat(0) } }, screens.northGround)).reason)
        .toBe('role_controller_only: Creating a unit needs a controller role')
      expect(await run.invoke(ids.order, send(['n1'], { taskId: 'tn' }), screens.northGround)).toMatchObject({ ok: true })
      expect(run.unit('n1').lastAction).toMatchObject({ verb: 'send', target: 'tn', by: 'North ground' })
    })
  })

  test('recommendations take candidates only from the task\'s side and the caller\'s commandable set', async () => {
    await withSidedRun(async run => {
      const asNorth = await recommendFor(run, 'tn', screens.northGround)
      expect(asNorth.proposal?.units.map(entry => entry.unitId)).toEqual(['n1'])
      expect(listed(asNorth)).toEqual(['n1'])
      const asControl = await recommendFor(run, 'tn')
      expect(listed(asControl)).toEqual(['n1', 'n2'])
      expect(listed(await recommendFor(run, 'ts'))).toEqual(['s1'])
      expect(JSON.stringify(asNorth)).not.toContain('S1')
    })
  })

  test('the same-side invariant holds for the Controller and the timeline: a cross-side order is refused', async () => {
    const cross = { at: 5, do: [{ tell: 'unit.order', by: 'einsatz', with: { units: ['s1'], stops: [{ taskId: 'tn' }] } }] }
    await withRun({ scene: sidedScene({}, { cross }), paused: true }, async run => {
      expect((await run.refusal(ids.order, send(['s1'], { taskId: 'tn' }), screens.control)).reason).toBe('cross_side_reference: S1 cannot serve another side\'s TN')
      expect((await run.refusal(ids.order, send(['s1'], { siteId: 'ncamp' }), screens.control)).reason).toBe('cross_side_reference: S1 cannot use another side\'s NCAMP')
      await run.run.runMaximumPace(isoAt(start + 10_000), { shouldStop: () => false })
      const results = run.journal.flatMap(event => event.type === 'command.result' && !event.result.ok ? [event.result.reason] : [])
      expect(results.map(refusalCode)).toContain('cross_side_reference')
      expect(run.unit('s1')).toMatchObject({ phase: 'available' })
      expect(run.task('tn').coverage.loads).toEqual([{ classId: low, waiting: 1, covered: 0 }])
    })
  })

  test('only a role whose queue holds a task closes it, since closing releases every unit on it; the side\'s other roles see it read-only', async () => {
    await withSidedRun(async run => {
      expect(await run.invoke(ids.order, send(['n1'], { taskId: 'tn' }), screens.northGround)).toMatchObject({ ok: true })
      expect((await run.refusal(ids.taskClose, { taskId: 'rn' }, screens.northAir)).reason).toBe('task_not_in_role_queue: RN is not in the queue of North air')
      expect(run.unit('n1')).toMatchObject({ taskId: 'tn', lastAction: { verb: 'send', target: 'tn', by: 'North ground' } })
      expect(run.task('tn').closedAtMs).toBeUndefined()
      expect(await run.invoke(ids.taskClose, { taskId: 'rn' }, screens.control)).toMatchObject({ ok: true })
      expect(await run.invoke(ids.taskClose, { taskId: 'tn' }, screens.northGround)).toMatchObject({ ok: true })
      expect(run.unit('n1')).toMatchObject({ phase: 'available', lastAction: { verb: 'release', target: 'tn', by: 'North ground' } })
    })
  })

  test('a side role commands no public unit, so its command never changes a public object or another side\'s, and a command id stays on objects its caller sees', async () => {
    await withSidedRun(async run => {
      expect((await run.refusal(ids.siteSet, { siteId: 'clinic', accepting: false }, screens.northGround)).reason)
        .toBe('unit_not_authorized: North ground does not command CLINIC, and no operator role does')
      expect(run.unit('clinic')).toMatchObject({ accepting: true })
      expect(run.object('clinic')?.provenance).toEqual({ source: 'simulator', adapterId: einsatzAdapterId, externalId: 'clinic' })
      const sent = await run.invoke(ids.order, send(['n1'], { taskId: 'tn' }), screens.northGround)
      expect(run.object('n1')?.provenance.causedByCommandId).toBe(sent.commandId)
      expect(run.object('tn')?.provenance.causedByCommandId).toBe(sent.commandId)
      const closed = await run.invoke(ids.siteSet, { siteId: 'clinic', accepting: false }, screens.control)
      expect(closed).toMatchObject({ ok: true })
      expect(run.unit('clinic')).toMatchObject({ accepting: false, lastAction: { verb: 'set', by: 'Control' } })
      expect(run.object('clinic')?.provenance.causedByCommandId).toBe(closed.commandId)
    })
  })

  test('a role set spanning both sides stamps one command\'s id on the objects of each side it sees', async () => {
    await withSidedRun(async run => {
      const moved = await run.invoke(ids.order, send(['n2', 's1'], { point: { type: 'Point', coordinates: lonLat(0.012) } }), screens.crossed)
      expect(moved).toMatchObject({ ok: true })
      expect(['n2', 's1'].map(id => run.object(id)?.audience)).toEqual([['north'], ['south']])
      for (const id of ['n2', 's1']) {
        expect(run.object(id)?.provenance.causedByCommandId).toBe(moved.commandId)
        expect(run.unit(id).lastAction).toMatchObject({ verb: 'move', by: 'North air and South ground' })
      }
    })
  })

  test('an object names a command only when every reader of the object also sees the command', () => {
    const commandId = (value: string): CommandId => value as CommandId
    const [n, ns, t] = [commandId('n'), commandId('ns'), commandId('t')]
    const audiences: ReadonlyArray<ObjectAudience> = [['north'], ['south'], ['north', 'south'], [], 'public']
    const north: Commander = { id: n, sees: ['north'] }
    const both: Commander = { id: ns, sees: ['north', 'south'] }
    const truth: Commander = { id: t, sees: 'all' }
    expect(audiences.map(audience => causedBy(north, audience))).toEqual([n, undefined, undefined, undefined, undefined])
    expect(audiences.map(audience => causedBy(both, audience))).toEqual([ns, ns, ns, undefined, undefined])
    expect(audiences.map(audience => causedBy(truth, audience))).toEqual([t, t, t, t, t])
    expect(causedBy(truth, undefined)).toBe(t)
    expect(causedBy(undefined, ['north'])).toBeUndefined()
  })
})

describe('Einsatz configuration against the Scenario', () => {
  /** The scene without groups, so only the roles the scene declares are held at once. */
  const ungrouped = Object.fromEntries(Object.entries(items).map(([id, { set, ...thing }]) => {
    const { group: _group, ...words } = set ?? {}
    return [id, { ...thing, set: words }]
  }))
  /** The engine scene with these roles and sides: with sides, its ungrouped things; without, none. */
  const withRoles = (scenario: { readonly roles: Readonly<Record<string, Role>>; readonly sides?: Readonly<Record<string, Side>> } = { roles, sides }) =>
    engineSceneWith(scenario.sides === undefined ? {} : ungrouped, { roles: scenario.roles, ...(scenario.sides === undefined ? {} : { sides: scenario.sides }) })
  const config = 'packs.einsatz.config'

  test('the labels of every declared role, held at once, fit lastAction.by, so a Run never writes an order it cannot read back', async () => {
    const labelled = (count: number): Readonly<Record<string, Role>> => Object.fromEntries(Array.from({ length: count }, (_, index) =>
      [`role-${index}`, { label: `${String(index).padStart(2, '0')} ${'w'.repeat(77)}`, class: 'operator', sees: ['north'] }]))
    await expect(compiledScene(withRoles({ roles: labelled(12), sides }))).resolves.toBeDefined()
    expect(await compileIssues(withRoles({ roles: labelled(13), sides }))).toEqual([{ path: config, code: 'role_labels_too_long' }])
  })

  test('no role is labelled as lastAction.by names a standing order, so a person\'s order never reads as a reflex\'s', async () => {
    const reserved = { ...roles, umpire: { ...roles.umpire!, label: standingOrderBy('withdraw') } }
    expect(await compileIssues(withRoles({ roles: reserved, sides }))).toEqual([{ path: config, code: 'role_label_reserved' }])
    // The words alone, not at the start, are a label like any other.
    const quoted = { ...roles, umpire: { ...roles.umpire!, label: `North ${standingOrderBy('withdraw')}` } }
    await expect(compiledScene(withRoles({ roles: quoted, sides }))).resolves.toBeDefined()
  })

  test('hostility is between declared sides: the scene refuses a side it does not have, as it is saved, naming it', async () => {
    const refusal = async (refused: StoredScene): Promise<string> => await compiledScene(refused).then(() => 'compiled', (error: Error) => error.message)
    // Hostility is said of each side (its hostile sides), so a hostile side that is no side is refused at that side.
    expect(await refusal(withRoles({ roles, sides: { ...sides, north: { ...sides.north!, hostile: ['south', 'east'] } } }))).toBe('This scene cannot be saved yet: sides.north: hostile is a list of other sides of this scene')
    expect(await refusal(withRoles({ roles, sides: { ...sides, north: { ...sides.north!, hostile: ['east'] } } }))).toBe('This scene cannot be saved yet: sides.north: hostile is a list of other sides of this scene')
    // In the document's words hostility is a table of its own: there it can name a side the scenario does not have, or be
    // said without sides. A scene cannot say either; the document is refused as it is made a scene, naming the side.
    const form = formGiven(dispatchPacks)
    const documentRefusal = (scene: StoredScene, hostility: Readonly<Record<string, ReadonlyArray<string>>>): string => {
      const document = arrangementOf(scene, form)
      try {
        storedSceneOf({ ...document, packs: document.packs.map(pack => pack.id === einsatzPackId ? { ...pack, config: { ...pack.config as object, hostility } } : pack) }, form)
        return 'made'
      } catch (error) { return (error as Error).message }
    }
    expect(documentRefusal(withRoles({ roles, sides }), { north: ['south'], west: ['north'] })).toBe('This scene cannot be saved yet: hostility.west: not a side of this scene')
    const unseeing = Object.fromEntries(Object.entries(roles).map(([id, { sees: _sees, ...role }]) => [id, role]))
    expect(documentRefusal(withRoles({ roles: unseeing }), { north: ['south'] })).toBe('This scene cannot be saved yet: hostility.north: not a side of this scene')
  })
})
