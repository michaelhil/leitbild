import { z } from 'zod'
import { electricalConnectionSpecSchema, idSchema, objectIdSchema, roleDeclarationIssues, scenarioRecordingSelectionSchema, scenarioRolePresetSchema, scenarioRoleSchema, scenarioSideSchema } from '../model/index.ts'
import { issueParams, scenarioTimelineSchema } from '../model/scenario.ts'
import { guideDefinitionSchema } from '../guides/model.ts'

const lonLatSchema = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-90).max(90),
])

/** A word a scene does not hold, named with its place: the same sentence for every table of the definition and for a
 *  plugin's item (compiler.ts). */
export const noPlaceFor = (path: ReadonlyArray<PropertyKey>, keys: ReadonlyArray<string>): string =>
  `${keys.map(key => [...path, key].map(String).join('.')).join(', ')}: the form has no place for it`
const noPlace = { error: (issue: z.core.$ZodRawIssue) =>
  issue.code === 'unrecognized_keys' ? noPlaceFor(issue.path ?? [], issue.keys) : undefined }

/** An item: its plugin's own fields pass here, and its plugin's strict item schema checks them when the scene compiles. */
const scenarioItemSchema = z.object({
  type: z.string().min(1),
  id: objectIdSchema,
  label: z.string().min(1),
}).passthrough()

const scenarioViewSchema = z.strictObject({
  map: z.strictObject({
    center: lonLatSchema,
    zoom: z.number().finite().min(0).max(24),
  }, noPlace),
}, noPlace)

const scenarioPackSelectionSchema = z.strictObject({
  id: idSchema,
  runtime: idSchema.optional(),
  config: z.unknown().default({}),
  items: z.array(scenarioItemSchema).default([]),
  recording: scenarioRecordingSelectionSchema.omit({ packId: true }).optional(),
}, noPlace)

export const scenarioDefinitionSchema = z.strictObject({
  id: idSchema,
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  objectives: z.array(z.string().min(1)).default([]),
  /** Play perspectives; a Scenario without them runs in open mode. */
  roles: z.array(scenarioRoleSchema).min(1).optional(),
  rolePresets: z.array(scenarioRolePresetSchema).min(1).optional(),
  /** Visibility keys: what each role sees. Needs roles; without sides every role sees everything. */
  sides: z.array(scenarioSideSchema).min(1).optional(),
  packs: z.array(scenarioPackSelectionSchema).min(1),
  world: z.strictObject({
    startsAt: z.string().datetime(),
  }, noPlace),
  view: scenarioViewSchema,
  connections: z.array(electricalConnectionSpecSchema).default([]),
  timeline: scenarioTimelineSchema.optional(),
  guide: guideDefinitionSchema.optional(),
}, noPlace).superRefine((source, ctx) => {
  // A preset may name a role a Pack derives from a thing a person may play (a group); compile checks every member against
  // the merged roles.
  for (const issue of roleDeclarationIssues(source.roles, source.rolePresets, source.sides, 'declared')) {
    ctx.addIssue({ code: 'custom', path: [...issue.path], message: issue.message, ...issueParams(issue) })
  }
  const packs = new Set<string>()
  const items = new Set<string>()
  source.packs.forEach((selection, index) => {
    if (packs.has(selection.id)) ctx.addIssue({ code: 'custom', path: ['packs', index, 'id'], message: `duplicate Pack: ${selection.id}` })
    packs.add(selection.id)
    selection.items.forEach((item, itemIndex) => {
      if (items.has(item.id)) ctx.addIssue({ code: 'custom', path: ['packs', index, 'items', itemIndex, 'id'], message: `duplicate item: ${item.id}` })
      items.add(item.id)
    })
  })
  const connectionIds = new Set<string>()
  const connectedEndpoints = new Set<string>()
  source.connections.forEach((connection, index) => {
    if (connectionIds.has(connection.id)) {
      ctx.addIssue({ code: 'custom', path: ['connections', index, 'id'], message: `duplicate electrical connection id: ${connection.id}` })
    }
    connectionIds.add(connection.id)
    for (const [role, endpoint] of [['system', connection.system], ['network', connection.network]] as const) {
      const key = `${endpoint.objectId}\u0000${endpoint.portId}`
      if (connectedEndpoints.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['connections', index, role], message: `electrical port is connected more than once: ${endpoint.objectId}:${endpoint.portId}` })
      }
      connectedEndpoints.add(key)
    }
  })
})

export type ScenarioDefinition = z.infer<typeof scenarioDefinitionSchema>
