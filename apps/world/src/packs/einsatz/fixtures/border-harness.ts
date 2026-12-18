import { geoPointFromLonLat, type CompiledScenario, type GeoJsonPoint, type ScenarioRole } from '../../../core/model/index.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import { builtinScene } from '../../../scenarios/definitions.ts'
import { einsatzCommandIds, isEinsatzCommand } from '../capabilities.ts'
import { prepareCommand } from '../commands.ts'
import type { UnitType } from '../config-schema.ts'
import { einsatzConfigSchema } from '../config-validation.ts'
import { advanceEngine, executeIntent, type EnginePorts } from '../engine/engine.ts'
import { unitTypeOf, type EngineState, type Transition, type UnitData, type UnitRecord } from '../engine/model.ts'
import { readEngineState } from '../engine/objects.ts'
import { einsatzPackId, groupRoleId } from '../ids.ts'
import { openViewer, type EinsatzViewer } from '../viewer.ts'
import { capabilityOf, hasCapability } from '../unit-capabilities.ts'
import { compiledScene } from './run-harness.ts'

/**
 * Test-only harness that plays the shipped halden-border scene headless on
 * the Einsatz engine with the direct router: it starts from what the
 * compiled scene made, its timeline's cues run as the timeline actor, and a
 * play issues a side's orders through the command path with that side's
 * commanding group role. Units, roles and tasks are found by side, component
 * and group, never by name. Production code never imports this file.
 */

export const borderDefinitions = {
  scripted: await compiledScene(builtinScene('halden-border')),
} as const

export const ports: EnginePorts = { routing: createDirectRoutingAdapter() }

/** A compiled scene's dispatch configuration. */
export const borderConfig = (scene: CompiledScenario = borderDefinitions.scripted) => einsatzConfigSchema.parse(scene.packConfigs[einsatzPackId])

/** The engine state a compiled scene starts from: the units and tasks it made, at its start time, as a Run reads them. */
export const borderStart = (scene: CompiledScenario = borderDefinitions.scripted): EngineState => readEngineState({
  config: borderConfig(scene),
  sides: (scene.sides ?? []).map(side => side.id),
  objects: scene.initialObjects,
  runtime: { timeMs: Date.parse(scene.world.startsAt), units: {}, combat: { units: {}, tracks: {} } },
})

/** An order at a Run second: a Capability and its input, as a cue or a screen sends it. */
export interface TimedOrder {
  readonly atS: number
  readonly capabilityId: string
  readonly input: unknown
}

export const timelineOf = (scene: CompiledScenario): TimedOrder[] => (scene.timeline?.cues ?? []).flatMap(cue => cue.actions.flatMap(action =>
  action.type === 'invoke_capability' ? [{ atS: cue.at.seconds, capabilityId: action.capabilityId, input: action.input }] : []))

/** The dispatch units a compiled scene made, as the engine records them. */
const unitsMade = (scene: CompiledScenario): ReadonlyArray<UnitData & { readonly id: string; readonly label: string }> => scene.initialObjects.flatMap(object => {
  const data = object.packData as UnitData | undefined
  return object.packId === einsatzPackId && data?.type === 'unit' ? [{ ...data, id: object.id, label: object.label }] : []
})

/** The unit types of each group, from the units the scene made and those its cues create. */
const groupTypes = (scene: CompiledScenario): ReadonlyMap<string, ReadonlySet<string>> => {
  const created = timelineOf(scene).flatMap(order => order.capabilityId === einsatzCommandIds.unitCreate ? [order.input as { readonly type: string; readonly group?: string }] : [])
  const members = [
    ...unitsMade(scene).map(unit => ({ type: unit.unitType, group: unit.group })),
    ...created.map(input => ({ type: input.type, group: input.group })),
  ]
  const byGroup = new Map<string, Set<string>>()
  for (const member of members) if (member.group !== undefined) byGroup.set(member.group, new Set([...(byGroup.get(member.group) ?? []), member.type]))
  return byGroup
}

/** The unit types a side's groups hold in the scene. */
export const sideTypes = (scene: CompiledScenario, side: string): ReadonlySet<string> =>
  new Set(borderConfig(scene).groups.filter(group => group.side === side).flatMap(group => [...groupTypes(scene).get(group.id) ?? []]))

