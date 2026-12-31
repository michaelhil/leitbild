import { roleClassForRoleSet, routeDistanceMeters, type CommandResult, type CompiledScene, type GeoJsonPoint, type OperationalObject } from '../../../core/model/index.ts'
import type { StoredScene } from '../../../core/scenes/stored.ts'
import type { Actor } from '../../../core/scenes/actors.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import type { RoutingAdapter } from '../../../routing/protocol.ts'
import { fieldworkCommandIds, fieldworkQueryIds } from '../capabilities.ts'
import type { UnitType } from '../../../engines/dispatch/laws/config-schema.ts'
import { trackDataSchema } from '../../../engines/dispatch/laws/engine/combat-model.ts'
import { fieldworkDataSchema, type TaskData, type UnitData } from '../../../engines/dispatch/laws/engine/model.ts'
import type { RecommendAnswer } from '../../../engines/dispatch/laws/recommendation-schema.ts'
import type { Situation, SituationCall, UnitOptions } from '../../../engines/dispatch/laws/situation/schema.ts'
import { borderConfig, sideTypes } from './border-harness.ts'
import { openScene, type OpenScene } from './scene-harness.ts'
import { capabilityOf, hasCapability } from '../../../engines/dispatch/laws/unit-capabilities.ts'

/**
 * Test-only demo plays of the halden-border scene on a real scene, every
 * Blue order given through the dispatch Capabilities by a desk holding a
 * preset's roles. The good dispatcher reads world.fieldwork.situation, takes
 * each unserved call in list order and sends its recommendation's ready
 * order; at a beat it gives the order the beat names. Red, when a person plays it, gives its orders on its own preset's
 * roles. A play records what the objectives are judged on: when each task
 * closed, when Blue first identified an enemy shooter, the steps each side
 * lost, and every call each screen made; and what the pacing is judged on:
 * when each preset had something to decide, and how soon a unit could reach
 * each task from where the units stood when it came in. A play runs on the
 * direct router unless it is given another, such as a slowed one standing in
 * for road timings. Production code never imports this file.
 */

export const stepS = 5

/** A Blue order at a beat, given by taps once the scene reaches `atS`, to a unit of `group`: a decision for every preset holding that group's role. */
export interface Beat {
  readonly atS: number
  readonly name: string
  readonly group: string
  readonly act: (play: DemoContext) => Promise<void>
}

/** A Red order, given on Red's roles once the scene reaches `atS`: its input as given, or as read from the scene then, such as a call a cue created. */
export interface RedOrder {
  readonly atS: number
  readonly capabilityId: string
  readonly input: unknown | ((play: DemoContext) => unknown)
}

/** A command a desk gave and what the scene answered. */
export interface ScreenCall {
  readonly capabilityId: string
  readonly input: unknown
  readonly result: CommandResult
}

/** A desk: a screen holding a preset's roles, reading and ordering through the Capabilities, with every command it gave. */
export interface Screen {
  readonly actor: Actor
  readonly calls: ReadonlyArray<ScreenCall>
  readonly situation: () => Promise<Situation>
  readonly recommend: (taskId: string) => Promise<RecommendAnswer | undefined>
  readonly options: (unitId: string) => Promise<UnitOptions>
  readonly command: (capabilityId: string, input: unknown) => Promise<CommandResult>
}

/** A screen of a role scene holding these roles, as core resolves its connection. */
export const roleScreen = (scene: OpenScene, ...roleIds: ReadonlyArray<string>): Actor => {
  const declaration = scene.scene.roles()
  if (declaration === null) throw new Error('A role screen needs a scene that declares roles')
  return { id: `actor:screen-${roleIds.join('-')}` as Actor['id'], label: `Screen ${roleIds.join(', ')}`, role: roleClassForRoleSet(declaration, roleIds), roleIds }
}

