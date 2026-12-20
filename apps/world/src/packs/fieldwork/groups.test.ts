import { describe, expect, test } from 'bun:test'
import type { Thing } from '@shared/components'
import { ZodError } from 'zod'
import type { SceneRole } from '../../core/model/index.ts'
import type { StoredScene } from '../../core/scenes/stored.ts'
import { fieldworkCommandIds as ids, fieldworkQueryIds } from './capabilities.ts'
import { fieldworkConfigSchema } from './config-validation.ts'
import { types } from './fixtures/engine-harness.ts'
import { groupDeclaredRoles, groupItems as items, groupScene as written, groups, groupThing, inGroup } from './fixtures/groups-scene.ts'
import { renameScene } from './fixtures/renaming.ts'
import { compiledScene as compile, engineSceneWith, lonLat, openScene, screenOf, unitItem, type OpenScene } from './fixtures/scene-harness.ts'
import { groupOfRoleId, groupRoleId } from './ids.ts'
import type { RecommendAnswer as Recommendation } from './recommendation-schema.ts'
import { refusalCode } from './refusal.ts'
import { sceneWith } from '../../../tests/fixtures/scene.ts'

/**
 * Groups: every unit of a configuration that declares groups belongs to
 * exactly one. In a scene with sides each group becomes an operator role
 * commanding exactly its units and queueing what they can serve; without
 * sides a group is a heading only and makes no role, so the scene stays open.
 */

const screens = {
  haulA: screenOf(written, groupRoleId('haul-a')),
  haulB: screenOf(written, groupRoleId('haul-b')),
  guards: screenOf(written, groupRoleId('guards')),
  bothHaulers: screenOf(written, groupRoleId('haul-a'), groupRoleId('haul-b')),
  desk: screenOf(written, 'north-desk'),
  control: screenOf(written, 'control'),
}

const withScene = async (body: (scene: OpenScene) => Promise<void>): Promise<void> => {
  const scene = await openScene({ scene: written, paused: true })
  try { await body(scene) } finally { await scene.close() }
}

/** The scene's declared roles, as World lists a scene's roles. */
const roles = Object.entries(groupDeclaredRoles).map(([id, role]) => ({ id, ...role }) as SceneRole)
/** Its roles without sides: each sees everything. */
const unsided = Object.fromEntries(Object.entries(groupDeclaredRoles).map(([id, role]) => [id, { ...role, sees: 'all' as const }]))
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
const recommendation = async (scene: OpenScene, taskId: string, actor: Parameters<OpenScene['query']>[2]): Promise<Recommendation> =>
  await scene.query<Recommendation>(fieldworkQueryIds.recommend, { taskId }, actor)
const recommendRefusal = async (scene: OpenScene, taskId: string, actor: Parameters<OpenScene['query']>[2]): Promise<string> =>
  await scene.query(fieldworkQueryIds.recommend, { taskId }, actor).then(() => 'answered', (error: Error) => error.message)

