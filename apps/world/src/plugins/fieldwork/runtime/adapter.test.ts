import { describe, expect, test } from 'bun:test'
import { actorIdSchema, commandIdSchema, nowIso, type CommandEnvelope, type SceneId } from '../../../core/model/index.ts'
import type { Kept, Thing } from '@shared/components'
import { formGiven } from '../../../core/scenes/components.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import type { RoutingAdapter } from '../../../routing/protocol.ts'
import { fieldworkCommandIds as ids, fieldworkQueryIds } from '../capabilities.ts'
import { config, dispatchPlugins, engineScene, low, middle, start, templates, top, types } from '../fixtures/engine-harness.ts'
import { compiledScene, engineSceneWith, isoAt, lonLat, openScene, operator, taskItem, unitItem, type OpenScene } from '../fixtures/scene-harness.ts'
import { fieldworkPluginId, fieldworkRuntimeId } from '../../../engines/dispatch/laws/ids.ts'
import type { RecommendAnswer as Recommendation } from '../../../engines/dispatch/laws/recommendation-schema.ts'
import { refusalCode } from '../../../engines/dispatch/laws/refusal.ts'

const point = (east: number, north = 0) => ({ type: 'Point', coordinates: lonLat(east, north) })
/** An order of one stop; a busy unit given `drops` leaves that task for it. */
const send = (units: ReadonlyArray<string>, to: unknown, drops?: string) =>
  ({ units, stops: [to], ...(drops === undefined ? {} : { when: 'now', drops }) })

/** A fleet on the engine fixture configuration: three carriers, a hauler, a flyer, an immobile store, a public site and tasks of every template, one of them needing two carriers. */
const fleet = engineSceneWith({
  ...unitItem('c1', types.roadCarrier, lonLat(0)),
  ...unitItem('c2', types.roadCarrier, lonLat(0, 0.001)),
  ...unitItem('c3', types.roadCarrier, lonLat(0, 0.002)),
  ...unitItem('h1', types.payloadServer, lonLat(0)),
  ...unitItem('d1', types.directCarrier, lonLat(0)),
  ...unitItem('k1', types.inert, lonLat(0.005)),
  ...unitItem('s1', types.publicSite, lonLat(0.02)),
  ...taskItem('low1', templates.load, lonLat(0.01), { [low]: 1 }),
  ...taskItem('low2', templates.load, lonLat(0.012), { [low]: 1 }),
  ...taskItem('mid1', templates.load, lonLat(0.03), { [middle]: 1 }),
  ...taskItem('top1', templates.load, lonLat(0.015), { [top]: 1 }),
  ...taskItem('lift1', templates.lift, lonLat(0.01, 0.01)),
  ...taskItem('haul1', templates.payload, lonLat(0.01, 0.01)),
  ...taskItem('note1', templates.report, lonLat(0.005, 0.005)),
  ...taskItem('two1', templates.load, lonLat(0.008), { [low]: 2 }),
})

const withScene = async (options: Parameters<typeof openScene>[0], body: (scene: OpenScene) => Promise<void>): Promise<void> => {
  const scene = await openScene(options)
  try { await body(scene) } finally { await scene.close() }
}

const accepted = async (scene: OpenScene, capabilityId: string, input: unknown): Promise<void> => {
  const result = await scene.invoke(capabilityId, input)
  if (!result.ok) throw new Error(`${capabilityId} refused: ${result.reason}`)
}

const durableUpserts = (scene: OpenScene, id: string): number =>
  scene.journal.filter(event => event.type === 'object.upserted' && event.object.id === id).length

const healthy = (scene: OpenScene) => expect(scene.connection.health?.().map(entry => entry.state)).toEqual(['ready'])

