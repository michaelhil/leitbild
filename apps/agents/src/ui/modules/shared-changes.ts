// What is the same for everybody on this site (AI providers and keys, skills, scripts, places, plugins, logging)
// changes only where the operator has opened shared changes (core/shared-changes.ts). The server says which in
// /system/info. A Settings page asks once; when closed it shows what is there, with this one notice in place of
// the controls the server would refuse.

import { apiFetch } from './api-client.ts'

let open: Promise<boolean> | undefined

/** Whether this page may change what is the same for everybody: asked of the server once a page load, and asked
 * again after a failed ask, which counts as closed meanwhile. */
export const sharedChangesOpen = (): Promise<boolean> =>
  open ??= apiFetch('/system/info')
    .then(async response => {
      if (!response.ok) throw new Error(`system info answered ${response.status}`)
      return (await response.json() as { readonly sharedChangesOpen?: boolean }).sharedChangesOpen === true
    })
    .catch(() => { open = undefined; return false })

/** The one notice a closed page shows. */
export const sharedChangesNotice = (): HTMLElement => {
  const notice = document.createElement('div')
  notice.className = 'text-xs text-text bg-surface-muted border border-border rounded px-3 py-2'
  notice.textContent = 'These settings are the same for everybody who uses this site, so they can only be changed on the server.'
  return notice
}
