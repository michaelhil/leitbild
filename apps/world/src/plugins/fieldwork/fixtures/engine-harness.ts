import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { geoPointFromLonLat, type CommandId, type GeoJsonPoint } from '../../../core/model/index.ts'
import type { WorldPlugin } from '../../../core/plugins/protocol.ts'
import { sceneConfigs } from '../../../core/scenes/compile.ts'
import { formGiven } from '../../../core/scenes/components.ts'
import { storedSceneSchema, textsOf, type StoredScene } from '../../../core/scenes/stored.ts'
import { trafficPlugin } from '../../traffic/plugin.ts'
import { weatherPlugin } from '../../weather/plugin.ts'
import type { StepTarget } from '../../../engines/dispatch/laws/steps.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import type { FieldworkConfig, TaskTemplate, UnitType } from '../../../engines/dispatch/laws/config-schema.ts'
import { fieldworkConfigSchema } from '../../../engines/dispatch/laws/config-validation.ts'
import { taskIn, unitIn } from '../../../engines/dispatch/laws/engine/draft.ts'
import { advanceEngine, executeIntent, type EnginePorts } from '../../../engines/dispatch/laws/engine/engine.ts'
import { commandsEveryUnit, type EngineActor, type Intent, type IntentOf } from '../../../engines/dispatch/laws/engine/intents.ts'
import { emptyEngineState, motionOf, type EngineState, type TaskRecord, type UnitRecord } from '../../../engines/dispatch/laws/engine/model.ts'
import { fieldworkPluginId } from '../../../engines/dispatch/laws/ids.ts'
import { fieldworkPlugin } from '../plugin.ts'
import { refusalCode, type FieldworkRefusalCode } from '../../../engines/dispatch/laws/refusal.ts'
import { capabilities, capabilityOf, hasCapability } from '../../../engines/dispatch/laws/unit-capabilities.ts'

/**
 * Test-only harness for the Fieldwork engine tests: the neutral engine fixture
 * scene (engine.scene.json) and the configuration World reads from it, the
 * direct router, and helpers that run intents and read refusal codes. Types
 * and templates are found by their components and requirements, never by
 * name. Production code never imports this file.
 */

/** The plugins a dispatch test reads and plays its scenes with: the dispatch plugin and the weather beside it. One list,
 *  so that a scene's form is read once for it (formGiven). */
export const dispatchPlugins: ReadonlyArray<WorldPlugin> = [fieldworkPlugin, weatherPlugin, trafficPlugin]

/** The neutral engine fixture as a scene: its unit types, calls, load classes, priorities and words, and no things. Read by
 *  the one reader, as a shipped scene is. */
export const engineScene: StoredScene = storedSceneSchema.parse(JSON.parse(readFileSync(join(import.meta.dir, 'engine.scene.json'), 'utf8')))

/** A scene's dispatch configuration, as World reads it from the scene (sceneConfigs). */
export const configOf = (scene: StoredScene): FieldworkConfig =>
  fieldworkConfigSchema.parse(sceneConfigs(scene.arranged, textsOf(scene), formGiven(dispatchPlugins)).pluginConfigs[fieldworkPluginId])

export const start = Date.parse(engineScene.arranged.conditions.date as string)
export const config = configOf(engineScene)
export const ports: EnginePorts = { routing: createDirectRoutingAdapter() }
export const controller: EngineActor = { by: 'Controller', commandable: commandsEveryUnit }

const only = <T extends { readonly id: string }>(entries: ReadonlyArray<T>, what: string): string => {
  if (entries.length !== 1) throw new Error(`Engine fixture needs exactly one ${what}; found ${entries.length}`)
  return entries[0]!.id
}
const typeWhere = (what: string, predicate: (type: UnitType) => boolean): string => only(config.unitTypes.filter(predicate), what)
const templateWhere = (what: string, predicate: (template: TaskTemplate) => boolean): string => only(config.taskTemplates.filter(predicate), what)
const whereOn = (template: TaskTemplate, property: string): boolean => template.requires.some(requirement => requirement.where.some(condition => condition.property === property))

const carriesEveryClass = (type: UnitType): boolean => capabilityOf(type, 'carry')?.['carry-classes'].length === config.loadClasses.length

export const types = {
  /** Road mobility, serves, carries one load of any class, delivers and returns by standing order. */
  roadCarrier: typeWhere('road carrier', type => carriesEveryClass(type) && capabilityOf(type, 'mobility')?.['mobility-mode'] === 'road'),
  /** Direct mobility, serves, carries two loads of any class, no standing orders. */
  directCarrier: typeWhere('direct carrier', type => carriesEveryClass(type) && capabilityOf(type, 'mobility')?.['mobility-mode'] === 'direct'),
  /** Direct mobility, serves, carries one load of the top class only, no standing orders. */
  narrowCarrier: typeWhere('narrow carrier', type => hasCapability(type, 'carry') && !carriesEveryClass(type)),
  /** Serves the requirement with a payload condition. */
  payloadServer: typeWhere('payload server', type => type.properties.some(property => property.id === 'payloadKg')),
  /** Serves the requirement counted twice; carries nothing. */
  pairServer: typeWhere('pair server', type => config.taskTemplates.some(template => template.requires.some(requirement => requirement.count === 2 && capabilityOf(type, 'service')?.provides.includes(requirement.provides) === true))),
  publicSite: typeWhere('public site', type => type.public && hasCapability(type, 'receiving')),
  sidedSite: typeWhere('sided site', type => !type.public && hasCapability(type, 'receiving')),
  /** No capability at all. */
  inert: typeWhere('inert type', type => capabilities.every(capability => !hasCapability(type, capability))),
}

