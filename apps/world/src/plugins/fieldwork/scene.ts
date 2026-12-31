import { z } from 'zod'
import { rejectCapabilityInput } from '../../simulation/capability-rejection.ts'
import { geoPointFromLonLat, idSchema, type IsoTimestamp, type OperationalObject, type SceneSide } from '../../core/model/index.ts'
import type { Ref, Settings } from '@shared/components'
import type { PluginSceneKind, PluginSceneThing, PluginSceneSupport } from '../../core/plugins/protocol.ts'
import { configIdSchema, sideIdSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { fieldworkConfigSchema } from '../../engines/dispatch/laws/config-validation.ts'
import { commitIntent } from '../../engines/dispatch/laws/engine/engine.ts'
import { commandsEveryUnit, type EngineActor, type Intent } from '../../engines/dispatch/laws/engine/intents.ts'
import { propertyValueSchema } from '../../engines/dispatch/laws/engine/model.ts'
import { audienceOf, readEngineState, transitionObject, type ObjectStamp } from './engine/objects.ts'
import { fieldworkAdapterId, fieldworkPluginId, groupRoleId } from '../../engines/dispatch/laws/ids.ts'

/**
 * The Fieldwork scene codec. A scene's units and calls are made from two
 * item types: a unit of a declared type (a receiving type makes it a site)
 * and a task from a declared template. Items expand in order through
 * the same engine intents a command or cue runs, so an item is refused for
 * exactly the reasons `unit.create` or `task.create` would be. An item names
 * its side exactly when the scene declares sides, and a unit its group
 * once the configuration declares groups.
 */

const lonLatSchema = z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)])
const itemBase = { plugin: z.literal(fieldworkPluginId), id: idSchema, label: z.string().trim().min(1).max(120), side: sideIdSchema.optional().describe("The side it is on, by the side's id; stated exactly when the scene declares sides"), position: lonLatSchema }

export const unitItemSchema = z.object({
  ...itemBase,
  type: z.literal('unit'),
  unitType: configIdSchema,
  /** The unit's group: required once the configuration declares groups, unless the type is public. */
  group: configIdSchema.optional(),
  base: lonLatSchema.optional().describe('Where it returns to, as longitude and latitude in degrees; without one, where it starts'),
  /** The values of the properties its type declares, by property id; one it leaves out takes the type's default. */
  values: z.record(configIdSchema, propertyValueSchema).optional(),
}).strict()
export const taskItemSchema = z.object({
  ...itemBase,
  type: z.literal('task'),
  template: configIdSchema,
  /** A declared priority; without one the template's, else the lowest. */
  priority: configIdSchema.optional().describe("Its priority, by the priority's id; without one its template's, else the lowest"),
  loads: z.record(configIdSchema, z.number().int().min(1).max(1_000)).optional().describe('What its units pick up and carry away: a count for each load class, by its id'),
}).strict()
const itemSchema = z.discriminatedUnion('type', [unitItemSchema, taskItemSchema])
type Item = z.output<typeof itemSchema>

/** Initial objects are authored, not ordered by anyone in the scene. */
const authored: EngineActor = { by: 'scene', commandable: commandsEveryUnit }

const intentOf = (item: Item): Intent => {
  const common = { id: item.id, label: item.label, at: geoPointFromLonLat(...item.position), ...(item.side === undefined ? {} : { side: item.side }) }
  return item.type === 'unit'
    ? {
      kind: 'unit.create', ...common, type: item.unitType,
      ...(item.group === undefined ? {} : { group: item.group }),
      ...(item.base === undefined ? {} : { base: geoPointFromLonLat(...item.base) }),
      ...(item.values === undefined ? {} : { values: item.values }),
    }
    : { kind: 'task.create', ...common, template: item.template, ...(item.priority === undefined ? {} : { priority: item.priority }), ...(item.loads === undefined ? {} : { loads: item.loads }) }
}

/** The engine state of the objects authored so far, at the scene's start, on the sides it declares. */
const authoredState = (config: unknown, objects: ReadonlyArray<OperationalObject>, at: IsoTimestamp, sides: ReadonlyArray<SceneSide>) =>
  readEngineState({ config: fieldworkConfigSchema.parse(config), sides: sides.map(side => side.id), objects, runtime: { timeMs: Date.parse(at), units: {}, combat: { units: {}, tracks: {} } } })

/** A thing's own settings as its item says them: the scene's words, the group it answers to by its id. */
const itemWords = ({ group, ...set }: Settings): Record<string, unknown> =>
  ({ ...set, ...(group !== undefined && { group: (group as Ref).to }) })

