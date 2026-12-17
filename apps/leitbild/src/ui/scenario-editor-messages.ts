import { scenarioEditorMessageSchema, type ScenarioEditorMessage, type WorkspaceResourceReference } from '@leitbild/contracts'

export const readScenarioEditorMessage = (
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  editor: { origin: string; source: Window; documentId: string; workspaceId: string },
): ScenarioEditorMessage | null => {
  if (event.origin !== editor.origin || event.source !== editor.source) return null
  const parsed = scenarioEditorMessageSchema.safeParse(event.data)
  if (!parsed.success || parsed.data.documentId !== editor.documentId) return null
  const message = parsed.data
  if ('subject' in message && message.subject !== null && message.subject.workspaceId !== editor.workspaceId) return null
  return message
}

/** Whether the editor asks to open the scene it last saved. */
export const sameSavedScene = (saved: WorkspaceResourceReference, requested: WorkspaceResourceReference): boolean =>
  saved.workspaceId === requested.workspaceId && saved.moduleId === requested.moduleId && saved.type === requested.type
  && saved.id === requested.id