export const templates = {
  /** Counted load only: no requirement, no priority of its own (the lowest). */
  load: templateWhere('load template', template => template.requires.length === 0 && template.priority === undefined),
  /** A requirement with a `where` on the road carrier's property. */
  lift: templateWhere('lift template', template => whereOn(template, 'liftKg')),
  payload: templateWhere('payload template', template => whereOn(template, 'payloadKg')),
  pair: templateWhere('pair template', template => template.requires.some(requirement => requirement.count === 2)),
  /** Nothing to serve, of a priority of its own. */
  report: templateWhere('report template', template => template.requires.length === 0 && template.priority !== undefined),
}

/** Load classes in declared order. */
export const [top, middle, low] = config.loadClasses.map(loadClass => loadClass.id) as [string, string, string]
/** Priorities, highest first. */
export const [first, second, third] = config.priorities.map(priority => priority.id) as [string, string, string]

/** A point east and north of the fixture origin, in degrees. */
export const at = (east: number, north = 0): GeoJsonPoint => geoPointFromLonLat(11 + east, 59 + north)

export const emptyState = (sides: ReadonlyArray<string> = []): EngineState => emptyEngineState({ config, sides, timeMs: start })

export const run = async (state: EngineState, intent: Intent, actor: EngineActor = controller): Promise<EngineState> => {
  const outcome = await executeIntent(state, intent, actor, ports)
  if (!outcome.ok) throw new Error(`Refused: ${outcome.reason}`)
  return outcome.state
}

export const runAll = async (state: EngineState, intents: ReadonlyArray<Intent>): Promise<EngineState> => {
  let current = state
  for (const intent of intents) current = await run(current, intent)
  return current
}

export const refusalOf = async (state: EngineState, intent: Intent, actor: EngineActor = controller): Promise<{ readonly code: FieldworkRefusalCode; readonly reason: string }> => {
  const outcome = await executeIntent(state, intent, actor, ports)
  if (outcome.ok) throw new Error(`Expected a refusal of ${intent.kind}`)
  return { code: refusalCode(outcome.reason), reason: outcome.reason }
}

export const advance = async (state: EngineState, toMs: number): Promise<EngineState> => (await advanceEngine(state, toMs, ports)).state

export const unitOf = (state: EngineState, id: string): UnitRecord => unitIn(state, id)
export const taskOf = (state: EngineState, id: string): TaskRecord => taskIn(state, id)
export const pointOf = (state: EngineState, id: string): GeoJsonPoint => motionOf(state, id).point

export const newUnit = (id: string, type: string, point: GeoJsonPoint, extra: Partial<IntentOf<'unit.create'>> = {}): Intent =>
  ({ kind: 'unit.create', id, type, at: point, label: id.toUpperCase(), ...extra })

export const newTask = (id: string, template: string, point: GeoJsonPoint, loads?: Readonly<Record<string, number>>, extra: Partial<IntentOf<'task.create'>> = {}): Intent =>
  ({ kind: 'task.create', id, template, at: point, label: id.toUpperCase(), ...(loads === undefined ? {} : { loads }), ...extra })

/** An order of one stop, started now; a busy unit given `drops` leaves that task for it. */
export const send = (units: ReadonlyArray<string>, to: StepTarget, drops?: string): Intent =>
  ({ kind: 'order', units: [...units], stops: [to], ...(drops === undefined ? {} : { when: 'now' as const, drops }) })

/** An order of stops appended behind a unit's plan (`when: 'after'`); a unit with none starts the first at once. */
export const append = (unitId: string, ...stops: ReadonlyArray<StepTarget>): Intent =>
  ({ kind: 'order', units: [unitId], stops: [...stops], when: 'after' })

/** An actor giving command `commandId`, as the runtime runs a command. */
export const commanding = (commandId: string, actor: EngineActor = controller): EngineActor => ({ ...actor, commandId: commandId as CommandId })

/** Scene time a unit reaches the end of its current leg from now at full pace, on the scene's millisecond clock. */
export const arrivalAt = (state: EngineState, id: string): number => {
  const unit = unitOf(state, id)
  if (unit.leg === undefined) throw new Error(`${id} has no leg`)
  const startMs = unit.phase === 'mobilizing' ? unit.phaseDueMs! : state.timeMs
  const remainingMs = unit.leg.durationMs - motionOf(state, id).progressMs
  return remainingMs <= 0 ? startMs : startMs + Math.max(1, Math.ceil(remainingMs))
}
