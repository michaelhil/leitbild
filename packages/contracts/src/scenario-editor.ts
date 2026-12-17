import { z } from 'zod'
import { workspaceResourceReferenceSchema } from './resources.ts'

/** What the Scenario editor saves: a scene of its Workspace (a World Simulation Run). */
export const scenarioEditorSceneSchema = workspaceResourceReferenceSchema.refine(
  subject => subject.moduleId === 'world' && subject.type === 'world.simulation-run',
  'The editor must identify a World scene',
)

const editorDocument = { documentId: z.uuid() }
const editorOpen = { ...editorDocument, requestId: z.number().int().positive() }

export const scenarioEditorMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...editorDocument, type: z.literal('leitbild:scenario-dirty'), dirty: z.boolean() }),
  z.strictObject({
    ...editorDocument, type: z.literal('leitbild:scenario-saved'), dirty: z.boolean(), subject: scenarioEditorSceneSchema.nullable(),
  }),
  z.strictObject({ ...editorOpen, type: z.literal('leitbild:scene-open'), subject: scenarioEditorSceneSchema }),
])
export type ScenarioEditorMessage = z.infer<typeof scenarioEditorMessageSchema>

/** The Host's answer when it cannot open the saved scene. */
export const scenarioEditorOpenIssueSchema = z.strictObject({
  ...editorOpen, type: z.literal('leitbild:scene-open-issue'), message: z.string().min(1),
})
export type ScenarioEditorOpenIssue = z.infer<typeof scenarioEditorOpenIssueSchema>
