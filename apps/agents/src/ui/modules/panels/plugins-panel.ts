import { apiFetch } from "../api-client.ts"
// ============================================================================
// plugins panel — renderers used by the Settings > plugins modal.
//
// `renderPluginsInto(container)` populates the given element with the current
// plugin list (rows + update/uninstall per row). `promptInstall()` is the
// install-new-plugin flow triggered by the modal's header "+" button. Where shared
// changes are closed (shared-changes.ts) the list has no install, update or
// uninstall; turning a plugin on in a room stays.
//
// Re-renders on `plugins-changed` DOM event (fired by ws-dispatch on WS
// plugins_changed). Listener is registered once on module load and only acts
// when the container it last rendered into is still in the DOM.
// ============================================================================

import { showToast } from '../toast.ts'
import { $selectedRoomId, $rooms } from '../stores.ts'
import { sharedChangesOpen } from '../shared-changes.ts'

interface WikiRef {
  name: string
  url: string
}

interface InstalledPlugin {
  id: string
  deployment: 'bundled' | 'installed'
  descriptor: { name: string; description?: string }
  wikis: ReadonlyArray<WikiRef>
  uiExtensions: ReadonlyArray<string>
  tools: string[]
  skills: string[]
}

interface RegistryPlugin {
  name: string
  source: string
  repoUrl: string
  description: string
  installed: boolean
}

// Per-room activation. Empty array when the room is fresh / unknown — the
// panel uses this to decide which installed plugins are toggled on.
interface RoomActivation {
  readonly roomId: string
  readonly roomName: string
  readonly activePlugins: ReadonlyArray<string>
}

const fetchActivation = async (roomId: string): Promise<ReadonlyArray<string>> => {
  try {
    const res = await apiFetch(`/rooms/${encodeURIComponent(roomId)}/plugins`)
    if (!res.ok) return []
    const body = await res.json() as { activePlugins?: ReadonlyArray<string> }
    return body.activePlugins ?? []
  } catch { return [] }
}

const setActivation = async (
  roomId: string,
  activePlugins: ReadonlyArray<string>,
): Promise<{ ok: boolean; error?: string; activePlugins?: ReadonlyArray<string> }> => {
  const res = await apiFetch(`/rooms/${encodeURIComponent(roomId)}/plugins`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ activePlugins }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'request failed' })) as { error?: string }
    return { ok: false, error: body.error ?? 'request failed' }
  }
  const body = await res.json() as { activePlugins: ReadonlyArray<string> }
  return { ok: true, activePlugins: body.activePlugins }
}

// Resolve the room context the panel renders for. Selected room wins; if
// no room is selected (sidebar root, agent selected), returns null and the
// panel shows install/uninstall only — no activation column.
const currentRoomActivation = async (): Promise<RoomActivation | null> => {
  const roomId = $selectedRoomId.get()
  if (!roomId) return null
  const room = $rooms.get()[roomId]
  if (!room) return null
  const activePlugins = await fetchActivation(roomId)
  return { roomId, roomName: room.name, activePlugins }
}

const fetchPlugins = async (): Promise<InstalledPlugin[]> => {
  try {
    const res = await apiFetch('/plugins')
    if (!res.ok) return []
    return await res.json() as InstalledPlugin[]
  } catch { return [] }
}

const fetchRegistry = async (): Promise<RegistryPlugin[]> => {
  try {
    const res = await apiFetch('/plugins/registry')
    if (!res.ok) return []
    return await res.json() as RegistryPlugin[]
  } catch { return [] }
}

const installFromBrowse = async (source: string, label: string): Promise<boolean> => {
  showToast(document.body, `Installing ${label}…`, { position: 'fixed' })
  const res = await apiFetch('/plugins/install', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'install failed' })) as { error?: string }
    showToast(document.body, `Install failed: ${body.error ?? 'unknown'}`, { type: 'error', position: 'fixed' })
    return false
  }
  const data = await res.json() as { id: string; tools: string[]; skills: string[] }
  showToast(
    document.body,
    `${data.id}: ${data.tools.length} tools, ${data.skills.length} skills`,
    { type: 'success', position: 'fixed' },
  )
  return true
}

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c))

export const renderPluginsInto = async (container: HTMLElement): Promise<void> => {
  container.innerHTML = '<div class="text-xs text-text-muted px-3 py-2 italic">Loading…</div>'
  // Three parallel fetches: installed list (fast, local), registry (hits
  // GitHub, may be slow), and per-room activation (fast, local — null when
  // no room is selected). A page that may not install asks no registry.
  const open = await sharedChangesOpen()
  const [installed, registry, activation] = await Promise.all([
    fetchPlugins(),
    open ? fetchRegistry() : [],
    currentRoomActivation(),
  ])
  container.innerHTML = ''
  renderInstalledSection(container, installed, activation, open)
  if (open) renderBrowseSection(container, registry)
}

