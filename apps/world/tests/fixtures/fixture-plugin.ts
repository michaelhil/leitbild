// A minimal World plugin for core tests only. It gives the platform positioned
// objects, scene items, presentation and recording without borrowing any
// shipped plugin's domain. Its runtime lives in fixture-runtime.ts. In a scene
// that declares sides it keeps the role-aware obligations: each item writes
// the audience it declares, and the runtime answers within the stamped viewer.
// role-runs.ts opts it into role scenes.
import { refs } from '@shared/components'
import { z } from 'zod'
import {
  geoPointFromLonLat,
  idSchema,
  objectAudienceSchema,
  objectIdSchema,
  type AdapterId,
  type GeoJsonPoint,
  type IsoTimestamp,
  type ObjectId,
  type ObjectKind,
  type OperationalObject,
  type PluginId,
  type RecordingProfileDescriptor,
} from '../../src/core/model/index.ts'
import { pluginField, pluginStatus } from '../../src/core/plugins/presentation.ts'
import {
  createWorldPluginDescriptor,
  type PluginObjectPresentation,
  type PluginSceneConfigContext,
  type PluginSceneConfigIssue,
  type PluginSceneThing,
  type WorldPlugin,
} from '../../src/core/plugins/protocol.ts'
import { thingSchema } from '../../src/core/scenes/words.ts'
import { testLibrary } from './form-library.ts'

export const fixturePluginId = 'fixture'
export const fixtureRuntimeId = 'fixture.local'
export const fixtureAdapterId = 'adapter:fixture.local' as AdapterId
/** Units declare observations: speed and status, measured on an engine fed from a tank. */
export const fixtureObservationIds = {
  declarations: 'world.fixture.observation.declarations', read: 'world.fixture.observation.read', topology: 'world.fixture.observation.topology',
} as const

/** What it can be told: its commands, said by the plugin. */
export const fixtureCommandIds = {
  createItem: 'world.fixture.create-item',
  assign: 'world.fixture.assign',
  setPriority: 'world.fixture.set-priority',
  announce: 'world.fixture.announce',
} as const

export const prioritySchema = z.enum(['low', 'normal', 'high'])

const lonLat = z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)])
const common = {
  id: objectIdSchema,
  label: z.string().trim().min(1).max(120),
  position: lonLat.optional(),
  atObject: objectIdSchema.optional(),
  /** Whose picture the object belongs to in a scene that declares sides; written as given. */
  audience: objectAudienceSchema.optional(),
}
/** A crew is configuration vocabulary that authority names, never an instance id. */
const crewSchema = z.string().trim().min(1).max(40)
const unitItemSchema = z.object({ ...common, type: z.literal('unit'), speedMps: z.number().finite().positive().max(100), crew: crewSchema.optional() }).strict()
const siteItemSchema = z.object({ ...common, type: z.literal('site') }).strict()
const taskItemSchema = z.object({ ...common, type: z.literal('task'), priority: prioritySchema }).strict()

/** What the form says of a thing in its own words: what it is, its name and label, and where it stands. */
const FORM = { type: true, id: true, label: true, position: true } as const
/** A thing it begins at, wherever it is placed, is another thing of the scene, which is made first. */
const AT = { atObject: thingSchema.optional().describe('The thing it begins at') }

export const fixtureItemSchema = z.discriminatedUnion('type', [unitItemSchema, siteItemSchema, taskItemSchema])
  .superRefine((item, context) => {
    if ((item.position === undefined) === (item.atObject === undefined)) {
      context.addIssue({ code: 'custom', path: ['position'], message: 'Provide exactly one position or atObject' })
    }
  })
export type FixtureItem = z.infer<typeof fixtureItemSchema>

/** A thing of a scene as the fixture's item: its type what the plugin calls it, its position where it stands, and its own
 *  settings beside them, a thing it points at by its id. */
const itemOf = (thing: PluginSceneThing): Record<string, unknown> => ({
  type: thing.as, id: thing.id, label: thing.label, ...(thing.set.atObject === undefined && { position: thing.at }),
  ...Object.fromEntries(Object.entries(thing.set).map(([word, value]) => [word, refs(value)[0] === value ? (value as { readonly to: string }).to : value])),
})