export const openScreen = (scene: OpenScene, actor: Actor): Screen => {
  const calls: ScreenCall[] = []
  return {
    actor,
    calls,
    situation: () => scene.query<Situation>(fieldworkQueryIds.situation, {}, actor),
    // A call outside the desk's queue has no recommendation for it.
    recommend: taskId => scene.query<RecommendAnswer>(fieldworkQueryIds.recommend, { taskId }, actor).then(answer => answer, () => undefined),
    options: unitId => scene.query<UnitOptions>(fieldworkQueryIds.unitOptions, { unitId }, actor),
    command: async (capabilityId, input) => {
      const result = await scene.invoke(capabilityId, input, actor)
      calls.push({ capabilityId, input, result })
      return result
    },
  }
}

/** Moves the running scene clock on and waits until the scene has published what changed. */
export const runFor = async (scene: OpenScene, ms: number): Promise<void> => {
  scene.forward(ms)
  await scene.settle()
}

/** A call still short of what it needs: a requirement not filled or load not covered. */
export const isUnserved = (call: SituationCall): boolean => call.needs.some(need => need.kind === 'requirement'
  ? need.enRoute + need.onTask + need.completed < need.count
  : need.covered < need.waiting)

export interface DemoContext {
  readonly scene: OpenScene
  readonly screen: Screen
  /** The watching preset screens, by preset id. */
  readonly watchers: ReadonlyMap<string, Screen>
  /** The scene as it compiled for the scene. */
  readonly compiled: CompiledScene
  readonly units: () => ReadonlyArray<UnitData & { readonly id: string; readonly label: string }>
  readonly tasks: () => ReadonlyArray<TaskData & { readonly id: string; readonly label: string }>
  /** The task a timeline cue created, by the label its input gives. */
  readonly cueTask: (cueId: string) => TaskData & { readonly id: string; readonly label: string }
}

export interface DemoOutcome {
  /** Scene seconds at which each task closed, by label; absent while open. */
  readonly closedAtS: ReadonlyMap<string, number>
  readonly createdAtS: ReadonlyMap<string, number>
  readonly sides: ReadonlyMap<string, string>
  /** Each task's id and each unit's id, by label, as the scene gave them. */
  readonly taskIds: ReadonlyMap<string, string>
  readonly unitIds: ReadonlyMap<string, string>
  /** Scene seconds at which Blue first held an identified track of an enemy shooter. */
  readonly firstShooterIdentifiedS: number | undefined
  /** Scene seconds at which Blue first held any track. */
  readonly firstTrackS: number | undefined
  readonly stepsLost: Readonly<Record<string, number>>
  /** Every call the Blue screen made, with its scene second. */
  readonly calls: ReadonlyArray<ScreenCall & { readonly atS: number }>
  /** Every call Red's preset screen made by tapping its recommendations, with its scene second. */
  readonly redCalls: ReadonlyArray<ScreenCall & { readonly atS: number }>
  readonly redRefusals: ReadonlyArray<string>
  /** Scene seconds at which each watched preset had something to decide: a row newly unserved on its Calls list, a beat to one of its groups' units, or, for Red's preset, an order Red gave. */
  readonly decisions: Readonly<Record<string, ReadonlyArray<number>>>
  /** For each task, by label: the seconds the soonest unit of its side that serves it would take to get there from where it stood when the task came in. */
  readonly reachS: ReadonlyMap<string, number>
  /** Tasks still open at the end, with how many non-destroyed units of their side serve them. */
  readonly openAtEnd: ReadonlyArray<{ readonly label: string; readonly side: string | undefined; readonly servers: number }>
  /** A digest of what the play did, for determinism. */
  readonly digest: string
}

const records = (objects: ReadonlyArray<OperationalObject>) => objects.flatMap(object => {
  const data = fieldworkDataSchema.safeParse(object.pluginData)
  return data.success ? [{ ...data.data, id: object.id as string, label: object.label }] : []
})

/** A router whose every route and table entry is `factor` times as long and slow as the direct router's: road timings for a headless play. */
export const slowedRouting = (factor: number): RoutingAdapter => {
  const direct = createDirectRoutingAdapter()
  return {
    id: `direct-x${factor}`,
    route: async request => {
      const route = await direct.route(request)
      return { ...route, distanceM: route.distanceM * factor as typeof route.distanceM, durationSeconds: route.durationSeconds * factor }
    },
    table: async request => {
      const table = await direct.table(request)
      return {
        ...table,
        durationsSeconds: table.durationsSeconds.map(row => row.map(entry => entry === null ? null : entry * factor)),
        distancesM: table.distancesM.map(row => row.map(entry => entry === null ? null : entry * factor as typeof entry)),
      }
    },
  }
}