const renderInstalledSection = (
  container: HTMLElement,
  plugins: InstalledPlugin[],
  activation: RoomActivation | null,
  open: boolean,
): void => {
  const header = document.createElement('div')
  header.className = 'px-3 py-2 text-[11px] uppercase tracking-wide text-text-subtle border-b border-border bg-surface-muted flex items-center justify-between'
  header.innerHTML = `<span>Installed (${plugins.length})</span>${
    activation
      ? `<span class="text-[10px] normal-case tracking-normal text-text-muted">activation in <span class="text-text">${escapeHtml(activation.roomName)}</span></span>`
      : `<span class="text-[10px] normal-case tracking-normal text-text-subtle">select a room to toggle activation</span>`
  }`
  container.appendChild(header)

  if (plugins.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'text-xs text-text-muted px-3 py-2 italic'
    empty.textContent = open ? 'No plugins installed yet — see Available below.' : 'No plugins installed.'
    container.appendChild(empty)
    return
  }

  const activeSet = new Set(activation?.activePlugins ?? [])

  for (const plugin of plugins) {
    const row = document.createElement('div')
    row.className = 'px-3 py-2 text-xs hover:bg-surface-muted flex items-center gap-2 border-b border-border'
    const label = plugin.descriptor.name
    const desc = plugin.descriptor.description ?? ''
    // Rough decision-time signal of "what does activating this cost in
    // tokens." ~200 tokens per tool def is the industry-standard floor
    // for a typed-schema function declaration; verbose descriptions push
    // higher but the order of magnitude is enough for the user to make
    // an informed activation choice. Exact post-activation token sizes
    // are available via GET /agents/:name/surface.
    const estTokens = plugin.tools.length * 200
    const tokensSuffix = plugin.tools.length > 0 ? ` · ~${estTokens >= 1000 ? `${(estTokens / 1000).toFixed(1)}k` : estTokens} tok` : ''
    const counts = `${plugin.tools.length} tool${plugin.tools.length === 1 ? '' : 's'}, ${plugin.skills.length} skill${plugin.skills.length === 1 ? '' : 's'}${tokensSuffix}`
    const isActive = activeSet.has(plugin.id)

    // Build the row body via DOM construction. Plugin descriptor metadata
    // and the wiki name/url come from third-party plugin.json files — putting
    // them through innerHTML lets a malicious plugin run script in any tab
    // that opens this panel.
    const bodyCol = document.createElement('div')
    bodyCol.className = 'flex-1 min-w-0'
    const labelDiv = document.createElement('div')
    labelDiv.className = 'text-text-strong font-medium truncate'
    labelDiv.textContent = label
    const descDiv = document.createElement('div')
    descDiv.className = 'text-text-muted truncate'
    descDiv.setAttribute('title', desc)
    descDiv.textContent = desc || counts
    const countsDiv = document.createElement('div')
    countsDiv.className = 'text-text-subtle text-[10px]'
    countsDiv.textContent = counts
    bodyCol.appendChild(labelDiv)
    bodyCol.appendChild(descDiv)
    bodyCol.appendChild(countsDiv)

    // External wiki links — plugin metadata only, leitbild doesn't fetch the
    // content. People view + edit on GitHub Pages directly.
    const wikis = plugin.wikis
    if (wikis.length > 0) {
      const wikisRow = document.createElement('div')
      wikisRow.className = 'text-[10px] mt-0.5'
      wikis.forEach((w, i) => {
        if (i > 0) wikisRow.appendChild(document.createTextNode(' · '))
        const a = document.createElement('a')
        a.setAttribute('href', w.url)
        a.setAttribute('target', '_blank')
        a.setAttribute('rel', 'noopener')
        a.setAttribute('title', w.url)
        a.className = 'text-accent hover:underline'
        a.textContent = `📖 ${w.name} ↗`
        wikisRow.appendChild(a)
      })
      bodyCol.appendChild(wikisRow)
    }
    row.appendChild(bodyCol)

    if (activation) {
      const lbl = document.createElement('label')
      lbl.className = 'plugin-toggle inline-flex items-center gap-1 cursor-pointer select-none px-2'
      lbl.setAttribute('title', `Toggle activation in ${activation.roomName}`)
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.className = 'plugin-toggle-input'
      input.checked = isActive
      const stateSpan = document.createElement('span')
      stateSpan.className = 'text-[10px] text-text-subtle'
      stateSpan.textContent = isActive ? 'active' : 'inactive'
      lbl.appendChild(input)
      lbl.appendChild(stateSpan)
      row.appendChild(lbl)
    }
    if (open && plugin.deployment === 'installed') {
      const updateBtn = document.createElement('button')
      updateBtn.className = 'plugin-update text-text-subtle hover:text-text px-2 py-1'
      updateBtn.setAttribute('title', 'Update (git pull)')
      updateBtn.textContent = '↻'
      const uninstallBtn = document.createElement('button')
      uninstallBtn.className = 'plugin-uninstall text-text-subtle hover:text-danger px-2 py-1'
      uninstallBtn.setAttribute('title', 'Uninstall')
      uninstallBtn.textContent = '✕'
      row.appendChild(updateBtn)
      row.appendChild(uninstallBtn)
    }

    if (activation) {
      const input = row.querySelector<HTMLInputElement>('.plugin-toggle-input')
      input?.addEventListener('change', async () => {
        const next = input.checked
          ? [...activation.activePlugins.filter(p => p !== plugin.id), plugin.id]
          : activation.activePlugins.filter(p => p !== plugin.id)
        const result = await setActivation(activation.roomId, next)
        if (!result.ok) {
          // Revert UI on failure — server is the truth source.
          input.checked = !input.checked
          showToast(document.body, `Activation failed: ${result.error ?? 'unknown'}`, { type: 'error', position: 'fixed' })
          return
        }
        showToast(
          document.body,
          `${plugin.id}: ${input.checked ? 'activated' : 'deactivated'} in ${activation.roomName}`,
          { type: 'success', position: 'fixed' },
        )
        // The plugin-activation-changed WS event triggers re-render; no
        // manual call needed.
      })
    }
    if (plugin.deployment === 'installed') {
      row.querySelector<HTMLButtonElement>('.plugin-update')?.addEventListener('click', async () => {
        showToast(document.body, `${plugin.id}: updating…`, { position: 'fixed' })
        const res = await apiFetch(`/plugins/update/${encodeURIComponent(plugin.id)}`, { method: 'POST' })
        const ok = res.ok
        showToast(document.body, `${plugin.id}: ${ok ? 'updated' : 'update failed'}`, {
          type: ok ? 'success' : 'error', position: 'fixed',
        })
      })
      row.querySelector<HTMLButtonElement>('.plugin-uninstall')?.addEventListener('click', async () => {
        const { confirmModal } = await import('../modals/confirm-modal.ts')
        if (!(await confirmModal({
          title: 'Uninstall plugin',
          body: `Uninstall plugin "${plugin.id}"? Its tools and skills will be unregistered.`,
          confirmLabel: 'Uninstall',
        }))) return
        const res = await apiFetch(`/plugins/${encodeURIComponent(plugin.id)}`, { method: 'DELETE' })
        const ok = res.ok
        showToast(document.body, `${plugin.id}: ${ok ? 'uninstalled' : 'uninstall failed'}`, {
          type: ok ? 'success' : 'error', position: 'fixed',
        })
      })
    }
    container.appendChild(row)
  }
}