describe('Fieldwork scene codec', () => {
  const compile = (things: Readonly<Record<string, Thing>>, kinds: Readonly<Record<string, Kept>> = engineScene.arranged.types ?? {}) =>
    compiledScene(engineSceneWith(things, { types: kinds }))

  test('a Definition with a Fieldwork plugin Selection compiles its items into units, sites and tasks of declared types, the same way every time', async () => {
    const things = {
      ...unitItem('c1', types.roadCarrier, lonLat(0), { values: { liftKg: 600 }, base: lonLat(0.001) }),
      ...unitItem('s1', types.publicSite, lonLat(0.02)),
      ...taskItem('t1', templates.load, lonLat(0.01), { [top]: 1, [low]: 2 }),
    }
    const compiled = await compile(things)
    expect((await compile(things)).initialObjects).toEqual(compiled.initialObjects)
    // The configuration a scene compiles to is its kinds in the engine's words: a unit type and a call, written out by hand.
    const kinds = await compiledScene({ arranged: { ...engineScene.arranged, types: {
      crane: { is: 'dispatch-unit', label: 'Crane', set: { icon: 'forklift', tags: ['lift'], public: false, 'mobility-mode': 'road', 'speed-factor': 0.5, 'mobilize-time': 0, provides: ['lift'], 'on-scene-time': 5, 'return-after-idle': 30 } },
      hoist: { is: 'call', label: 'Hoist', set: { icon: 'package', requires: [{ provides: 'lift', count: 1, label: { one: 'crane', other: 'cranes' } }] } },
    } }, told: { version: 0 } })
    expect(kinds.pluginConfigs[fieldworkPluginId]).toEqual({
      hostility: {}, lexicon: {}, loadClasses: [], groups: [],
      priorities: [{ id: 'Q1', label: 'First', code: 'Q1' }, { id: 'Q2', label: 'Second', code: 'Q2' }, { id: 'Q3', label: 'Third', code: 'Q3' }],
      unitTypes: [{
        id: 'crane', label: 'Crane', icon: 'forklift', tags: ['lift'], public: false, properties: [],
        'mobility-mode': 'road', 'speed-factor': 0.5, 'mobilize-time': 0, provides: ['lift'], 'on-scene-time': 5, 'return-after-idle': 30,
      }],
      taskTemplates: [{ id: 'hoist', label: 'Hoist', icon: 'package', requires: [{ provides: 'lift', count: 1, label: { one: 'crane', other: 'cranes' }, where: [] }] }],
    })
    const [unit, site, task] = compiled.initialObjects
    const carrier = config.unitTypes.find(type => type.id === types.roadCarrier)!
    expect(unit).toMatchObject({ id: 'c1', kind: 'mobile_entity', pluginId: fieldworkPluginId, pluginData: {
      type: 'unit', unitType: types.roadCarrier, phase: 'available', integrity: 'healthy', atBase: false, values: { liftKg: 600 },
      presentation: { icon: carrier.icon, typeLabel: carrier.label }, lastAction: { verb: 'create', by: 'scene' },
    } })
    expect(site).toMatchObject({ kind: 'facility', pluginData: { accepting: true, received: {} } })
    expect(task).toMatchObject({ kind: 'incident', pluginData: { type: 'task', priority: config.priorities.at(-1)!.id, loads: { [top]: 1, [low]: 2 }, coverage: { loads: [{ classId: top, waiting: 1, covered: 0 }, { classId: low, waiting: 2, covered: 0 }] } } })
  })

  test('an item is refused for the reason the matching create command would give, and so is a configuration that cannot run', async () => {
    // A type nobody declares is refused as the scene is saved, before its plugin is asked.
    await expect(compile(unitItem('x', 'nope', lonLat(0)))).rejects.toThrow('parts.x: "nope" is neither a component, nor a scene, nor a kept setting of this scene')
    await expect(compile(unitItem('x', types.roadCarrier, lonLat(0), { side: 'north' }))).rejects.toThrow('side_not_declared')
    await expect(compile(unitItem('x', types.roadCarrier, lonLat(0), { values: { liftKg: 5_000 } }))).rejects.toThrow('property_out_of_range')
    await expect(compile(taskItem('x', templates.load, lonLat(0), undefined, { priority: 'nope' }))).rejects.toThrow('unknown_priority')
    await expect(compile({}, { ...engineScene.arranged.types, job: { is: 'call', label: 'Job', set: { icon: 'not-a-symbol' } } })).rejects.toThrow('unknown_icon')
  })

  test('a kind has one name, the scene\'s own, and the engine takes any a scene may give: one like a component beside a thing of that component, one with a hyphen and a dot', async () => {
    // A component that is a whole unit as it is and names no kind of load, found by its role and its values.
    const { players, answers } = formGiven(dispatchPlugins), kept = engineScene.arranged.types!
    const component = Object.keys(players).find(is => {
      const { set } = answers.values!(is)
      return players[is]!.as === 'unit' && answers.whole!(is, set) === undefined && set['carry-classes'] === undefined && set.accepts === undefined
    })!
    const own = `${component}-here`, unit = 'long.range_2', task = 'by-night', load = 'load-on.foot'
    const written = engineSceneWith({ ...unitItem('w1', component, lonLat(0.02)), ...unitItem('w2', own, lonLat(0.03)), ...unitItem(unit, unit, lonLat(0)) }, {
      types: {
        ...kept, [own]: { is: component }, [task]: kept[templates.load]!,
        [unit]: { ...kept[types.roadCarrier]!, set: { ...kept[types.roadCarrier]!.set, 'carry-classes': [load] } },
        [load]: { ...kept[low]!, set: { ...kept[low]!.set, code: 'F' } },
      },
      events: { night: { at: 1, do: [{ add: { 'task-1': { is: task, label: 'T1', at: { lon: 11.01, lat: 59 }, set: { loads: { [load]: 1 } } } } }] } },
    })
    await withScene({ scene: written }, async scene => {
      const { unitTypes, taskTemplates, loadClasses } = scene.compiled.pluginConfigs[fieldworkPluginId] as Record<'unitTypes' | 'taskTemplates' | 'loadClasses', ReadonlyArray<{ readonly id: string }>>
      expect([...unitTypes, ...taskTemplates, ...loadClasses].map(kind => kind.id)).toEqual(expect.arrayContaining([component, own, unit, task, load]))
      expect(['w1', 'w2', unit].map(id => scene.unit(id).unitType)).toEqual([component, own, unit])
      scene.forward(2_000)
      await scene.settle()
      expect(scene.task('task-1')).toMatchObject({ template: task, loads: { [load]: 1 } })
      await accepted(scene, ids.unitCreate, { type: unit, at: point(0.005), label: 'U2' })
      await accepted(scene, ids.order, send([unit], { taskId: 'task-1' }))
      expect(scene.unit(unit)).toMatchObject({ taskId: 'task-1' })
      healthy(scene)
    })
  })
})

