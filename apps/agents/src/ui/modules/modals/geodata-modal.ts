// Settings → Geodata modal — wraps the geodata-panel.
// Read-only first pass: list categories, search via cascade, delete
// unverified-local entries. Import / export / promote come later.

import { createModal } from '../modals/detail-modal.ts'
import { renderGeodataPanel } from '../panels/geodata-panel.ts'
import { sharedChangesNotice, sharedChangesOpen } from '../shared-changes.ts'

export const openGeodataModal = async (): Promise<void> => {
  const open = await sharedChangesOpen()
  const modal = createModal({ title: 'Geodata', width: 'max-w-3xl', notice: open ? undefined : sharedChangesNotice() })
  document.body.appendChild(modal.overlay)

  const listEl = document.createElement('div')
  listEl.className = '-mx-6 -my-4'
  modal.scrollBody.appendChild(listEl)

  await renderGeodataPanel(listEl)
}