const renderBrowseSection = (container: HTMLElement, registry: RegistryPlugin[]): void => {
  const header = document.createElement('div')
  header.className = 'px-3 py-2 text-[11px] uppercase tracking-wide text-text-subtle border-b border-t border-border bg-surface-muted flex items-center justify-between'
  header.innerHTML = `<span>Available (${registry.length})</span><span class="text-[10px] normal-case tracking-normal text-text-muted">from configured registries</span>`
  container.appendChild(header)

  const notInstalled = registry.filter(p => !p.installed)
  if (notInstalled.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'text-xs text-text-muted px-3 py-2 italic'
    empty.textContent = registry.length === 0
      ? 'No plugins available.'
      : 'All available plugins are installed.'
    container.appendChild(empty)
    return
  }

  for (const plugin of notInstalled) {
    const row = document.createElement('div')
    row.className = 'px-3 py-2 text-xs hover:bg-surface-muted flex items-center gap-2 border-b border-border'
    const desc = plugin.description || 'no description'
    row.innerHTML = `
      <div class="flex-1 min-w-0">
        <div class="text-text-strong font-medium truncate">${escapeHtml(plugin.name)}</div>
        <div class="text-text-muted truncate" title="${escapeHtml(desc)}">${escapeHtml(desc)}</div>
        <div class="text-text-subtle text-[10px]"><a href="${escapeHtml(plugin.repoUrl)}" target="_blank" rel="noopener" class="hover:underline">${escapeHtml(plugin.source)}</a></div>
      </div>
      <button class="plugin-install px-2 py-1 text-xs bg-accent text-white rounded hover:opacity-90" title="Install">Install</button>
    `
    row.querySelector<HTMLButtonElement>('.plugin-install')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget as HTMLButtonElement
      btn.disabled = true
      btn.textContent = 'Installing…'
      const ok = await installFromBrowse(plugin.source, plugin.name)
      if (!ok) {
        btn.disabled = false
        btn.textContent = 'Install'
      }
      // plugins_changed WS event will trigger re-render; no manual refresh needed.
    })
    container.appendChild(row)
  }
}

export const promptInstall = async (): Promise<void> => {
  const source = prompt(
    'Install plugin from:\n\n' +
    '  name                → resolved via the plugin registry\n' +
    '                        (or click an entry in the Available list)\n' +
    '  user/repo           → github.com/user/repo\n' +
    '  https://...         → full URL',
    '',
  )?.trim()
  if (!source) return

  showToast(document.body, `Installing ${source}…`, { position: 'fixed' })
  const res = await apiFetch('/plugins/install', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'install failed' })) as { error?: string }
    showToast(document.body, `Install failed: ${body.error ?? 'unknown'}`, { type: 'error', position: 'fixed' })
    return
  }
  const data = await res.json() as { id: string; tools: string[]; skills: string[] }
  showToast(
    document.body,
    `${data.id}: ${data.tools.length} tools, ${data.skills.length} skills`,
    { type: 'success', position: 'fixed' },
  )
}
