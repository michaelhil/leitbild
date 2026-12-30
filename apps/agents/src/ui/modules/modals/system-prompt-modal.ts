import { apiFetch } from "../api-client.ts"
// What every Agent is told by default, to read: the two texts of the Workspace settings.

import { createModal, createTextarea } from '../modals/detail-modal.ts'

export const openSystemPromptModal = async (): Promise<void> => {
  const res = await apiFetch('/workspace/settings').catch(() => null)
  if (!res || !res.ok) return
  const data = await res.json() as { workspacePrompt?: string; responseFormat?: string } | null
  if (!data) return

  const modal = createModal({ title: 'System Prompt', width: 'max-w-2xl' })

  const workspaceLabel = document.createElement('div')
  workspaceLabel.className = 'text-xs font-semibold uppercase tracking-wide mb-1 text-text-muted'
  workspaceLabel.textContent = 'Workspace Prompt'
  modal.scrollBody.appendChild(workspaceLabel)
  const workspaceArea = createTextarea(data.workspacePrompt ?? '', 6)
  workspaceArea.readOnly = true
  modal.scrollBody.appendChild(workspaceArea)

  const formatLabel = document.createElement('div')
  formatLabel.className = 'text-xs font-semibold uppercase tracking-wide mb-1 mt-3 text-text-muted'
  formatLabel.textContent = 'Response Format'
  modal.scrollBody.appendChild(formatLabel)
  const formatArea = createTextarea(data.responseFormat ?? '', 6)
  formatArea.readOnly = true
  modal.scrollBody.appendChild(formatArea)

  document.body.appendChild(modal.overlay)
}
