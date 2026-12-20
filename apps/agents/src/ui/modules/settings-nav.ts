import { showToast } from './toast.ts'
import { SHARED_CHANGES_CLOSED_EVENT } from './api-client.ts'
import { wireBootstrapFooter } from './ui-bootstrap-footer.ts'
import { listExtensionPanels, onExtensionPanelsChanged, type PanelSpec } from './extensions/registry.ts'

type SettingsRow = 'prompt' | 'providers' | 'tools' | 'skills' | 'scripts' | 'plugins' | 'geodata' | 'logging' | 'bug'

window.addEventListener(SHARED_CHANGES_CLOSED_EVENT, event => {
  showToast(document.body, (event as CustomEvent<string>).detail, { type: 'error', position: 'fixed' })
})

const openers: Record<SettingsRow, () => Promise<void> | void> = {
  prompt: async () => {
    const m = await import('./modals/system-prompt-modal.ts')
    await m.openSystemPromptModal()
  },
  providers: async () => {
    const { openProvidersModal } = await import('./modals/providers-modal.ts')
    await openProvidersModal()
  },
  tools: async () => {
    const m = await import('./modals/tools-list-modal.ts')
    await m.openToolsListModal()
  },
  skills: async () => {
    const m = await import('./modals/skills-list-modal.ts')
    await m.openSkillsListModal()
  },
  scripts: async () => {
    const m = await import('./modals/scripts-list-modal.ts')
    await m.openScriptsListModal()
  },
  plugins: async () => {
    const m = await import('./modals/plugins-modal.ts')
    await m.openPluginsModal()
  },
  geodata: async () => {
    const m = await import('./modals/geodata-modal.ts')
    await m.openGeodataModal()
  },
  logging: async () => {
    const m = await import('./modals/logging-modal.ts')
    await m.openLoggingModal()
  },
  bug: async () => {
    const m = await import('./modals/bug-modal.ts')
    await m.openBugModal()
  },
}

// Open an extension panel in a simple modal that hosts the panel's mount().
// The panel owns its DOM lifetime via mount/unmount; we provide the chrome
// (header, close, backdrop) and a sized host element.
const openExtensionPanelModal = (spec: PanelSpec): void => {
  const backdrop = document.createElement('div')
  // z-[1100]: must beat Leaflet's controls (z-index 1000) so inline maps in chat don't cover the modal.
  backdrop.className = 'fixed inset-0 z-[1100] flex items-start justify-center bg-black/60 pt-12 px-4'
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close() })

  const card = document.createElement('div')
  card.className = 'bg-surface text-text rounded shadow-xl w-full max-w-2xl max-h-[80vh] overflow-auto border border-border'

  const header = document.createElement('div')
  header.className = 'flex items-center justify-between px-3 py-2 border-b border-border'
  header.innerHTML = `<div class="font-medium">${spec.title}</div>`
  const closeBtn = document.createElement('button')
  closeBtn.className = 'px-2 py-0.5 text-sm'
  closeBtn.textContent = '✕'
  header.appendChild(closeBtn)

  const host = document.createElement('div')

  card.appendChild(header)
  card.appendChild(host)
  backdrop.appendChild(card)
  document.body.appendChild(backdrop)

  const close = (): void => {
    try { spec.unmount?.() } catch { /* ignore */ }
    backdrop.remove()
    document.removeEventListener('keydown', onKey)
  }
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') close() }
  closeBtn.addEventListener('click', close)
  document.addEventListener('keydown', onKey)

  try { spec.mount(host) } catch (err) {
    host.textContent = `Panel mount failed: ${err instanceof Error ? err.message : String(err)}`
  }
}

// Sync the dynamic extension rows below the static rows. Removes existing
// dynamic rows and re-appends one button per registered extension panel.
const syncExtensionRows = (dialog: HTMLDialogElement, settingsList: HTMLElement): void => {
  // Remove any previously-rendered extension rows so re-sync is idempotent.
  settingsList.querySelectorAll('button[data-extension-panel]').forEach(b => b.remove())
  for (const spec of listExtensionPanels()) {
    const btn = document.createElement('button')
    btn.dataset.extensionPanel = spec.id
    btn.className = 'w-full text-left text-xs text-text py-1.5 px-3 hover:bg-surface-muted cursor-pointer interactive'
    btn.textContent = spec.title
    btn.onclick = () => {
      dialog.close()
      openExtensionPanelModal(spec)
    }
    settingsList.appendChild(btn)
  }
}

let initialized = false

export const openWorkspaceSettings = (): void => {
  const dialog = document.querySelector<HTMLDialogElement>('#workspace-settings')!
  if (!initialized) {
    initialized = true
    const settingsList = document.getElementById('settings-list')!
    for (const button of settingsList.querySelectorAll<HTMLButtonElement>('button[data-settings-row]')) {
      const key = button.dataset.settingsRow as SettingsRow
      button.onclick = async () => {
        dialog.close()
        try {
          await openers[key]()
        } catch {
          showToast(document.body, `${button.textContent} could not be opened.`, { type: 'error', position: 'fixed' })
        }
      }
    }
    syncExtensionRows(dialog, settingsList)
    onExtensionPanelsChanged(() => syncExtensionRows(dialog, settingsList))
    wireBootstrapFooter()
  }
  if (!dialog.open) dialog.showModal()
}
