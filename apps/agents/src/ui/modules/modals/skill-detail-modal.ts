import { apiFetch } from "../api-client.ts"
// Skill inspector + editor for Settings > Skills: renderSkillDetailInto(body, footer, {skillName, onDone})
// populates the page's containers. Where shared changes are closed (shared-changes.ts) it only shows the skill,
// with no buttons (the page carries the shared notice). A save or retirement the server refuses says nothing of success.
//
// Bundled-tool pills defer tool-detail rendering to the caller via onPillClick so the host can decide how to
// surface the tool (standalone modal or replace the current detail pane).

import {
  createSectionLabel,
  createButton, setButtonPending,
  createInput, createTextarea,
} from '../modals/detail-modal.ts'
import { safeFetch } from '../fetch-helpers.ts'
import { showToast } from '../toast.ts'

export interface RenderSkillDetailOptions {
  readonly skillName?: string            // undefined → create-new mode
  readonly onDone?: () => void           // called after save/delete
  readonly onPillClick?: (toolName: string) => void  // bundled-tool pill click
  readonly closeHost?: () => void        // dismiss the containing modal
  readonly readOnly?: boolean            // shared changes closed: show the skill, change nothing
}

// Render the full skill editor into `body` (scrollable content) + `footer`
// (button row), as the Settings > Skills master-detail view shows it.
export const renderSkillDetailInto = (
  body: HTMLElement,
  footer: HTMLElement,
  opts: RenderSkillDetailOptions,
): void => {
  body.innerHTML = ''
  footer.innerHTML = ''
  const { skillName, onDone, onPillClick, closeHost, readOnly = false } = opts
  const isNew = !skillName

  const nameInput = createInput({ placeholder: 'skill-name', disabled: !isNew, mono: true })
  const descInput = createInput({ placeholder: 'When to use this skill' })
  const bodyArea = createTextarea('', 14)

  if (isNew) {
    body.appendChild(createSectionLabel('Name'))
    body.appendChild(nameInput)
  }
  body.appendChild(createSectionLabel('Description'))
  body.appendChild(descInput)
  body.appendChild(createSectionLabel('Prompt'))
  body.appendChild(bodyArea)
  if (readOnly) {
    descInput.readOnly = true
    bodyArea.readOnly = true
  }

  let toolsContainer: HTMLDivElement | null = null
  if (!isNew) {
    body.appendChild(createSectionLabel('Bundled tools'))
    toolsContainer = document.createElement('div')
    toolsContainer.className = 'text-xs mb-1 text-text-muted'
    toolsContainer.textContent = 'Loading…'
    body.appendChild(toolsContainer)
  }

  // Footer button row: Delete (left) + Save/Create (right)
  const btnRow = document.createElement('div')
  btnRow.className = 'flex items-center justify-between relative w-full'

  if (!isNew) {
    const delBtn = createButton({
      variant: 'danger',
      label: 'Retire',
      onClick: async () => {
        const { confirmModal } = await import('./confirm-modal.ts')
        if (!(await confirmModal({
          title: 'Retire skill',
          body: `Retire skill "${skillName}"? New calls stop using its contributions. Its source files are retained.`,
          confirmLabel: 'Retire',
        }))) return
        if (!(await safeFetch(`/skills/${encodeURIComponent(skillName)}`, { method: 'DELETE' }))) return
        onDone?.()
      },
    })
    btnRow.appendChild(delBtn)
  } else {
    btnRow.appendChild(document.createElement('span'))
  }

  const saveBtn = createButton({ variant: 'primary-pending', label: isNew ? 'Create' : 'Update' })

  let savedDesc = '', savedBody = ''

  const isDirty = (): boolean => {
    if (isNew) return !!(nameInput.value.trim() && descInput.value.trim() && bodyArea.value.trim())
    return descInput.value !== savedDesc || bodyArea.value !== savedBody
  }

  const updateStyle = (): void => {
    setButtonPending(saveBtn, !isDirty())
  }

  nameInput.oninput = updateStyle
  descInput.oninput = updateStyle
  bodyArea.oninput = updateStyle

  saveBtn.onclick = async () => {
    if (!isDirty()) return
    if (isNew) {
      const ok = await safeFetch('/skills', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.value.trim(),
          description: descInput.value,
          body: bodyArea.value,
        }),
      })
      if (!ok) return
    } else {
      const ok = await safeFetch(`/skills/${encodeURIComponent(skillName)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: descInput.value, body: bodyArea.value }),
      })
      if (!ok) return
    }
    savedDesc = descInput.value
    savedBody = bodyArea.value
    updateStyle()
    showToast(btnRow, isNew ? 'Skill created' : 'Skill updated')
    setTimeout(() => { if (isNew && closeHost) closeHost(); onDone?.() }, 1500)
  }

  btnRow.appendChild(saveBtn)
  if (!readOnly) footer.appendChild(btnRow)

  if (!isNew && toolsContainer) {
    apiFetch(`/skills/${encodeURIComponent(skillName)}`)
      .then(r => r.ok ? r.json() : null)
      .then((data: { description?: string; body?: string; tools?: string[]; editable?: boolean; owner?: { kind: string; id?: string } } | null) => {
        if (!data) return
        if (data.editable === false && !readOnly) {
          descInput.readOnly = true
          bodyArea.readOnly = true
          btnRow.hidden = true
          const notice = document.createElement('p')
          notice.className = 'text-xs text-text-muted mb-3'
          notice.textContent = data.owner?.kind === 'plugin' ? `Owned by plugin ${data.owner.id}; update through the plugin owner or create an authored copy.` : 'Bundled guidance; create an authored copy to edit.'
          body.prepend(notice)
        }
        descInput.value = data.description ?? ''
        bodyArea.value = data.body ?? ''
        savedDesc = descInput.value
        savedBody = bodyArea.value

        const tools = data.tools ?? []
        if (!toolsContainer) return
        toolsContainer.innerHTML = ''
        if (tools.length === 0) {
          toolsContainer.className = 'text-xs mb-1 text-text-muted'
          toolsContainer.textContent = 'None'
          return
        }
        toolsContainer.className = 'flex flex-wrap gap-1 mb-1'
        for (const t of tools) {
          const pill = document.createElement('button')
          pill.className = 'text-xs px-2 py-0.5 rounded-full border cursor-pointer hover:opacity-80 bg-surface border-border text-text'
          pill.textContent = t
          pill.title = `Inspect ${t}`
          pill.onclick = () => {
            if (onPillClick) {
              onPillClick(t)
            } else {
              closeHost?.()
              void import('../modals/tool-detail-modal.ts').then(m => m.openToolDetailModal(t))
            }
          }
          toolsContainer.appendChild(pill)
        }
      })
      .catch(() => {})
  }
}