/** The group a side's units of a type belong to in the scene, so a test scene places its units where this one does. */
export const groupOf = (scene: CompiledScenario, side: string, typeId: string): string => {
  const group = borderConfig(scene).groups.find(entry => entry.side === side && groupTypes(scene).get(entry.id)?.has(typeId) === true)
  if (group === undefined) throw new Error(`No group of side ${side} holds units of type ${typeId}`)
  return group.id
}

/** A screen holding one group's role: the group of a side whose unit types pass a predicate. */
const groupViewer = (scene: CompiledScenario, side: string, holds: (typeId: string) => boolean, what: string): EinsatzViewer => {
  const types = groupTypes(scene)
  const group = borderConfig(scene).groups.find(entry => entry.side === side && [...types.get(entry.id) ?? []].some(holds))
  const role = group === undefined ? undefined : (scene.roles ?? []).find(entry => entry.id === groupRoleId(group.id))
  if (role === undefined) throw new Error(`No group of side ${side} holds ${what}`)
  return { class: 'operator', sees: role.sees ?? 'all', roles: [role] }
}

/** The group role that commands a side's units of a type, from the scene's groups and units. */
export const roleCommanding = (scene: CompiledScenario, side: string, typeId: string): EinsatzViewer => {
  const type = borderConfig(scene).unitTypes.find(entry => entry.id === typeId)
  if (type === undefined) throw new Error(`No unit type ${typeId}`)
  return groupViewer(scene, side, held => held === typeId, type.label)
}

/** The group roles commanding a side's units that fire or identify: the screen of the side's military command. */
export const sensingCommandOf = (scene: CompiledScenario, side: string): EinsatzViewer => {
  const config = borderConfig(scene)
  const sensing = config.unitTypes.filter(type => hasCapability(type, 'effector') || (capabilityOf(type, 'sensor')?.['identify-range'] ?? 0) > 0).map(type => type.id)
  const roles = scene.roles ?? []
  const held = config.groups
    .filter(group => group.side === side && [...groupTypes(scene).get(group.id) ?? []].some(typeId => sensing.includes(typeId)))
    .map(group => roles.find(role => role.id === groupRoleId(group.id))!)
  if (held.length === 0) throw new Error(`No group of side ${side} fires or identifies`)
  return { class: 'operator', sees: [side], roles: held }
}

/** A screen holding several screens' roles at once: the union of their pictures, as a role set is. */
export const together = (...viewers: ReadonlyArray<EinsatzViewer>): EinsatzViewer => {
  const roles = viewers.flatMap(viewer => viewer.roles)
  const sees = viewers.some(viewer => viewer.sees === 'all') ? 'all' : [...new Set(viewers.flatMap(viewer => viewer.sees === 'all' ? [] : viewer.sees))]
  return { class: viewers.some(viewer => viewer.class === 'controller') ? 'controller' : 'operator', sees, roles }
}

/** A side's units whose type passes a predicate, in id order. */
export const unitsWhere = (state: EngineState, side: string, predicate: (type: UnitType) => boolean): UnitRecord[] =>
  [...state.units.values()].filter(unit => unit.side === side && predicate(unitTypeOf(state.catalog, unit))).sort((a, b) => a.id < b.id ? -1 : 1)

/** Blue's halted overwatch ground east of Tistedal for observation post first, one point per gun, as a commander would tap it. */
export const overwatchGround: ReadonlyArray<readonly [number, number]> = [[11.50246, 59.13419], [11.50426, 59.13665], [11.50134, 59.132]]

/** Scouts sense and identify but carry no weapon; shooters carry one. */
export const isScout = (type: UnitType): boolean =>
  (capabilityOf(type, 'sensor')?.['identify-range'] ?? 0) > 0 && !hasCapability(type, 'effector') && hasCapability(type, 'durability')
export const isShooter = (type: UnitType): boolean => hasCapability(type, 'effector')

export const pointAt = (lonLat: readonly [number, number]): GeoJsonPoint => geoPointFromLonLat(...lonLat)