/** Plugin-owned truth. A unit's motion is fully described by its canonical
 * position, its speed and the task it is heading to. */
export const fixtureDataSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('unit'), speedMps: z.number().finite().positive(), taskId: objectIdSchema.optional(), crew: crewSchema.optional() }).strict(),
  z.object({ type: z.literal('site') }).strict(),
  z.object({ type: z.literal('task'), priority: prioritySchema, unitId: objectIdSchema.optional() }).strict(),
])
export type FixtureData = z.infer<typeof fixtureDataSchema>
export const fixtureDataOf = (object: OperationalObject): FixtureData => fixtureDataSchema.parse(object.pluginData)

/** Declares query providers a scene must have, so core tests can exercise the
 * conditional dependency check (the runtime itself never invokes them), and
 * optionally which crews each operator role commands. Without authority every
 * operator role commands every unit it sees. */
export const fixtureConfigSchema = z.object({
  requiredQueries: z.array(z.string().min(1)).default([]),
  authority: z.array(z.object({ roleId: idSchema, crews: z.array(crewSchema).min(1) }).strict()).optional(),
}).strict()
export type FixtureConfig = z.infer<typeof fixtureConfigSchema>

/** Authority names declared operator roles only: a controller-class role commands everything already. */
export const fixtureConfigIssues = (raw: unknown, context: PluginSceneConfigContext): ReadonlyArray<PluginSceneConfigIssue> => {
  const config = fixtureConfigSchema.parse(raw)
  if (config.authority === undefined) return []
  if (context.roles.length === 0) return [{ path: ['authority'], code: 'authority_without_roles', message: 'authority_without_roles: authority needs a scene that declares roles' }]
  return config.authority.flatMap((entry, index) => {
    const role = context.roles.find(candidate => candidate.id === entry.roleId)
    if (!role) return [{ path: ['authority', index, 'roleId'], code: 'unknown_authority_role', message: `unknown_authority_role: no declared role ${entry.roleId}` }]
    if (role.class === 'controller') return [{ path: ['authority', index, 'roleId'], code: 'controller_authority', message: `controller_authority: controller role ${entry.roleId} commands every unit; give authority to operator roles only` }]
    return []
  })
}

const kindByType: Readonly<Record<FixtureItem['type'], ObjectKind>> = { unit: 'mobile_entity', site: 'facility', task: 'incident' }
const initialStatusByType: Readonly<Record<FixtureItem['type'], string>> = { unit: 'available', site: 'open', task: 'open' }

const placeOf = (item: FixtureItem, objectById: (id: ObjectId) => OperationalObject | undefined): GeoJsonPoint => {
  if (item.position) return geoPointFromLonLat(...item.position)
  const point = item.atObject ? objectById(item.atObject)?.spatial.position?.point : undefined
  if (!point) throw new Error(`Location reference ${item.atObject ?? '(missing)'} has no position`)
  return structuredClone(point)
}

/** One constructor for scene items and the create-item command. */
export const createFixtureObject = (raw: FixtureItem, context: {
  readonly at: IsoTimestamp
  readonly objectById: (id: ObjectId) => OperationalObject | undefined
}): OperationalObject => {
  const item = fixtureItemSchema.parse(raw)
  if (context.objectById(item.id)) throw new Error(`Object already exists: ${item.id}`)
  const point = placeOf(item, context.objectById)
  const pluginData: FixtureData = item.type === 'unit' ? { type: 'unit', speedMps: item.speedMps, ...(item.crew === undefined ? {} : { crew: item.crew }) }
    : item.type === 'task' ? { type: 'task', priority: item.priority }
      : { type: 'site' }
  return {
    id: item.id,
    kind: kindByType[item.type],
    pluginId: fixturePluginId as PluginId,
    label: item.label,
    lifecycle: 'active',
    revision: 0,
    spatial: { frame: { kind: 'wgs84' }, position: { point, observedAt: context.at, ...(item.type === 'unit' ? { speedMps: 0 } : {}) } },
    operational: { status: initialStatusByType[item.type], mode: 'simulated' },
    alerts: [],
    provenance: { source: 'simulator', adapterId: fixtureAdapterId, externalId: item.id },
    timestamps: { createdAt: context.at, updatedAt: context.at },
    pluginData,
    ...(item.audience === undefined ? {} : { audience: item.audience }),
  }
}

