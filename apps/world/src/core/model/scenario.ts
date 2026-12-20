import { z } from 'zod'
import { electricalConnectionDefinitionSchema,type ElectricalConnectionDefinition } from './electrical.ts'
import { geoJsonPointSchema,type GeoJsonPoint } from './geo.ts'
import { idSchema,objectIdSchema,type ObjectId } from './ids.ts'
import { operationalObjectSchema,type OperationalObject } from './object.ts'
import { scenarioRecordingSelectionSchema,type ScenarioRecordingSelection } from './recording.ts'
import { roleDeclarationIssues,runRolesSchema,scenarioRolePresetSchema,scenarioRoleSchema,scenarioSideSchema,seesForRoleSet,type RoleDeclarationIssue,type RunRoles,type ScenarioRole,type ScenarioRolePreset,type ScenarioSide } from './roles.ts'
import { audienceVisibleTo,sidedObjectAudienceIssue,type ObjectAudience } from './audience.ts'
import { refObjectId } from './alerts.ts'
import { isoTimestampSchema,type IsoTimestamp } from './time.ts'
import { guideDefinitionSchema, guideReferenceIssues, type GuideDefinition } from '../guides/model.ts'

export interface ScenarioWorldDefinition {
  readonly startsAt: IsoTimestamp
}

export type MapLayerId = string

export interface StartingMapView {
  readonly center: GeoJsonPoint
  readonly zoom: number
  readonly layers: ReadonlyArray<MapLayerId>
}

export interface StartingRailSection {
  readonly categoryId: string
  readonly visible: boolean
  readonly collapsed: boolean
  readonly visibleFields: ReadonlyArray<string>
}

export interface StartingRailView {
  readonly sections: ReadonlyArray<StartingRailSection>
}

export interface StartingView {
  readonly map: StartingMapView
  readonly rail: StartingRailView
}

export interface ScenarioGuidance {
  readonly id: string
  readonly title: string
  readonly message: string
  readonly objectIds: ReadonlyArray<ObjectId>
  readonly dismissible: boolean
  readonly tone?: 'default' | 'update'
}

export interface ScenarioTimelineProgressState {
  readonly startedAt: IsoTimestamp
  readonly firedCueIds: ReadonlyArray<string>
  /** Only newly admitted cues carry action outcomes. Admission is at-most-once, including after a crash. */
  readonly executions?: ReadonlyArray<ScenarioCueExecution> | undefined
}

export interface ScenarioCueExecution {
  readonly cueId: string
  readonly status: 'admitted' | 'complete' | 'failed'
  readonly actions: ReadonlyArray<'not_attempted' | 'unknown' | 'accepted' | 'failed'>
}

export interface ScenarioExecutionState {
  readonly scenarioId: string
  /** The Run's roles, copied from its Compiled Scenario; absent in open mode. */
  readonly roles?: RunRoles
  readonly guidance?: ScenarioGuidance
  readonly timeline?: ScenarioTimelineProgressState
}

export interface ScenarioTimeRef {
  readonly kind: 'after_scenario_start'
  readonly seconds: number
}

export type ScenarioTimelineAction =
  | {
      readonly type: 'show_guidance'
      readonly guidance: ScenarioGuidance
    }
  | {
      readonly type: 'invoke_capability'
      readonly capabilityId: string
      readonly input: unknown
    }

export interface ScenarioTimelineCue {
  readonly id: string
  readonly at: ScenarioTimeRef
  readonly title?: string
  readonly actions: ReadonlyArray<ScenarioTimelineAction>
}

export interface ScenarioTimeline {
  readonly cues: ReadonlyArray<ScenarioTimelineCue>
}

export interface CompiledScenario {
  readonly id: string
  readonly schemaVersion: 1
  readonly title: string
  readonly description?: string
  readonly objectives?: ReadonlyArray<string>
  readonly roles?: ReadonlyArray<ScenarioRole>
  readonly rolePresets?: ReadonlyArray<ScenarioRolePreset>
  /** Visibility keys for the roles' pictures; absent when the Scenario declares none. */
  readonly sides?: ReadonlyArray<ScenarioSide>
  readonly packs: ReadonlyArray<string>
  readonly packRuntimes: Record<string, string>
  readonly packConfigs: Record<string, unknown>
  readonly connections: ReadonlyArray<ElectricalConnectionDefinition>
  readonly world: ScenarioWorldDefinition
  readonly initialObjects: ReadonlyArray<OperationalObject>
  readonly view: StartingView
  readonly recording: ReadonlyArray<ScenarioRecordingSelection>
  readonly timeline?: ScenarioTimeline
  readonly guide?: GuideDefinition
}

export const scenarioWorldDefinitionSchema = z.object({
  startsAt: isoTimestampSchema,
}).strict()

export const mapLayerIdSchema = z.string().min(1)

export const startingMapViewSchema = z.object({
  center: geoJsonPointSchema,
  zoom: z.number().finite().min(0).max(24),
  layers: z.array(mapLayerIdSchema),
})