/**
 * One pass of the good dispatcher: every unserved call in list order is
 * taken, and its recommendation's ready order sent, until no call has a
 * free unit proposed for it.
 */
export const tapRecommendations = async (screen: Screen): Promise<void> => {
  const tried = new Set<string>()
  for (let round = 0; round < 40; round++) {
    const call = (await screen.situation()).calls.find(entry => isUnserved(entry) && !tried.has(entry.id))
    if (call === undefined) return
    tried.add(call.id)
    const answer = await screen.recommend(call.id)
    if (answer?.proposal == null) continue
    const result = await screen.command(fieldworkCommandIds.order, answer.proposal.order)
    if (result.ok) tried.delete(call.id)
  }
}

/** The shooter types of a side, from the groups the compiled scene gives it. */
export const shooterLabels = (compiled: CompiledScene, side: string): ReadonlySet<string> => {
  const held = sideTypes(compiled, side)
  return new Set(borderConfig(compiled).unitTypes.filter((type: UnitType) => held.has(type.id) && hasCapability(type, 'effector')).map(type => type.label))
}

/** What serves a task: a unit type providing one of its requirements or carrying one of its load classes. */
const servesTask = (compiled: CompiledScene, typeId: string, task: TaskData): boolean => {
  const config = borderConfig(compiled)
  const type = config.unitTypes.find(entry => entry.id === typeId)
  const template = config.taskTemplates.find(entry => entry.id === task.template)
  if (type === undefined || template === undefined) throw new Error(`Unknown unit type ${typeId} or task template ${task.template}`)
  const classes = Object.keys({ ...task.loads, ...task.pickedUp })
  return template.requires.some(requirement => capabilityOf(type, 'service')?.provides.includes(requirement.provides) === true)
    || capabilityOf(type, 'carry')?.['carry-classes'].some(carried => classes.includes(carried)) === true
}