export const fixtureRecordingProfiles: ReadonlyArray<RecordingProfileDescriptor> = [{
  id: 'operations',
  title: 'Operations',
  description: 'Status of every fixture object and the speed of each unit.',
  defaultIntervalMs: 1_000,
  minimumIntervalMs: 1_000,
}]

const typeOf = (object: OperationalObject): FixtureData['type'] | null =>
  object.pluginId === fixturePluginId ? fixtureDataOf(object).type : null

const presentFixtureObject = (object: OperationalObject): PluginObjectPresentation => {
  const data = fixtureDataOf(object)
  const status = object.operational.status
  if (data.type === 'unit') return {
    categoryId: 'units', icon: 'square', color: '#2f6f9f', summary: status,
    status: pluginStatus(data.taskId ? 'working' : 'ready', status),
    fields: [pluginField('speed', 'Speed', `${data.speedMps} m/s`), pluginField('task', 'Task', data.taskId ?? 'None')],
  }
  if (data.type === 'task') return {
    categoryId: 'tasks', icon: 'triangle-alert', color: '#b45309', summary: data.priority,
    status: pluginStatus(data.unitId ? 'working' : 'idle', status),
    fields: [pluginField('priority', 'Priority', data.priority), pluginField('unit', 'Unit', data.unitId ?? 'None')],
  }
  return { categoryId: 'sites', icon: 'map-pin', color: '#475569', summary: object.label, status: pluginStatus('ready', status), fields: [] }
}

export const fixturePlugin: WorldPlugin = { inspectionReferences: () => [],
  descriptor: createWorldPluginDescriptor({
    id: fixturePluginId,
    version: '1.0.0',
    name: 'Fixture',
    description: 'Test-only units, sites and tasks: a unit assigned to a task moves to it in a straight line.',
    contributions: ['runtime', 'recording', 'scene', 'presentation', 'observation'],
  }),
  // Its units, sites and tasks are things of the tests' roles (form-library.ts, the tests' library).
  components: testLibrary,
  // Each is checked with the fields of its item, but those the form says in its own words; what it sets for the whole
  // scene are conditions in its words.
  plays: {
    'fixture-unit': { as: 'unit', at: true, settings: unitItemSchema.omit(FORM).extend(AT) },
    'fixture-site': { as: 'site', at: true, settings: siteItemSchema.omit(FORM).extend(AT) },
    'fixture-task': { as: 'task', at: true, settings: taskItemSchema.omit(FORM).extend(AT) },
  },
  conditions: fixtureConfigSchema,
  answers: {
    pluginTells: Object.values(fixtureCommandIds).map(id => id.slice(`world.${fixturePluginId}.`.length)),
  },
  runtime: {
    runtimes: [{ id: fixtureRuntimeId, version: '1.0.0', label: 'Local fixture runtime', kind: 'local', clock: 'simulation' }],
    defaultRuntimeId: fixtureRuntimeId,
  },
  presentation: {
    categories: [
      { id: 'units', label: 'Units', emptyLabel: 'No units', matches: object => typeOf(object) === 'unit' },
      { id: 'tasks', label: 'Tasks', emptyLabel: 'No tasks', matches: object => typeOf(object) === 'task' },
      { id: 'sites', label: 'Sites', emptyLabel: 'No sites', matches: object => typeOf(object) === 'site' },
    ],
    presentObject: object => presentFixtureObject(object),
  },
  observation: {
    categories: ['units'], declarations: fixtureObservationIds.declarations, read: fixtureObservationIds.read,
    topology: { family: 'flow', capability: fixtureObservationIds.topology },
  },
  sceneConfigSchema: fixtureConfigSchema,
  validateSceneConfig: fixtureConfigIssues,
  recording: { profiles: fixtureRecordingProfiles },
  scene: {
    make: (thing, context) => ({ objects: [createFixtureObject(fixtureItemSchema.parse(itemOf(thing)), { at: context.at, objectById: context.objectById })] }),
  },
}
