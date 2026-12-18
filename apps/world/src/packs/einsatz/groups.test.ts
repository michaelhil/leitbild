import { describe, expect, test } from 'bun:test'
import type { Thing } from '@shared/components'
import { ZodError } from 'zod'
import type { ScenarioRole } from '../../core/model/index.ts'
import type { StoredScene } from '../../core/scenes/stored.ts'
import { einsatzCommandIds as ids, einsatzQueryIds } from './capabilities.ts'
import { einsatzConfigSchema } from './config-validation.ts'
import { types } from './fixtures/engine-harness.ts'
import { groupDeclaredRoles, groupItems as items, groupScene as scene, groups, groupThing, inGroup } from './fixtures/groups-run.ts'
import { renameScene } from './fixtures/renaming.ts'
import { compiledScene as compile, engineSceneWith, lonLat, openRun, screenOf, unitItem, type OpenRun } from './fixtures/run-harness.ts'
import { groupOfRoleId, groupRoleId } from './ids.ts'
import type { RecommendAnswer as Recommendation } from './recommendation-schema.ts'
import { refusalCode } from './refusal.ts'

/**
 * Groups: every unit of a configuration that declares groups belongs to
 * exactly one. In a Scenario with sides each group becomes an operator role
 * commanding exactly its units and queueing what they can serve; without
 * sides a group is a heading only and makes no role, so the Run stays open.
 */

const screens = {
  haulA: screenOf(scene, groupRoleId('haul-a')),
  haulB: screenOf(scene, groupRoleId('haul-b')),
  guards: screenOf(scene, groupRoleId('guards')),
  bothHaulers: screenOf(scene, groupRoleId('haul-a'), groupRoleId('haul-b')),
  desk: screenOf(scene, 'north-desk'),
  control: screenOf(scene, 'control'),
}

const withRun = async (body: (run: OpenRun) => Promise<void>): Promise<void> => {
  const run = await openRun({ scene, paused: true })
  try { await body(run) } finally { await run.close() }
}

/** The scene's declared roles, as World lists a Run's roles. */
const roles = Object.entries(groupDeclaredRoles).map(([id, role]) => ({ id, ...role }) as ScenarioRole)
/** Its roles without sides: each sees everything. */
const unsided = Object.fromEntries(Object.entries(groupDeclaredRoles).map(([id, role]) => [id, { ...role, sees: 'all' as const }]))
/** The group scene with other things, or other words of a scene. */
const sceneWith = (arranged: Partial<StoredScene['arranged']>): StoredScene => ({ ...scene, arranged: { ...scene.arranged, ...arranged } })
/** The engine scene without sides: these things and these roles. */
const openScene = (parts: Readonly<Record<string, Thing>>, roles = {}): StoredScene => engineSceneWith(parts, Object.keys(roles).length === 0 ? {} : { roles })
const compileIssues = async (refused: StoredScene): Promise<ReadonlyArray<{ readonly path: string; readonly message: string }>> => {
  const error = await compile(refused).then(() => null, (caught: unknown) => caught)
  if (!(error instanceof ZodError)) throw new Error(`Expected the scene to be refused, got ${String(error)}`)
  return error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message }))
}
/** The groups of the scene as a dispatch configuration declares them. */
const declaredGroups = [
  { id: 'haul-a', label: 'Haulers A', category: 'Haulers', side: 'north' },
  { id: 'haul-b', label: 'Haulers B', category: 'Haulers', side: 'north' },
]
const recommendation = async (run: OpenRun, taskId: string, actor: Parameters<OpenRun['query']>[2]): Promise<Recommendation> =>
  await run.query<Recommendation>(einsatzQueryIds.recommend, { taskId }, actor)
const recommendRefusal = async (run: OpenRun, taskId: string, actor: Parameters<OpenRun['query']>[2]): Promise<string> =>
  await run.query(einsatzQueryIds.recommend, { taskId }, actor).then(() => 'answered', (error: Error) => error.message)