export const startingRailSectionSchema = z.object({
  categoryId: idSchema,
  visible: z.boolean().default(true),
  collapsed: z.boolean().default(false),
  visibleFields: z.array(idSchema).default([]),
})

export const startingRailViewSchema = z.object({
  sections: z.array(startingRailSectionSchema).default([]),
})

export const startingViewSchema = z.object({
  map: startingMapViewSchema,
  rail: startingRailViewSchema,
}).strict()

export const scenarioGuidanceSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  message: z.string().min(1),
  objectIds: z.array(objectIdSchema).default([]),
  dismissible: z.boolean().default(true),
  tone: z.enum(['default', 'update']).default('default'),
}).strict()

export const scenarioTimelineProgressStateSchema = z.object({
  startedAt: isoTimestampSchema,
  firedCueIds: z.array(idSchema).default([]),
  executions: z.array(z.object({ cueId: idSchema, status: z.enum(['admitted', 'complete', 'failed']), actions: z.array(z.enum(['not_attempted', 'unknown', 'accepted', 'failed'])) }).strict()).optional(),
}).strict()

export const scenarioExecutionStateSchema = z.object({
  scenarioId: idSchema,
  roles: runRolesSchema.optional(),
  guidance: scenarioGuidanceSchema.optional(),
  timeline: scenarioTimelineProgressStateSchema.optional(),
}).strict().superRefine((state, ctx) => {
  if (state.roles === undefined) return
  for (const issue of roleDeclarationIssues(state.roles.roles, state.roles.presets, state.roles.sides, 'complete')) {
    const [field, ...rest] = issue.path
    ctx.addIssue({ code: 'custom', path: ['roles', field === 'rolePresets' ? 'presets' : field ?? 'roles', ...rest], message: issue.message, ...issueParams(issue) })
  }
})

/** A role-declaration issue's refusal code, as zod issue params callers read. */
export const issueParams = (issue: Pick<RoleDeclarationIssue, 'code'>): { readonly params?: { readonly code: string } } =>
  issue.code === undefined ? {} : { params: { code: issue.code } }

export const scenarioTimeRefSchema = z.object({
  kind: z.literal('after_scenario_start'),
  seconds: z.number().finite().nonnegative(),
}).strict()

export const scenarioTimelineActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('show_guidance'),
    guidance: scenarioGuidanceSchema,
  }).strict(),
  z.object({
    type: z.literal('invoke_capability'),
    capabilityId: z.string().regex(/^world\.[a-z][a-z0-9-]*(?:[._-][a-z0-9-]+)+$/),
    input: z.custom<unknown>(value => value !== undefined, 'input is required'),
  }).strict(),
], {
  // A cue says something or asks a plugin to do something; any other act has no place in the form.
  error: issue => issue.code === 'invalid_union' && 'note' in issue && issue.note === 'No matching discriminator'
    ? `${[...issue.path ?? []].map(String).join('.')} "${String((issue.input as { readonly type?: unknown } | undefined)?.type)}": the form has no place for it` : undefined,
})

const scenarioTimelineCueSchema = z.object({
  id: idSchema,
  at: scenarioTimeRefSchema,
  title: z.string().min(1).optional(),
  actions: z.array(scenarioTimelineActionSchema).min(1),
}).strict()

const scenarioTimelineSchema = z.object({
  cues: z.array(scenarioTimelineCueSchema).default([]),
}).strict().superRefine((timeline, ctx) => {
  const seen = new Set<string>()
  for (const [index, cue] of timeline.cues.entries()) {
    if (seen.has(cue.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `duplicate scenario timeline cue id: ${cue.id}`,
        path: ['cues', index, 'id'],
      })
    }
    seen.add(cue.id)
  }
}).strict()

/**
 * A sided Scenario's initial objects each carry a valid audience, and its
 * guidance, which every side is shown, names only public objects.
 */
const sidedScenarioIssues = (
  sides: ReadonlyArray<ScenarioSide>,
  initialObjects: ReadonlyArray<{ readonly id: string; readonly packId: string; readonly audience?: ObjectAudience | undefined }>,
  timeline: { readonly cues: ReadonlyArray<{ readonly actions: ReadonlyArray<{ readonly type: string; readonly guidance?: { readonly id: string; readonly objectIds: ReadonlyArray<string> } }> }> } | undefined,
): ReadonlyArray<RoleDeclarationIssue> => {
  const issues: RoleDeclarationIssue[] = initialObjects.flatMap((object, index) => {
    const issue = sidedObjectAudienceIssue(object, undefined, sides)
    // The Scenario is open authoring material, so its author is told which object.
    return issue === null ? [] : [{ path: ['initialObjects', index, 'audience'], code: issue.code, message: `${issue.message} (${issue.objectId})` }]
  })
  const audiences = new Map<string, ObjectAudience | undefined>(initialObjects.map(object => [object.id, object.audience]))
  ;(timeline?.cues ?? []).forEach((cue, cueIndex) => cue.actions.forEach((action, actionIndex) => {
    if (action.type !== 'show_guidance' || action.guidance === undefined) return
    const guidance = action.guidance
    guidance.objectIds.forEach((objectId, objectIndex) => {
      if (audiences.get(objectId) === 'public') return
      issues.push({
        path: ['timeline', 'cues', cueIndex, 'actions', actionIndex, 'guidance', 'objectIds', objectIndex],
        code: 'guidance_references_sided_object',
        message: `guidance_references_sided_object: guidance ${guidance.id} names ${audiences.has(objectId) ? 'an object that is not public' : 'an object that is not an initial public object'}; every side is shown guidance, so it may name only public objects`,
      })
    })
  }))
  return issues
}