describe('Fieldwork group declarations', () => {
  test('group ids are unique and a group declares exactly an id, a label, a category and an optional side', () => {
    const refused = fieldworkConfigSchema.safeParse({ groups: [declaredGroups[0], { ...declaredGroups[1], id: 'haul-a' }] })
    expect(refused.error?.issues.map(issue => [issue.path.join('.'), refusalCode(issue.message)])).toEqual([['groups.1.id', 'duplicate_id']])
    expect(fieldworkConfigSchema.safeParse({ groups: [{ ...declaredGroups[0], colour: '#fff' }] }).error?.issues[0]?.code).toBe('unrecognized_keys')
    expect(fieldworkConfigSchema.safeParse({ groups: [{ id: 'x', label: 'X' }] }).success).toBe(false)
    expect(groupRoleId('haul-a')).toBe('group:haul-a')
    expect([groupOfRoleId('group:haul-a'), groupOfRoleId('control')]).toEqual(['haul-a', undefined])
    expect(groupOfRoleId(groupRoleId('group:haul:a'))).toBe('group:haul:a')
  })

  test('each group becomes an operator role after the declared ones: its label, its category, and its side\'s picture', async () => {
    const compiled = await compile(written)
    // Exactly this shape, and nothing more: the role dialog's test copies it (tests/role-dialog.test.ts, declaration).
    expect(compiled.roles).toEqual([
      ...roles,
      { id: 'group:haul-a', label: 'Haulers A', class: 'operator', category: 'Haulers', sees: ['north'] },
      { id: 'group:haul-b', label: 'Haulers B', class: 'operator', category: 'Haulers', sees: ['north'] },
      { id: 'group:guards', label: 'Guards', class: 'operator', category: 'Guards', sees: ['north'] },
      { id: 'group:raid', label: 'Raiders', class: 'operator', category: 'Haulers', sees: ['south'] },
    ])
    // Without sides a group makes no role: the scene is open, with no role gate.
    const open = await compile(engineSceneWith(unitItem('a1', types.roadCarrier, lonLat(0), { group: { to: 'all' } })))
      .then(() => 'compiled', (error: Error) => error.message)
    // A unit's group is a thing of the scene, so one no scene declares is refused as it is saved.
    expect(open).toBe('parts.a1.set: points at "all", which is not a thing of the scene')
    const plain = await compile(engineSceneWith({ ...groupThing('all', 'Everyone', 'Crews'), ...unitItem('a1', types.roadCarrier, lonLat(0), { group: { to: 'all' } }) }))
    expect(plain.roles).toBeUndefined()
    expect(plain.initialObjects.find(object => object.id === 'a1')?.packData).toMatchObject({ group: 'all' })
  })

  test('without sides a group makes no role, so compile refuses a preset that names one: the form holds it, as a group is a thing a person may play', async () => {
    const everyone = engineSceneWith(groupThing('all', 'Everyone', 'Crews'), { roles: { ...unsided, everyone: { label: 'Everyone', plays: ['north-desk', 'all'] } } })
    expect(await compileIssues(everyone)).toEqual([{ path: 'rolePresets.0.roles.1', message: 'role preset names an undeclared role: group:all' }])
  })

  test('a group names a declared side exactly when the scene declares sides', async () => {
    const withGroup = (group: Record<string, Thing>, sided = true) => sided ? sceneWith(written, { parts: group }) : engineSceneWith(group, { roles: unsided })
    expect(await compileIssues(withGroup(groupThing('g', 'G', 'C')))).toEqual([{ path: 'parts.g.set.side', message: 'group_side_required: Group "g" needs a side: north, south' }])
    expect(await compileIssues(withGroup(groupThing('g', 'G', 'C', 'east')))).toEqual([{ path: 'parts.g.set.side', message: 'unknown_side: Side "east" is not declared; the scene declares north, south' }])
    expect(await compileIssues(withGroup(groupThing('g', 'G', 'C', 'north'), false))).toEqual([{ path: 'parts.g.set.side', message: 'group_side_not_declared: Group "g" names side "north", but the scene declares no sides' }])
  })

  test('only a declared group\'s own role takes the form group:<id>', async () => {
    const imitating = sceneWith(written, { roles: { ...groupDeclaredRoles, 'group:ghost': { label: 'Ghost', class: 'operator', sees: ['north'] } } })
    expect(await compileIssues(imitating)).toEqual([{ path: 'packs.fieldwork.config', message: 'reserved_role_id: Role "group:ghost" takes the form of a group\'s role, but no group "ghost" makes one: rename the role' }])
    const taken = sceneWith(written, { roles: { ...groupDeclaredRoles, 'group:guards': { label: 'Guards', class: 'operator', sees: ['north'] } } })
    expect((await compileIssues(taken))[0]?.message).toStartWith('duplicate_role: Pack fieldwork derives the role group:guards')
  })

  test('a declared preset may bundle group roles, which compile checks against the groups declared', async () => {
    const preset = (plays: ReadonlyArray<string>) => sceneWith(written, { roles: { ...groupDeclaredRoles, 'north-haul': { label: 'North hauling', plays } } })
    // A preset plays a group by the group's name: it takes on the group's role.
    const compiled = await compile(preset(['north-desk', 'haul-a', 'haul-b']))
    expect(compiled.rolePresets).toEqual([{ id: 'north-haul', label: 'North hauling', roles: ['north-desk', 'group:haul-a', 'group:haul-b'] }])
    // A preset plays roles of the scene, or things a person may play (its groups); one that names neither is refused as the scene is saved.
    expect(await compile(preset(['haul-a', 'ghost'])).then(() => 'compiled', (error: Error) => error.message))
      .toBe('roles.north-haul: plays is a list of other roles, or of things a person may play')
  })

  test('a group labelled as a standing order is refused at its label', async () => {
    const relabelled = sceneWith(written, { parts: { ...written.arranged.parts, 'haul-b': { ...groups['haul-b']!, label: 'standing-order:hold' } } })
    expect(await compileIssues(relabelled)).toEqual([{
      path: 'parts.haul-b.label',
      message: 'role_label_reserved: Group "haul-b" is labelled "standing-order:hold"; Fieldwork names its standing orders "standing-order:…" where it names the roles that gave an order, so the label would make a person\'s order read as a standing order: relabel the group',
    }])
  })

  test('once groups are declared, every unit but a public one names exactly one group, of its own side', async () => {
    const refusedItem = async (extra: Readonly<Record<string, Thing>>): Promise<string> =>
      await compile(sceneWith(written, { parts: { ...written.arranged.parts, ...extra } })).then(() => 'compiled', (error: Error) => error.message)
    expect(await refusedItem(unitItem('x', types.roadCarrier, lonLat(0), { side: 'north' }))).toBe('parts.x: group_required: Name a group: haul-a, haul-b, guards, raid')
    expect(await refusedItem(unitItem('x', types.roadCarrier, lonLat(0), inGroup('north', 'ghost')))).toBe('parts.x.set: points at "ghost", which is not a thing of the scene')
    expect(await refusedItem(unitItem('x', types.roadCarrier, lonLat(0), inGroup('south', 'guards')))).toBe('parts.x: group_side_mismatch: Group "guards" is on side "north", not "south"')
    expect(await refusedItem(unitItem('x', types.publicSite, lonLat(0), { group: { to: 'guards' } }))).toBe('parts.x: public_takes_no_group: Clinic is public and belongs to no group')
    const ungrouped = await compile(engineSceneWith(unitItem('x', types.roadCarrier, lonLat(0), { group: { to: 'guards' } })))
      .then(() => 'compiled', (error: Error) => error.message)
    expect(ungrouped).toBe('parts.x.set: points at "guards", which is not a thing of the scene')
  })
})