/** Steps lost per side: one for damaged, two for destroyed, over units that can take damage. */
export const stepsLost = (state: EngineState, side: string): number => [...state.units.values()]
  .filter(unit => unit.side === side && hasCapability(unitTypeOf(state.catalog, unit), 'durability'))
  .reduce((sum, unit) => sum + (unit.integrity === 'destroyed' ? 2 : unit.integrity === 'damaged' ? 1 : 0), 0)

export interface PlayContext {
  readonly state: EngineState
  readonly elapsedS: number
}

/** A side's play: orders at fixed Run seconds, and orders it decides at each boundary from its own picture. */
export interface Play {
  readonly side: string
  readonly viewer: EinsatzViewer
  readonly orders: ReadonlyArray<TimedOrder>
  readonly react?: (context: PlayContext) => ReadonlyArray<Omit<TimedOrder, 'atS'>>
}

export interface PlayLog {
  readonly state: EngineState
  readonly transitions: ReadonlyArray<Transition>
  readonly refusals: ReadonlyArray<{ readonly atS: number; readonly capabilityId: string; readonly reason: string }>
}

const freshId = (state: EngineState, kind: 'unit' | 'task'): string => {
  for (let number = 1; ; number++) {
    const id = `${kind}:${number}`
    if (!state.units.has(id) && !state.tasks.has(id)) return id
  }
}

/** Runs one order as its caller, against the roles of the scene: refused orders are logged, never thrown. */
export const runOrder = async (state: EngineState, order: Omit<TimedOrder, 'atS'>, viewer: EinsatzViewer, by: string, declared: ReadonlyArray<ScenarioRole>): Promise<{ readonly state: EngineState; readonly transitions: ReadonlyArray<Transition>; readonly reason?: string }> => {
  if (!isEinsatzCommand(order.capabilityId)) throw new Error(`Not an Einsatz command: ${order.capabilityId}`)
  const prepared = prepareCommand({ state, viewer, roles: declared, by, newId: kind => freshId(state, kind) }, order.capabilityId, order.input)
  if (!prepared.ok) return { state, transitions: [], reason: prepared.reason }
  const outcome = await executeIntent(state, prepared.intent, prepared.actor, ports)
  return outcome.ok ? { state: outcome.state, transitions: outcome.transitions } : { state, transitions: [], reason: outcome.reason }
}

/**
 * Plays a compiled scene for `untilS` Run seconds in 2 s steps: at each step
 * the engine advances (running the engagement step), then the timeline's
 * cues due, then the play's orders due, then what the play decides.
 */
export const playBorder = async (input: { readonly scene?: CompiledScenario; readonly plays?: ReadonlyArray<Play>; readonly untilS: number; readonly start?: EngineState }): Promise<PlayLog> => {
  const scene = input.scene ?? borderDefinitions.scripted
  let state = input.start ?? borderStart(scene)
  const startMs = state.timeMs
  const transitions: Transition[] = []
  const refusals: Array<PlayLog['refusals'][number]> = []
  const cues = timelineOf(scene)
  const plays = input.plays ?? []
  const roles = scene.roles ?? []
  const apply = async (atS: number, order: Omit<TimedOrder, 'atS'>, viewer: EinsatzViewer, by: string): Promise<void> => {
    const result = await runOrder(state, order, viewer, by, roles)
    state = result.state
    transitions.push(...result.transitions)
    if (result.reason !== undefined) refusals.push({ atS, capabilityId: order.capabilityId, reason: result.reason })
  }
  for (let elapsedS = 0; elapsedS <= input.untilS; elapsedS += 2) {
    const advanced = await advanceEngine(state, startMs + elapsedS * 1_000, ports)
    state = advanced.state
    transitions.push(...advanced.transitions)
    for (const cue of cues.filter(entry => entry.atS > elapsedS - 2 && entry.atS <= elapsedS)) await apply(elapsedS, cue, openViewer, 'timeline')
    for (const play of plays) {
      for (const order of play.orders.filter(entry => entry.atS > elapsedS - 2 && entry.atS <= elapsedS)) await apply(elapsedS, order, play.viewer, `play:${play.side}`)
      for (const order of play.react?.({ state, elapsedS }) ?? []) await apply(elapsedS, order, play.viewer, `play:${play.side}`)
    }
  }
  return { state, transitions, refusals }
}