/** A unit or a call of a scene as the item the engine creates it from: its own settings, and its kind as its type or
 *  template. Its kind's settings are its type's or its template's (config), not its own. A group is part of the
 *  configuration. */
const itemOf = (thing: PluginSceneThing): Record<string, unknown> | undefined => {
  const own = { id: thing.id, label: thing.label, position: thing.at }
  if (thing.as === 'unit') return { type: 'unit', unitType: thing.is, ...own, ...itemWords(thing.set) }
  if (thing.as === 'task') return { type: 'task', template: thing.is, ...own, ...thing.set }
  return undefined
}

/** A kind of thing in the configuration's words: its name in the scene, its label, its settings in force. */
const listed = (kinds: ReadonlyArray<PluginSceneKind>, as: string) => kinds.filter(kind => kind.as === as).map(kind => ({ id: kind.id, label: kind.label, ...kind.inForce }))

export const fieldworkSceneSupport: PluginSceneSupport = {
  takes: ['hostility', 'wording'],
  // Its groups are things a role plays; its kinds of unit, call and load are its unit types, task templates and load
  // classes; which sides fight which, and its desk's words, are the scene's.
  config: share => {
    const groups = share.things.filter(thing => thing.as === 'group').map(thing => ({ id: thing.id, label: thing.label, ...thing.inForce }))
    // Each kind is a kept setting of the scene, a component it names as it is, or one of its things' own.
    const kinds = [...share.kept, ...share.named], loadClasses = listed(kinds, 'load-class')
    return {
      ...(groups.length > 0 && { groups }),
      ...(Object.keys(share.hostility).length > 0 && { hostility: share.hostility }),
      ...(share.wording !== undefined && { lexicon: share.wording }),
      ...(loadClasses.length > 0 && { loadClasses }),
      unitTypes: listed(kinds, 'unit'),
      taskTemplates: listed(kinds, 'task'),
    }
  },
  role: thing => thing.as === 'group' ? groupRoleId(thing.id) : undefined,
  // A unit or a call an event brings is created as a placed one is, a call under its name, and a kind of load is there from
  // the beginning; a site's settings change; a unit is told by its id.
  act: (act, thing) => {
    if (thing === undefined) return undefined
    if (thing.added === true && thing.as === 'unit' && !('add' in act)) return `${thing.id} gets a number as its name when it comes, so no later event can tell, alter or remove it; place it from the beginning instead`
    if ('add' in act) {
      if (thing.as !== 'unit' && thing.as !== 'task') return thing.as === 'load-class' ? [] : undefined
      const { base, ...set } = itemWords(thing.set), point = (at: unknown) => ({ type: 'Point', coordinates: at })
      const input = { ...(thing.label !== undefined && { label: thing.label }), at: point(thing.at), ...set, ...(base !== undefined && { base: point(base) }) }
      return thing.as === 'task'
        ? { capabilityId: 'world.fieldwork.task.create', input: { template: thing.is, id: thing.id, ...input } }
        : { capabilityId: 'world.fieldwork.unit.create', input: { type: thing.is, ...input } }
    }
    if ('alter' in act) return { capabilityId: 'world.fieldwork.site.set', input: { siteId: thing.id, ...act.alter[thing.id]?.set } }
    if ('tell' in act) return { capabilityId: `world.fieldwork.${act.tell}`, input: { ...act.with, unitId: thing.id } }
    return undefined
  },
  make: (thing, context) => {
    const raw = itemOf(thing)
    if (raw === undefined) return { objects: [] }
    const item = itemSchema.parse({ ...raw, plugin: fieldworkPluginId })
    const state = authoredState(context.pluginConfigs[fieldworkPluginId], context.objects, context.at, context.sides)
    const outcome = commitIntent(state, intentOf(item), authored, [])
    if (!outcome.ok) return rejectCapabilityInput(outcome.reason)
    const transition = outcome.transitions.filter(entry => entry.record.id === item.id).at(-1)
    if (transition === undefined) throw new Error(`Fieldwork item ${item.id} produced no object`)
    if (transition.kind !== 'unit' && transition.kind !== 'task') throw new Error(`Fieldwork item ${item.id} produced a ${transition.kind}, not a unit or a task`)
    const audience = audienceOf(outcome.state, transition.record)
    const stamp: ObjectStamp = { at: context.at, provenance: { source: 'simulator', adapterId: fieldworkAdapterId, externalId: item.id }, ...(audience === undefined ? {} : { audience }) }
    return { objects: [transitionObject(outcome.state, transition, stamp)] }
  },
  validateInitialObjects: (objects, config, at, sides) => { authoredState(config, objects, at, sides) },
}