describe('Fieldwork group roles in a role scene', () => {
  test('a group\'s role commands exactly its group\'s units, and a refusal names the group that does', async () => {
    await withScene(async scene => {
      expect(scene.unit('a1').group).toBe('haul-a')
      expect((await scene.refusal(ids.recall, { unitId: 'a2' }, screens.haulB)).reason).toBe('unit_not_authorized: Haulers B does not command A2. It belongs to Haulers A: add that role to command it')
      expect((await scene.refusal(ids.recall, { unitId: 'b1' }, screens.haulA)).reason).toBe('unit_not_authorized: Haulers A does not command B1. It belongs to Haulers B: add that role to command it')
      // A declared operator role that is no group's commands no unit.
      expect((await scene.refusal(ids.recall, { unitId: 'a2' }, screens.desk)).reason).toBe('unit_not_authorized: North desk does not command A2. It belongs to Haulers A: add that role to command it')
      expect((await scene.refusal(ids.recall, { unitId: 'r1' }, screens.haulA)).reason).toBe('not_in_picture: Not in your picture')
      expect(await scene.invoke(ids.order, { units: ['a1'], stops: [{ taskId: 'load' }] }, screens.haulA)).toMatchObject({ ok: true })
      expect(scene.unit('a1').lastAction).toMatchObject({ verb: 'send', target: 'load', by: 'Haulers A' })
      // A role set commands the union of its groups.
      expect(await scene.invoke(ids.order, { units: ['b1'], stops: [{ point: { type: 'Point', coordinates: lonLat(0.003) } }] }, screens.bothHaulers)).toMatchObject({ ok: true })
      expect(scene.unit('b1').lastAction).toMatchObject({ verb: 'move', by: 'Haulers A and Haulers B' })
    })
  })

  test('a group\'s role gives its own unit every plan order, and is refused each of them on another group\'s unit, naming that group', async () => {
    await withScene(async scene => {
      const point = (east: number) => ({ type: 'Point', coordinates: lonLat(east) })
      expect(await scene.invoke(ids.order, { units: ['a1'], stops: [{ point: point(0.006) }] }, screens.haulA)).toMatchObject({ ok: true })
      expect(await scene.invoke(ids.order, { units: ['b1'], stops: [{ point: point(0.007) }] }, screens.haulB)).toMatchObject({ ok: true })
      const own: ReadonlyArray<readonly [string, unknown]> = [
        [ids.order, { units: ['a1'], stops: [{ point: point(0.008) }], when: 'after' }],
        [ids.stopRemove, { unitId: 'a1', stopId: 'step-2' }],
        [ids.recall, { unitId: 'a1' }],
      ]
      for (const [capabilityId, input] of own) expect([capabilityId, (await scene.invoke(capabilityId, input, screens.haulA)).ok]).toEqual([capabilityId, true])
      expect(scene.unit('a1')).toMatchObject({ orders: [], lastAction: { verb: 'recall', by: 'Haulers A' } })
      const others: ReadonlyArray<readonly [string, unknown]> = [
        [ids.order, { units: ['b1'], stops: [{ point: point(0.008) }], when: 'after' }],
        [ids.stopRemove, { unitId: 'b1', stopId: 'step-1' }],
        [ids.recall, { unitId: 'b1' }],
      ]
      for (const [capabilityId, input] of others) {
        const refusal = await scene.refusal(capabilityId, input, screens.haulA)
        expect([capabilityId, refusal.code, refusal.reason]).toEqual([capabilityId, 'unit_not_authorized', expect.stringContaining('Haulers B')])
      }
      expect(scene.unit('b1').orders.map(step => [step.id, step.state])).toEqual([['step-1', 'active']])
    })
  })

  test('a group\'s queue holds the tasks its units can serve, and recommendations take only its own units', async () => {
    await withScene(async scene => {
      const listedFor = async (taskId: string, actor: Parameters<OpenScene['query']>[2]) => {
        const answer = await recommendation(scene, taskId, actor)
        return [...answer.proposal?.units ?? [], ...answer.alternatives.flatMap(entry => entry.units), ...answer.whyNot].map(entry => entry.unitId).filter((id, index, all) => all.indexOf(id) === index).sort()
      }
      expect(await listedFor('load', screens.haulA)).toEqual(['a1', 'a2'])
      expect(await listedFor('load', screens.haulB)).toEqual(['b1'])
      expect((await recommendation(scene, 'pair', screens.guards)).proposal?.units.map(entry => entry.unitId)).toEqual(['g1'])
      // Carriers carry nothing a load-less pair task holds; a guard carries no load; nobody's group serves a report.
      expect(await recommendRefusal(scene, 'pair', screens.haulA)).toBe('task_not_in_role_queue: PAIR is not in the queue of Haulers A')
      expect(refusalCode(await recommendRefusal(scene, 'load', screens.guards))).toBe('task_not_in_role_queue')
      expect((await scene.refusal(ids.taskClose, { taskId: 'note' }, screens.haulA)).code).toBe('task_not_in_role_queue')
      // Only the Controller's queue holds a report no group serves.
      expect((await scene.refusal(ids.taskClose, { taskId: 'note' }, screens.desk)).code).toBe('task_not_in_role_queue')
      expect(await scene.invoke(ids.taskClose, { taskId: 'note' }, screens.control)).toMatchObject({ ok: true })
    })
  })

  test('a unit created mid-run joins its group, which then commands it and queues what it serves', async () => {
    await withScene(async scene => {
      const at = { type: 'Point', coordinates: lonLat(0.005) }
      expect((await scene.refusal(ids.unitCreate, { type: types.roadCarrier, side: 'north', at }, screens.control)).reason).toBe('group_required: Name a group: haul-a, haul-b, guards, raid')
      expect((await scene.refusal(ids.unitCreate, { type: types.roadCarrier, side: 'north', group: 'raid', at }, screens.control)).code).toBe('group_side_mismatch')
      expect(await scene.invoke(ids.unitCreate, { type: types.roadCarrier, side: 'north', group: 'guards', at, label: 'Spare' }, screens.control)).toMatchObject({ ok: true })
      expect(scene.object('unit:1')).toMatchObject({ label: 'Spare', packData: { group: 'guards', side: 'north' } })
      // Guards now hold a carrier too, so the carriage task is in their queue.
      expect((await recommendation(scene, 'load', screens.guards)).proposal?.units.map(entry => entry.unitId)).toEqual(['unit:1'])
      expect(await scene.invoke(ids.order, { units: ['unit:1'], stops: [{ point: at }] }, screens.guards)).toMatchObject({ ok: true })
    })
  })

  test('the generality test\'s renamed copy renames groups too: ids, labels, categories, sides and every unit\'s group', async () => {
    const renamed = renameScene(written)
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
    const compiled = await compile(sceneWith(written, { parts: ungrouped }))
    expect<unknown>(compiled.roles).toEqual(roles)
    expect(compiled.initialObjects.filter(object => object.packId === 'fieldwork').some(object => 'group' in (object.packData as object))).toBe(false)
  })
})