describe('a thing that sets words of its kind is a kind of its own', () => {
  type Kinds = Record<'unitTypes' | 'taskTemplates' | 'loadClasses', ReadonlyArray<{ readonly id: string; readonly label: string } & Readonly<Record<string, unknown>>>>
  const kindsOf = (scene: OpenScene) => scene.compiled.pluginConfigs[fieldworkPluginId] as Kinds
  const kindIn = (scene: OpenScene, list: keyof Kinds, id: string) => kindsOf(scene)[list].find(kind => kind.id === id)
  const kept = engineScene.arranged.types!, crate = { is: 'load-class', label: 'Crate', set: { code: 'K', noun: { one: 'crate', other: 'crates' } } }

  test('placed: a unit, a call and a kind of load, each with words of its kind, beside things of the same kinds that set none', async () => {
    const quick = { 'speed-factor': 2, 'carry-capacity': 3, 'carry-classes': ['crate', low], values: { liftKg: 600 } }
    const written = engineSceneWith({
      crate,
      ...unitItem('quick', types.roadCarrier, lonLat(0), quick), ...unitItem('also-quick', types.roadCarrier, lonLat(0), quick), ...unitItem('usual', types.roadCarrier, lonLat(0)),
      ...taskItem('double', templates.lift, lonLat(0.01), { crate: 2 }, { icon: 'flag' }), ...taskItem('single', templates.lift, lonLat(0.01), undefined, { priority: 'Q1' }),
    })
    await withScene({ scene: written }, async scene => {
      // The kind is its part's: the kept setting's words, those the part sets over them, and the kept setting's label.
      // It is called after what the part is, with a number.
      const own = `${types.roadCarrier}:2`, lifting = `${templates.lift}:2`
      expect(['quick', 'also-quick', 'usual'].map(id => scene.unit(id).unitType)).toEqual([own, `${types.roadCarrier}:3`, types.roadCarrier])
      const usual = kindIn(scene, 'unitTypes', types.roadCarrier)!, { values: _values, ...words } = quick
      expect(kindIn(scene, 'unitTypes', own)).toEqual({ ...usual, id: own, ...words })
      expect(usual).toEqual(config.unitTypes.find(type => type.id === types.roadCarrier)! as never)
      // What is the thing's own stays its own.
      expect([scene.unit('quick').values, scene.unit('quick').presentation.typeLabel]).toMatchObject([{ liftKg: 600 }, usual.label])
      const lift = kindIn(scene, 'taskTemplates', templates.lift)!
      expect(kindIn(scene, 'taskTemplates', lifting)).toEqual({ ...lift, id: lifting, icon: 'flag' })
      expect(scene.task('double')).toMatchObject({ template: lifting, loads: { crate: 2 }, priority: lift.priority })
      // A call's urgency is its own word, so it alone makes no kind.
      expect(scene.task('single')).toMatchObject({ template: templates.lift, priority: 'Q1' })
      // A part that is a kind of load is that kind, under its own label.
      expect(kindIn(scene, 'loadClasses', 'crate')).toEqual({ id: 'crate', label: 'Crate', ...crate.set })
      expect(kindsOf(scene).unitTypes).toHaveLength(config.unitTypes.length + 2)
      await accepted(scene, ids.order, send(['quick'], { taskId: 'double' }))
      scene.forward(600_000)
      await scene.settle()
      expect(scene.unit('quick')).not.toMatchObject({ phase: 'available', atBase: true })
      healthy(scene)
    })
  })

  test('added by an event: the same, and an event that brings only a kind of load changes nothing when it comes', async () => {
    const written = engineSceneWith(unitItem('usual', types.roadCarrier, lonLat(0)), { events: {
      late: { at: 1, do: [{ add: {
        ...unitItem('quick', types.roadCarrier, lonLat(0), { 'carry-classes': ['crate'], values: { liftKg: 600 } }),
        ...taskItem('double', templates.load, lonLat(0.01), { crate: 2 }, { icon: 'flag' }),
      } }] },
      loads: { at: 1, do: [{ add: { crate } }] },
    } })
    await withScene({ scene: written }, async scene => {
      expect(scene.compiled.timeline!.cues.map(cue => cue.id)).toEqual(['late'])
      scene.forward(2_000)
      await scene.settle()
      // The scene numbers the units its events bring; a call keeps its name.
      const own = `${types.roadCarrier}:2`
      expect(scene.unit('unit-1')).toMatchObject({ unitType: own, values: { liftKg: 600 }, presentation: { typeLabel: kept[types.roadCarrier]!.label } })
      expect(scene.task('double')).toMatchObject({ template: `${templates.load}:2`, loads: { crate: 2 } })
      expect(kindIn(scene, 'unitTypes', own)).toMatchObject({ 'carry-classes': ['crate'], 'mobility-mode': 'road' })
      healthy(scene)
    })
  })

  test('a name an event brings is nowhere in the configuration, which is read before it happens', async () => {
    const compiled = await compiledScene(engineSceneWith(unitItem('usual', types.roadCarrier, lonLat(0)), { events: { late: { at: 600, do: [{ add: {
      ...unitItem('hostage-taker', types.roadCarrier, lonLat(0), { 'speed-factor': 2 }), ...taskItem('bomb-threat', templates.load, lonLat(0.01), undefined, { icon: 'flag' }),
    } }] } } }))
    expect(JSON.stringify(compiled.pluginConfigs)).not.toMatch(/hostage-taker|bomb-threat/)
  })

  test('a name is free again once its thing is gone: each thing that has it is made of its own kind', async () => {
    const written = engineSceneWith(unitItem('a', types.roadCarrier, lonLat(0), { 'speed-factor': 2 }), { events: {
      back: { at: 2, do: [{ add: unitItem('a', types.directCarrier, lonLat(0)) }] },
      gone: { at: 1, do: [{ remove: ['a'] }] },
    } })
    await withScene({ scene: written }, async scene => {
      expect(scene.unit('a').unitType).toBe(`${types.roadCarrier}:2`)
      scene.forward(3_000)
      await scene.settle()
      expect(scene.object('a')).toBeUndefined()
      expect(scene.unit('unit-1').unitType).toBe(types.directCarrier)
      healthy(scene)
    })
  })

  test('a kind of load placed with no words of its own is one more kind, so what it holds is refused where another has it already', async () => {
    await expect(compiledScene(engineSceneWith({ box: { is: low, label: 'Box' } }))).rejects.toThrow('duplicate_code')
  })

  test('what a thing is may have the longest name there is, and a thing any name: its kind has one of its own, within that length', async () => {
    const long = 'n'.repeat(128), bare = kept[types.roadCarrier]!
    const written = engineSceneWith({
      ...unitItem('dispatch-unit', types.roadCarrier, lonLat(0), { 'speed-factor': 2 }), ...unitItem('call', types.roadCarrier, lonLat(0)),
      ...unitItem(types.directCarrier, types.roadCarrier, lonLat(0), { 'speed-factor': 3 }), [long]: { ...unitItem(long, long, lonLat(0), { 'speed-factor': 4 })[long]!, label: 'Long' },
    }, { types: { ...kept, [long]: bare } })
    await withScene({ scene: written }, async scene => {
      const named = ['dispatch-unit', 'call', types.directCarrier, long].map(id => scene.unit(id).unitType)
      expect(named).toEqual([`${types.roadCarrier}:2`, types.roadCarrier, `${types.roadCarrier}:3`, `${long.slice(0, 120)}:2`])
      expect(named.map(id => kindIn(scene, 'unitTypes', id)!['speed-factor'])).toEqual([2, 1, 3, 4])
      expect(kindIn(scene, 'unitTypes', types.directCarrier)).toEqual(config.unitTypes.find(type => type.id === types.directCarrier)! as never)
      healthy(scene)
    })
  })

  test('a word out of range, or a kind of load no one declares, is refused at the word, where the thing stands or the event adds it', async () => {
    const why = async (parts: Readonly<Record<string, Thing>>, added?: Readonly<Record<string, Thing>>): Promise<string> =>
      await compiledScene(engineSceneWith(parts, added && { events: { late: { at: 1, do: [{ add: added }] } } })).then(() => 'compiled', (error: { readonly issues?: ReadonlyArray<{ readonly path: ReadonlyArray<PropertyKey>; readonly message: string }>; readonly message: string }) =>
        error.issues?.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ') ?? error.message)
    const slow = unitItem('x', types.roadCarrier, lonLat(0), { 'carry-capacity': 0 }), odd = { x: { ...crate, set: { ...crate.set, code: 'too long a code' } } }
    expect(await why(slow)).toStartWith('parts.x.set.carry-capacity: ')
    expect(await why({}, slow)).toStartWith('events.late.do.0.add.x.set.carry-capacity: ')
    expect(await why(taskItem('x', templates.load, lonLat(0), undefined, { requires: [{ provides: 'aid', count: 0, label: { one: 'a', other: 'b' } }] }))).toStartWith('parts.x.set.requires.0.count: ')
    expect(await why(odd)).toStartWith('parts.x.set.code: ')
    expect(await why({}, odd)).toStartWith('events.late.do.0.add.x.set.code: ')
    expect(await why(unitItem('x', types.roadCarrier, lonLat(0), { 'carry-classes': ['nothing'] }))).toStartWith('parts.x.set.carry-classes.0: unknown_load_class')
    // A group is part of the beginning: no event brings one.
    expect(await why({}, { crew: { is: 'group', label: 'Crew', set: { category: 'Crews' } } })).toBe('events.late.do.0: fieldwork has no capability that does this')
  })
})

describe('Fieldwork commands on a running clock', () => {
  test('commit checks read the current state: busy, covered, idempotent re-send, priority and stale diverts', async () => {
    await withScene({ scene: fleet }, async scene => {
      await accepted(scene, ids.order, send(['c1'], { taskId: 'low1' }))
      scene.forward(1_000)
      expect(await scene.refusal(ids.order, send(['c1'], { taskId: 'top1' }))).toMatchObject({ code: 'when_required' })

      const before = durableUpserts(scene, 'c1')
      await accepted(scene, ids.order, send(['c1'], { taskId: 'low1' }, 'low1'))
      expect(durableUpserts(scene, 'c1')).toBe(before)
      expect(scene.unit('c1')).toMatchObject({ phase: 'mobilizing', taskId: 'low1' })

      expect(await scene.refusal(ids.order, send(['c3'], { taskId: 'low1' }))).toEqual({ code: 'requirement_covered', reason: 'requirement_covered: LOW1 needs nothing more than C3 provides' })

      await accepted(scene, ids.order, send(['c2'], { taskId: 'mid1' }))
      scene.forward(1_000)
      // Load says nothing of priority: MID1 and LOW2 both take the lowest, so taking C2 off MID1 is the caller's decision.
      expect((await scene.refusal(ids.order, send(['c2'], { taskId: 'low2' }, 'low1'))).reason)
        .toBe('drops_mismatch: C2 works for MID1 (mid1): name it in drops to take C2 off it')

      await accepted(scene, ids.order, send(['c1'], { taskId: 'top1' }, 'low1'))
      expect(scene.unit('c1')).toMatchObject({ taskId: 'top1', lastAction: { verb: 'divert', target: 'top1', cause: 'from LOW1', by: 'actor:operator' } })
      expect(scene.task('low1')).toMatchObject({ loads: { [low]: 1 }, alerts: [{ code: 'work_returned' }], coverage: { loads: [{ classId: low, waiting: 1, covered: 0 }] } })
      healthy(scene)
    })
  })

  test('a re-send to the task a unit serves changes nothing, even while work returned to that task waits', async () => {
    await withScene({ scene: fleet }, async scene => {
      await accepted(scene, ids.order, send(['c1', 'c2'], { taskId: 'two1' }))
      scene.forward(1_000)
      await accepted(scene, ids.recall, { unitId: 'c2' })
      await scene.settle()
      const alerts = scene.task('two1').alerts
      expect(alerts).toMatchObject([{ code: 'work_returned', message: 'C2 released from TWO1 · 2 people waiting' }])
      const upserts = () => ({ task: durableUpserts(scene, 'two1'), unit: durableUpserts(scene, 'c1') })
      const before = upserts()
      await accepted(scene, ids.order, send(['c1'], { taskId: 'two1' }, 'two1'))
      await scene.settle()
      expect(upserts()).toEqual(before)
      expect(scene.task('two1').alerts).toEqual(alerts)
      expect(scene.unit('c1')).toMatchObject({ phase: 'mobilizing', taskId: 'two1' })
    })
  })

  test('release and move: a busy unit sent to a point now leaves its task, which reopens, and is then free', async () => {
    await withScene({ scene: fleet }, async scene => {
      await accepted(scene, ids.order, send(['c2'], { taskId: 'mid1' }))
      scene.forward(5_000)
      expect(scene.task('mid1').coverage.loads).toEqual([{ classId: middle, waiting: 1, covered: 1 }])
      await accepted(scene, ids.order, send(['c2'], { point: point(0, 0.003) }, 'mid1'))
      expect(scene.unit('c2')).toMatchObject({ phase: 'en-route', lastAction: { verb: 'move' } })
      expect(scene.unit('c2').taskId).toBeUndefined()
      expect(scene.task('mid1')).toMatchObject({ alerts: [{ code: 'work_returned', message: 'C2 released from MID1 · 1 person waiting' }], coverage: { loads: [{ classId: middle, waiting: 1, covered: 0 }] } })
      scene.forward(1_000)
      await accepted(scene, ids.order, send(['c2'], { point: point(0, 0.004) }))
      expect(scene.unit('c2')).toMatchObject({ phase: 'en-route', lastAction: { verb: 'move' } })
    })
  })

  test('arrival, load and site checks follow the unit as the clock runs on', async () => {
    await withScene({ scene: fleet }, async scene => {
      await accepted(scene, ids.order, send(['c1'], { taskId: 'low1' }))
      const legS = scene.unit('c1').leg!.durationMs / 1_000
      scene.forward(2_000 + Math.ceil(legS * 1_000) + 500)
      await scene.settle()
      expect(scene.unit('c1').phase).toBe('on-task')
      expect((await scene.refusal(ids.order, send(['c1'], { taskId: 'top1' }, 'low1'))).reason)
        .toBe('divert_after_arrival: C1 is working at LOW1; recall it or move it')

      scene.forward(3_000)
      await scene.settle()
      expect(scene.unit('c1')).toMatchObject({ phase: 'transporting', siteId: 's1', load: { [low]: 1 }, lastAction: { verb: 'deliver', by: 'standing-order:deliver' } })
      expect(await scene.refusal(ids.order, send(['c1'], { taskId: 'top1' }))).toEqual({ code: 'unit_loaded', reason: 'unit_loaded: C1 has 1 person on board, deliver first' })
      expect((await scene.refusal(ids.recall, { unitId: 'c1' })).code).toBe('unit_loaded')

      await accepted(scene, ids.siteSet, { siteId: 's1', accepting: false })
      expect(scene.unit('c1')).toMatchObject({ phase: 'holding', alerts: [{ code: 'deliver_failed', message: 'Deliver failed: No site accepts 1 person' }] })
      expect(await scene.refusal(ids.order, send(['c1'], { siteId: 's1' }))).toEqual({ code: 'site_not_accepting', reason: 'site_not_accepting: S1 is not accepting' })
      expect(await scene.refusal(ids.order, send(['c1'], { siteId: 'c3' }))).toEqual({ code: 'not_a_site', reason: 'not_a_site: C3 is no place to go to: it moves' })
      healthy(scene)
    })
  })

  test('unavailable, unmet, closed and unknown records, and create and adjust refusals, each name their code', async () => {
    await withScene({ scene: fleet }, async scene => {
      scene.forward(10_000)
      expect(await scene.refusal(ids.order, send(['k1'], { point: point(0.006) }))).toEqual({ code: 'unit_unavailable', reason: 'unit_unavailable: K1 cannot move' })
      expect(await scene.refusal(ids.order, send(['h1'], { taskId: 'haul1' }))).toEqual({ code: 'requirement_unmet', reason: 'requirement_unmet: H1 · Payload 300 kg · needs ≥ 500 kg' })
      expect(await scene.refusal(ids.order, send(['d1'], { taskId: 'lift1' }))).toEqual({ code: 'requirement_unmet', reason: 'requirement_unmet: Lift not declared on Flyer' })
      expect(await scene.refusal(ids.order, send(['ghost'], { taskId: 'low1' }))).toEqual({ code: 'not_in_picture', reason: 'not_in_picture: Not in your picture' })

      await accepted(scene, ids.taskClose, { taskId: 'note1', reason: 'Acknowledged' })
      expect(scene.task('note1')).toMatchObject({ closedAtMs: scene.nowMs(), lastAction: { verb: 'close', cause: 'Acknowledged' } })
      expect(await scene.refusal(ids.order, send(['d1'], { taskId: 'note1' }))).toEqual({ code: 'task_closed', reason: 'task_closed: NOTE1 is closed' })
      expect((await scene.refusal(ids.taskClose, { taskId: 'note1' })).code).toBe('task_closed')

      expect((await scene.refusal(ids.unitCreate, { type: types.roadCarrier, at: point(0), side: 'north' })).reason).toBe('side_not_declared: This scene declares no sides, so "north" is not one')
      expect((await scene.refusal(ids.taskCreate, { template: templates.load, at: point(0), loads: { [low]: 1 }, label: 'X', side: 'north' })).code).toBe('side_not_declared')
      expect((await scene.refusal(ids.unitCreate, { type: 'nope', at: point(0) })).code).toBe('unknown_unit_type')
      expect((await scene.refusal(ids.taskCreate, { template: templates.load, at: point(0), label: 'Bare', priority: 'nope' })).code).toBe('unknown_priority')
      expect((await scene.refusal(ids.unitAdjust, { unitId: 'c3', values: { liftKg: 5_000 }, reason: 'Test' })).reason).toBe('property_out_of_range: Lift 5000 is outside 0–1000 kg')
      expect((await scene.refusal(ids.unitAdjust, { unitId: 'c3', values: { nope: 1 }, reason: 'Test' })).code).toBe('unknown_property')

      await accepted(scene, ids.unitAdjust, { unitId: 'c3', values: { liftKg: 600 }, reason: 'Refitted' })
      await accepted(scene, ids.order, send(['c3'], { taskId: 'lift1' }))
      expect((await scene.refusal(ids.unitAdjust, { unitId: 'c3', values: { liftKg: 450 }, reason: 'Worn' })).reason)
        .toBe('requirement_unmet: LIFT1: C3 · Lift 450 kg · needs ≥ 500 kg')
      healthy(scene)
    })
  })

  test('a road send the router cannot serve is refused routing_unavailable and leaves the runtime healthy', async () => {
    const direct = createDirectRoutingAdapter()
    const offline: RoutingAdapter = { ...direct, id: 'offline', route: async () => { throw new Error('Router offline') } }
    await withScene({ scene: fleet, routing: offline }, async scene => {
      expect(await scene.refusal(ids.order, send(['c1'], { taskId: 'low1' }))).toEqual({ code: 'routing_unavailable', reason: 'routing_unavailable: No route for C1: Router offline' })
      expect(scene.unit('c1').phase).toBe('available')
      await accepted(scene, ids.order, send(['d1'], { taskId: 'low1' }))
      healthy(scene)
    })
  })

  test('deleting a committed unit releases its share of the task; a unit carrying load cannot be deleted', async () => {
    await withScene({ scene: fleet }, async scene => {
      await accepted(scene, ids.order, send(['d1'], { taskId: 'top1' }))
      expect(scene.task('top1').coverage.loads).toEqual([{ classId: top, waiting: 1, covered: 1 }])
      await accepted(scene, 'world.object.delete', { objectId: 'd1' })
      await scene.settle()
      expect(scene.object('d1')).toBeUndefined()
      expect(scene.task('top1').coverage.loads).toEqual([{ classId: top, waiting: 1, covered: 0 }])

      await accepted(scene, ids.order, send(['c1'], { taskId: 'low1' }))
      scene.forward(60_000)
      await scene.settle()
      expect(scene.unit('c1').load).toEqual({ [low]: 1 })
      expect(await scene.invoke('world.object.delete', { objectId: 'c1' })).toMatchObject({ ok: false, reason: 'unit_loaded: C1 has 1 person on board, deliver first' })
      healthy(scene)
    })
  })
})

describe('Fieldwork recommendations through the scene', () => {
  const recommendFor = (scene: OpenScene, taskId: string) => scene.query<Recommendation>(fieldworkQueryIds.recommend, { taskId })

  test('units not proposed carry their reasons in property words, and once the free units are busy or deleted nothing is proposed', async () => {
    await withScene({ scene: fleet }, async scene => {
      expect(await recommendFor(scene, 'haul1')).toMatchObject({
        proposal: null,
        whyNot: [{ unitId: 'h1', label: 'H1', reasons: ['H1 · Payload 300 kg · needs ≥ 500 kg'] }],
      })

      await accepted(scene, ids.order, send(['c1'], { taskId: 'low1' }))
      await accepted(scene, ids.order, send(['c2'], { taskId: 'mid1' }))
      for (const objectId of ['c3', 'd1']) await accepted(scene, 'world.object.delete', { objectId })
      const top = await recommendFor(scene, 'top1')
      expect(top.proposal).toBeNull()
      expect(top.whyNot.map(entry => entry.unitId)).toEqual(['c1', 'c2'])
      healthy(scene)
    })
  })

  test('while the router cannot answer a table, recommend still proposes units with unavailable ETAs and the runtime stays healthy', async () => {
    const direct = createDirectRoutingAdapter()
    const tableDown: RoutingAdapter = { ...direct, id: 'table-down', table: async () => { throw new Error('Router offline') } }
    await withScene({ scene: fleet, routing: tableDown }, async scene => {
      const top = await recommendFor(scene, 'top1')
      expect(top.proposal).toMatchObject({ covers: { covered: 1, needed: 1 }, units: [{ unitId: 'd1', eta: { kind: 'straight-line' } }] })
      const alternatives = top.alternatives.flatMap(entry => entry.units)
      expect(alternatives.map(entry => entry.unitId)).toEqual(['c1', 'c2', 'c3'])
      for (const entry of alternatives) {
        expect(entry.eta).toEqual({ kind: 'unavailable', reason: 'routing_unavailable: ETA unavailable: Router offline', straightDistanceM: expect.any(Number) })
        expect(entry.eta.kind === 'unavailable' && entry.eta.straightDistanceM).toBeGreaterThan(0)
      }
      healthy(scene)
    })
  })
})

describe('Fieldwork runtime refusals and faults', () => {
  const envelope = (id: string, kind: string, payload: unknown, roleIds?: ReadonlyArray<string>): CommandEnvelope => ({
    id: commandIdSchema.parse(id),
    sceneId: 'scene-fieldwork-open' as SceneId,
    actorId: actorIdSchema.parse('actor:operator'),
    kind,
    targetObjectIds: [],
    payload,
    issuedAt: nowIso(),
    ...(roleIds === undefined ? {} : { roleIds }),
  })
  const reasonOf = (result: Awaited<ReturnType<OpenScene['connection']['sendCommand']>>): string => {
    if (result.ok) throw new Error('Expected a refusal')
    refusalCode(result.reason)
    return result.reason
  }

  test('input that does not parse is the caller\'s mistake; a fault while running a command fails the runtime, which then refuses every command', async () => {
    await withScene({ scene: fleet }, async scene => {
      expect(reasonOf(await scene.connection.sendCommand(envelope('bad-input', ids.recall, { unitId: 'c1', extra: true }), {}))).toStartWith('invalid_input: ')
      healthy(scene)

      // Core stamps a viewer only from roles the scene declares, and this scene declares none: a viewer reaching it is a fault.
      expect(reasonOf(await scene.connection.sendCommand(envelope('forged-roles', ids.recall, { unitId: 'c1' }, ['ground']), { viewer: { roleIds: ['ground'], class: 'operator', sees: 'all' } })))
        .toBe('runtime_unavailable: The Fieldwork runtime failed running world.fieldwork.unit.recall: The caller holds role ground, which this scene does not declare')
      expect(scene.connection.health?.()).toMatchObject([{ state: 'failed', lastFailure: { operation: 'command' } }])
      expect(await scene.refusal(ids.recall, { unitId: 'c1' })).toEqual({ code: 'runtime_unavailable', reason: 'runtime_unavailable: The Fieldwork runtime is unavailable; inspect runtime health' })
      expect(scene.unit('c1').phase).toBe('available')
    })
  })
})

describe('Fieldwork standing orders in a scene', () => {
  test('a return whose routing fails raises an alert and holds the unit; the runtime stays healthy and the unit returns once routing is back', async () => {
    const direct = createDirectRoutingAdapter()
    const router = { online: true }
    const switchable: RoutingAdapter = {
      ...direct,
      id: 'switchable',
      route: async request => {
        if (!router.online) throw new Error('Router offline')
        return await direct.route(request)
      },
    }
    const written = engineSceneWith({ ...unitItem('g1', types.pairServer, lonLat(0)), ...unitItem('g2', types.pairServer, lonLat(0, 0.001)), ...taskItem('w1', templates.pair, lonLat(0.005)) })
    await withScene({ scene: written, routing: switchable }, async scene => {
      await accepted(scene, ids.order, send(['g1', 'g2'], { taskId: 'w1' }))
      scene.forward(30_000)
      await scene.settle()
      expect(scene.task('w1').closedAtMs).toBeDefined()
      const idleSince = scene.unit('g1').phaseSinceMs
      expect(scene.unit('g1')).toMatchObject({ phase: 'available', atBase: false })

      router.online = false
      scene.forward(idleSince + 35_000 - scene.nowMs())
      await scene.settle()
      expect(scene.unit('g1')).toMatchObject({ phase: 'available', alerts: [{ code: 'return_failed', message: 'Return failed: No route for G1: Router offline', sinceMs: idleSince + 30_000 }] })
      expect(scene.object('g1')?.alerts).toMatchObject([{ kind: 'return_failed', severity: 'warning' }])
      healthy(scene)

      router.online = true
      scene.forward(2_000)
      await scene.settle()
      expect(scene.unit('g1')).toMatchObject({ phase: 'returning', alerts: [], lastAction: { verb: 'recall', by: 'standing-order:return' } })
      healthy(scene)
    })
  })
})

describe('Fieldwork on the scene timeline', () => {
  test('unit.create and task.create are cue targets, and a later cue commands what they created, a call by its name', async () => {
    const [unit, call] = [unitItem('reinforce', types.roadCarrier, lonLat(0.001)).reinforce!, taskItem('call', templates.load, lonLat(0.01), { [middle]: 1 }).call!]
    const events = {
      // A unit an event adds without a label is named by its type, as unit.create names it.
      reinforce: { at: 5, do: [{ add: { reinforce: { is: unit.is, at: unit.at! } } }] },
      call: { at: 10, do: [{ add: { call: { ...call, label: 'Cue task' } } }] },
      dispatch: { at: 15, do: [{ tell: 'unit.order', by: 'fieldwork', with: { units: ['unit-1'], stops: [{ taskId: 'call' }] } }] },
    }
    await withScene({ scene: engineSceneWith(unitItem('c1', types.roadCarrier, lonLat(0)), { events }), paused: true }, async scene => {
      expect(scene.compiled.timeline?.cues.flatMap(cue => cue.actions.map(action => action.type === 'invoke_capability' ? action.capabilityId : action.type))).toEqual([ids.unitCreate, ids.taskCreate, ids.order])
      await scene.scene.runMaximumPace(isoAt(start + 20_000), { shouldStop: () => false })
      expect(scene.journal.filter(event => event.type === 'notification.emitted').map(event => JSON.stringify(event))).toEqual([])
      const carrier = config.unitTypes.find(type => type.id === types.roadCarrier)!
      expect(scene.object('unit-1')?.label).toBe(`${carrier.label} 2`)
      expect(scene.unit('unit-1')).toMatchObject({ unitType: types.roadCarrier, phase: 'en-route', phaseSinceMs: start + 17_000, taskId: 'call', lastAction: { verb: 'send', by: 'actor:scene-timeline', atMs: start + 15_000 } })
      expect(scene.object('call')?.label).toBe('Cue task')
      expect(scene.task('call')).toMatchObject({ createdAtMs: start + 10_000, priority: config.priorities.at(-1)!.id, lastAction: { verb: 'create', by: 'actor:scene-timeline' } })
      expect(scene.journal.filter(event => event.type === 'notification.emitted').map(event => JSON.stringify(event))).toEqual([])
    })
  })
})

describe('a unit driven by hand', () => {
  test('its places move it for everyone and none is written into the history', async () => {
    const written = engineSceneWith({ ...unitItem('c1', types.roadCarrier, lonLat(0)), ...taskItem('t1', templates.load, lonLat(0.03), { [top]: 1 }) })
    await withScene({ scene: written }, async scene => {
      await accepted(scene, ids.order, send(['c1'], { taskId: 't1' }))
      await accepted(scene, ids.halt, { unitId: 'c1', halted: true })
      // Its turnout runs on while it is stopped.
      scene.forward(5_000)
      await accepted(scene, ids.place, { unitId: 'c1', at: point(0.001), speedMps: 9 })
      const before = scene.journal.length
      for (const east of [0.002, 0.003, 0.004]) {
        scene.forward(1_000)
        await accepted(scene, ids.place, { unitId: 'c1', at: point(east), speedMps: 9 })
        expect(scene.object('c1')?.spatial.position).toMatchObject({ point: point(east), speedMps: 9 })
      }
      // Coming to rest where it already is shows too.
      await accepted(scene, ids.place, { unitId: 'c1', at: point(0.004), speedMps: 0 })
      expect(scene.object('c1')?.spatial.position?.speedMps).toBe(0)
      expect(scene.journal.length).toBe(before)
      healthy(scene)
    })
  })

  test('without a word from its driver it goes on by itself, one that was only stopped does not, and nobody is lost while the scene is paused', async () => {
    const written = engineSceneWith({ ...unitItem('c1', types.roadCarrier, lonLat(0)), ...unitItem('c2', types.roadCarrier, lonLat(0)) })
    for (const paused of [false, true]) await withScene({ scene: written, paused, handSilenceMs: 500 }, async scene => {
      await accepted(scene, ids.halt, { unitId: 'c1', halted: true, byHand: true })
      await accepted(scene, ids.halt, { unitId: 'c2', halted: true })
      await Bun.sleep(2_200)
      expect([scene.unit('c1').held, scene.unit('c2').held]).toEqual([paused ? true : undefined, true])
      if (!paused) expect(scene.unit('c1').lastAction).toMatchObject({ verb: 'resume', by: 'standing-order:hand-lost' })
      healthy(scene)
    })
  })

  test('an AI agent may stop a unit but not drive it', async () => {
    const agent = { ...operator, id: 'actor:agent' as typeof operator.id, role: 'ai_agent' as const }
    await withScene({ scene: engineSceneWith(unitItem('c1', types.roadCarrier, lonLat(0))) }, async scene => {
      expect(await scene.invoke(ids.halt, { unitId: 'c1', halted: true }, agent)).toMatchObject({ ok: true })
      expect(await scene.refusal(ids.place, { unitId: 'c1', at: point(0.001), speedMps: 9 }, agent)).toMatchObject({ code: 'command_not_accepted' })
    })
  })
})

describe('Fieldwork checkpoint and restore', () => {
  test('a scene restored from a checkpoint continues exactly as the original does', async () => {
    const written = engineSceneWith({ ...unitItem('c1', types.roadCarrier, lonLat(0)), ...unitItem('s1', types.publicSite, lonLat(0.02)), ...taskItem('t1', templates.load, lonLat(0.03), { [top]: 1 }) })
    await withScene({ scene: written, paused: true }, async original => {
      await accepted(original, ids.order, send(['c1'], { taskId: 't1' }))
      await original.scene.runMaximumPace(isoAt(start + 20_000), { shouldStop: () => false })
      const checkpoint = await original.scene.checkpointForCopy()
      const runtimeState = checkpoint.runtimeStates[fieldworkRuntimeId]
      expect(runtimeState).toMatchObject({ revision: 0, serials: { unit: 1, task: 1 }, engine: { timeMs: start + 20_000, units: { c1: { progressMs: 18_000 } } } })
      await expect(openScene({ scene: written, restore: { snapshot: checkpoint.snapshot, runtimeState: null } })).rejects.toThrow('Fieldwork runtime state is missing on a restored scene')

      await withScene({ scene: written, restore: { snapshot: checkpoint.snapshot, runtimeState } }, async restored => {
        for (const scene of [original, restored]) await scene.scene.runMaximumPace(isoAt(start + 140_000), { shouldStop: () => false })
        for (const id of ['c1', 's1', 't1']) {
          expect(restored.object(id)?.pluginData).toEqual(original.object(id)?.pluginData)
          expect(restored.object(id)?.spatial.position?.point).toEqual(original.object(id)?.spatial.position?.point)
        }
        expect(restored.unit('c1')).toMatchObject({ phase: 'transporting', siteId: 's1', load: { [top]: 1 } })
        expect(restored.task('t1').closedAtMs).toBeDefined()
        expect(await restored.query<unknown>(fieldworkQueryIds.configuration, {})).toEqual({ revision: 0, config })
      })
    })
  })

  test('a restore whose saved progress belongs to a leg the unit has since left is refused, never applied to its new leg', async () => {
    const scene = engineSceneWith({ ...unitItem('c1', types.roadCarrier, lonLat(0)), ...taskItem('t1', templates.load, lonLat(0.03), { [top]: 1 }) })
    await withScene({ scene, paused: true }, async original => {
      await accepted(original, ids.order, send(['c1'], { taskId: 't1' }))
      await original.scene.runMaximumPace(isoAt(start + 20_000), { shouldStop: () => false })
      const beforeRecall = await original.scene.checkpointForCopy()
      await accepted(original, ids.recall, { unitId: 'c1' })
      const afterRecall = await original.scene.checkpointForCopy()
      expect(original.unit('c1')).toMatchObject({ phase: 'returning', lastAction: { verb: 'recall' } })
      await expect(openScene({ scene, restore: { snapshot: afterRecall.snapshot, runtimeState: beforeRecall.runtimeStates[fieldworkRuntimeId] } }))
        .rejects.toThrow('c1: the saved leg progress measures another leg than the unit\'s canonical one')
    })
  })
})
