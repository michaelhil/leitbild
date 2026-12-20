// Settings > plugins modal — list of installed plugins + install flow.
// Reuses renderers from plugins-panel.ts. Where shared changes are closed (shared-changes.ts) there is no install.

import { createModal, createButton } from '../modals/detail-modal.ts'
import { renderPluginsInto, promptInstall } from '../panels/plugins-panel.ts'
import { icon } from '../icon.ts'
import { sharedChangesNotice, sharedChangesOpen } from '../shared-changes.ts'

export const openPluginsModal = async (): Promise<void> => {
  const open = await sharedChangesOpen()
  const modal = createModal({ title: 'Plugins', width: 'max-w-2xl', notice: open ? undefined : sharedChangesNotice() })
  document.body.appendChild(modal.overlay)

  // Install button in the modal header. createModal no longer adds an ×
  // button; close via Escape or backdrop click.
  const installBtn = createButton({
    variant: 'ghost',
    icon: icon('plus', { size: 12 }),
    label: 'Install',
    title: 'Install plugin from GitHub',
    className: 'mr-2',
    onClick: async () => {
      await promptInstall()
      await renderPluginsInto(listEl)
    },
  })
  if (open) modal.header.appendChild(installBtn)

  const listEl = document.createElement('div')
  listEl.className = '-mx-6 -my-4'
  modal.scrollBody.appendChild(listEl)

  await renderPluginsInto(listEl)

  // Re-render on either the global plugins_changed event (install/update/
  // uninstall) or the per-room plugin_activation_changed event. The latter
  // is fired only for the room currently selected in the panel — but the
  // panel reads $selectedRoomId at render time, so an indiscriminate
  // re-render is fine and keeps the dispatcher simple.
  const listener = (): void => { if (listEl.isConnected) void renderPluginsInto(listEl) }
  window.addEventListener('plugins-changed', listener)
  window.addEventListener('plugin-activation-changed', listener)
  const removalObserver = new MutationObserver(() => {
    if (!modal.overlay.isConnected) {
      window.removeEventListener('plugins-changed', listener)
      window.removeEventListener('plugin-activation-changed', listener)
      removalObserver.disconnect()
    }
  })
  removalObserver.observe(document.body, { childList: true })
}