describe('Einsatz group declarations', () => {
  test('group ids are unique and a group declares exactly an id, a label, a category and an optional side', () => {
    const refused = einsatzConfigSchema.safeParse({ groups: [declaredGroups[0], { ...declaredGroups[1], id: 'haul-a' }] })
    expect(refused.error?.issues.map(issue => [issue.path.join('.'), refusalCode(issue.message)])).toEqual([['groups.1.id', 'duplicate_id']])
    expect(einsatzConfigSchema.safeParse({ groups: [{ ...declaredGroups[0], colour: '#fff' }] }).error?.issues[0]?.code).toBe('unrecognized_keys')
    expect(einsatzConfigSchema.safeParse({ groups: [{ id: 'x', label: 'X' }] }).success).toBe(false)
    expect(groupRoleId('haul-a')).toBe('group:haul-a')
    expect([groupOfRoleId('group:haul-a'), groupOfRoleId('control')]).toEqual(['haul-a', undefined])
  })

  test('each group becomes an operator role after the declared ones: its label, its category, and its side\'s picture', async () => {
    const compiled = await compile(scene)
    // Exactly this shape, and nothing more: the role dialog's test copies it (tests/role-dialog.test.ts, declaration).
    expect(compiled.roles).toEqual([
      ...roles,
      { id: 'group:haul-a', label: 'Haulers A', class: 'operator', category: 'Haulers', sees: ['north'] },
      { id: 'group:haul-b', label: 'Haulers B', class: 'operator', category: 'Haulers', sees: ['north'] },
      { id: 'group:guards', label: 'Guards', class: 'operator', category: 'Guards', sees: ['north'] },
      { id: 'group:raid', label: 'Raiders', class: 'operator', category: 'Haulers', sees: ['south'] },
    ])
    // Without sides a group makes no role: the Run is open, with no role gate.
    const open = await compile(openScene(unitItem('a1', types.roadCarrier, lonLat(0), { group: { to: 'all' } })))
      .then(() => 'compiled', (error: Error) => error.message)
    // A unit's group is a thing of the scene, so one no scene declares is refused as it is saved.
    expect(open).toBe('This scene cannot be saved yet: parts.a1.set: points at "all", which is not a thing of the scene')
    const plain = await compile(openScene({ ...groupThing('all', 'Everyone', 'Crews'), ...unitItem('a1', types.roadCarrier, lonLat(0), { group: { to: 'all' } }) }))
    expect(plain.roles).toBeUndefined()
    expect(plain.initialObjects.find(object => object.id === 'a1')?.packData).toMatchObject({ group: 'all' })
  })

  test('without sides a group makes no role, so compile refuses a preset that names one: the form holds it, as a group is a thing a person may play', async () => {
    const everyone = openScene(groupThing('all', 'Everyone', 'Crews'), { ...unsided, everyone: { label: 'Everyone', plays: ['north-desk', 'all'] } })
    expect(await compileIssues(everyone)).toEqual([{ path: 'rolePresets.0.roles.1', message: 'role preset names an undeclared role: group:all' }])
  })

  test('a group names a declared side exactly when the Scenario declares sides', async () => {
    const withGroup = (group: Record<string, Thing>, sided = true) => sided ? sceneWith({ parts: group }) : openScene(group, unsided)
    expect(await compileIssues(withGroup(groupThing('g', 'G', 'C')))).toEqual([{ path: 'packs.einsatz.config.groups.0.side', message: 'group_side_required: Group "g" needs a side: north, south' }])
    expect(await compileIssues(withGroup(groupThing('g', 'G', 'C', 'east')))).toEqual([{ path: 'packs.einsatz.config.groups.0.side', message: 'unknown_side: Side "east" is not declared; the Scenario declares north, south' }])
    expect(await compileIssues(withGroup(groupThing('g', 'G', 'C', 'north'), false))).toEqual([{ path: 'packs.einsatz.config.groups.0.side', message: 'group_side_not_declared: Group "g" names side "north", but the Scenario declares no sides' }])
  })

  test('only a declared group\'s own role takes the form group:<id>', async () => {
    const imitating = sceneWith({ roles: { ...groupDeclaredRoles, 'group:ghost': { label: 'Ghost', class: 'operator', sees: ['north'] } } })
    expect(await compileIssues(imitating)).toEqual([{ path: 'packs.einsatz.config', message: 'reserved_role_id: Role "group:ghost" takes the form of a group\'s role, but no group "ghost" makes one: rename the role' }])
    const taken = sceneWith({ roles: { ...groupDeclaredRoles, 'group:guards': { label: 'Guards', class: 'operator', sees: ['north'] } } })
    expect((await compileIssues(taken))[0]?.message).toStartWith('duplicate_role: Pack einsatz derives the role group:guards')
  })

  test('a declared preset may bundle group roles, which compile checks against the groups declared', async () => {
    const preset = (plays: ReadonlyArray<string>) => sceneWith({ roles: { ...groupDeclaredRoles, 'north-haul': { label: 'North hauling', plays } } })
    // A preset plays a group by the group's name: it takes on the group's role.
    const compiled = await compile(preset(['north-desk', 'haul-a', 'haul-b']))
    expect(compiled.rolePresets).toEqual([{ id: 'north-haul', label: 'North hauling', roles: ['north-desk', 'group:haul-a', 'group:haul-b'] }])
    // A preset plays roles of the scene, or things a person may play (its groups); one that names neither is refused as the scene is saved.
    expect(await compile(preset(['haul-a', 'ghost'])).then(() => 'compiled', (error: Error) => error.message))
      .toBe('This scene cannot be saved yet: roles.north-haul: plays is a list of other roles, or of things a person may play')
  })

  test('a group labelled as a standing order is refused at its label', async () => {
    const relabelled = sceneWith({ parts: { ...scene.arranged.parts, 'haul-b': { ...groups['haul-b']!, label: 'standing-order:hold' } } })
    expect(await compileIssues(relabelled)).toEqual([{
      path: 'packs.einsatz.config.groups.1.label',
      message: 'role_label_reserved: Group "haul-b" is labelled "standing-order:hold"; Einsatz names its standing orders "standing-order:…" where it names the roles that gave an order, so the label would make a person\'s order read as a standing order: relabel the group',
    }])
  })

  test('once groups are declared, every unit but a public one names exactly one group, of its own side', async () => {
    const refusedItem = async (extra: Readonly<Record<string, Thing>>): Promise<string> =>
      await compile(sceneWith({ parts: { ...scene.arranged.parts, ...extra } })).then(() => 'compiled', (error: Error) => error.message)
    expect(await refusedItem(unitItem('x', types.roadCarrier, lonLat(0), { side: 'north' }))).toBe('Einsatz item x: group_required: Name a group: haul-a, haul-b, guards, raid')
    expect(await refusedItem(unitItem('x', types.roadCarrier, lonLat(0), inGroup('north', 'ghost')))).toBe('This scene cannot be saved yet: parts.x.set: points at "ghost", which is not a thing of the scene')
    expect(await refusedItem(unitItem('x', types.roadCarrier, lonLat(0), inGroup('south', 'guards')))).toBe('Einsatz item x: group_side_mismatch: Group "guards" is on side "north", not "south"')
    expect(await refusedItem(unitItem('x', types.publicSite, lonLat(0), { group: { to: 'guards' } }))).toBe('Einsatz item x: public_takes_no_group: Clinic is public and belongs to no group')
    const ungrouped = await compile(openScene(unitItem('x', types.roadCarrier, lonLat(0), { group: { to: 'guards' } })))
      .then(() => 'compiled', (error: Error) => error.message)
    expect(ungrouped).toBe('This scene cannot be saved yet: parts.x.set: points at "guards", which is not a thing of the scene')
  })
})