export const compiledScenarioSchema = z.object({
  id: idSchema,
  schemaVersion: z.literal(1),
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  objectives: z.array(z.string().trim().min(1).max(2048)).optional(),
  roles: z.array(scenarioRoleSchema).min(1).optional(),
  rolePresets: z.array(scenarioRolePresetSchema).min(1).optional(),
  sides: z.array(scenarioSideSchema).min(1).optional(),
  packs: z.array(idSchema).default([]),
  packRuntimes: z.record(z.string(), idSchema).default({}),
  packConfigs: z.record(z.string(), z.unknown()).default({}),
  connections: z.array(electricalConnectionDefinitionSchema).default([]),
  world: scenarioWorldDefinitionSchema,
  initialObjects: z.array(operationalObjectSchema),
  view: startingViewSchema,
  recording: z.array(scenarioRecordingSelectionSchema).default([]),
  timeline: scenarioTimelineSchema.optional(),
  guide: guideDefinitionSchema.optional(),
}).superRefine((scenario, ctx) => {
  for (const issue of roleDeclarationIssues(scenario.roles, scenario.rolePresets, scenario.sides, 'complete')) {
    ctx.addIssue({ code: 'custom', path: [...issue.path], message: issue.message, ...issueParams(issue) })
  }
  if (scenario.sides !== undefined) {
    for (const issue of sidedScenarioIssues(scenario.sides, scenario.initialObjects, scenario.timeline)) {
      ctx.addIssue({ code: 'custom', path: [...issue.path], message: issue.message, ...issueParams(issue) })
    }
  }
  const objectIds = new Set(scenario.initialObjects.map(object => object.id))
  if (scenario.guide !== undefined) {
    for (const issue of guideReferenceIssues(scenario.guide, objectIds, new Set(scenario.roles?.map(role => role.id) ?? []))) {
      ctx.addIssue({ code: 'custom', path: ['guide', ...issue.path], message: issue.message })
    }
    if (scenario.sides !== undefined && scenario.roles !== undefined) {
      const declaration = { roles: scenario.roles, presets: scenario.rolePresets ?? [], sides: scenario.sides }
      const objects = new Map(scenario.initialObjects.map(object => [String(object.id), object]))
      scenario.guide.steps.forEach((step, index) => {
        const references: string[] = step.effects.flatMap(effect => effect.target.kind === 'object' ? [effect.target.objectId] : [])
        if (step.completion.kind === 'condition' && step.completion.condition.kind !== 'clock') references.push(step.completion.condition.kind === 'object-status' ? step.completion.condition.objectId : refObjectId(step.completion.condition.ref))
        for (const reference of references) {
          const object = objects.get(reference)
          const visible = step.roles === undefined ? object?.audience === 'public'
            : object === undefined || step.roles.every(role => audienceVisibleTo(object.audience, seesForRoleSet(declaration, [role])))
          if (!visible) ctx.addIssue({ code: 'custom', path: ['guide', 'steps', index], message: 'A guide step may name only objects visible to every eligible role; late-bound side targets need explicit roles' })
        }
      })
    }
  }
  const connectionIds = new Set<string>()
  const connectedPorts = new Set<string>()
  scenario.connections.forEach((connection, index) => {
    if (connectionIds.has(connection.id)) {
      ctx.addIssue({ code: 'custom', path: ['connections', index, 'id'], message: `duplicate electrical connection: ${connection.id}` })
    }
    connectionIds.add(connection.id)
    for (const [side, endpoint] of [['system', connection.system], ['network', connection.network]] as const) {
      const key = `${endpoint.objectId}:${endpoint.portId}`
      if (connectedPorts.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['connections', index, side], message: `electrical port is connected more than once: ${key}` })
      }
      connectedPorts.add(key)
    }
  })
  const packIds = new Set<string>()
  scenario.recording.forEach((selection, index) => {
    if (packIds.has(selection.packId)) {
      ctx.addIssue({ code: 'custom', path: ['recording', index, 'packId'], message: `duplicate recording selection for Pack: ${selection.packId}` })
    }
    packIds.add(selection.packId)
  })
})