export const playDemo = async (options: {
  readonly scene: StoredScene
  readonly untilS: number
  /** Whether Blue's screen dispatches by recommendation; a Blue that does nothing taps nothing. */
  readonly dispatch: boolean
  readonly beats?: ReadonlyArray<Beat>
  readonly red?: ReadonlyArray<RedOrder>
  /** Whether Red's preset screen sends the first recommendation for each of Red's calls as it arrives, as Blue's does. */
  readonly redDispatch?: boolean
  /** Preset screens that only watch, by preset id, to read what each sees and has to decide. */
  readonly watchers?: ReadonlyArray<string>
  /** The scene's router: the direct one unless given. */
  readonly routing?: RoutingAdapter
  readonly inspect?: (context: DemoContext, atS: number) => void
}): Promise<DemoOutcome> => {
  const routing = options.routing ?? createDirectRoutingAdapter()
  const scene = await openScene({ scene: options.scene, routing })
  const { compiled } = scene
  const [blue, red] = (compiled.sides ?? []).map(side => side.id) as [string, string]
  const presets = compiled.rolePresets ?? []
  const presetRoles = (id: string) => presets.find(preset => preset.id === id)!.roles
  try {
    const actor = roleScreen(scene, ...presets[0]!.roles)
    const screen = openScreen(scene, actor)
    const watchers = new Map<string, Screen>()
    for (const id of options.watchers ?? []) watchers.set(id, openScreen(scene, roleScreen(scene, ...presetRoles(id))))
    const redPreset = presets.find(preset => preset.roles.length > 0 && preset.roles.every(roleId => scene.scene.roles()!.roles.find(role => role.id === roleId)?.sees?.includes(red) === true))
    const redActor: Actor | undefined = redPreset === undefined ? undefined : roleScreen(scene, ...redPreset.roles)
    if (options.redDispatch === true && (redPreset === undefined || !watchers.has(redPreset.id))) throw new Error('A Red that dispatches needs its preset screen watched')
    const redScreen = options.redDispatch === true ? watchers.get(redPreset!.id) : undefined
    const startMs = scene.nowMs()
    const nowS = () => (scene.nowMs() - startMs) / 1_000
    const objects = () => scene.scene.snapshot().objects
    const context: DemoContext = {
      scene, screen, watchers, compiled,
      units: () => records(objects()).filter((record): record is UnitData & { id: string; label: string } => record.type === 'unit'),
      tasks: () => records(objects()).filter((record): record is TaskData & { id: string; label: string } => record.type === 'task'),
      cueTask: cueId => {
        const cue = compiled.timeline?.cues.find(entry => entry.id === cueId)
        const label = (cue?.actions[0] as { readonly input?: { readonly label?: string } } | undefined)?.input?.label
        const task = context.tasks().find(entry => entry.label === label)
        if (task === undefined) throw new Error(`The scene holds no task from cue ${cueId}`)
        return task
      },
    }
    const createdAtS = new Map<string, number>()
    const closedAtS = new Map<string, number>()
    const sides = new Map<string, string>()
    const reachS = new Map<string, number>()
    const calls: Array<ScreenCall & { readonly atS: number }> = []
    const redCalls: Array<ScreenCall & { readonly atS: number }> = []
    const redRefusals: string[] = []
    const watched = new Map<string, Screen>([[presets[0]!.id, screen], ...watchers])
    const decisions: Record<string, number[]> = Object.fromEntries([...watched.keys()].map(id => [id, []]))
    const unservedBefore = new Map<string, ReadonlySet<string>>()
    const shooters = shooterLabels(compiled, red)
    let firstShooterIdentifiedS: number | undefined
    let firstTrackS: number | undefined
    const beats = [...options.beats ?? []]
    const redOrders = [...options.red ?? []]
    const holds = (presetId: string, group: string) => presetRoles(presetId).includes(`group:${group}`)
    /** A new call unserved on a preset's calls list since the last look is a decision for that preset. */
    const noteRows = async () => {
      for (const [id, watching] of watched) {
        const unserved = new Set((await watching.situation()).calls.filter(isUnserved).map(row => row.id))
        if ([...unserved].some(rowId => !(unservedBefore.get(id)?.has(rowId) ?? false))) decisions[id]!.push(nowS())
        unservedBefore.set(id, unserved)
      }
    }
    /** How soon the soonest unit of the task's side that serves it could get there, from where the units stand now. */
    const reachOf = async (task: TaskData): Promise<number> => {
      const to = task.point as GeoJsonPoint
      const seconds = await Promise.all(objects().flatMap(object => {
        const data = fieldworkDataSchema.safeParse(object.pluginData)
        const from = object.spatial.position?.point
        if (!data.success || data.data.type !== 'unit' || data.data.side !== task.side || data.data.integrity === 'destroyed' || from === undefined) return []
        if (!servesTask(compiled, data.data.unitType, task)) return []
        const mobility = capabilityOf(borderConfig(compiled).unitTypes.find(type => type.id === (data.data as UnitData).unitType)!, 'mobility')
        if (mobility === undefined) return []
        return [(async () => mobility['mobility-mode'] === 'direct'
          ? mobility['mobilize-time'] + routeDistanceMeters(from, to) / mobility.speed
          : mobility['mobilize-time'] + (await routing.route({ from, to })).durationSeconds / mobility['speed-factor'])()]
      }))
      return Math.min(...seconds)
    }
    const observe = async () => {
      for (const task of context.tasks()) {
        if (!createdAtS.has(task.label)) {
          createdAtS.set(task.label, (task.createdAtMs - startMs) / 1_000)
          reachS.set(task.label, await reachOf(task))
        }
        if (task.side !== undefined) sides.set(task.label, task.side)
        if (task.closedAtMs !== undefined && !closedAtS.has(task.label)) closedAtS.set(task.label, (task.closedAtMs - startMs) / 1_000)
      }
      for (const object of objects()) {
        const track = trackDataSchema.safeParse(object.pluginData)
        if (!track.success || object.audience === 'public' || object.audience?.includes(blue) !== true) continue
        firstTrackS ??= nowS()
        if (track.data.identity !== undefined && shooters.has(track.data.identity.typeLabel)) firstShooterIdentifiedS ??= nowS()
      }
    }
    for (let atS = 0; atS <= options.untilS; atS += stepS) {
      if (atS > 0) await runFor(scene, stepS * 1_000)
      await noteRows()
      for (const order of redOrders.filter(entry => entry.atS <= nowS())) {
        redOrders.splice(redOrders.indexOf(order), 1)
        if (redPreset !== undefined && watched.has(redPreset.id)) decisions[redPreset.id]!.push(nowS())
        const result = await scene.invoke(order.capabilityId, typeof order.input === 'function' ? order.input(context) : order.input, redActor)
        if (!result.ok) redRefusals.push(`${order.atS}: ${result.reason}`)
      }
      const before = screen.calls.length
      for (const beat of beats.filter(entry => entry.atS <= nowS())) {
        beats.splice(beats.indexOf(beat), 1)
        for (const id of watched.keys()) if (holds(id, beat.group)) decisions[id]!.push(nowS())
        await beat.act(context)
      }
      if (options.dispatch) await tapRecommendations(screen)
      calls.push(...screen.calls.slice(before).map(call => ({ ...call, atS: nowS() })))
      if (redScreen !== undefined) {
        const redBefore = redScreen.calls.length
        await tapRecommendations(redScreen)
        redCalls.push(...redScreen.calls.slice(redBefore).map(call => ({ ...call, atS: nowS() })))
      }
      await observe()
      options.inspect?.(context, nowS())
    }
    const stepsLost = Object.fromEntries([blue, red].map(side => [side, context.units()
      .filter(unit => unit.side === side)
      .reduce((sum, unit) => sum + (unit.integrity === 'destroyed' ? 2 : unit.integrity === 'damaged' ? 1 : 0), 0)]))
    const living = context.units().filter(unit => unit.integrity !== 'destroyed')
    const taskIds = new Map(context.tasks().map(task => [task.label, task.id]))
    const unitIds = new Map(context.units().map(unit => [unit.label, unit.id]))
    const openAtEnd = context.tasks().filter(task => task.closedAtMs === undefined).map(task => ({
      label: task.label,
      side: task.side,
      servers: living.filter(unit => unit.side === task.side && servesTask(compiled, unit.unitType, task)).length,
    }))
    const digest = JSON.stringify({ closed: [...closedAtS], calls: [...calls, ...redCalls].map(call => [call.atS, call.capabilityId, call.input, call.result.ok]), stepsLost, firstShooterIdentifiedS, redRefusals })
    return { closedAtS, createdAtS, sides, taskIds, unitIds, firstShooterIdentifiedS, firstTrackS, stepsLost, calls, redCalls, redRefusals, decisions, reachS, openAtEnd, digest }
  } finally {
    await scene.close()
  }
}

/** A beat: return a unit to base. */
export const unitVerb = async (screen: Screen, unitId: string, verb: 'recall'): Promise<void> => {
  if (verb === 'recall') await screen.command(fieldworkCommandIds.recall, { unitId })
}

/** A beat: a busy unit takes the call next, after its current job. */
export const addToEnd = async (screen: Screen, unitId: string, taskId: string): Promise<void> => {
  await screen.command(fieldworkCommandIds.order, { units: [unitId], stops: [{ taskId }], when: 'after' })
}

/** A beat: the unit's options say it is busy and offer the call; the desk chooses after its current job, not now. */
export const askThenAddToEnd = async (screen: Screen, unitId: string, taskId: string): Promise<void> => {
  const options = await screen.options(unitId)
  if (options.busy === null || !options.targets.some(target => 'taskId' in target.target && target.target.taskId === taskId)) {
    throw new Error(`Expected ${unitId} busy with ${taskId} among its targets, its options read ${JSON.stringify(options)}`)
  }
  await addToEnd(screen, unitId, taskId)
}

export const commandIds = fieldworkCommandIds