describe('Einsatz group roles in a role Run', () => {
  test('a group\'s role commands exactly its group\'s units, and a refusal names the group that does', async () => {
    await withRun(async run => {
      expect(run.unit('a1').group).toBe('haul-a')
      expect((await run.refusal(ids.recall, { unitId: 'a2' }, screens.haulB)).reason).toBe('unit_not_authorized: Haulers B does not command A2. It belongs to Haulers A: add that role to command it')
      expect((await run.refusal(ids.recall, { unitId: 'b1' }, screens.haulA)).reason).toBe('unit_not_authorized: Haulers A does not command B1. It belongs to Haulers B: add that role to command it')
      // A declared operator role that is no group's commands no unit.
      expect((await run.refusal(ids.recall, { unitId: 'a2' }, screens.desk)).reason).toBe('unit_not_authorized: North desk does not command A2. It belongs to Haulers A: add that role to command it')
      expect((await run.refusal(ids.recall, { unitId: 'r1' }, screens.haulA)).reason).toBe('not_in_picture: Not in your picture')
      expect(await run.invoke(ids.order, { units: ['a1'], stops: [{ taskId: 'load' }] }, screens.haulA)).toMatchObject({ ok: true })
      expect(run.unit('a1').lastAction).toMatchObject({ verb: 'send', target: 'load', by: 'Haulers A' })
      // A role set commands the union of its groups.
      expect(await run.invoke(ids.order, { units: ['b1'], stops: [{ point: { type: 'Point', coordinates: lonLat(0.003) } }] }, screens.bothHaulers)).toMatchObject({ ok: true })
      expect(run.unit('b1').lastAction).toMatchObject({ verb: 'move', by: 'Haulers A and Haulers B' })
    })
  })

  test('a group\'s role gives its own unit every plan order, and is refused each of them on another group\'s unit, naming that group', async () => {
    await withRun(async run => {
      const point = (east: number) => ({ type: 'Point', coordinates: lonLat(east) })
      expect(await run.invoke(ids.order, { units: ['a1'], stops: [{ point: point(0.006) }] }, screens.haulA)).toMatchObject({ ok: true })
      expect(await run.invoke(ids.order, { units: ['b1'], stops: [{ point: point(0.007) }] }, screens.haulB)).toMatchObject({ ok: true })
      const own: ReadonlyArray<readonly [string, unknown]> = [
        [ids.order, { units: ['a1'], stops: [{ point: point(0.008) }], when: 'after' }],
        [ids.stopRemove, { unitId: 'a1', stopId: 'step-2' }],
        [ids.recall, { unitId: 'a1' }],
      ]
      for (const [capabilityId, input] of own) expect([capabilityId, (await run.invoke(capabilityId, input, screens.haulA)).ok]).toEqual([capabilityId, true])
      expect(run.unit('a1')).toMatchObject({ orders: [], lastAction: { verb: 'recall', by: 'Haulers A' } })
      const others: ReadonlyArray<readonly [string, unknown]> = [
        [ids.order, { units: ['b1'], stops: [{ point: point(0.008) }], when: 'after' }],
        [ids.stopRemove, { unitId: 'b1', stopId: 'step-1' }],
        [ids.recall, { unitId: 'b1' }],
      ]
      for (const [capabilityId, input] of others) {
        const refusal = await run.refusal(capabilityId, input, screens.haulA)
        expect([capabilityId, refusal.code, refusal.reason]).toEqual([capabilityId, 'unit_not_authorized', expect.stringContaining('Haulers B')])
      }
      expect(run.unit('b1').orders.map(step => [step.id, step.state])).toEqual([['step-1', 'active']])
    })
  })

  test('a group\'s queue holds the tasks its units can serve, and recommendations take only its own units', async () => {
    await withRun(async run => {
      const listedFor = async (taskId: string, actor: Parameters<OpenRun['query']>[2]) => {
        const answer = await recommendation(run, taskId, actor)
        return [...answer.proposal?.units ?? [], ...answer.alternatives.flatMap(entry => entry.units), ...answer.whyNot].map(entry => entry.unitId).filter((id, index, all) => all.indexOf(id) === index).sort()
      }
      expect(await listedFor('load', screens.haulA)).toEqual(['a1', 'a2'])
      expect(await listedFor('load', screens.haulB)).toEqual(['b1'])
      expect((await recommendation(run, 'pair', screens.guards)).proposal?.units.map(entry => entry.unitId)).toEqual(['g1'])
      // Carriers carry nothing a load-less pair task holds; a guard carries no load; nobody's group serves a report.
      expect(await recommendRefusal(run, 'pair', screens.haulA)).toBe('task_not_in_role_queue: PAIR is not in the queue of Haulers A')
      expect(refusalCode(await recommendRefusal(run, 'load', screens.guards))).toBe('task_not_in_role_queue')
      expect((await run.refusal(ids.taskClose, { taskId: 'note' }, screens.haulA)).code).toBe('task_not_in_role_queue')
      // Only the Controller's queue holds a report no group serves.
      expect((await run.refusal(ids.taskClose, { taskId: 'note' }, screens.desk)).code).toBe('task_not_in_role_queue')
      expect(await run.invoke(ids.taskClose, { taskId: 'note' }, screens.control)).toMatchObject({ ok: true })
    })
  })

  test('a unit created mid-run joins its group, which then commands it and queues what it serves', async () => {
    await withRun(async run => {
      const at = { type: 'Point', coordinates: lonLat(0.005) }
      expect((await run.refusal(ids.unitCreate, { type: types.roadCarrier, side: 'north', at }, screens.control)).reason).toBe('group_required: Name a group: haul-a, haul-b, guards, raid')
      expect((await run.refusal(ids.unitCreate, { type: types.roadCarrier, side: 'north', group: 'raid', at }, screens.control)).code).toBe('group_side_mismatch')
      expect(await run.invoke(ids.unitCreate, { type: types.roadCarrier, side: 'north', group: 'guards', at, label: 'Spare' }, screens.control)).toMatchObject({ ok: true })
      expect(run.object('unit:1')).toMatchObject({ label: 'Spare', packData: { group: 'guards', side: 'north' } })
      // Guards now hold a carrier too, so the carriage task is in their queue.
      expect((await recommendation(run, 'load', screens.guards)).proposal?.units.map(entry => entry.unitId)).toEqual(['unit:1'])
      expect(await run.invoke(ids.order, { units: ['unit:1'], stops: [{ point: at }] }, screens.guards)).toMatchObject({ ok: true })
    })
  })

  test('the generality test\'s renamed copy renames groups too: ids, labels, categories, sides and every unit\'s group', async () => {
    const renamed = renameScene(scene)
    const compiled = await compile(renamed.scene)
    const derived = compiled.roles?.filter(role => groupOfRoleId(role.id) !== undefined) ?? []
    const declared = Object.entries(groups).map(([id, group]) => ({ id, label: group.label!, category: group.set!.category as string, side: group.set!.side as string }))
    expect(derived.map(role => role.id)).toEqual(declared.map(group => groupRoleId(renamed.id('group', group.id))))
    expect(derived.map(role => [role.label, role.category, role.sees])).toEqual(declared.map(group => [renamed.text(group.label), renamed.text(group.category), [renamed.id('side', group.side)]]))
    expect(JSON.stringify(derived)).not.toMatch(/haul|guard|raid|Haulers|Guards|Raiders/)
    expect(compiled.initialObjects.find(object => object.id === 'a1')?.packData).toMatchObject({ group: renamed.id('group', 'haul-a') })
  })

  test('without groups nothing changes: a sided Definition without groups compiles to exactly its declared roles and its units name no group', async () => {
    const ungrouped = Object.fromEntries(Object.entries(items).map(([id, { set, ...thing }]) => {
      const { group: _group, ...words } = set ?? {}
      return [id, { ...thing, ...(Object.keys(words).length > 0 && { set: words }) }]
    }))
    const compiled = await compile(sceneWith({ parts: ungrouped }))
    expect<unknown>(compiled.roles).toEqual(roles)
    expect(compiled.initialObjects.filter(object => object.packId === 'einsatz').some(object => 'group' in (object.packData as object))).toBe(false)
  })
})
